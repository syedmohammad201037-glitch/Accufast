import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { AuthShell, AuthTitle, ErrorNote, Field, InfoNote, PrimaryBtn, useCountdown, mmss } from '../../components/auth/AuthShell';
import { authErrorMessage, sendResetEmail } from '../../lib/auth-flows';

/** /forgot-password and /account-recovery (same flow, different wording). */
export default function ForgotPassword({ recovery = false }: { recovery?: boolean }) {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cd = useCountdown(60);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!email.trim()) { setErr('Enter your email.'); return; }
    setBusy(true); setErr(null);
    try {
      await sendResetEmail(email);
      setSent(true); cd.restart();
    } catch (ex: any) {
      // Never reveal whether an account exists.
      if (ex?.code === 'auth/user-not-found') { setSent(true); cd.restart(); }
      else setErr(authErrorMessage(ex));
    } finally { setBusy(false); }
  };

  return (
    <AuthShell image="barista">
      <AuthTitle
        title={recovery ? 'Restore your account' : 'Forgot password?'}
        sub={sent ? undefined : recovery ? 'Enter your email to get a recovery link.' : 'Enter your email to get a reset link.'}
      />
      {sent ? (
        <>
          <InfoNote>If an account exists for {email.trim()}, a link is on its way.</InfoNote>
          <PrimaryBtn type="button" disabled={cd.running} onClick={() => submit()} loading={busy}>
            {cd.running ? `Resend in ${mmss(cd.left)}` : 'Resend link'}
          </PrimaryBtn>
        </>
      ) : (
        <form onSubmit={submit} noValidate>
          <ErrorNote>{err}</ErrorNote>
          <Field label="Email Address" type="email" value={email} onChange={setEmail} autoComplete="email" icon={<Mail className="w-4 h-4" />} />
          <PrimaryBtn type="submit" loading={busy}>Submit</PrimaryBtn>
        </form>
      )}
      <p className="text-center text-[14px] text-text-muted mt-6">
        Return to <Link to="/auth" className="font-semibold text-text-main hover:text-brand-primary">Login</Link>
      </p>
    </AuthShell>
  );
}
