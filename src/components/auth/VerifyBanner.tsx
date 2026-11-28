import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailWarning, X } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { isPasswordUser } from '../../lib/auth-flows';
import { MAIN_ADMIN_EMAIL } from '../../lib/admin-config';

const KEY = 'accufast.verifyBannerHidden';

/** Thin banner for password accounts whose email is not verified yet. */
export default function VerifyBanner() {
  const { firebaseUser } = useAuthStore();
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } });
  if (!firebaseUser || firebaseUser.emailVerified || !isPasswordUser(firebaseUser) || hidden) return null;
  const isMainAdminEmail = (firebaseUser.email || '').trim().toLowerCase() === MAIN_ADMIN_EMAIL;
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#FFF3E8] border-b border-[#FFD9B8] text-[14px] text-text-main">
      <span className="flex items-center gap-2 min-w-0"><MailWarning className="w-4 h-4 text-brand-primary shrink-0" />
        <span className="truncate">
          {isMainAdminEmail
            ? 'Verify your email or sign in with Google to open Whole-App Admin.'
            : 'Verify your email.'}
        </span>
        <Link to="/verify-email" className="font-semibold text-[#E04F16] hover:underline shrink-0">Verify now</Link></span>
      <button type="button" aria-label="Dismiss" onClick={() => { try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ } setHidden(true); }} className="p-1 rounded hover:bg-black/5 cursor-pointer"><X className="w-4 h-4" /></button>
    </div>
  );
}
