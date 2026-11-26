import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Loader2, CheckCircle2 } from 'lucide-react';
import Logo from '../Logo';
import { cn } from '../../lib/utils';

/* ─────────────────────────────────────────────────────────────────
   DreamsPOS-style auth layout: form on the left, photo on the right.
   Images live in /public/illustrations (cropped from the design).
   ───────────────────────────────────────────────────────────────── */

export type AuthImage = 'login' | 'register' | 'shop' | 'barista' | 'orange';
const IMAGES: Record<AuthImage, string> = {
  login: '/illustrations/auth-login.jpg',
  register: '/illustrations/auth-register.jpg',
  shop: '/illustrations/auth-shop.jpg',
  barista: '/illustrations/auth-barista.jpg',
  orange: '/illustrations/auth-orange.jpg',
};

export function AuthShell({ children, image = 'shop', footer = true }: { children: React.ReactNode; image?: AuthImage; footer?: boolean }) {
  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-white lg:grid lg:grid-cols-2 font-sans">
      <div className="relative flex flex-col min-h-screen lg:min-h-0 lg:h-screen bg-linear-to-b from-white via-white to-[#fafafa]">
        <div className="auth-logo flex justify-center pt-8 pb-2 shrink-0"><Logo className="h-9" /></div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          <div className="auth-body min-h-full flex items-center justify-center px-6 py-6">
            <div className="w-full max-w-[400px]">{children}</div>
          </div>
        </div>
        {footer && <p className="shrink-0 text-center text-[13px] text-text-muted py-3">Copyright © {new Date().getFullYear()} Accufast</p>}
      </div>
      <div className={cn('hidden lg:block lg:h-screen p-2.5', image === 'orange' && 'bg-[#FFD9B8]')}>
        {image === 'orange' ? (
          <div className="h-full w-full rounded-lg grid place-items-center bg-[#FFD9B8]">
            <img src={IMAGES.orange} alt="" className="max-h-full w-full object-contain mix-blend-multiply" />
          </div>
        ) : (
          <img src={IMAGES[image]} alt="" className="h-full w-full object-cover rounded-lg" />
        )}
      </div>
    </div>
  );
}

/** Centered card on a soft orange wave (lock screen / small utility pages). */
export function AuthCard({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className="relative min-h-screen bg-[#F7F7F7] overflow-hidden font-sans flex flex-col items-center px-4 py-10">
      <div aria-hidden className="absolute left-0 right-0 bottom-0 h-[58%] bg-[#FFF3E8]" />
      <div aria-hidden className="absolute -left-10 top-[40%] w-64 h-10 bg-[#FE9F43] -skew-y-6" />
      <div aria-hidden className="absolute right-0 top-[34%] w-72 h-12 bg-[#FFD9B8] -skew-y-6" />
      <div className="relative z-10 mb-8"><Logo className="h-9" /></div>
      <div className={cn('relative z-10 w-full max-w-[420px] rounded-lg bg-white border border-border-subtle shadow-md p-8', className)}>{children}</div>
    </div>
  );
}

export function AuthTitle({ title, sub }: { title: string; sub?: React.ReactNode }) {
  return (
    <div className="auth-title mb-6">
      <h1 className="text-[24px] font-bold text-text-main leading-tight">{title}</h1>
      {sub && <p className="text-[14px] text-text-muted mt-1.5">{sub}</p>}
    </div>
  );
}

interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  value: string;
  onChange: (v: string) => void;
  icon?: React.ReactNode;
  error?: string | null;
}

/** Labelled input. Password inputs get an eye toggle automatically. */
export function Field({ label, value, onChange, icon, error, required = true, type = 'text', className, ...rest }: FieldProps) {
  const [show, setShow] = useState(false);
  const isPw = type === 'password';
  const id = React.useId();
  return (
    <div className="auth-field mb-4">
      <label htmlFor={id} className="block text-[14px] font-medium text-text-main mb-1.5">
        {label}{required && <span className="text-rose-600"> *</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          {...rest}
          type={isPw && show ? 'text' : type}
          value={value}
          onChange={e => onChange(e.target.value)}
          className={cn('auth-input w-full h-10 rounded-lg border bg-white px-3 pr-10 text-[14px] outline-none transition-colors',
            error ? 'border-rose-500' : 'border-border-subtle focus:border-brand-primary', className)}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted">
          {isPw ? (
            <button type="button" tabIndex={-1} onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} className="grid place-items-center cursor-pointer">
              {show ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>
          ) : icon}
        </span>
      </div>
      {error && <p className="text-xs text-rose-600 mt-1">{error}</p>}
    </div>
  );
}

export function PrimaryBtn({ loading, children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cn('auth-btn w-full h-10 rounded-lg bg-brand-primary text-white text-[14px] font-semibold flex items-center justify-center gap-2 hover:bg-brand-bright transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed', className)}
    >
      {loading && <Loader2 className="w-4 h-4 animate-spin" />}
      {children}
    </button>
  );
}

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-[13px] px-3 py-2.5">{children}</div>;
}

export function InfoNote({ children }: { children?: React.ReactNode }) {
  if (!children) return null;
  return <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-[13px] px-3 py-2.5">{children}</div>;
}

export function OrDivider() {
  return (
    <div className="auth-or relative flex items-center justify-center my-5">
      <div className="absolute inset-x-0 top-1/2 border-t border-border-subtle" />
      <span className="relative bg-white px-3 text-[13px] text-text-muted">OR</span>
    </div>
  );
}

/* Social buttons: Facebook (blue), Google (white), Apple (navy) */
export function SocialRow({ onGoogle, onFacebook, onApple, disabled }: { onGoogle: () => void; onFacebook?: () => void; onApple?: () => void; disabled?: boolean }) {
  const base = 'h-10 rounded-lg grid place-items-center cursor-pointer transition-opacity hover:opacity-90 disabled:opacity-60';
  return (
    <div className="grid grid-cols-3 gap-3">
      <button type="button" aria-label="Continue with Facebook" disabled={disabled} onClick={onFacebook} className={cn(base, 'bg-[#165EF0]')}>
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.77-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12z" /></svg>
      </button>
      <button type="button" aria-label="Continue with Google" disabled={disabled} onClick={onGoogle} className={cn(base, 'bg-white border border-border-subtle')}>
        <svg viewBox="0 0 24 24" className="w-5 h-5">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.09a6.6 6.6 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
        </svg>
      </button>
      <button type="button" aria-label="Continue with Apple" disabled={disabled} onClick={onApple} className={cn(base, 'bg-[#092C4C]')}>
        <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white"><path d="M16.37 1.43c0 1.14-.46 2.22-1.2 3-.8.85-2.1 1.5-3.15 1.42-.13-1.1.42-2.25 1.15-3 .8-.84 2.17-1.46 3.2-1.42zM20.5 17.1c-.55 1.27-.82 1.83-1.53 2.95-1 1.56-2.4 3.5-4.14 3.5-1.55.02-1.95-1-4.05-.99-2.1.01-2.54 1.01-4.09.99-1.74-.02-3.07-1.77-4.07-3.33C-.2 15.9-.5 10.7 1.3 8.2c1.28-1.77 3.3-2.8 5.2-2.8 1.93 0 3.14 1.06 4.74 1.06 1.55 0 2.5-1.07 4.73-1.07 1.69 0 3.48.92 4.76 2.5-4.18 2.29-3.5 8.25.77 9.2z" /></svg>
      </button>
    </div>
  );
}

/** Row of single-digit boxes (OTP / authenticator code). */
export function OtpInput({ length = 6, value, onChange, onComplete, autoFocus = true }: { length?: number; value: string; onChange: (v: string) => void; onComplete?: (v: string) => void; autoFocus?: boolean }) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  useEffect(() => { if (autoFocus) refs.current[0]?.focus(); }, [autoFocus]);
  const set = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };
  return (
    <div className="flex gap-2.5 justify-between" role="group" aria-label="Verification code">
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={el => { refs.current[i] = el; }}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={value[i] || ''}
          aria-label={`Digit ${i + 1}`}
          onChange={e => {
            const d = e.target.value.replace(/\D/g, '').slice(-1);
            const arr = value.split('');
            arr[i] = d;
            set(arr.join('').slice(0, length));
            if (d && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onKeyDown={e => {
            if (e.key === 'Backspace' && !value[i] && i > 0) { refs.current[i - 1]?.focus(); }
            if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus();
            if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onPaste={e => { e.preventDefault(); set(e.clipboardData.getData('text')); refs.current[Math.min(length - 1, e.clipboardData.getData('text').replace(/\D/g, '').length)]?.focus(); }}
          className="w-full min-w-0 aspect-square max-w-[56px] rounded-lg border border-border-subtle text-center text-[20px] font-semibold outline-none focus:border-brand-primary focus:ring-2 focus:ring-brand-primary/20 bg-white"
        />
      ))}
    </div>
  );
}

/** Seconds countdown for "Resend" buttons. */
export function useCountdown(start = 60) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft(l => l - 1), 1000);
    return () => clearTimeout(t);
  }, [left]);
  return { left, running: left > 0, restart: () => setLeft(start) };
}

export const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export function SuccessMark() {
  return <div className="mx-auto mb-4 grid place-items-center w-12 h-12 rounded-full bg-[#3EB780] text-white"><CheckCircle2 className="w-7 h-7" /></div>;
}
