import React, { useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  ShieldAlert, 
  History, 
  FileCheck2, 
  Database, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  Lock, 
  Search, 
  Trash2, 
  RotateCcw,
  Building2,
  UserX
} from 'lucide-react';
import { 
  verifyLedgerIntegrity, 
  validateInventoryConsistency, 
  rebuildAccountBalances,
  resetTenantData
} from '../../lib/accounting-engine';
import { cn, formatCurrency } from '../../lib/utils';
import { useAccountingStore } from '../../store/useAccountingStore';
import DeleteStoreAndAccountModal from '../../components/DeleteStoreAndAccountModal';

export default function SecuritySettings() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const [isVerifying, setIsVerifying] = useState(false);
  const [isHealing, setIsHealing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [showConfirmReset, setShowConfirmReset] = useState(false);
  const [confirmInput, setConfirmInput] = useState('');
  const [integrityResult, setIntegrityResult] = useState<any>(null);
  const [inventoryResult, setInventoryResult] = useState<any>(null);

  // Danger Zone Deletion Modals
  const [deleteModalMode, setDeleteModalMode] = useState<'store' | 'account' | null>(null);

  const userRole = (user?.role || '').toLowerCase();
  const isOwnerOrAdmin = userRole === 'owner' || userRole === 'admin' || userRole === 'superadmin';

  const runIntegrityCheck = async () => {
    if (!tenant?.id) return;
    setIsVerifying(true);
    try {
      const res = await verifyLedgerIntegrity(tenant.id);
      setIntegrityResult(res);
      addToast("Ledger integrity verification completed.", "success");
    } catch (e: any) {
      addToast(e.message, "error");
    } finally {
      setIsVerifying(false);
    }
  };

  const runAutoHeal = async () => {
    if (!tenant?.id) return;
    setIsHealing(true);
    try {
      const res = await rebuildAccountBalances(tenant.id);
      addToast(`Ledger Auto-Heal Succeeded! Recalculated balances for ${res.accountCount} accounts over ${res.entryCount} posted journal entries.`, "success");
      // Re-run deep scan to verify
      const verification = await verifyLedgerIntegrity(tenant.id);
      setIntegrityResult(verification);
    } catch (e: any) {
      addToast("Error repairing ledger: " + e.message, "error");
    } finally {
      setIsHealing(false);
    }
  };

  const runInventoryCheck = async () => {
    if (!tenant?.id) return;
    try {
      const res = await validateInventoryConsistency(tenant.id);
      setInventoryResult(res);
      addToast("Inventory consistency check completed.", "success");
    } catch (e: any) {
      addToast(e.message, "error");
    }
  };

  const handleResetWorkspace = async () => {
    if (!tenant?.id) return;
    setIsResetting(true);
    try {
      await resetTenantData(tenant.id);
      addToast("Aapka workspace ledger reset ho chuka hai. All transactions deleted and balances reset to 0! (Aapka products stock catalog completely safe aur intact hai)", "success");
      setShowConfirmReset(false);
      setConfirmInput('');
      window.location.reload();
    } catch (error: any) {
      addToast("Error resetting workspace: " + error.message, "error");
    } finally {
      setIsResetting(false);
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        
        {/* Integrity Verification Card */}
        <section className="bg-bg-card p-8 rounded-[32px] border border-border-subtle shadow-sm space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-brand-primary rounded-2xl flex items-center justify-center text-bg-main">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold uppercase tracking-tighter text-text-main italic">Financial <span className="text-text-muted/65 font-normal not-italic">Health Engine</span></h2>
              <p className="text-[10px] text-text-muted font-bold uppercase tracking-[0.2em] italic">Real-time Integrity Scanning</p>
            </div>
          </div>

          <div className="bg-bg-alt p-6 rounded-2xl border border-border-subtle space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
               <p className="text-[11px] font-bold text-text-main uppercase tracking-widest">Double-Entry Verification</p>
               <div className="flex gap-2">
                 <button 
                   onClick={runIntegrityCheck}
                   disabled={isVerifying || isHealing}
                   className="flex items-center gap-2 bg-bg-card px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest italic border border-border-subtle text-text-main hover:bg-bg-alt transition-all disabled:opacity-50 cursor-pointer"
                 >
                   <RefreshCw className={cn("w-3 h-3", isVerifying && "animate-spin")} />
                   Run Deep Scan
                 </button>
                 <button 
                   onClick={runAutoHeal}
                   disabled={isHealing || isVerifying}
                   className="flex items-center gap-2 bg-amber-500/10 text-amber-500 border border-amber-500/20 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest italic hover:bg-amber-500/20 transition-all disabled:opacity-50 cursor-pointer"
                 >
                   <RefreshCw className={cn("w-3 h-3", isHealing && "animate-spin")} />
                   Auto-Heal
                 </button>
               </div>
            </div>

            {integrityResult && (
              <div className={cn(
                "p-4 rounded-xl border flex flex-col gap-3 animate-in slide-in-from-top-2",
                integrityResult.ok ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-500" : "bg-red-500/10 border-red-500/25 text-red-500"
              )}>
                 <div className="flex items-center gap-3">
                   {integrityResult.ok ? <CheckCircle2 className="w-5 h-5 text-emerald-500" /> : <AlertTriangle className="w-5 h-5 text-red-500" />}
                   <p className={cn("text-sm font-bold uppercase italic tracking-tight", integrityResult.ok ? "text-emerald-500" : "text-red-500")}>
                     {integrityResult.ok ? "Ledger Verified: OK" : "Security Breach: Integrity Vulnerability Detected"}
                   </p>
                 </div>
                 {!integrityResult.ok && integrityResult.errors.map((err: string, i: number) => (
                   <p key={i} className="text-[10px] font-mono text-red-400 font-bold ml-8">{err}</p>
                 ))}
                 <div className="mt-2 pt-2 border-t border-border-subtle flex justify-between text-[10px] font-bold uppercase tracking-widest text-text-muted opacity-80">
                   <span>Scanned: {integrityResult.summary.entryCount} Entries</span>
                   <span>Accounts: {integrityResult.summary.accountCount}</span>
                 </div>
              </div>
            )}
          </div>

          <div className="bg-bg-alt p-6 rounded-2xl border border-border-subtle space-y-4">
            <div className="flex items-center justify-between">
               <p className="text-[11px] font-bold text-text-main uppercase tracking-widest">Inventory Reconciliation</p>
               <button 
                 onClick={runInventoryCheck}
                 className="flex items-center gap-2 bg-bg-card px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-widest italic border border-border-subtle text-text-main hover:bg-bg-alt transition-all cursor-pointer"
               >
                 <FileCheck2 className="w-3 h-3" />
                 Audit Stock
               </button>
            </div>

            {inventoryResult && (
              <div className={cn(
                "p-4 rounded-xl border flex flex-col gap-3 animate-in slide-in-from-top-2",
                inventoryResult.ok ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-500" : "bg-red-500/10 border-red-500/25 text-red-500"
              )}>
                 <div className="flex items-center gap-2">
                   {inventoryResult.ok ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <AlertTriangle className="w-4 h-4 text-red-500" />}
                   <p className={cn("text-[11px] font-bold uppercase italic tracking-tight", inventoryResult.ok ? "text-emerald-500" : "text-red-500")}>
                     {inventoryResult.ok ? "Physical Value == Ledger Match" : "Significant Inventory Discrepancy"}
                   </p>
                 </div>
                 <div className="grid grid-cols-2 gap-4 text-[11px] font-mono font-bold">
                   <div>
                     <p className="text-text-muted uppercase text-[9px]">Ledger</p>
                     <p className="text-text-main">{formatCurrency(inventoryResult.ledgerValue, tenant?.currency)}</p>
                   </div>
                   <div>
                     <p className="text-text-muted uppercase text-[9px]">Physical</p>
                     <p className="text-text-main">{formatCurrency(inventoryResult.physicalValue, tenant?.currency)}</p>
                   </div>
                 </div>
              </div>
            )}
          </div>
        </section>

        {/* Resilience Card & Danger Zone */}
        <section className="bg-bg-card p-8 rounded-[32px] border border-border-subtle shadow-sm space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-brand-primary rounded-2xl flex items-center justify-center text-bg-main">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold uppercase tracking-tighter text-text-main italic">Disaster <span className="text-text-muted/65 font-normal not-italic">Recovery Node</span></h2>
              <p className="text-[10px] text-text-muted font-bold uppercase tracking-[0.2em] italic">Backup & Logical Shield</p>
            </div>
          </div>

          <div className="bg-bg-alt p-6 rounded-2xl border border-border-subtle">
             <div className="flex items-center justify-between mb-4">
                <div>
                   <h3 className="text-xs font-bold uppercase tracking-widest text-text-main">Soft-Delete Shield</h3>
                   <p className="text-[10px] text-text-muted font-medium italic mt-1 leading-relaxed">Financial objects are logically preserved even when discarded to prevent audit gaps.</p>
                </div>
                <div className="w-10 h-10 rounded-full bg-brand-emerald/10 flex items-center justify-center text-brand-emerald border border-brand-emerald/20 shadow-inner">
                   <Lock className="w-4 h-4" />
                </div>
             </div>
             
             <button className="w-full mt-4 flex items-center justify-center gap-2 py-3 bg-bg-card border border-border-subtle rounded-xl text-[10px] font-bold uppercase tracking-[0.2em] italic text-text-muted hover:text-text-main hover:bg-bg-alt transition-all cursor-pointer">
                <Search className="w-4 h-4" />
                Inspect Deleted Records
             </button>
          </div>

          {/* Danger Zone: Reset Workspace */}
          <div className="bg-rose-500/5 p-6 rounded-2xl border border-rose-500/10 space-y-4">
             <div className="flex items-center justify-between">
                <div>
                   <h3 className="text-xs font-bold uppercase tracking-widest text-rose-500 flex items-center gap-2">
                     <RotateCcw className="w-4 h-4" /> Danger Zone: Reset Ledger Transactions
                   </h3>
                   <p className="text-[10px] text-text-muted font-medium mt-1 leading-relaxed">
                     Yeh function aapke sales, purchases, journal entries, aur stock movements ko clear kr dega aur ledger account balances ko 0 kr dega. Aapka products catalog aur stock count safe aur intact rahega.
                   </p>
                </div>
             </div>

             {!showConfirmReset ? (
               <button 
                 onClick={() => setShowConfirmReset(true)}
                 className="w-full mt-2 flex items-center justify-center gap-2 py-3 bg-rose-500/10 hover:bg-rose-500 text-rose-500 hover:text-white border border-rose-500/20 rounded-xl text-[10px] font-bold uppercase tracking-[0.2em] italic transition-all cursor-pointer"
               >
                  <RotateCcw className="w-4 h-4" />
                  Clear Transactions & Reset Ledger
               </button>
             ) : (
               <div className="bg-bg-card p-4 rounded-xl border border-rose-500/20 space-y-3 animate-in fade-in duration-200">
                 <p className="text-[10px] text-rose-500 font-bold uppercase tracking-wider">
                   Type <span className="font-mono bg-rose-500/10 px-1.5 py-0.5 rounded text-rose-500">RESET MY LEDGER</span> to confirm:
                 </p>
                 <input 
                   type="text"
                   className="w-full bg-bg-main border border-border-subtle rounded-lg px-3 py-2 text-[11px] font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-rose-500"
                   placeholder="RESET MY LEDGER"
                   value={confirmInput}
                   onChange={e => setConfirmInput(e.target.value)}
                 />
                 <div className="flex gap-2">
                   <button 
                     onClick={handleResetWorkspace}
                     disabled={confirmInput !== 'RESET MY LEDGER' || isResetting}
                     className="flex-1 py-2 bg-rose-500 disabled:bg-rose-500/30 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest transition-all disabled:cursor-not-allowed cursor-pointer"
                   >
                     {isResetting ? 'Resetting...' : 'Yes, Reset Ledger'}
                   </button>
                   <button 
                     onClick={() => {
                       setShowConfirmReset(false);
                       setConfirmInput('');
                     }}
                     className="px-4 py-2 bg-bg-alt border border-border-subtle rounded-lg text-[10px] font-bold text-text-muted hover:text-text-main cursor-pointer"
                   >
                     Cancel
                   </button>
                 </div>
               </div>
             )}
          </div>

          {/* Danger Zone: Permanent Store & Account Deletion */}
          <div className="bg-red-600/10 p-6 rounded-2xl border border-red-600/25 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-red-600 text-white">
                    Permanent Purge
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                    Owner / Admin Only
                  </span>
                </div>
                <h3 className="text-xs font-bold uppercase tracking-widest text-text-main mt-1 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-red-600" />
                  Delete Store / Organization From Database
                </h3>
                <p className="text-[10px] text-text-muted font-medium mt-1 leading-relaxed">
                  Store aur uske tamam records (Invoices, Sales, Purchases, Stock, Chart of Accounts, Cash/Bank data) database se permanently delete ho jaenge. Store sirf Owner ya Admin hi delete kr skta he.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalMode('store')}
                disabled={!isOwnerOrAdmin}
                className={cn(
                  "flex-1 py-3 px-4 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm",
                  isOwnerOrAdmin
                    ? "bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                    : "bg-red-600/20 text-red-400 cursor-not-allowed opacity-60"
                )}
                title={!isOwnerOrAdmin ? "Only Store Owner or Admin can delete this store" : "Permanently delete store"}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Store Completely</span>
              </button>

              <button
                type="button"
                onClick={() => setDeleteModalMode('account')}
                className="py-3 px-4 rounded-xl border border-red-600/30 bg-bg-card hover:bg-bg-alt text-red-600 text-[10px] font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserX className="w-3.5 h-3.5" />
                <span>Delete Account</span>
              </button>
            </div>
          </div>

        </section>

      </div>

      {/* Delete Store / Account Confirmation Modal */}
      {deleteModalMode && (
        <DeleteStoreAndAccountModal
          isOpen={true}
          mode={deleteModalMode}
          onClose={() => setDeleteModalMode(null)}
        />
      )}
    </div>
  );
}

