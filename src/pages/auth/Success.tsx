import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AuthShell, PrimaryBtn, SuccessMark } from '../../components/auth/AuthShell';

/** /success?title=...&text=...&to=/auth&label=Back to Sign In */
export default function Success() {
  const nav = useNavigate();
  const [p] = useSearchParams();
  return (
    <AuthShell image="shop">
      <div className="text-center">
        <SuccessMark />
        <h1 className="text-[24px] font-bold text-text-main">{p.get('title') || 'Success'}</h1>
        <p className="text-[14px] text-text-muted mt-1.5 mb-6">{p.get('text') || 'All done.'}</p>
        <PrimaryBtn onClick={() => nav(p.get('to') || '/auth')}>{p.get('label') || 'Continue'}</PrimaryBtn>
      </div>
    </AuthShell>
  );
}
