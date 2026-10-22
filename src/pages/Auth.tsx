import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../lib/firebase';
import {
  signInWithPopup,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { Cpu, LogIn, Key, Mail, Lock, User, UserPlus } from 'lucide-react';
import { useAccountingStore } from '../store/useAccountingStore';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, showAlert } from '../store/useUIStore';
import { useDarkMode } from '../hooks/useDarkMode';
import { cn, generateSecureCode } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { motion } from 'motion/react';
import Logo from '../components/Logo';

const googleProvider = new GoogleAuthProvider();

export default function Auth() {
  const { isDark } = useDarkMode();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [pendingUser, setPendingUser] = useState<any>(null); // For Google users needing a username
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();
  const { setupDefaultAccounts } = useAccountingStore();
  const { user: appUser, init, loginAsGuest } = useAuthStore();

  const handleGuestLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      await loginAsGuest();
      navigate('/app');
    } catch (err: any) {
      console.error("Guest login failed", err);
      setError(err.message || "Failed to initiate guest session.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (appUser) {
      navigate('/app');
    }
  }, [appUser, navigate]);

  const generateInviteCode = () => {
    return generateSecureCode('ACC', 6);
  };

  const finalizeUserCreation = async (user: any, name: string) => {
    const userDocRef = doc(db, 'users', user.uid);
    let tenantId = '';
    let role: 'owner' | 'admin' | 'accountant' | 'cashier' = 'owner';

    if (inviteCode) {
      // Resolve the invite code through the public invite directory (tenants themselves are not listable).
      const code = inviteCode.trim().toUpperCase();
      const invalidKey = new Error("Invalid Secret Key. Please verify with your administrator.");
      if (!/^[A-Z0-9_-]{4,64}$/.test(code)) throw invalidKey;

      const inviteSnap = await getDoc(doc(db, 'inviteCodes', code));
      const invitedTenantId = inviteSnap.exists() ? inviteSnap.data()?.tenantId : null;
      if (!invitedTenantId || typeof invitedTenantId !== 'string') throw invalidKey;

      tenantId = invitedTenantId;
      // Invited people always start as least-privileged cashiers and wait for admin approval.
      role = 'cashier';
    } else {
      let memberOfExistingRole: string | null = null;
      // Step 1: Check if user profile already has a valid tenantId
      const userSnap = await getDoc(userDocRef);
      let existingTenantId = userSnap.exists() ? userSnap.data()?.tenantId : null;

      if (existingTenantId) {
        try {
          const checkTenantSnap = await getDoc(doc(db, 'tenants', existingTenantId));
          if (!checkTenantSnap.exists()) {
            existingTenantId = null;
          }
        } catch (e) {
          // If check fails, keep existing
        }
      }

      // Step 2: Check canonical tenant ID (tenant_UID)
      const canonicalTenantId = `tenant_${user.uid}`;
      if (!existingTenantId) {
        try {
          const canonicalSnap = await getDoc(doc(db, 'tenants', canonicalTenantId));
          if (canonicalSnap.exists()) {
            existingTenantId = canonicalTenantId;
          }
        } catch (e) {
          console.warn("Canonical tenant check notice:", e);
        }
      }

      // Step 3: Check legacy slice tenant ID (tenant_UID[0..8])
      const legacyTenantId = `tenant_${user.uid.slice(0, 8)}`;
      if (!existingTenantId) {
        try {
          const legacySnap = await getDoc(doc(db, 'tenants', legacyTenantId));
          if (legacySnap.exists()) {
            existingTenantId = legacyTenantId;
          }
        } catch (e) {
          console.warn("Legacy tenant check notice:", e);
        }
      }

      // Step 4: Query tenants owned by this user
      if (!existingTenantId) {
        try {
          const tenantsRef = collection(db, 'tenants');
          const qOwned = query(tenantsRef, where('ownerId', '==', user.uid));
          const ownedSnap = await getDocs(qOwned);
          if (!ownedSnap.empty) {
            existingTenantId = ownedSnap.docs[0].id;
          }
        } catch (e) {
          console.warn("Could not query existing tenants by ownerId:", e);
        }
      }

      // Step 5: Query tenants where user is a member
      if (!existingTenantId) {
        try {
          const tenantsRef = collection(db, 'tenants');
          const qMember = query(tenantsRef, where('members', 'array-contains', user.uid));
          const memberSnap = await getDocs(qMember);
          if (!memberSnap.empty) {
            existingTenantId = memberSnap.docs[0].id;
            const memberRole = memberSnap.docs[0].data()?.roles?.[user.uid];
            if (memberRole && memberRole !== 'owner') memberOfExistingRole = memberRole;
          }
        } catch (e) {
          console.warn("Could not query existing tenants by members:", e);
        }
      }

      if (existingTenantId) {
        tenantId = existingTenantId;
        // Never promote an existing member to owner; only the real owner keeps the owner role.
        role = memberOfExistingRole ? (memberOfExistingRole as any) : 'owner';
      } else {
        // First time user - create a SINGLE canonical tenant
        tenantId = canonicalTenantId;
        const tenantRef = doc(db, 'tenants', tenantId);

        try {
          const newInviteCode = generateInviteCode();
          await setDoc(tenantRef, {
            name: `${name}'s Business`,
            planId: 'small',
            currency: 'USD',
            inviteCode: newInviteCode,
            createdAt: serverTimestamp(),
            ownerId: user.uid,
            members: [user.uid],
            roles: {
              [user.uid]: 'owner'
            },
            setupCompleted: false
          });
          // Publish the invite code in the invite directory so teammates can join with it
          try {
            await setDoc(doc(db, 'inviteCodes', newInviteCode), {
              tenantId,
              createdAt: serverTimestamp(),
              createdBy: user.uid
            });
          } catch (inviteErr) {
            console.warn('Could not publish invite code:', inviteErr);
          }
          // Initialize Accounting only when new tenant is created
          await setupDefaultAccounts(tenantId);
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
        }
      }
    }

    try {
      // Only the creator of a brand-new business (owner) is approved automatically.
      // People joining via an invite code stay pending until an admin approves them,
      // unless the platform explicitly enables auto-approval.
      let shouldAutoApprove = role === 'owner';
      let defaultAllowedPages: string[] | undefined = undefined;

      try {
        const configSnap = await getDoc(doc(db, 'system', 'config'));
        if (configSnap.exists() && configSnap.data().autoApprove === true) {
          shouldAutoApprove = true;
          defaultAllowedPages = [
            'dashboard', 'accounts', 'customers', 'suppliers', 'inventory', 'pos', 'invoices',
            'orders', 'bills', 'expenses', 'receipts', 'payments', 'journal', 'ledger',
            'cash-book', 'bank-book', 'transfers', 'assets', 'reconciliation', 'reports', 'settings'
          ];
        }
      } catch (e) {
        console.warn("Failed to fetch system config during user creation, falling back to manual approval:", e);
      }

      await setDoc(userDocRef, {
        uid: user.uid,
        name: name,
        email: user.email,
        role: role,
        tenantId: tenantId,
        createdAt: serverTimestamp(),
        approved: shouldAutoApprove,
        status: shouldAutoApprove ? 'approved' : 'pending',
        ...(defaultAllowedPages ? { allowedPages: defaultAllowedPages } : {})
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
    }

    // Re-initialize auth store
    init();
    navigate('/app');
  };

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;

      const userDocRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userDocRef);

      if (!userSnap.exists() || !userSnap.data()?.tenantId) {
        // New Google user or missing tenant profile
        if (!user.displayName && !username) {
          setPendingUser(user);
          setLoading(false);
          return;
        }
        await finalizeUserCreation(user, username || user.displayName || 'New User');
      } else {
        init();
        navigate('/app');
      }
    } catch (error: any) {
      console.error("Auth error", error);
      if (error.code === 'auth/popup-closed-by-user' || error.code === 'auth/cancelled-popup-request' || (error.message && error.message.includes('popup-closed-by-user'))) {
        setError(`popup-closed-by-user|${window.location.hostname}`);
      } else if (error.code === 'auth/unauthorized-domain' || (error.message && error.message.includes('unauthorized-domain'))) {
        setError(`unauthorized-domain|${window.location.hostname}`);
      } else if (error.code === 'auth/internal-error' || (error.message && error.message.includes('internal-error'))) {
        const details = error.customData?.message || error.customData || "";
        setError(`Internal authentication error. This often occurs in embedded preview iframes if third-party storage/cookies are blocked by your browser settings. ${details ? `Details: ${JSON.stringify(details)}` : ''}`);
      } else {
        setError(error.message || "Authentication failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFinalizePendingUser = async () => {
    if (!username) return;
    setLoading(true);
    setError(null);
    try {
      await finalizeUserCreation(pendingUser, username);
    } catch (error: any) {
      console.error("Failed to finalize user profile:", error);
      setError(error.message || "Profile initialization failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      if (mode === 'signup') {
        if (!username) throw new Error("Username is required.");
        if (password.length < 6) throw new Error("Password must be at least 6 characters.");
        const result = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(result.user, { displayName: username });
        await finalizeUserCreation(result.user, username);
      } else {
        const result = await signInWithEmailAndPassword(auth, email, password);
        const userDocRef = doc(db, 'users', result.user.uid);
        const userSnap = await getDoc(userDocRef);
        if (!userSnap.exists() || !userSnap.data()?.tenantId) {
          await finalizeUserCreation(result.user, result.user.displayName || email.split('@')[0]);
        } else {
          init();
          navigate('/');
        }
      }
    } catch (error: any) {
      console.error("Email auth error", error);
      if (error.code === 'auth/operation-not-allowed') {
        setError("Email/Password provider is not enabled in your Firebase Console. Please enable it under Authentication > Sign-in method.");
      } else if (error.code === 'auth/weak-password') {
        setError("Your password is too weak. Please use at least 6 characters.");
      } else if (error.code === 'auth/internal-error' || (error.message && error.message.includes('internal-error'))) {
        const details = error.customData?.message || error.customData || "";
        setError(`Internal authentication error. This often occurs if the Email/Password authentication provider is not enabled in your Firebase Console, or if third-party storage/cookies are blocked. ${details ? `Details: ${JSON.stringify(details)}` : ''}`);
      } else {
        setError(error.message || "Authentication failed.");
      }
    } finally {
      setLoading(false);
    }
  };

  if (pendingUser) {
    return (
      <div className="min-h-screen bg-bg-main flex items-center justify-center p-4 font-sans select-none">
        <div className="max-w-md w-full bg-bg-card border border-border-subtle p-8 shadow-2xl rounded-3xl">
          <div className="text-center mb-6">
            <h2 className="text-xl     text-text-main">What should we call you?</h2>
            <p className="text-text-muted text-[13px] mt-1">Please set a username for your profile.</p>
          </div>
          <div className="space-y-4">
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40" />
              <input
                type="text"
                placeholder="Username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-bg-main border border-border-subtle rounded-xl py-3 pl-10 pr-4 text-[13px] font-sans text-text-main focus:outline-none focus:border-text-muted transition-colors"
              />
            </div>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -5 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-red-50 text-red-600 text-xs font-sans p-4 rounded-xl border border-red-100     tracking-wider    "
              >
                {error}
              </motion.div>
            )}

            <button
              onClick={handleFinalizePendingUser}
              className="w-full bg-brand-primary text-text-contrast font-bold py-3.5 rounded-xl hover:opacity-90 transition-all text-xs tracking-wider disabled:opacity-50 shadow-md cursor-pointer"
              disabled={!username || loading}
            >
              {loading ? 'Finalizing...' : 'Continue to Dashboard'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-bg-card flex items-center justify-center p-3 sm:p-6 md:p-10 font-sans select-none antialiased">
      {/* Outer Card Container */}
      <div className="w-full max-w-5xl bg-bg-main rounded-[28px] sm:rounded-[36px] shadow-sm border border-border-subtle overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[640px]">

        {/* LEFT PANEL: theme-aware (light surface in light mode, dark surface in dark mode) */}
        <div className="hidden lg:flex lg:col-span-6 bg-bg-alt border-r border-border-subtle p-12 flex-col justify-between">
          <Logo className="h-8" />

          <div className="space-y-3 max-w-[320px]">
            <div className="rounded-2xl border border-border-subtle bg-bg-main p-5">
              <p className="text-[11px] text-text-muted">Net profit this month</p>
              <p className="mt-1 text-2xl font-semibold text-text-main tracking-tight">Rs. 1,284,500</p>
              <div className="mt-4 flex items-end gap-1.5 h-12">
                {[40, 55, 35, 65, 50, 80, 70].map((h, i) => (
                  <div key={i} className="flex-1 rounded-sm bg-text-main" style={{ height: `${h}%`, opacity: 0.15 + i * 0.12 }} />
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-border-subtle bg-bg-main p-4">
                <p className="text-[11px] text-text-muted">Receivables</p>
                <p className="mt-1 text-sm font-semibold text-text-main">Rs. 342,000</p>
              </div>
              <div className="rounded-2xl border border-border-subtle bg-bg-main p-4">
                <p className="text-[11px] text-text-muted">Payables</p>
                <p className="mt-1 text-sm font-semibold text-text-main">Rs. 118,400</p>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <h3 className="text-lg font-medium text-text-main tracking-tight">Books that stay balanced.</h3>
            <p className="text-xs text-text-muted">Sales, stock, purchases and reports in one place.</p>
          </div>
        </div>

        {/* RIGHT FORM CONTAINER (Auth Forms) */}
        <div className="lg:col-span-6 p-6 sm:p-10 md:p-12 flex flex-col justify-between bg-bg-main">

          <div className="max-w-md w-full mx-auto space-y-6">

            {/* Header / Logo */}
            <div className="space-y-3 text-left">
              <div className="flex lg:hidden items-center mb-3">
                <Logo className="h-8" />
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl font-medium text-text-main tracking-tight">
                  {mode === 'login' ? (
                    <>Hi, Welcome to <span className="font-semibold">Accufast</span>!</>
                  ) : (
                    <>Create your <span className="font-semibold">Accufast</span> Account</>
                  )}
                </h1>
                <p className="text-xs text-text-muted mt-1 font-medium">
                  {mode === 'login'
                    ? 'Seamlessly manage your money, track expenses and stay in control.'
                    : 'Set up your organization in seconds and streamline your accounting.'}
                </p>
              </div>
            </div>

            {/* Google OAuth Login Button */}
            <button
              onClick={handleGoogleLogin}
              disabled={loading}
              type="button"
              className="w-full bg-bg-main hover:bg-bg-alt text-text-main border border-border-subtle font-semibold py-2.5 px-4 rounded-xl shadow-sm transition-all flex items-center justify-center gap-3 text-xs"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>{mode === 'login' ? 'Sign in with Google' : 'Sign up with Google'}</span>
            </button>

            {/* Divider */}
            <div className="relative flex items-center justify-center my-4">
              <div className="border-t border-border-subtle w-full" />
              <span className="bg-bg-main px-3 text-[10px] text-text-muted         tracking-wider relative whitespace-nowrap">
                or {mode === 'login' ? 'Sign in with Email' : 'Register with Email'}
              </span>
            </div>

            {/* Form */}
            <form onSubmit={handleEmailAuth} className="space-y-3.5">

              {mode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-text-main">
                    Full Name / Business Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                    <input
                      type="text"
                      required
                      placeholder="John Doe"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs font-medium text-text-main focus:outline-none focus:border-text-muted transition-all"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-text-main">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs font-medium text-text-main focus:outline-none focus:border-text-muted transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-text-main">
                    Password
                  </label>
                  {mode === 'login' && (
                    <a href="#forgot" onClick={(e) => { e.preventDefault(); showAlert('Please contact your administrator to reset your password.', 'info'); }} className="text-[10px] font-semibold text-text-muted hover:text-text-main hover:underline">
                      Forgot Password?
                    </a>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs font-medium text-text-main focus:outline-none focus:border-text-muted transition-all"
                  />
                </div>
              </div>

              {mode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-text-main">
                    Secret Key / Invite Code (Optional)
                  </label>
                  <div className="relative">
                    <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                    <input
                      type="text"
                      placeholder="INVITE123"
                      value={inviteCode}
                      onChange={(e) => setInviteCode(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs        text-text-main     focus:outline-none focus:border-text-muted"
                    />
                  </div>
                </div>
              )}

              {/* Error Box */}
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -5 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="bg-red-50 text-red-600 text-[11px] p-3 rounded-xl border border-red-100 font-medium leading-relaxed"
                >
                  {error.startsWith('popup-closed-by-user|') ? (
                    <div>
                      <strong>Popup blocked:</strong> Please use email/password or click "Open in New Tab".
                    </div>
                  ) : (
                    error
                  )}
                </motion.div>
              )}

              {/* Remember Me Checkbox */}
              {mode === 'login' && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="remember"
                    defaultChecked
                    className="w-3.5 h-3.5 rounded accent-[var(--brand-primary)] border-border-subtle"
                  />
                  <label htmlFor="remember" className="text-xs text-text-muted font-medium cursor-pointer">
                    Remember me for 30 days
                  </label>
                </div>
              )}

              {/* Primary Action Button */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-brand-primary text-text-contrast hover:opacity-90 font-semibold py-3 rounded-xl transition-all text-xs tracking-wide flex items-center justify-center gap-2 mt-2 disabled:opacity-60"
              >
                {loading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <span>{mode === 'login' ? 'Login to continue' : 'Create account'}</span>
                )}
              </button>

              {/* Guest / Demo Mode Button */}
              <button
                type="button"
                onClick={handleGuestLogin}
                className="w-full bg-bg-alt hover:bg-hover-soft border border-border-subtle text-text-main font-semibold py-2.5 rounded-xl transition-all text-xs"
              >
                Explore Demo / Guest Mode
              </button>
            </form>

            {/* Toggle Mode */}
            <div className="text-center pt-2">
              <p className="text-xs text-text-muted font-medium">
                {mode === 'login' ? (
                  <>
                    Don't have an account yet?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('signup'); setError(null); }}
                      className="text-text-main font-semibold     hover:underline"
                    >
                      Create account
                    </button>
                  </>
                ) : (
                  <>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setMode('login'); setError(null); }}
                      className="text-text-main font-semibold     hover:underline"
                    >
                      Login here
                    </button>
                  </>
                )}
              </p>
            </div>

          </div>

          {/* Footer Copyright */}
          <div className="text-center lg:text-right pt-6">
            <p className="text-[10px] text-text-muted   ">
              © {new Date().getFullYear()} Accufast. All rights reserved.
            </p>
          </div>

        </div>

      </div>
    </div>
  );
}
