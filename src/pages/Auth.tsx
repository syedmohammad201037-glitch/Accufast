import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { auth, db } from '../lib/firebase';
import {
  signInWithPopup,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  FacebookAuthProvider,
  OAuthProvider,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  type MultiFactorResolver,
  type UserCredential
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp, collection, query, where, getDocs } from 'firebase/firestore';
import { Mail, User as UserIcon } from 'lucide-react';
import { useAccountingStore } from '../store/useAccountingStore';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, showAlert } from '../store/useUIStore';
import { useDarkMode } from '../hooks/useDarkMode';
import { cn, generateSecureCode } from '../lib/utils';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { motion } from 'motion/react';
import Logo from '../components/Logo';
import { Link } from 'react-router-dom';
import { AuthShell, AuthTitle, ErrorNote, Field, OrDivider, PrimaryBtn, SocialRow } from '../components/auth/AuthShell';
import TwoStep from './auth/TwoStep';
import { authErrorMessage, mfaResolverFrom, sendVerification } from '../lib/auth-flows';
import { isMainAdminIdentity } from '../lib/admin-config';

const googleProvider = new GoogleAuthProvider();
const facebookProvider = new FacebookAuthProvider();
const appleProvider = new OAuthProvider('apple.com');

export default function Auth() {
  const { isDark } = useDarkMode();
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [confirm, setConfirm] = useState('');
  const [agree, setAgree] = useState(false);
  const [remember, setRemember] = useState(true);
  const [mfa, setMfa] = useState<MultiFactorResolver | null>(null);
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

    if (isMainAdminIdentity(user.email, user.emailVerified)) {
      useAuthStore.getState().setAdminViewMode('global');
    }

    // Re-initialize auth store
    init();
    navigate('/app');
  };

  const handleProviderLogin = async (provider: any) => {
    setLoading(true);
    setError(null);
    try {
      const result = await signInWithPopup(auth, provider);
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
        if (isMainAdminIdentity(user.email, user.emailVerified)) {
          useAuthStore.getState().setAdminViewMode('global');
        }
        init();
        navigate('/app');
      }
    } catch (error: any) {
      console.error("Auth error", error);
      const mf = mfaResolverFrom(error);
      if (mf) { setMfa(mf); setLoading(false); return; }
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

  const handleGoogleLogin = () => handleProviderLogin(googleProvider);
  const handleFacebookLogin = () => handleProviderLogin(facebookProvider);
  const handleAppleLogin = () => handleProviderLogin(appleProvider);

  /** Same follow-up as a normal sign-in, used after the 2-step code is accepted. */
  const afterMfa = async (cred: UserCredential) => {
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (!snap.exists() || !snap.data()?.tenantId) {
      await finalizeUserCreation(cred.user, cred.user.displayName || (cred.user.email || 'user').split('@')[0]);
    } else {
      if (isMainAdminIdentity(cred.user.email, cred.user.emailVerified)) {
        useAuthStore.getState().setAdminViewMode('global');
      }
      init();
      navigate('/app');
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
        if (!username) throw new Error("Name is required.");
        if (password.length < 6) throw new Error("Use at least 6 characters.");
        if (password !== confirm) throw new Error("Passwords do not match.");
        if (!agree) throw new Error("Accept the Terms & Privacy to continue.");
        const result = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(result.user, { displayName: username });
        sendVerification(result.user).catch(() => { /* non-blocking: user can resend from Account security */ });
        await finalizeUserCreation(result.user, username);
      } else {
        await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
        const result = await signInWithEmailAndPassword(auth, email, password);
        const userDocRef = doc(db, 'users', result.user.uid);
        const userSnap = await getDoc(userDocRef);
        if (!userSnap.exists() || !userSnap.data()?.tenantId) {
          await finalizeUserCreation(result.user, result.user.displayName || email.split('@')[0]);
        } else {
          if (isMainAdminIdentity(result.user.email, result.user.emailVerified)) {
            useAuthStore.getState().setAdminViewMode('global');
          }
          init();
          navigate('/app');
        }
      }
    } catch (error: any) {
      console.error("Email auth error", error);
      const mf = mfaResolverFrom(error);
      if (mf) { setMfa(mf); setLoading(false); return; }
      if (error.code === 'auth/operation-not-allowed') {
        setError("Email/Password provider is not enabled in your Firebase Console. Please enable it under Authentication > Sign-in method.");
      } else if (error.code === 'auth/weak-password') {
        setError("Your password is too weak. Please use at least 6 characters.");
      } else if (error.code === 'auth/internal-error' || (error.message && error.message.includes('internal-error'))) {
        const details = error.customData?.message || error.customData || "";
        setError(`Internal authentication error. This often occurs if the Email/Password authentication provider is not enabled in your Firebase Console, or if third-party storage/cookies are blocked. ${details ? `Details: ${JSON.stringify(details)}` : ''}`);
      } else {
        setError(error.code ? authErrorMessage(error) : (error.message || "Authentication failed."));
      }
    } finally {
      setLoading(false);
    }
  };

  const errorText = (() => {
    if (!error) return null;
    if (error.startsWith('popup-closed-by-user|')) return 'The sign-in window was closed.';
    if (error.startsWith('unauthorized-domain|')) return `Add ${error.split('|')[1]} to Firebase authorized domains.`;
    return error;
  })();

  if (mfa) {
    return <TwoStep resolver={mfa} onSuccess={afterMfa} onCancel={() => setMfa(null)} />;
  }

  if (pendingUser) {
    return (
      <AuthShell image="register">
        <AuthTitle title="What should we call you?" sub="Choose a username." />
        <ErrorNote>{errorText}</ErrorNote>
        <Field label="Username" value={username} onChange={setUsername} icon={<UserIcon className="w-4 h-4" />} autoComplete="name" />
        <PrimaryBtn type="button" onClick={handleFinalizePendingUser} disabled={!username} loading={loading}>Continue</PrimaryBtn>
      </AuthShell>
    );
  }

  const isLogin = mode === 'login';
  return (
    <AuthShell image={isLogin ? 'login' : 'register'}>
      <AuthTitle title={isLogin ? 'Sign In' : 'Register'} sub={isLogin ? 'Access your Accufast account.' : 'Create a new Accufast account.'} />
      <ErrorNote>{errorText}</ErrorNote>

      <form onSubmit={handleEmailAuth} noValidate>
        {!isLogin && <Field label="Name" value={username} onChange={setUsername} icon={<UserIcon className="w-4 h-4" />} autoComplete="name" />}
        <Field label={isLogin ? 'Email' : 'Email Address'} type="email" value={email} onChange={setEmail} icon={<Mail className="w-4 h-4" />} autoComplete="email" />
        <Field label="Password" type="password" value={password} onChange={setPassword} autoComplete={isLogin ? 'current-password' : 'new-password'} />
        {!isLogin && <Field label="Confirm Password" type="password" value={confirm} onChange={setConfirm} autoComplete="new-password" />}
        {!isLogin && <Field label="Invite code" value={inviteCode} onChange={setInviteCode} required={false} placeholder="Optional" autoComplete="off" />}

        <div className="flex items-center justify-between gap-3 mb-5 text-[14px]">
          {isLogin ? (
            <>
              <label className="flex items-center gap-2 text-text-muted cursor-pointer">
                <input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)} className="w-4 h-4" />Remember Me
              </label>
              <Link to="/forgot-password" className="font-medium text-[#E04F16] hover:underline">Forgot Password?</Link>
            </>
          ) : (
            <label className="flex items-center gap-2 text-text-muted cursor-pointer">
              <input type="checkbox" checked={agree} onChange={e => setAgree(e.target.checked)} className="w-4 h-4" />
              <span>I agree to the <Link to="/terms" className="text-[#E04F16] hover:underline">Terms</Link> & <Link to="/privacy" className="text-[#E04F16] hover:underline">Privacy</Link></span>
            </label>
          )}
        </div>

        <PrimaryBtn type="submit" loading={loading}>{isLogin ? 'Sign In' : 'Sign Up'}</PrimaryBtn>
      </form>

      <p className="text-[14px] text-text-muted mt-5">
        {isLogin ? 'New on our platform? ' : 'Already registered? '}
        <button type="button" onClick={() => { setMode(isLogin ? 'signup' : 'login'); setError(null); }} className="font-semibold text-text-main hover:text-brand-primary cursor-pointer">
          {isLogin ? 'Create an account' : 'Sign In Instead'}
        </button>
      </p>

      <OrDivider />
      <SocialRow onGoogle={handleGoogleLogin} onFacebook={handleFacebookLogin} onApple={handleAppleLogin} disabled={loading} />
      <button type="button" onClick={handleGuestLogin} disabled={loading} className="mt-5 w-full text-center text-[13px] text-text-muted hover:text-text-main cursor-pointer">Continue as guest</button>
    </AuthShell>
  );
}
