import React, { useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { motion } from 'motion/react';
import { Clock, LogOut, RefreshCw, ShieldAlert, CheckCircle, Lock } from 'lucide-react';
import Logo from './Logo';

export default function PendingApproval() {
  const { user, init, logout } = useAuthStore();
  const [checking, setChecking] = useState(false);
  const [justChecked, setJustChecked] = useState(false);

  const handleCheckStatus = async () => {
    setChecking(true);
    try {
      await init();
      // Wait slightly to make it feel responsive
      await new Promise(resolve => setTimeout(resolve, 800));
      setJustChecked(true);
      setTimeout(() => setJustChecked(false), 3000);
    } catch (e) {
      console.error(e);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-main flex items-center justify-center p-4 font-sans select-none overflow-hidden relative">
      {/* Background ambient lighting */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-primary/10 rounded-full blur-3xl -z-10" />

      <div className="max-w-md w-full bg-bg-card border border-border-subtle p-8 shadow-2xl rounded-[32px] text-center relative overflow-hidden">
        {/* Decorative Top Accent */}
        <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-primary/60" />

        <div className="flex flex-col items-center">
          <Logo className="h-7 mb-5" />
          {/* Animated Hourglass / Clock Icon */}
          <motion.div
            animate={{ rotate: [0, 10, -10, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="w-16 h-16 bg-brand-primary/10 text-brand-primary rounded-2xl flex items-center justify-center mb-6"
          >
            <Clock className="w-8 h-8" />
          </motion.div>

          <h2 className="text-2xl font-bold text-text-main uppercase tracking-wider mb-2 font-sans">
            Access Pending
          </h2>
          <p className="text-text-muted text-[13px] leading-relaxed max-w-sm mb-6">
            Your registration is complete! However, new accounts must be approved by the Global Administrator before accessing the financial ledger.
          </p>

          {/* User Card */}
          <div className="w-full bg-bg-main/60 border border-border-subtle/50 rounded-2xl p-4 text-left mb-6 space-y-3">
            <div className="flex justify-between items-center text-[11px]">
              <span className="text-text-muted uppercase font-bold tracking-wider">Registered Email</span>
              <span className="text-text-main font-bold font-mono truncate max-w-[200px]">{user?.email}</span>
            </div>
            <div className="flex justify-between items-center text-[11px] border-t border-border-subtle/40 pt-3">
              <span className="text-text-muted uppercase font-bold tracking-wider">Username</span>
              <span className="text-text-main font-bold italic">{user?.name}</span>
            </div>
          </div>

          {/* Verification Timeline */}
          <div className="w-full space-y-4 mb-8 text-left">
            <h4 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] pl-1">
              Ledger Admission Steps
            </h4>

            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
                  <CheckCircle className="w-3.5 h-3.5" />
                </div>
                <div className="text-[12px]">
                  <p className="font-bold text-text-main leading-none">Profile Created</p>
                  <p className="text-[10px] text-text-muted mt-0.5">Database record initialized successfully.</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <motion.div 
                  animate={{ scale: [1, 1.1, 1], opacity: [0.7, 1, 0.7] }}
                  transition={{ duration: 2, repeat: Infinity }}
                  className="w-6 h-6 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0"
                >
                  <Clock className="w-3.5 h-3.5" />
                </motion.div>
                <div className="text-[12px]">
                  <p className="font-bold text-text-main leading-none flex items-center gap-1.5">
                    Admin Verification
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  </p>
                  <p className="text-[10px] text-text-muted mt-0.5">Pending approval from <span className="font-bold text-brand-primary">system administrator</span></p>
                </div>
              </div>

              <div className="flex items-center gap-3 opacity-50">
                <div className="w-6 h-6 rounded-full bg-neutral-500/10 text-neutral-500 flex items-center justify-center shrink-0">
                  <Lock className="w-3.5 h-3.5" />
                </div>
                <div className="text-[12px]">
                  <p className="font-bold text-text-main leading-none">Ledger Unlocked</p>
                  <p className="text-[10px] text-text-muted mt-0.5">Full multi-tenant ledger capabilities granted.</p>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="w-full flex flex-col gap-2.5">
            <button
              onClick={handleCheckStatus}
              disabled={checking}
              className="w-full bg-brand-primary text-white font-sans font-bold py-4 rounded-2xl hover:opacity-90 transition-all flex items-center justify-center gap-2 group active:scale-95 disabled:opacity-50 shadow-md cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
              <span className="text-[11px] uppercase tracking-[0.2em] italic">
                {checking ? 'Refreshing...' : (justChecked ? 'Status Checked' : 'Check Approval Status')}
              </span>
            </button>

            <button
              onClick={logout}
              className="w-full flex items-center justify-center gap-2.5 bg-bg-card border border-border-subtle hover:bg-hover-soft text-text-muted hover:text-text-main font-sans font-bold py-4 rounded-2xl transition-all active:scale-95"
            >
              <LogOut className="w-4 h-4" />
              <span className="text-[11px] uppercase tracking-[0.2em] italic">Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
