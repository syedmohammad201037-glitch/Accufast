import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { applyActionCode, checkActionCode, confirmPasswordReset, verifyPasswordResetCode } from 'firebase/auth';
import { Loader2 } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { AuthShell, AuthTitle, ErrorNote, Field, PrimaryBtn, SuccessMark } from '../../components/auth/AuthShell';
import { authErrorMessage, passwordStrength } from '../../lib/auth-flows';

/**
 * Handles every Firebase email link: reset password, verify email, recover email (account restore),
 * verify-and-change email. Point Firebase's "action URL" at https://<your-domain>/auth/action.
 */
type Phase = 'loading' | 'form' | 'done' | 'error';

export default function AuthAction() {
  const [p] = useSearchParams();
  const nav = useNavigate();
  const mode = p.get('mode') || '';
  const code = p.get('oobCode') || '';
  const [phase, setPhase] = useState<Phase>('loading');
  const [msg, setMsg] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [restored, setRestored] = useState('');
  const ran = useRef(false);

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    (async () => {
      if (!code) { setErr('This link is invalid.'); setPhase('error'); return; }
      try {
        if (mode === 'resetPassword') {
          setEmail(await verifyPasswordResetCode(auth, code));
          setPhase('form');
        } else if (mode === 'verifyEmail' || mode === 'verifyAndChangeEmail') {
          await applyActionCode(auth, code);
          await auth.currentUser?.reload().catch(() => {});
          setMsg(mode === 'verifyEmail' ? 'Your email is verified.' : 'Your email was changed.');
          setPhase('done');
        } else if (mode === 'recoverEmail') {
          const info = await checkActionCode(auth, code);
          await applyActionCode(auth, code);
          setRestored(info.data.email || '');
          setMsg('Your account email was restored.');
          setPhase('done');
        } else {
          setErr('This link is not supported.'); setPhase('error');
        }
      } catch (e: any) { setErr(authErrorMessage(e)); setPhase('error'); }
    })();
  }, [code, mode]);

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) { setErr('Use at least 6 characters.'); return; }
    if (pw !== pw2) { setErr('Passwords do not match.'); return; }
    setBusy(true); setErr(null);
    try {
      await confirmPasswordReset(auth, code, pw);
      setMsg('Your new password has been saved.');
      setPhase('done');
    } catch (ex: any) { setErr(authErrorMessage(ex)); } finally { setBusy(false); }
  };

  const strength = passwordStrength(pw);

  return (
    <AuthShell image="shop">
      {phase === 'loading' && <div className="grid place-items-center py-10 text-text-muted"><Loader2 className="w-6 h-6 animate-spin" /></div>}

      {phase === 'form' && (
        <>
          <AuthTitle title="Reset password?" sub={`New password for ${email}`} />
          <form onSubmit={submitReset} noValidate>
            <ErrorNote>{err}</ErrorNote>
            <Field label="New Password" type="password" value={pw} onChange={setPw} autoComplete="new-password" />
            {pw && (
              <div className="-mt-2 mb-4" aria-live="polite">
                <div className="flex gap-1">{[1, 2, 3, 4].map(i => <span key={i} className={`h-1 flex-1 rounded-full ${i <= strength.score ? ['', 'bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'][strength.score] : 'bg-slate-200'}`} />)}</div>
                <p className="text-xs text-text-muted mt-1">{strength.label}</p>
              </div>
            )}
            <Field label="Confirm Password" type="password" value={pw2} onChange={setPw2} autoComplete="new-password" />
            <PrimaryBtn type="submit" loading={busy}>Change Password</PrimaryBtn>
          </form>
          <p className="text-center text-[14px] text-text-muted mt-6">Return to <Link to="/auth" className="font-semibold text-text-main hover:text-brand-primary">Login</Link></p>
        </>
      )}

      {phase === 'done' && (
        <div className="text-center">
          <SuccessMark />
          <h1 className="text-[24px] font-bold text-text-main">Success</h1>
          <p className="text-[14px] text-text-muted mt-1.5 mb-6">{msg}{restored && <> Email is back to <b className="text-text-main">{restored}</b>.</>}</p>
          {mode === 'recoverEmail' && (
            <PrimaryBtn className="mb-3" onClick={() => nav('/forgot-password')}>Reset my password</PrimaryBtn>
          )}
          <PrimaryBtn className={mode === 'recoverEmail' ? '!bg-white !text-text-main border border-border-subtle hover:!bg-bg-alt' : ''} onClick={() => nav(auth.currentUser ? '/app' : '/auth')}>
            {auth.currentUser ? 'Go to Dashboard' : 'Back to Sign In'}
          </PrimaryBtn>
        </div>
      )}

      {phase === 'error' && (
        <div className="text-center">
          <h1 className="text-[24px] font-bold text-text-main">Link problem</h1>
          <p className="text-[14px] text-rose-600 mt-1.5 mb-6">{err}</p>
          <PrimaryBtn onClick={() => nav('/forgot-password')}>Get a new link</PrimaryBtn>
          <p className="text-center text-[14px] text-text-muted mt-6">Return to <Link to="/auth" className="font-semibold text-text-main hover:text-brand-primary">Login</Link></p>
        </div>
      )}
    </AuthShell>
  );
}
