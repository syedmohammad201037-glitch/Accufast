import React, { useState } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { 
  AlertTriangle, 
  Trash2, 
  Lock, 
  RefreshCw, 
  X, 
  Building2, 
  UserX,
  FileText,
  DollarSign,
  Package,
  Layers,
  KeyRound
} from 'lucide-react';
import { deleteTenantStoreFromDatabase, deleteUserAccountFromDatabase } from '../lib/tenant-management';
import { auth } from '../lib/firebase';

interface DeleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'store' | 'account';
}

export default function DeleteStoreAndAccountModal({ isOpen, onClose, mode }: DeleteModalProps) {
  const { tenant, user, logout } = useAuthStore();
  const { addToast } = useUIStore();

  const [confirmInput, setConfirmInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressStep, setProgressStep] = useState('');
  const [progressPercent, setProgressPercent] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const isStoreMode = mode === 'store';
  const userRole = (user?.role || '').toLowerCase();
  const isOwnerOrAdmin = userRole === 'owner' || userRole === 'admin' || userRole === 'superadmin';

  const isPasswordUser = auth.currentUser?.providerData.some(p => p.providerId === 'password');

  const expectedStoreConfirmation = 'DELETE STORE PERMANENTLY';
  const expectedAccountConfirmation = 'DELETE MY ACCOUNT';

  const isConfirmationMatched = isStoreMode
    ? confirmInput.trim().toUpperCase() === expectedStoreConfirmation || (tenant?.name && confirmInput.trim().toLowerCase() === tenant.name.toLowerCase())
    : confirmInput.trim().toUpperCase() === expectedAccountConfirmation;

  const handleExecuteDelete = async () => {
    if (!isConfirmationMatched || isProcessing) return;

    if (isStoreMode && !isOwnerOrAdmin) {
      setErrorMsg("Unauthorized: Sirf Store Owner ya Administrator hi is store ko database se delete kr skta hai.");
      return;
    }

    setIsProcessing(true);
    setErrorMsg(null);
    setProgressPercent(5);
    setProgressStep("Initializing safe database and auth purge...");

    try {
      if (isStoreMode) {
        if (!tenant?.id) throw new Error("No active store found to delete.");
        
        await deleteTenantStoreFromDatabase(
          tenant.id,
          user,
          {
            password: passwordInput,
            deleteAuthUser: true
          },
          (step, pct) => {
            setProgressStep(step);
            setProgressPercent(pct);
          }
        );

        addToast("Store and Account database aur Firebase Auth se completely delete ho chuky hain.", "success");
        await logout();
        window.location.href = '/auth';
      } else {
        if (!user?.uid) throw new Error("No active user account found to delete.");

        await deleteUserAccountFromDatabase(
          user.uid,
          passwordInput,
          (step, pct) => {
            setProgressStep(step);
            setProgressPercent(pct);
          }
        );

        addToast("Aapka account database aur Firebase Auth se permanently delete ho chuka hai.", "success");
        await logout();
        window.location.href = '/auth';
      }
    } catch (err: any) {
      console.error("Deletion error:", err);
      setErrorMsg(err.message || "Failed to complete deletion process.");
      setIsProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[150] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-bg-card border border-rose-500/30 rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl space-y-6 relative overflow-hidden my-8">
        
        {/* Top Warning Banner */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-rose-500 via-red-600 to-rose-500 animate-pulse" />

        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pt-1">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 border border-rose-500/20 flex items-center justify-center shrink-0 shadow-inner">
              {isStoreMode ? <Building2 className="w-6 h-6" /> : <UserX className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-600 border border-rose-500/20">
                  Permanent Purge
                </span>
                {isStoreMode && (
                  <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold uppercase tracking-widest bg-bg-alt text-text-muted border border-border-subtle">
                    Role: {user?.role || 'Guest'}
                  </span>
                )}
              </div>
              <h2 className="text-lg sm:text-xl font-bold uppercase tracking-tight text-text-main font-display mt-1">
                {isStoreMode ? 'Delete Entire Business & Auth' : 'Delete Personal Account'}
              </h2>
            </div>
          </div>

          {!isProcessing && (
            <button
              onClick={onClose}
              className="p-2 text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Role Check Alert for Store Deletion */}
        {isStoreMode && !isOwnerOrAdmin && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-start gap-3 text-amber-600 text-xs">
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold uppercase tracking-wider">Access Restricted</p>
              <p className="mt-0.5 text-text-muted">
                Store sirf <span className="font-bold text-amber-500">Owner</span> ya <span className="font-bold text-amber-500">Admin</span> hi delete kr skta hai. Current account role: <span className="font-mono uppercase font-bold">{user?.role || 'Unknown'}</span>.
              </p>
            </div>
          </div>
        )}

        {/* Error message */}
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-3 text-rose-600 text-xs animate-in slide-in-from-top-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold uppercase tracking-wider">Error Occurred</p>
              <p className="mt-0.5">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* Data loss breakdown */}
        <div className="bg-bg-alt/70 p-5 rounded-2xl border border-border-subtle space-y-3">
          <p className="text-xs font-bold uppercase tracking-widest text-rose-600 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            What will be permanently erased from Firestore & Firebase Auth:
          </p>

          {isStoreMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-text-muted pt-1">
              <div className="flex items-center gap-2 p-2 rounded-xl bg-bg-card border border-border-subtle">
                <FileText className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>All Invoices, Sales & Bills</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-bg-card border border-border-subtle">
                <DollarSign className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>All Expenses & Bank Records</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-bg-card border border-border-subtle">
                <Layers className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Chart of Accounts & Ledgers</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-bg-card border border-border-subtle">
                <Package className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>Products Catalog & Stock</span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-bg-card border border-border-subtle sm:col-span-2">
                <UserX className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>User Profiles & Firebase Authentication Credentials</span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-text-muted space-y-1.5 leading-relaxed">
              <p>• Your personal profile, display name, and login credentials will be removed from Firestore and Firebase Authentication.</p>
              <p>• Your login will cease to exist and you will not be able to log back in.</p>
            </div>
          )}
        </div>

        {/* Progress Bar (during deletion) */}
        {isProcessing && (
          <div className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-2.5 animate-in fade-in">
            <div className="flex items-center justify-between text-xs font-bold font-mono">
              <span className="text-rose-600 flex items-center gap-2">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                {progressStep}
              </span>
              <span className="text-text-main">{progressPercent}%</span>
            </div>
            <div className="w-full h-2 bg-bg-alt rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-rose-500 to-red-600 transition-all duration-300 rounded-full"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Confirmation Input Section */}
        {!isProcessing && (
          <div className="space-y-4">
            <div className="space-y-2">
              <label className="block text-xs font-bold text-text-main uppercase tracking-wider">
                {isStoreMode ? (
                  <>
                    Type <span className="font-mono bg-rose-500/10 text-rose-600 px-1.5 py-0.5 rounded border border-rose-500/20 select-all">{expectedStoreConfirmation}</span> or your store name <span className="font-mono font-bold text-text-main select-all">"{tenant?.name || 'My Store'}"</span> to proceed:
                  </>
                ) : (
                  <>
                    Type <span className="font-mono bg-rose-500/10 text-rose-600 px-1.5 py-0.5 rounded border border-rose-500/20 select-all">{expectedAccountConfirmation}</span> to confirm:
                  </>
                )}
              </label>

              <input
                type="text"
                value={confirmInput}
                onChange={(e) => setConfirmInput(e.target.value)}
                placeholder={isStoreMode ? expectedStoreConfirmation : expectedAccountConfirmation}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
                disabled={isStoreMode && !isOwnerOrAdmin}
              />
            </div>

            {isPasswordUser && (
              <div className="space-y-1.5 pt-1">
                <label className="block text-[11px] font-bold text-text-muted uppercase tracking-wider flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-rose-500" />
                  Account Password (Required for Firebase Auth Account Deletion)
                </label>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter your account password to authorize deletion"
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-rose-500"
                  disabled={isStoreMode && !isOwnerOrAdmin}
                />
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-2">
          {!isProcessing && (
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-3 rounded-xl border border-border-subtle bg-bg-alt hover:bg-bg-card text-text-muted hover:text-text-main text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
            >
              Cancel
            </button>
          )}

          <button
            type="button"
            onClick={handleExecuteDelete}
            disabled={!isConfirmationMatched || isProcessing || (isStoreMode && !isOwnerOrAdmin)}
            className="px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-rose-500/20 disabled:text-rose-300 text-white text-xs font-bold uppercase tracking-wider shadow-md hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>Purging Data & Auth ({progressPercent}%)...</span>
              </>
            ) : (
              <>
                <Trash2 className="w-4 h-4" />
                <span>{isStoreMode ? 'Permanently Delete Business & Auth' : 'Permanently Delete Account'}</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
}

