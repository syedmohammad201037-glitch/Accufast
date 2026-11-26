import React, { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { TotpSecret } from 'firebase/auth';
import { KeyRound, Lock, Mail, ShieldCheck, Timer, Smartphone } from 'lucide-react';
import { auth } from '../../lib/firebase';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { useLockStore, getAutoLockMinutes, setAutoLockMinutes } from '../../store/useLockStore';
import { Field, OtpInput, PrimaryBtn, ErrorNote } from '../../components/auth/AuthShell';
import {
  authErrorMessage, changeEmail, changePassword, enrolledFactors, finishTotpEnrollment, isPasswordUser,
  passwordStrength, reauth, removeSecondFactor, sendVerification, startTotpEnrollment,
} from '../../lib/auth-flows';

function Card({ icon: Icon, title, children, aside }: { icon: React.ComponentType<{ className?: string }>; title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="bg-bg-card border border-border-subtle rounded-lg">
      <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border-subtle">
        <div className="flex items-center gap-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-brand-primary/10 text-brand-primary"><Icon className="w-4 h-4" /></span>
          <h2 className="font-bold text-[16px] text-text-main">{title}</h2>
        </div>
        {aside}
      </header>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

const Badge = ({ ok, children }: { ok: boolean; children: React.ReactNode }) => (
  <span className={`text-[12px] font-semibold px-2 py-0.5 rounded ${ok ? 'bg-[#3EB780] text-white' : 'bg-[#FFC107] text-[#212B36]'}`}>{children}</span>
);

export default function AccountSecurity() {
  const { firebaseUser } = useAuthStore();
  const { addToast } = useUIStore();
  const lock = useLockStore(s => s.lock);
  const user = firebaseUser || auth.currentUser;
  const passwordUser = isPasswordUser(user);

  // password
  const [cur, setCur] = useState(''); const [pw, setPw] = useState(''); const [pw2, setPw2] = useState('');
  const [pwErr, setPwErr] = useState<string | null>(null); const [pwBusy, setPwBusy] = useState(false);
  // email
  const [newEmail, setNewEmail] = useState(''); const [emCur, setEmCur] = useState('');
  const [emErr, setEmErr] = useState<string | null>(null); const [emBusy, setEmBusy] = useState(false);
  // verify
  const [vBusy, setVBusy] = useState(false);
  // 2-step
  const [factors, setFactors] = useState(() => enrolledFactors(user));
  const [enroll, setEnroll] = useState<{ secret: TotpSecret; uri: string } | null>(null);
  const [mfaPw, setMfaPw] = useState(''); const [code, setCode] = useState('');
  const [mfaErr, setMfaErr] = useState<string | null>(null); const [mfaBusy, setMfaBusy] = useState(false);
  // auto-lock
  const [mins, setMins] = useState(getAutoLockMinutes());

  if (!user) return null;
  const strength = passwordStrength(pw);

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 6) { setPwErr('Use at least 6 characters.'); return; }
    if (pw !== pw2) { setPwErr('Passwords do not match.'); return; }
    setPwBusy(true); setPwErr(null);
    try { await changePassword(cur, pw); setCur(''); setPw(''); setPw2(''); addToast('Password changed.', 'success'); }
    catch (ex: any) { setPwErr(authErrorMessage(ex)); } finally { setPwBusy(false); }
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(newEmail)) { setEmErr('Enter a valid email.'); return; }
    setEmBusy(true); setEmErr(null);
    try { await changeEmail(emCur, newEmail); setNewEmail(''); setEmCur(''); addToast('Check the new inbox to confirm.', 'success'); }
    catch (ex: any) { setEmErr(authErrorMessage(ex)); } finally { setEmBusy(false); }
  };

  const resendVerify = async () => {
    setVBusy(true);
    try { await sendVerification(user); addToast('Verification link sent.', 'success'); }
    catch (ex: any) { addToast(authErrorMessage(ex), 'error'); } finally { setVBusy(false); }
  };

  const beginEnroll = async () => {
    setMfaBusy(true); setMfaErr(null);
    try { await reauth(mfaPw); setEnroll(await startTotpEnrollment()); }
    catch (ex: any) { setMfaErr(authErrorMessage(ex)); } finally { setMfaBusy(false); }
  };
  const confirmEnroll = async () => {
    if (!enroll || code.length < 6) { setMfaErr('Enter the 6-digit code.'); return; }
    setMfaBusy(true); setMfaErr(null);
    try { await finishTotpEnrollment(enroll.secret, code); setEnroll(null); setCode(''); setMfaPw(''); setFactors(enrolledFactors(user)); addToast('2-step verification is on.', 'success'); }
    catch (ex: any) { setMfaErr(authErrorMessage(ex)); setCode(''); } finally { setMfaBusy(false); }
  };
  const removeFactor = async (uid: string) => {
    setMfaBusy(true); setMfaErr(null);
    try { await reauth(mfaPw); await removeSecondFactor(uid); setFactors(enrolledFactors(user)); addToast('2-step verification is off.', 'success'); }
    catch (ex: any) { setMfaErr(authErrorMessage(ex)); } finally { setMfaBusy(false); }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-10">
      <h1 className="text-[22px] font-bold text-text-main">Account security</h1>

      <Card icon={Mail} title="Email" aside={<Badge ok={user.emailVerified}>{user.emailVerified ? 'Verified' : 'Not verified'}</Badge>}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] text-text-main break-all">{user.email}</p>
          {!user.emailVerified && <button type="button" onClick={resendVerify} disabled={vBusy} className="h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-bright text-white text-[14px] font-semibold cursor-pointer disabled:opacity-60">Send link</button>}
        </div>
        {passwordUser && (
          <form onSubmit={submitEmail} noValidate className="mt-5 pt-5 border-t border-border-subtle grid sm:grid-cols-2 gap-x-4">
            <div className="sm:col-span-2"><ErrorNote>{emErr}</ErrorNote></div>
            <Field label="New email" type="email" value={newEmail} onChange={setNewEmail} autoComplete="email" />
            <Field label="Current password" type="password" value={emCur} onChange={setEmCur} autoComplete="current-password" />
            <div className="sm:col-span-2 sm:max-w-[200px]"><PrimaryBtn type="submit" loading={emBusy}>Change email</PrimaryBtn></div>
          </form>
        )}
      </Card>

      {passwordUser && (
        <Card icon={KeyRound} title="Change password">
          <form onSubmit={submitPassword} noValidate className="max-w-md">
            <ErrorNote>{pwErr}</ErrorNote>
            <Field label="Current password" type="password" value={cur} onChange={setCur} autoComplete="current-password" />
            <Field label="New password" type="password" value={pw} onChange={setPw} autoComplete="new-password" />
            {pw && (
              <div className="-mt-2 mb-4" aria-live="polite">
                <div className="flex gap-1">{[1, 2, 3, 4].map(i => <span key={i} className={`h-1 flex-1 rounded-full ${i <= strength.score ? ['', 'bg-rose-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'][strength.score] : 'bg-slate-200'}`} />)}</div>
                <p className="text-xs text-text-muted mt-1">{strength.label}</p>
              </div>
            )}
            <Field label="Confirm password" type="password" value={pw2} onChange={setPw2} autoComplete="new-password" />
            <div className="sm:max-w-[200px]"><PrimaryBtn type="submit" loading={pwBusy}>Update password</PrimaryBtn></div>
          </form>
        </Card>
      )}

      <Card icon={Smartphone} title="2-step verification" aside={<Badge ok={factors.length > 0}>{factors.length > 0 ? 'On' : 'Off'}</Badge>}>
        <ErrorNote>{mfaErr}</ErrorNote>
        {enroll ? (
          <div className="grid sm:grid-cols-[auto_1fr] gap-5 items-start">
            <div className="p-3 bg-white border border-border-subtle rounded-lg w-fit"><QRCodeSVG value={enroll.uri} size={152} /></div>
            <div className="min-w-0">
              <p className="text-[14px] text-text-main">Scan with Google Authenticator, Authy or similar.</p>
              <p className="text-xs text-text-muted mt-2">Or enter this key:</p>
              <code className="block mt-1 text-[13px] bg-bg-alt rounded px-2 py-1.5 break-all select-all">{enroll.secret.secretKey}</code>
              <p className="text-[14px] font-medium text-text-main mt-4 mb-2">Enter the 6-digit code</p>
              <div className="max-w-[340px]"><OtpInput value={code} onChange={setCode} onComplete={() => {}} /></div>
              <div className="flex gap-2 mt-4">
                <button type="button" onClick={confirmEnroll} disabled={mfaBusy} className="h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-bright text-white text-[14px] font-semibold cursor-pointer disabled:opacity-60">Verify & turn on</button>
                <button type="button" onClick={() => { setEnroll(null); setCode(''); }} className="h-9 px-4 rounded-lg border border-border-subtle text-[14px] font-medium cursor-pointer hover:bg-bg-alt">Cancel</button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {factors.map(f => (
              <div key={f.uid} className="flex items-center justify-between gap-3 py-2">
                <div className="flex items-center gap-2 text-[14px] text-text-main"><ShieldCheck className="w-4 h-4 text-[#3EB780]" />{f.displayName || 'Authenticator app'}</div>
                <button type="button" onClick={() => removeFactor(f.uid)} disabled={mfaBusy} className="text-[14px] font-semibold text-rose-600 hover:underline cursor-pointer disabled:opacity-60">Remove</button>
              </div>
            ))}
            {passwordUser && (
              <div className="max-w-sm mt-2"><Field label="Current password" type="password" value={mfaPw} onChange={setMfaPw} autoComplete="current-password" required={false} /></div>
            )}
            {factors.length === 0 && (
              <button type="button" onClick={beginEnroll} disabled={mfaBusy} className="h-9 px-4 rounded-lg bg-brand-primary hover:bg-brand-bright text-white text-[14px] font-semibold cursor-pointer disabled:opacity-60">Turn on</button>
            )}
          </>
        )}
      </Card>

      <Card icon={Timer} title="Screen lock">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block">
            <span className="block text-[14px] font-medium text-text-main mb-1.5">Lock after</span>
            <select
              value={mins}
              onChange={e => { const m = Number(e.target.value); setMins(m); setAutoLockMinutes(m); addToast(m ? `Auto-lock after ${m} min.` : 'Auto-lock is off.', 'success'); }}
              className="h-10 rounded-lg border border-border-subtle bg-white px-3 text-[14px] min-w-[160px]"
            >
              <option value={0}>Never</option>
              {[1, 5, 10, 15, 30, 60].map(m => <option key={m} value={m}>{m} min</option>)}
            </select>
          </label>
          <button type="button" onClick={lock} className="h-10 px-4 rounded-lg bg-brand-navy text-white text-[14px] font-semibold inline-flex items-center gap-2 cursor-pointer"><Lock className="w-4 h-4" />Lock now</button>
        </div>
      </Card>
    </div>
  );
}
