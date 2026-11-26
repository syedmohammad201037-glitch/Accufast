import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { AuthShell, AuthTitle, ErrorNote, InfoNote, PrimaryBtn, useCountdown, mmss } from '../../components/auth/AuthShell';
import { authErrorMessage, maskEmail, sendVerification } from '../../lib/auth-flows';

/** /verify-email: waits for the user to click the link, then continues automatically. */
export default function VerifyEmail() {
  const nav = useNavigate();
  const { firebaseUser, logout } = useAuthStore();
  const [info, setInfo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cd = useCountdown(60);

  const check = async (manual = false) => {
    const u = auth.currentUser;
    if (!u) return;
    await u.reload();
    if (u.emailVerified) { nav('/app', { replace: true }); return; }
    if (manual) setErr('Not verified yet. Open the link in your email.');
  };

  // Auto-check every 5s so the page moves on once the link is clicked.
  useEffect(() => {
    const t = setInterval(() => { check().catch(() => {}); }, 5000);
    return () => clearInterval(t);
  }, []);

  if (!firebaseUser) return <Navigate to="/auth" replace />;
  if (firebaseUser.emailVerified) return <Navigate to="/app" replace />;

  const resend = async () => {
    setBusy(true); setErr(null); setInfo(null);
    try { await sendVerification(); setInfo('Link sent.'); cd.restart(); }
    catch (e: any) { setErr(authErrorMessage(e)); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell image="shop">
      <div className="mb-4 grid place-items-center w-12 h-12 rounded-full bg-brand-primary/10 text-brand-primary"><MailCheck className="w-6 h-6" /></div>
      <AuthTitle title="Verify your email" sub={<>We sent a link to <b className="text-text-main">{maskEmail(firebaseUser.email)}</b></>} />
      <ErrorNote>{err}</ErrorNote>
      <InfoNote>{info}</InfoNote>
      <PrimaryBtn type="button" onClick={() => check(true)}>I have verified</PrimaryBtn>
      <button
        type="button"
        onClick={resend}
        disabled={cd.running || busy}
        className="w-full h-10 mt-3 rounded-lg border border-border-subtle text-[14px] font-medium text-text-main hover:bg-bg-alt disabled:opacity-60 cursor-pointer"
      >
        {cd.running ? `Resend in ${mmss(cd.left)}` : 'Resend link'}
      </button>
      <p className="text-center text-[14px] text-text-muted mt-6">
        Wrong account? <button type="button" onClick={() => logout().then(() => nav('/auth'))} className="font-semibold text-text-main hover:text-brand-primary cursor-pointer">Sign out</button>
      </p>
      <p className="text-center mt-2"><button type="button" onClick={() => nav('/app')} className="text-[13px] text-text-muted hover:text-text-main cursor-pointer">Skip for now</button></p>
    </AuthShell>
  );
}
