import React, { useState } from 'react';
import type { MultiFactorResolver, UserCredential } from 'firebase/auth';
import { AuthShell, AuthTitle, ErrorNote, OtpInput, PrimaryBtn } from '../../components/auth/AuthShell';
import { authErrorMessage, resolveTotp } from '../../lib/auth-flows';

/** Shown after a correct password when the account has 2-step verification turned on. */
export default function TwoStep({ resolver, onSuccess, onCancel }: { resolver: MultiFactorResolver; onSuccess: (cred: UserCredential) => void | Promise<void>; onCancel: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async (c = code) => {
    if (c.length < 6) { setErr('Enter the 6-digit code.'); return; }
    setBusy(true); setErr(null);
    try { await onSuccess(await resolveTotp(resolver, c)); }
    catch (e: any) { setErr(authErrorMessage(e)); setCode(''); }
    finally { setBusy(false); }
  };

  return (
    <AuthShell image="shop">
      <AuthTitle title="2 Step Verification" sub="Enter the 6-digit code from your authenticator app." />
      <ErrorNote>{err}</ErrorNote>
      <div className="mb-5"><OtpInput value={code} onChange={setCode} onComplete={submit} /></div>
      <PrimaryBtn type="button" loading={busy} onClick={() => submit()}>Submit</PrimaryBtn>
      <p className="text-center text-[14px] text-text-muted mt-6">
        <button type="button" onClick={onCancel} className="font-semibold text-text-main hover:text-brand-primary cursor-pointer">Back to login</button>
      </p>
    </AuthShell>
  );
}
