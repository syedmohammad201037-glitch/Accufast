import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { motion } from 'motion/react';
import { ShieldAlert, LogOut, ArrowLeft, LayoutDashboard, KeyRound } from 'lucide-react';

interface AccessDeniedProps {
  pageId?: string;
  isModuleDisabled?: boolean;
  message?: string;
}

export default function AccessDenied({ pageId, isModuleDisabled, message }: AccessDeniedProps) {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();

  const handleGoDashboard = () => {
    navigate('/app');
  };

  const isOwnerOrAdmin = user?.role === 'owner' || user?.role === 'admin' || user?.role === 'superadmin';

  return (
    <div className="min-h-[85vh] bg-bg-main flex items-center justify-center p-4 font-sans select-none overflow-hidden relative">
      {/* Background ambient lighting */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-80 bg-rose-500/5 rounded-full blur-3xl -z-10" />

      <div className="max-w-md w-full bg-bg-card border border-border-subtle p-8 shadow-2xl rounded-[32px] text-center relative overflow-hidden">
        {/* Decorative Top Accent */}
        <div className={`absolute top-0 left-0 w-full h-1.5 ${isModuleDisabled ? 'bg-amber-500/60' : 'bg-rose-500/60'}`} />

        <div className="flex flex-col items-center">
          {/* Animated Lock/Shield Icon */}
          <motion.div
            animate={{ scale: [1, 1.05, 1], rotate: [0, 5, -5, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            className={`w-16 h-16 ${isModuleDisabled ? 'bg-amber-500/10 text-amber-500' : 'bg-rose-500/10 text-rose-500'} rounded-2xl flex items-center justify-center mb-6`}
          >
            <ShieldAlert className="w-8 h-8" />
          </motion.div>

          <h2 className="text-xl font-bold text-text-main uppercase tracking-wider mb-2 font-display italic">
            {isModuleDisabled ? 'Module Deactivated' : 'Access Restricted'}
          </h2>
          <p className="text-text-muted text-[12px] leading-relaxed max-w-sm mb-6 italic">
            {message || (isModuleDisabled
              ? 'This module is disabled in your organization settings. Administrators can enable it anytime in ERP Modules Settings.'
              : 'This module requires administrative permissions. Contact your Business Owner to update your page permissions.')}
          </p>

          {/* Identity Info Panel */}
          <div className="w-full bg-bg-main/60 border border-border-subtle/50 rounded-2xl p-4 text-left mb-6 space-y-3">
            <div className="flex justify-between items-center text-[10px]">
              <span className="text-text-muted uppercase font-bold tracking-wider">Your Active Role</span>
              <span className="text-brand-primary font-bold uppercase tracking-wider bg-brand-primary/10 px-2 py-0.5 rounded border border-brand-primary/20 font-mono">
                {user?.role || 'CASHIER'}
              </span>
            </div>
            {pageId && (
              <div className="flex justify-between items-center text-[10px] border-t border-border-subtle/40 pt-3">
                <span className="text-text-muted uppercase font-bold tracking-wider">Requested Module</span>
                <span className={`${isModuleDisabled ? 'text-amber-500' : 'text-rose-500'} font-bold font-mono uppercase tracking-tight`}>
                  {pageId}
                </span>
              </div>
            )}
            <div className="flex justify-between items-center text-[10px] border-t border-border-subtle/40 pt-3">
              <span className="text-text-muted uppercase font-bold tracking-wider">Security Rule</span>
              <span className="text-text-main font-mono flex items-center gap-1">
                <KeyRound className="w-3 h-3 text-text-muted" /> {isModuleDisabled ? 'ERP_MODULE_DISABLED' : 'ROLE_ACCESS_CONTROL'}
              </span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="w-full flex flex-col gap-2.5">
            {isModuleDisabled && isOwnerOrAdmin && (
              <button
                onClick={() => navigate('/app/settings/modules')}
                className="w-full bg-brand-primary text-white font-sans font-bold py-3.5 rounded-2xl hover:opacity-90 transition-all flex items-center justify-center gap-2 group active:scale-95 cursor-pointer shadow-md text-xs"
              >
                Enable in ERP Settings
              </button>
            )}

            <button
              onClick={handleGoDashboard}
              className="w-full bg-bg-card border border-border-subtle text-text-main font-sans font-bold py-3.5 rounded-2xl hover:bg-hover-soft transition-all flex items-center justify-center gap-2 group active:scale-95 cursor-pointer text-xs"
            >
              <LayoutDashboard className="w-4 h-4 transition-transform group-hover:scale-110" />
              <span>Back to Dashboard</span>
            </button>

            <button
              onClick={() => navigate(-1)}
              className="w-full flex items-center justify-center gap-2.5 bg-bg-card border border-border-subtle hover:bg-hover-soft text-text-muted hover:text-text-main font-sans font-bold py-3.5 rounded-2xl transition-all active:scale-95 cursor-pointer text-xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Go Back</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
