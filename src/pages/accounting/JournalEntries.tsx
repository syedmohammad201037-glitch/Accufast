import { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { format } from 'date-fns';
import { formatCurrency, cn, toDate } from '../../lib/utils';
import { History, Search, ArrowRight, Table, BookOpen, Trash2, Plus, X, FileDown, Undo2, CheckCircle2, XCircle, Clock, AlertCircle, TrendingUp, TrendingDown } from 'lucide-react';
import { voidJournalEntry, postJournalEntry, softDeleteDocument, approveJournalEntry, rejectJournalEntry } from '../../lib/accounting-engine';
import { motion, AnimatePresence } from 'motion/react';
import { exportJournalEntriesToCSV } from '../../lib/export-utils';
import { getAccountDisplayName } from '../../lib/account-utils';

import ScrollArrows from '../../components/ScrollArrows';
export default function JournalEntries() {
  const { tenant, user } = useAuthStore();
  const { entries, accounts, subscribeEntries, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();
  const [isAdding, setIsAdding] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Form State
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<{ accountId: string, debit: number, credit: number, description: string }[]>([
    { accountId: '', debit: 0, credit: 0, description: '' },
    { accountId: '', debit: 0, credit: 0, description: '' }
  ]);

  useEffect(() => {
    if (tenant?.id) {
      const unsubE = subscribeEntries(tenant.id);
      const unsubA = subscribeAccounts(tenant.id);
      return () => { unsubE(); unsubA(); };
    }
  }, [tenant?.id, subscribeEntries, subscribeAccounts]);

  const getAccountName = (id: string) => getAccountDisplayName(id, accounts);

  const totalDebit = lines.reduce((sum, l) => sum + l.debit, 0);
  const totalCredit = lines.reduce((sum, l) => sum + l.credit, 0);
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01 && totalDebit > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || !isBalanced) return;

    setIsProcessing(true);
    try {
      await postJournalEntry(tenant.id, {
        description,
        reference,
        lines,
        date: new Date()
      }, { id: user.uid, email: user.email });
      
      setIsAdding(false);
      setDescription('');
      setReference('');
      setLines([{ accountId: '', debit: 0, credit: 0, description: '' }, { accountId: '', debit: 0, credit: 0, description: '' }]);
      addToast("Journal entry posted successfully", "success");
    } catch (err: any) {
      addToast("Error: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-8 animate-in fade-in duration-500 pb-20">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
              Journal Ledger
            </span>
            <span className="text-xs text-text-muted font-medium">• Double-Entry Engine</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
            Journal Entries
          </h1>
          <p className="text-xs text-text-muted font-medium">
            Post double-entry journal transactions, review audit logs, and manage entry approvals.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={() => exportJournalEntriesToCSV(entries, accounts, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle text-text-main px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider hover:bg-bg-card transition-all shadow-sm cursor-pointer"
          >
             <FileDown className="w-4 h-4 text-indigo-600" />
             <span>Export CSV</span>
          </button>
          <button 
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-2 bg-brand-primary text-bg-main px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-all shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Journal Entry</span>
          </button>
        </div>
      </header>
 
      {/* Manual Entry Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-black/70" 
            />
            <motion.div 
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="bg-bg-card w-full max-w-5xl h-[85vh] rounded-2xl shadow-xl relative z-10 flex flex-col overflow-hidden border border-border-subtle"
            >
              <div className="p-12 border-b border-border-subtle bg-bg-alt/30 flex items-center justify-between">
                <div>
                  <h2 className="text-3xl font-bold uppercase tracking-tight text-text-main">
                    MANUAL <span className="text-brand-primary">JOURNAL ENTRY</span>
                  </h2>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-text-muted mt-2 pl-1">Validated using standard double-entry rules</p>
                </div>
                <button 
                   onClick={() => setIsAdding(false)} 
                   className="w-12 h-12 bg-bg-card border border-border-subtle rounded-2xl flex items-center justify-center hover:bg-brand-rose hover:text-white hover:border-brand-rose transition-all shadow-sm active:scale-90 group"
                >
                  <X className="w-6 h-6 text-text-muted group-hover:text-white" />
                </button>
              </div>
 
              <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
                <div className="p-12 space-y-10 flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-border-subtle">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                    <div className="space-y-3">
                       <label className="text-[11px] font-bold uppercase tracking-wider text-text-main pl-1">Entry Description</label>
                       <input 
                         required
                         className="w-full bg-bg-alt/50 border border-border-subtle rounded-2xl p-5 text-sm font-bold focus:outline-none focus:ring-1 focus:ring-brand-primary text-text-main placeholder:text-text-muted shadow-inner"
                         value={description}
                         onChange={e => setDescription(e.target.value)}
                         placeholder="Describe the purpose of this entry..."
                       />
                    </div>
                    <div className="space-y-3">
                       <label className="text-[11px] font-bold uppercase tracking-wider text-text-muted pl-1 opacity-60">Reference Code</label>
                       <input 
                         className="w-full bg-bg-alt/50 border border-border-subtle rounded-2xl p-5 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-brand-primary text-text-main placeholder:text-text-muted/20 shadow-inner uppercase"
                         value={reference}
                         onChange={e => setReference(e.target.value)}
                         placeholder="REF-001"
                       />
                    </div>
                  </div>
 
                  <div className="space-y-6">
                    <div className="grid grid-cols-12 gap-6 px-4 text-[11px] font-bold uppercase tracking-widest text-text-muted opacity-40">
                       <div className="col-span-12 lg:col-span-5">Asset Node / Account</div>
                       <div className="hidden lg:block lg:col-span-3 text-right">Debit Magnitude</div>
                       <div className="hidden lg:block lg:col-span-3 text-right">Credit Magnitude</div>
                       <div className="hidden lg:block lg:col-span-1"></div>
                    </div>
 
                    <div className="space-y-4">
                      {lines.map((line, idx) => (
                        <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center bg-bg-alt/20 p-6 rounded-[32px] border border-border-subtle/50 group/row hover:border-brand-primary/20 transition-all shadow-sm">
                          <div className="col-span-12 lg:col-span-5">
                             <select 
                               required
                               className="w-full bg-bg-card border border-border-subtle rounded-2xl p-4 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-brand-primary text-text-main appearance-none shadow-sm"
                               value={line.accountId}
                               onChange={e => {
                                 const newLines = [...lines];
                                 newLines[idx].accountId = e.target.value;
                                 setLines(newLines);
                               }}
                             >
                                <option value="">Select Resource Node</option>
                                {accounts.map(a => <option key={a.id} value={a.id}>[{a.code}] {a.name.toUpperCase()}</option>)}
                             </select>
                          </div>
                          <div className="col-span-6 lg:col-span-3">
                             <div className="relative">
                               <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-muted/30">DR</span>
                               <input 
                                 type="number" step="0.01"
                                 className="w-full bg-bg-card border border-border-subtle rounded-2xl p-4 pl-10 text-xs font-mono font-bold text-right focus:outline-none focus:ring-1 focus:ring-brand-primary text-text-main shadow-sm"
                                 value={line.debit || ''}
                                 onChange={e => {
                                   const newLines = [...lines];
                                   newLines[idx].debit = parseFloat(e.target.value) || 0;
                                   if (newLines[idx].debit > 0) newLines[idx].credit = 0;
                                   setLines(newLines);
                                 }}
                               />
                             </div>
                          </div>
                          <div className="col-span-6 lg:col-span-3">
                             <div className="relative">
                               <span className="absolute left-4 top-1/2 -translate-y-1/2 text-[10px] font-bold text-text-muted/30">CR</span>
                               <input 
                                 type="number" step="0.01"
                                 className="w-full bg-bg-card border border-border-subtle rounded-2xl p-4 pl-10 text-xs font-mono font-bold text-right focus:outline-none focus:ring-1 focus:ring-brand-primary text-text-main shadow-sm"
                                 value={line.credit || ''}
                                 onChange={e => {
                                   const newLines = [...lines];
                                   newLines[idx].credit = parseFloat(e.target.value) || 0;
                                   if (newLines[idx].credit > 0) newLines[idx].debit = 0;
                                   setLines(newLines);
                                 }}
                               />
                             </div>
                          </div>
                          <div className="hidden lg:flex col-span-1 justify-center">
                             <button 
                               type="button"
                               onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                               disabled={lines.length <= 2}
                               className="w-10 h-10 flex items-center justify-center text-text-muted/20 hover:text-brand-rose disabled:opacity-0 transition-all rounded-xl border border-transparent hover:border-brand-rose active:scale-90"
                             >
                                <Trash2 className="w-5 h-5" />
                             </button>
                          </div>
                        </div>
                      ))}
                    </div>
 
                    <button 
                      type="button"
                      onClick={() => setLines([...lines, { accountId: '', debit: 0, credit: 0, description: '' }])}
                      className="group flex items-center gap-3 text-[11px] font-bold uppercase tracking-wider text-text-muted hover:text-brand-primary transition-all px-8 py-4 bg-bg-alt/30 rounded-2xl border border-dashed border-border-subtle hover:border-brand-primary/50"
                    >
                       <Plus className="w-4 h-4 group-hover:scale-125 transition-transform" /> Initialize Allocation Line
                    </button>
                  </div>
                </div>
 
                <div className="p-12 border-t-2 border-text-main bg-bg-alt shadow-2xl relative">
                  <div className="absolute top-0 right-0 w-48 h-48 bg-brand-primary/5 rounded-full blur-[80px] -translate-y-1/2 translate-x-1/2" />
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-12 mb-12 px-10">
                    <div className="flex justify-between items-end border-b border-border-subtle pb-6 group">
                       <div>
                          <p className="text-[11px] font-bold uppercase tracking-widest text-text-muted mb-2">Aggregate Debit Yield</p>
                          <p className="text-4xl font-mono font-bold text-text-main tracking-tight group-hover:text-brand-primary transition-colors">{formatCurrency(totalDebit, tenant?.currency)}</p>
                       </div>
                       <div className="w-12 h-12 bg-bg-card rounded-2xl border border-border-subtle flex items-center justify-center shadow-sm">
                          <TrendingUp className="w-6 h-6 text-brand-primary" />
                       </div>
                    </div>
                    <div className="flex justify-between items-end border-b border-border-subtle pb-6 group">
                       <div>
                          <p className="text-[11px] font-bold uppercase tracking-widest text-text-muted mb-2">Aggregate Credit Yield</p>
                          <p className="text-4xl font-mono font-bold text-text-main tracking-tight group-hover:text-brand-primary transition-colors">{formatCurrency(totalCredit, tenant?.currency)}</p>
                       </div>
                       <div className="w-12 h-12 bg-bg-card rounded-2xl border border-border-subtle flex items-center justify-center shadow-sm">
                          <TrendingDown className="w-6 h-6 text-text-muted" />
                       </div>
                    </div>
                  </div>
 
                  <div className="flex flex-col md:flex-row items-center justify-between gap-10">
                    <div className={cn(
                      "flex items-center gap-4 text-[11px] font-bold uppercase tracking-widest px-8 py-4 rounded-[24px] border shadow-sm transition-all",
                      isBalanced ? "bg-brand-emerald/10 border-brand-emerald/30 text-brand-emerald" : "bg-brand-rose/10 border-brand-rose/30 text-brand-rose animate-pulse"
                    )}>
                       <div className={cn("w-3 h-3 rounded-full shadow-[0_0_8px_currentColor]", isBalanced ? "bg-brand-emerald" : "bg-brand-rose")} />
                       {isBalanced ? "Equation Balanced: STABLE" : "Equation Inequality: UNSTABLE"}
                    </div>
 
                    <div className="flex items-center gap-6">
                      <button 
                        type="button" 
                        onClick={() => setIsAdding(false)}
                        className="px-10 py-5 text-[11px] font-bold uppercase tracking-widest text-text-muted hover:text-text-main transition-all"
                      >
                        Abort Cycle
                      </button>
                      <button 
                        type="submit"
                        disabled={!isBalanced || isProcessing}
                        className="px-14 py-6 bg-text-main text-bg-card rounded-[32px] text-[12px] font-bold uppercase tracking-widest shadow-[0_20px_40px_-5px_var(--text-main)] hover:bg-brand-primary hover:shadow-brand-primary/30 transition-all disabled:opacity-20 active:scale-95 flex items-center gap-4"
                      >
                        {isProcessing ? (
                          <>
                             <div className="w-4 h-4 border-2 border-bg-card border-t-transparent rounded-full animate-spin" />
                             Synchronizing...
                          </>
                        ) : (
                          <>
                             Commit to Ledger
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="space-y-12">
        {entries.sort((a,b) => toDate(b.date).getTime() - toDate(a.date).getTime()).map(entry => (
          <div key={entry.id} className="bg-bg-card border border-border-subtle rounded-[56px] overflow-hidden shadow-2xl transition-all hover:border-brand-primary/40 group relative">
            <div className="absolute top-0 left-0 w-2 h-full bg-brand-primary opacity-0 group-hover:opacity-100 transition-all" />
            <div className="px-10 py-8 bg-bg-alt/30 border-b border-border-subtle flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="flex flex-col md:flex-row md:items-center gap-6">
                 <div className="text-[11px] font-bold text-text-main bg-bg-card border-2 border-text-main px-4 py-2 rounded-2xl shadow-xl font-mono uppercase tracking-tight">
                   {entry.reference || 'SYSTEM_LOG'}
                 </div>
                 <div>
                    <h3 className="text-lg font-bold text-text-main tracking-tight uppercase drop-shadow-sm group-hover:text-brand-primary transition-colors leading-none">{entry.description}</h3>
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-widest mt-2 opacity-50">
                       <Clock className="w-3 h-3 inline mr-1" />
                       {entry.date ? format(toDate(entry.date), 'dd.MM.yyyy HH:mm:ss') : 'UNSTAMPED_DRAFT'}
                    </p>
                 </div>
              </div>
              <div className="flex items-center gap-6">
                {entry.status === 'posted' && (
                  <div className="flex items-center gap-3 px-5 py-2.5 bg-brand-emerald/10 border border-brand-emerald/30 rounded-2xl text-[10px] font-bold uppercase text-brand-emerald tracking-widest shadow-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    Verified_Audit
                  </div>
                )}
 
                {entry.status === 'draft' && entry.approvalStatus === 'pending' && (
                  <div className="flex items-center gap-3 px-5 py-2.5 bg-brand-accent/10 border border-brand-accent/30 rounded-2xl text-[10px] font-bold uppercase text-brand-accent tracking-widest shadow-sm animate-pulse">
                    <Clock className="w-4 h-4" />
                    Pending_Sync
                  </div>
                )}
 
                {entry.approvalStatus === 'rejected' && (
                  <div className="flex items-center gap-3 px-5 py-2.5 bg-brand-rose/10 border border-brand-rose/30 rounded-2xl text-[10px] font-bold uppercase text-brand-rose tracking-widest shadow-sm">
                    <AlertCircle className="w-4 h-4" />
                    Access_Denied
                  </div>
                )}
 
                <div className="flex items-center gap-3 border-l border-border-subtle pl-6">
                  {(user?.role === 'admin' || user?.role === 'owner') && entry.status === 'draft' && entry.approvalStatus === 'pending' && (
                    <>
                      <button 
                        onClick={async () => {
                          if (!tenant?.id || !user) return;
                          try {
                            await approveJournalEntry(tenant.id, entry.id, { id: user.uid, email: user.email });
                            addToast("Journal entry approved and posted", "success");
                          } catch (e: any) { addToast(e.message, "error"); }
                        }}
                        className="w-12 h-12 bg-bg-card border border-border-subtle rounded-2xl flex items-center justify-center text-brand-emerald hover:bg-brand-emerald hover:text-(--on-primary) transition-all shadow-sm active:scale-90"
                        title="Authorize & Post"
                      >
                        <CheckCircle2 className="w-5 h-5" />
                      </button>
                      <button 
                        onClick={async () => {
                          if (!tenant?.id || !user) return;
                          try {
                            await rejectJournalEntry(tenant.id, entry.id, { id: user.uid, email: user.email });
                            addToast("Journal entry rejected", "info");
                          } catch (e: any) { addToast(e.message, "error"); }
                        }}
                        className="w-12 h-12 bg-bg-card border border-border-subtle rounded-2xl flex items-center justify-center text-brand-rose hover:bg-brand-rose hover:text-(--on-primary) transition-all shadow-sm active:scale-90"
                        title="Negate Policy"
                      >
                        <XCircle className="w-5 h-5" />
                      </button>
                    </>
                  )}
 
                  {(user?.role === 'admin' || user?.role === 'owner') && (entry.status === 'draft' || entry.approvalStatus === 'rejected') && (
                    <button 
                      onClick={async () => {
                        if (!tenant?.id || !user) return;
                        if (await confirmAction('Are you sure you want to delete this journal entry?', 'Delete Entry', true)) {
                          try {
                            await softDeleteDocument(tenant.id, 'journalEntries', entry.id, { id: user.uid, email: user.email });
                            addToast("Journal entry deleted successfully", "success");
                          } catch (e: any) { addToast(e.message, "error"); }
                        }
                      }}
                      className="w-12 h-12 bg-bg-card border border-border-subtle rounded-2xl flex items-center justify-center text-text-muted/30 hover:text-brand-rose hover:border-brand-rose transition-all shadow-sm active:scale-90"
                      title="Delete Entry"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  )}
 
                  {(user?.role === 'admin' || user?.role === 'owner') && !entry.isVoided && entry.status === 'posted' && (
                    <button 
                     onClick={async () => {
                     if (!tenant?.id || !user) return;
                     if (await confirmAction('Are you sure you want to void this entry? This will reverse all ledger balances.', 'Void Journal Entry', true)) {
                       try {
                         await voidJournalEntry(tenant.id, entry.id, { id: user.uid, email: user.email });
                         addToast("Journal entry voided and ledger offset recorded", "success");
                       } catch (e: any) { addToast(e.message, "error"); }
                     }
                   }}
                   className="w-12 h-12 bg-bg-card border border-border-subtle rounded-2xl flex items-center justify-center text-text-muted/30 hover:text-brand-rose hover:border-brand-rose transition-all shadow-sm active:scale-90"
                   title="Void Entry"
                  >
                    <Undo2 className="w-5 h-5" />
                  </button>
                )}
                {entry.isVoided && (
                  <span className="px-5 py-2 bg-text-main text-bg-card rounded-2xl text-[10px] font-bold uppercase tracking-widest shadow-xl shadow-brand-rose/20">VOIDED_PROTOCOL</span>
                )}
              </div>
            </div>
          </div>

          <ScrollArrows variant="strip" className="p-0">
              <table>
                <thead className="bg-bg-alt/50">
                  <tr>
                    <th className="px-6 py-3">Account Name</th>
                    <th className="px-6 py-3 text-right">Debit Amount</th>
                    <th className="px-6 py-3 text-right">Credit Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/20">
                  {entry.lines.map((line, idx) => (
                    <tr key={idx} className="group/row hover:bg-bg-alt/50 transition-colors">
                      <td className="px-6 py-4 flex items-center gap-4">
                        <div className={cn(
                          "w-2.5 h-2.5 rounded-full shadow-sm",
                          line.debit > 0 ? "bg-brand-primary" : "bg-text-muted/30 ml-6"
                        )} />
                        <span className={cn("zb-body font-bold uppercase", line.debit > 0 ? "text-text-main" : "text-text-muted opacity-60")}>
                          {getAccountName(line.accountId)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right zb-body font-bold">
                        {line.debit > 0 ? formatCurrency(line.debit, tenant?.currency) : '—'}
                      </td>
                      <td className="px-6 py-4 text-right zb-body font-bold text-text-muted">
                        {line.credit > 0 ? formatCurrency(line.credit, tenant?.currency) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
          </ScrollArrows>
            <div className="p-8 bg-bg-alt/30 border-t border-border-subtle flex justify-between items-center">
               <div className="flex gap-10">
                  <div className="flex flex-col">
                     <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Signature Node</span>
                     <span className="text-[13px] font-bold text-text-main">{entry.id?.slice(0, 16).toUpperCase()}</span>
                  </div>
                  <div className="flex flex-col">
                     <span className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Approval Agent</span>
                     <span className="text-[13px] font-bold text-text-main">{entry.approvalStatus === 'approved' ? 'SECURE_AUTH_PASS' : 'UNVERIFIED_GHOST'}</span>
                  </div>
               </div>
               <div className="text-[11px] font-bold text-brand-emerald uppercase tracking-widest opacity-40">
                  Ledger Immutable Proof Hash: {entry.id?.slice(-8).toUpperCase()}
               </div>
            </div>
          </div>
        ))}
        {entries.length === 0 && (
          <div className="flex flex-col items-center justify-center p-32 bg-bg-card border-4 border-dashed border-border-subtle rounded-[80px] shadow-inner">
            <BookOpen className="w-24 h-24 text-text-muted/10 mb-8 stroke-[1] animate-pulse" />
            <div className="text-center">
               <p className="text-2xl font-bold text-text-muted uppercase tracking-widest opacity-20">Idle Ledger</p>
               <p className="text-[12px] font-bold text-text-muted uppercase tracking-widest mt-4 opacity-40">No mutations detected in active fiscal grid.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
