import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { getAutoLockMinutes, useLockStore } from '../../store/useLockStore';
import { authErrorMessage, isPasswordUser, reauth } from '../../lib/auth-flows';
import { AuthCard, ErrorNote, Field, PrimaryBtn } from './AuthShell';

/**
 * Full-screen lock. Locks on demand (header button) or after the idle time chosen in Account security.
 * Unlocking needs the account password (or a Google confirmation) so the session is never left open.
 */
export default function LockScreenGate() {
  const { locked, lock, unlock } = useLockStore();
  const { user, firebaseUser, logout } = useAuthStore();
  const [pw, setPw] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Idle auto-lock
  useEffect(() => {
    if (!firebaseUser || locked) return;
    const arm = () => {
      clearTimeout(timer.current);
      const m = getAutoLockMinutes();
      if (m > 0) timer.current = setTimeout(lock, m * 60_000);
    };
    const events = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach(e => window.addEventListener(e, arm, { passive: true }));
    window.addEventListener('accufast:autolock', arm);
    arm();
    return () => {
      clearTimeout(timer.current);
      events.forEach(e => window.removeEventListener(e, arm));
      window.removeEventListener('accufast:autolock', arm);
    };
  }, [firebaseUser, locked, lock]);

  if (!locked || !firebaseUser) return null;

  const name = user?.name || firebaseUser.displayName || firebaseUser.email || 'User';
  const passwordUser = isPasswordUser(firebaseUser);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true); setErr(null);
    try { await reauth(pw); setPw(''); unlock(); }
    catch (ex: any) { setErr(authErrorMessage(ex)); }
    finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-[300] overflow-auto" role="dialog" aria-modal="true" aria-label="Screen locked">
      <AuthCard>
        <p className="text-center text-[14px] font-semibold text-text-main mb-4">Welcome back!</p>
        <div className="flex flex-col items-center mb-5">
          {firebaseUser.photoURL
            ? <img src={firebaseUser.photoURL} alt="" className="w-16 h-16 rounded-full object-cover" />
            : <div className="w-16 h-16 rounded-full bg-brand-primary/15 text-brand-primary grid place-items-center text-[22px] font-bold">{name.trim().slice(0, 1).toUpperCase()}</div>}
          <p className="mt-2 text-[16px] font-bold text-text-main">{name}</p>
        </div>
        <form onSubmit={submit} noValidate>
          <ErrorNote>{err}</ErrorNote>
          {passwordUser && <Field label="Password" type="password" value={pw} onChange={setPw} autoComplete="current-password" required={false} placeholder="Enter your password" />}
          <PrimaryBtn type="submit" loading={busy}><Lock className="w-4 h-4" />{passwordUser ? 'Log in' : 'Unlock with Google'}</PrimaryBtn>
        </form>
        <button type="button" onClick={() => { unlock(); logout(); }} className="mt-4 w-full text-center text-[13px] text-text-muted hover:text-text-main cursor-pointer">Sign out</button>
      </AuthCard>
      <div className="fixed bottom-4 inset-x-0 z-10 text-center text-[12px] text-text-muted">
        <Link to="/terms" className="hover:text-text-main">Terms</Link><span className="mx-2">·</span><Link to="/privacy" className="hover:text-text-main">Privacy</Link>
        <p className="mt-1">Copyright © {new Date().getFullYear()} Accufast</p>
      </div>
    </div>
  );
}
