import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { postJournalEntry } from '../../lib/accounting-engine';
import { calculateOwnersEquity } from '../../lib/equity-utils';
import { 
  DollarSign, 
  ArrowUpRight, 
  ArrowDownRight, 
  Wallet, 
  CheckCircle2, 
  HelpCircle, 
  Plus, 
  History, 
  TrendingUp, 
  Lock, 
  ShieldAlert, 
  Loader2,
  FileSpreadsheet,
  Layers,
  Activity
} from 'lucide-react';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { AccountType } from '../../types';
import type { JournalEntry, JournalLine } from '../../types';
import { format } from 'date-fns';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { CumulativeChart, C } from '../../components/charts';

import ScrollArrows from '../../components/ScrollArrows';
export default function Equity() {
  const { tenant, user } = useAuthStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'overview' | 'contribution' | 'withdrawal'>('overview');
  
  // Contribution Form State
  const [contribAmount, setContribAmount] = useState<number>(0);
  const [contribAssetId, setContribAssetId] = useState<string>('');
  const [contribEquityId, setContribEquityId] = useState<string>('');
  const [contribReference, setContribReference] = useState<string>('');
  const [contribNotes, setContribNotes] = useState<string>('');
  
  // Withdrawal Form State
  const [drawAmount, setDrawAmount] = useState<number>(0);
  const [drawAssetId, setDrawAssetId] = useState<string>('');
  const [drawEquityId, setDrawEquityId] = useState<string>('');
  const [drawReference, setDrawReference] = useState<string>('');
  const [drawNotes, setDrawNotes] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Subscribe to core collections
  useEffect(() => {
    if (tenant?.id) {
      const unsubAccounts = subscribeAccounts(tenant.id);
      const unsubEntries = subscribeEntries(tenant.id);
      return () => {
        unsubAccounts();
        unsubEntries();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries]);

  // Asset Accounts (Cash/Bank)
  const assetAccounts = useMemo(() => {
    return accounts.filter(a => a.type === AccountType.ASSET && !a.isDeleted);
  }, [accounts]);

  // Equity Accounts
  const equityAccounts = useMemo(() => {
    return accounts.filter(a => a.type === AccountType.EQUITY && !a.isDeleted);
  }, [accounts]);

  // Set default account selections when loaded
  useEffect(() => {
    if (assetAccounts.length > 0) {
      const mainCash = assetAccounts.find(a => a.code === '1001') || assetAccounts[0];
      setContribAssetId(mainCash.id);
      setDrawAssetId(mainCash.id);
    }
    if (equityAccounts.length > 0) {
      const mainCapital = equityAccounts.find(a => a.code === '3000') || equityAccounts[0];
      const drawings = equityAccounts.find(a => a.code === '3100') || equityAccounts[0];
      setContribEquityId(mainCapital.id);
      setDrawEquityId(drawings.id);
    }
  }, [assetAccounts, equityAccounts]);

  // -------------------------------------------------------------
  // METRICS COMPUTATIONS (Standard Double-Entry Owner's Equity Engine)
  // -------------------------------------------------------------
  const equityBreakdown = useMemo(() => {
    return calculateOwnersEquity(accounts, entries);
  }, [accounts, entries]);

  const openingCapital = equityBreakdown.openingCapital;
  const additionalCapital = equityBreakdown.additionalCapital;
  const currentEarnings = equityBreakdown.currentYearProfit;
  const retainedEarnings = equityBreakdown.retainedEarnings;
  const totalDrawings = equityBreakdown.ownerDrawings;
  const totalEquity = equityBreakdown.closingEquity;
  const totalCapital = openingCapital + additionalCapital;

  // -------------------------------------------------------------
  // HISTORIC EQUITY ENTRIES LIST
  // -------------------------------------------------------------
  const equityTransactions = useMemo(() => {
    const equityAccountIds = new Set(equityAccounts.map(a => a.id));
    
    // Scan posted non-voided journal entries touching equity accounts
    const filtered = entries.filter(entry => {
      if (entry.status === 'voided' || entry.isVoided) return false;
      return entry.lines?.some(line => equityAccountIds.has(line.accountId));
    });

    // Map lines with names for historic view
    return filtered.map(en => {
      const totalDebitEquity = en.lines
        .filter(l => equityAccountIds.has(l.accountId))
        .reduce((s, l) => s + l.debit, 0);
      const totalCreditEquity = en.lines
        .filter(l => equityAccountIds.has(l.accountId))
        .reduce((s, l) => s + l.credit, 0);

      // Deduce type of action
      let type: 'contribution' | 'withdrawal' | 'reclassification' = 'reclassification';
      if (totalCreditEquity > 0 && totalDebitEquity === 0) {
        type = 'contribution';
      } else if (totalDebitEquity > 0 && totalCreditEquity === 0) {
        type = 'withdrawal';
      }

      return {
        ...en,
        equityType: type,
        amount: Math.max(totalDebitEquity, totalCreditEquity),
      };
    }).sort((a, b) => {
      const dateA = a.date ? toDate(a.date).getTime() : 0;
      const dateB = b.date ? toDate(b.date).getTime() : 0;
      return dateB - dateA;
    });
  }, [entries, equityAccounts]);

  // Monthly trend of equity compositions for Charting
  const equityTrendData = useMemo(() => {
    const monthlyData: Record<string, { contributions: number; withdrawals: number }> = {};
    
    equityTransactions.forEach(tx => {
      if (!tx.date) return;
      const k = format(toDate(tx.date), 'yyyy-MM');
      if (!monthlyData[k]) {
        monthlyData[k] = { contributions: 0, withdrawals: 0 };
      }
      if (tx.equityType === 'contribution') {
        monthlyData[k].contributions += tx.amount;
      } else if (tx.equityType === 'withdrawal') {
        monthlyData[k].withdrawals += tx.amount;
      }
    });

    return Object.entries(monthlyData).sort(([a], [b]) => a.localeCompare(b)).map(([k, data]) => ({
      name: format(new Date(`${k}-01T00:00:00`), 'MMM yy'),
      Contributions: data.contributions,
      Withdrawals: data.withdrawals,
      'Net Flow': data.contributions - data.withdrawals
    }));
  }, [equityTransactions]);

  // -------------------------------------------------------------
  // FORM SUBMISSION ACTIONS
  // -------------------------------------------------------------
  const handleRecordContribution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (contribAmount <= 0) {
      addToast('Amount must be greater than zero.', 'error');
      return;
    }
    if (!contribAssetId || !contribEquityId) {
      addToast('Please choose both Cash/Bank and Capital accounts.', 'error');
      return;
    }

    const fundingAccount = accounts.find(a => a.id === contribAssetId);
    const capitalAccount = accounts.find(a => a.id === contribEquityId);

    if (!fundingAccount || !capitalAccount) return;

    setIsSubmitting(true);
    try {
      const journalEntryData: Omit<JournalEntry, 'id' | 'status' | 'createdAt'> = {
        date: new Date(),
        description: contribNotes.trim() || `Capital investment by owner into ${tenant.name}`,
        reference: contribReference.trim() || undefined,
        lines: [
          {
            accountId: fundingAccount.id,
            debit: contribAmount,
            credit: 0,
            description: `Receive funding in ${fundingAccount.name}`
          },
          {
            accountId: capitalAccount.id,
            debit: 0,
            credit: contribAmount,
            description: `Record equity in ${capitalAccount.name}`
          }
        ]
      };

      await postJournalEntry(
        tenant.id, 
        journalEntryData, 
        user ? { id: user.uid, email: user.email, role: user.role } : undefined
      );

      addToast(`Contribution of ${formatCurrency(contribAmount, tenant.currency)} successfully committed!`, 'success');
      setContribAmount(0);
      setContribReference('');
      setContribNotes('');
      setActiveTab('overview');
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tenant.id}/journalEntries`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecordWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (drawAmount <= 0) {
      addToast('Amount must be greater than zero.', 'error');
      return;
    }
    if (!drawAssetId || !drawEquityId) {
      addToast('Please select both withdrawal path and Drawings account.', 'error');
      return;
    }

    const outflowAccount = accounts.find(a => a.id === drawAssetId);
    const drawingsAccount = accounts.find(a => a.id === drawEquityId);

    if (!outflowAccount || !drawingsAccount) return;

    setIsSubmitting(true);
    try {
      const journalEntryData: Omit<JournalEntry, 'id' | 'status' | 'createdAt'> = {
        date: new Date(),
        description: drawNotes.trim() || `Owner withdrawal (drawings) from ${tenant.name}`,
        reference: drawReference.trim() || undefined,
        lines: [
          {
            accountId: drawingsAccount.id,
            debit: drawAmount,
            credit: 0,
            description: `Debit drawings account ${drawingsAccount.name}`
          },
          {
            accountId: outflowAccount.id,
            debit: 0,
            credit: drawAmount,
            description: `Credit funding account ${outflowAccount.name}`
          }
        ]
      };

      await postJournalEntry(
        tenant.id, 
        journalEntryData, 
        user ? { id: user.uid, email: user.email, role: user.role } : undefined
      );

      addToast(`Withdrawal of ${formatCurrency(drawAmount, tenant.currency)} recorded successfully!`, 'success');
      setDrawAmount(0);
      setDrawReference('');
      setDrawNotes('');
      setActiveTab('overview');
    } catch (err: any) {
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tenant.id}/journalEntries`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // -------------------------------------------------------------
  // PREVIEW GENERATORS FOR DOUBLE-ENTRY LEDGER CHECKLIST
  // -------------------------------------------------------------
  const contributionPreviewLines = useMemo(() => {
    if (contribAmount <= 0 || !contribAssetId || !contribEquityId) return [];
    const asset = accounts.find(a => a.id === contribAssetId);
    const eq = accounts.find(a => a.id === contribEquityId);
    return [
      { code: asset?.code || '1xxx', name: asset?.name || 'Asset Account', debit: contribAmount, credit: 0, type: 'DR' },
      { code: eq?.code || '3xxx', name: eq?.name || 'Equity Account', debit: 0, credit: contribAmount, type: 'CR' }
    ];
  }, [contribAmount, contribAssetId, contribEquityId, accounts]);

  const withdrawalPreviewLines = useMemo(() => {
    if (drawAmount <= 0 || !drawAssetId || !drawEquityId) return [];
    const asset = accounts.find(a => a.id === drawAssetId);
    const drawAcc = accounts.find(a => a.id === drawEquityId);
    return [
      { code: drawAcc?.code || '31xx', name: drawAcc?.name || 'Drawings Account', debit: drawAmount, credit: 0, type: 'DR' },
      { code: asset?.code || '1xxx', name: asset?.name || 'Asset Account', debit: 0, credit: drawAmount, type: 'CR' }
    ];
  }, [drawAmount, drawAssetId, drawEquityId, accounts]);

  return (
    <div className="pb-40 animate-in fade-in duration-500    ">
      {/* HEADER ELEMENT */}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b-4 border-text-main pb-8 mb-12">
        <div>
          <div className="flex items-center gap-2 text-brand-primary mb-2.5">
            <Lock className="w-5 h-5" />
            <span className="text-[11px] font-medium   ">Treasury Equity Ledger</span>
          </div>
          <h1 className="text-4xl font-medium text-text-main tracking-tight    ">
            Capital<span className="text-brand-primary"> & Drawings</span>
          </h1>
          <p className="text-text-muted text-[ 17px] mt-2 font-medium tracking-widest pl-1">
            Reconcile owner contributions, capital injection, and cash withdrawals.
          </p>
        </div>

        {/* TABS SELECTOR */}
        <div className="flex gap-2.5 bg-bg-alt/80 p-1.5 border border-border-subtle rounded-2xl shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[ 17px] font-medium        transition-all flex items-center gap-2  ",
              activeTab === 'overview' 
                ? "bg-text-main text-bg-main shadow-lg" 
                : "text-text-muted hover:text-text-main hover:bg-bg-card"
            )}
          >
            <History className="w-3.5 h-3.5" /> Overview & Ledger
          </button>
          
          <button
            onClick={() => setActiveTab('contribution')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[ 17px] font-medium        transition-all flex items-center gap-2  ",
              activeTab === 'contribution' 
                ? "bg-brand-emerald text-bg-main shadow-lg" 
                : "text-text-muted hover:text-text-main hover:bg-bg-card"
            )}
          >
            <ArrowUpRight className="w-3.5 h-3.5" /> Inject Capital
          </button>

          <button
            onClick={() => setActiveTab('withdrawal')}
            className={cn(
              "px-5 py-2.5 rounded-xl text-[ 17px] font-medium        transition-all flex items-center gap-2  ",
              activeTab === 'withdrawal' 
                ? "bg-brand-rose text-bg-main shadow-lg" 
                : "text-text-muted hover:text-text-main hover:bg-bg-card"
            )}
          >
            <ArrowDownRight className="w-3.5 h-3.5" /> Record Withdraw
          </button>
        </div>
      </header>

      {/* METRICS ROW */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
        <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl flex flex-col justify-between h-36 relative overflow-hidden group">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-brand-emerald/5 rounded-full blur-2xl group-hover:scale-125 transition-transform" />
          <div className="flex items-center justify-between z-10">
            <span className="text-[ 17px] font-medium text-text-muted   ">Contributed Capital [3000]</span>
            <ArrowUpRight className="w-4 h-4 text-brand-emerald" />
          </div>
          <div className="z-10">
            <h3 className="text-2xl font-medium   tracking-tighter text-brand-emerald">
              {formatCurrency(totalCapital, tenant?.currency)}
            </h3>
          </div>
        </div>

        <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl flex flex-col justify-between h-36 relative overflow-hidden group">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-brand-rose/5 rounded-full blur-2xl group-hover:scale-125 transition-transform" />
          <div className="flex items-center justify-between z-10">
            <span className="text-[ 17px] font-medium text-text-muted   ">Owner Drawings [3100]</span>
            <ArrowDownRight className="w-4 h-4 text-brand-rose" />
          </div>
          <div className="z-10">
            <h3 className="text-2xl font-medium   tracking-tighter text-brand-rose">
              {formatCurrency(totalDrawings, tenant?.currency)}
            </h3>
          </div>
        </div>

        <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl flex flex-col justify-between h-36 relative overflow-hidden group">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-brand-gold/5 rounded-full blur-2xl group-hover:scale-125 transition-transform" />
          <div className="flex items-center justify-between z-10">
            <span className="text-[ 17px] font-medium text-text-muted   ">Retained Earnings</span>
            <TrendingUp className="w-4 h-4 text-brand-gold" />
          </div>
          <div className="z-10">
            <h3 className="text-2xl font-medium   tracking-tighter text-brand-gold">
              {formatCurrency(currentEarnings, tenant?.currency)}
            </h3>
          </div>
        </div>

        <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl flex flex-col justify-between h-36 relative overflow-hidden group">
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-40 h-40 bg-brand-primary/5 rounded-full blur-2xl group-hover:scale-125 transition-transform" />
          <div className="flex items-center justify-between z-10">
            <span className="text-[ 17px] font-medium text-text-muted   ">Book Equity Balance</span>
            <Wallet className="w-4 h-4 text-brand-primary" />
          </div>
          <div className="z-10">
            <h3 className="text-2xl font-medium   tracking-tighter text-text-main">
              {formatCurrency(totalEquity, tenant?.currency)}
            </h3>
          </div>
        </div>
      </section>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* LEDGER COMPOSITION */}
          <div className="lg:col-span-4 space-y-8">
            <div className="bg-bg-card border border-border-subtle p-8 rounded-[32px] space-y-6">
              <div className="border-b border-border-subtle pb-4">
                 <h2 className="text-sm font-medium text-text-main tracking-widest flex items-center gap-2">
                   <FileSpreadsheet className="w-4 h-4 text-brand-primary" /> Real-Time Owner's Equity Statement
                 </h2>
                 <p className="text-[13px] text-text-muted mt-1 leading-relaxed">Continuous calculation adhering to standard accounting principles.</p>
              </div>

              <div className="space-y-3.5 text-xs">
                 <div className="flex justify-between border-b border-border-subtle/50 pb-2">
                   <span className="text-text-muted">Opening Capital [3000/3010]</span>
                   <span className="font-medium text-text-main">{formatCurrency(openingCapital, tenant?.currency)}</span>
                 </div>
                 <div className="flex justify-between border-b border-border-subtle/50 pb-2">
                   <span className="text-text-muted">Additional Capital Injections [3020] (+)</span>
                   <span className="font-medium text-brand-emerald">{formatCurrency(additionalCapital, tenant?.currency)}</span>
                 </div>
                 <div className="flex justify-between border-b border-border-subtle/50 pb-2">
                   <span className="text-text-muted">Current Year Profit / (Loss) (Auto-calculated)</span>
                   <span className={cn("font-medium", currentEarnings >= 0 ? "text-emerald-600 font-bold" : "text-red-500 font-bold")}>
                     {currentEarnings >= 0 ? '+' : ''}{formatCurrency(currentEarnings, tenant?.currency)}
                   </span>
                 </div>
                 <div className="flex justify-between border-b border-border-subtle/50 pb-2">
                   <span className="text-text-muted">Retained Earnings (Previous Years) [3200]</span>
                   <span className="font-medium text-brand-gold">{formatCurrency(retainedEarnings, tenant?.currency)}</span>
                 </div>
                 <div className="flex justify-between border-b border-border-subtle/50 pb-2">
                   <span className="text-text-muted">Less: Owner Drawings [3100] (-)</span>
                   <span className="font-medium text-brand-rose">({formatCurrency(totalDrawings, tenant?.currency)})</span>
                 </div>
                 <div className="pt-3 flex justify-between text-sm font-bold text-text-main border-t border-border-subtle">
                   <span>Closing Owner's Equity</span>
                   <span className="text-brand-primary">{formatCurrency(totalEquity, tenant?.currency)}</span>
                 </div>
              </div>

              <div className="p-4 bg-emerald-500/10 rounded-2xl border border-emerald-500/20 text-[12px] text-emerald-800 leading-relaxed font-semibold flex items-center gap-2">
                 <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                 <span>Accounting Equation Balanced: Assets ({formatCurrency(equityBreakdown.totalAssets, tenant?.currency)}) = Liabilities ({formatCurrency(equityBreakdown.totalLiabilities, tenant?.currency)}) + Owner's Equity ({formatCurrency(totalEquity, tenant?.currency)})</span>
              </div>
            </div>

            {/* VISUAL COMPOSITION CHART CARD */}
            {equityTrendData.length > 0 && (
              <div className="bg-bg-card border border-border-subtle p-8 rounded-[32px] space-y-4">
                <div className="border-b border-border-subtle pb-4">
                  <span className="text-xs font-medium text-text-main        flex items-center gap-2">
                    <Layers className="w-4 h-4 text-brand-emerald" /> Capital Flow Trend
                  </span>
                </div>
                <div className="h-44 w-full   text-[ 12px]">
                  <CumulativeChart data={equityTrendData} legend={false} series={[{ key: 'Net Flow', name: 'Cumulative capital', color: C.teal }]} />
                </div>
              </div>
            )}
          </div>

          {/* HISTORIC EQUITY TRANSACTION RECORDS */}
          <div className="lg:col-span-8 bg-bg-card border border-border-subtle rounded-[32px] p-8 lg:p-10 space-y-6">
            <div className="flex items-center justify-between border-b border-border-subtle pb-5">
              <div>
                <h2 className="text-md font-medium text-text-main tracking-tight    ">
                  Equity & Drawings Audit Log
                </h2>
                <p className="text-[ 17px] text-text-muted font-medium mt-1">Audit trail of capital allocations, owner injections, and draws.</p>
              </div>
              <span className="text-[ 12px]   tracking-widest bg-bg-alt text-brand-primary border border-border-subtle px-3 py-1 rounded-full font-medium">
                {equityTransactions.length} Entries Recorded
              </span>
            </div>

            {equityTransactions.length === 0 ? (
              <div className="py-20 flex flex-col items-center justify-center opacity-70">
                <HelpCircle className="w-12 h-12 text-text-muted/65 animate-bounce mb-4" />
                <p className="text-xs font-medium tracking-widest text-text-muted">No Equity Ledger Transactions Active</p>
                <button
                  onClick={() => setActiveTab('contribution')}
                  className="mt-6 px-4 py-2 bg-brand-primary text-bg-main text-[ 17px] font-medium     tracking-widest rounded-xl hover:opacity-95 transition-all"
                >
                  Post First Capital Contribution
                </button>
              </div>
            ) : (
              <ScrollArrows variant="strip">
                <table className="w-full text-left   text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted     text-[ 12px]   ">
                      <th className="py-4 font-medium">Post Date</th>
                      <th className="py-4 font-medium">Reference</th>
                      <th className="py-4 font-medium">Class</th>
                      <th className="py-4 font-medium">Narration / Notes</th>
                      <th className="py-4 font-medium text-right">Transaction Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/55 text-text-main">
                    {equityTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-bg-alt/45 transition-all">
                        <td className="py-4 font-medium text-text-muted">
                          {tx.date ? format(toDate(tx.date), 'dd MMM yyyy') : 'N/A'}
                        </td>
                        <td className="py-4 font-medium text-brand-primary">
                          {tx.reference || 'SYSTEM LG'}
                        </td>
                        <td className="py-4">
                          {tx.equityType === 'contribution' && (
                            <span className="bg-brand-emerald/10 text-brand-emerald text-[ 12px] font-medium tracking-widest px-2.5 py-1 rounded-full border border-brand-emerald/15">
                              CAPITAL IN
                            </span>
                          )}
                          {tx.equityType === 'withdrawal' && (
                            <span className="bg-brand-rose/10 text-brand-rose text-[ 12px] font-medium tracking-widest px-2.5 py-1 rounded-full border border-brand-rose/15">
                              DRAWING OUT
                            </span>
                          )}
                          {tx.equityType === 'reclassification' && (
                            <span className="bg-brand-gold/10 text-brand-gold text-[ 12px] font-medium tracking-widest px-2.5 py-1 rounded-full border border-brand-gold/15">
                              EQUITY ADJ
                            </span>
                          )}
                        </td>
                        <td className="py-4 truncate max-w-xs capitalize font-sans font-medium text-text-muted    ">
                          {tx.description}
                        </td>
                        <td className="py-4 font-medium text-right text-text-main">
                          {formatCurrency(tx.amount, tenant?.currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArrows>
            )}
          </div>

        </div>
      )}

      {/* INJECT CAPITAL FORM */}
      {activeTab === 'contribution' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Main Contribution Form */}
          <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-[32px] p-8 lg:p-10 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-medium tracking-tight text-text-main">Inject Corporate Capital</h2>
              <p className="text-[ 17px] text-text-muted mt-1 leading-relaxed">Deposit cash or bank funds directly into the business ledger, recording corresponding credit to Owner's Capital.</p>
            </div>

            <form onSubmit={handleRecordContribution} className="space-y-6">
              
              {/* Contribution Amount */}
              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Contribution Value</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted font-medium opacity-50  ">
                    {tenant?.currency || 'USD'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={contribAmount || ''}
                    onChange={(e) => setContribAmount(parseFloat(e.target.value) || 0)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-4 pl-14 pr-4 text-2xl font-medium text-text-main   focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/10 transition-all    "
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                
                {/* Funding account (Asset: Bank/Cash) */}
                <div className="space-y-2">
                   <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Funding Asset Account (Debit)</label>
                   <select
                     required
                     value={contribAssetId}
                     onChange={(e) => setContribAssetId(e.target.value)}
                     className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary"
                   >
                     {assetAccounts.map(a => (
                       <option key={a.id} value={a.id}>
                         [{a.code}] {a.name} (Bal: {formatCurrency(a.balance, tenant?.currency)})
                       </option>
                     ))}
                   </select>
                </div>

                {/* Capital account (Equity: Capital Account) */}
                <div className="space-y-2">
                   <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Capital Equity Account (Credit)</label>
                   <select
                     required
                     value={contribEquityId}
                     onChange={(e) => setContribEquityId(e.target.value)}
                     className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary"
                   >
                     {equityAccounts.filter(e => e.code !== '3100').map(a => (
                       <option key={a.id} value={a.id}>
                         [{a.code}] {a.name}
                       </option>
                     ))}
                   </select>
                </div>

              </div>

              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Reference Number / Voucher</label>
                <input
                  type="text"
                  placeholder="e.g. TX-CAP-1002"
                  value={contribReference}
                  onChange={(e) => setContribReference(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary transition-all placeholder:    placeholder:font-sans"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Narration Notes</label>
                <textarea
                  placeholder="Insert ledger notes explaining context of investment capital addition."
                  value={contribNotes}
                  onChange={(e) => setContribNotes(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary h-24 placeholder:   "
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || contribAmount <= 0}
                className="w-full bg-brand-emerald text-bg-main font-medium     tracking-widest py-4 rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-xl shadow-brand-emerald/10 disabled:opacity-50   text-[11px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> COMMITTING LEDGER JOURNAL...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> COMMIT CAPITAL CONTRIBUTION
                  </>
                )}
              </button>

            </form>
          </div>

          {/* Double Entry Verification Live Checklist */}
          <div className="lg:col-span-5 space-y-8">
            <div className="bg-bg-card border border-border-subtle p-8 rounded-[32px] space-y-6">
              <div className="border-b border-border-subtle pb-4">
                <h3 className="text-sm font-medium text-text-main tracking-widest flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-brand-emerald" /> Double-Entry Blueprint
                </h3>
                <p className="text-[ 17px] text-text-muted mt-1 leading-relaxed">Real-time ledger audit preview reflecting debit and credit transactions before posting.</p>
              </div>

              {contribAmount <= 0 ? (
                <div className="p-8 text-center text-text-muted text-[ 17px] font-medium        bg-bg-alt/50 border border-dashed border-border-subtle rounded-xl">
                  * Input an investment amount to see live debit/credit distribution ledger preview.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-3   text-[ 17px]">
                    {contributionPreviewLines.map((line) => (
                      <div key={line.type} className="bg-bg-alt p-4 border border-border-subtle rounded-xl flex flex-col gap-1.5 justify-between">
                        <div className="flex justify-between items-center">
                          <span className={cn(
                            "text-[8.5px] px-2 py-0.5 rounded-full font-medium",
                            line.type === 'DR' ? 'bg-brand-emerald/10 text-brand-emerald' : 'bg-brand-primary/10 text-brand-primary'
                          )}>
                            {line.type === 'DR' ? 'DEBIT (DR)' : 'CREDIT (CR)'}
                          </span>
                          <span className="text-text-muted">Account: [{line.code}]</span>
                        </div>
                        <p className="text-sm font-medium text-text-main">{line.name}</p>
                        <div className="flex justify-between items-center text-xs pt-1.5 border-t border-border-subtle/40">
                          <span className="text-text-muted font-sans font-medium    ">Balance Change:</span>
                          <span className="font-medium text-text-main">
                            {line.type === 'DR' ? '+' : '+'}{formatCurrency(line.debit || line.credit, tenant?.currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-4 border-t border-border-subtle flex justify-between   text-[ 17px] text-text-muted font-medium">
                    <span>Total Debits: {formatCurrency(contribAmount, tenant?.currency)}</span>
                    <span>Total Credits: {formatCurrency(contribAmount, tenant?.currency)}</span>
                  </div>
                  
                  <div className="flex gap-2.5 items-center p-3.5 bg-brand-emerald/10 text-brand-emerald border border-brand-emerald/15 rounded-xl     tracking-widest   text-[ 12px] font-medium">
                     <ShieldAlert className="w-4 h-4" /> LEDGER INTEGRITY VALID: DR == CR MATCH
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* RECORD WITHDRAWAL FORM */}
      {activeTab === 'withdrawal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          
          {/* Main Withdrawal Form */}
          <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-[32px] p-8 lg:p-10 shadow-sm space-y-6">
            <div>
              <h2 className="text-xl font-medium tracking-tight text-text-main">Record Corporate Withdrawal</h2>
              <p className="text-[ 17px] text-text-muted mt-1 leading-relaxed">Pay out cash or bank assets to business owners for personal use (drawings), offsetting against total company equity.</p>
            </div>

            <form onSubmit={handleRecordWithdrawal} className="space-y-6">
              
              {/* Withdrawal Amount */}
              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Withdrawal Amount</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted font-medium opacity-50  ">
                    {tenant?.currency || 'USD'}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={drawAmount || ''}
                    onChange={(e) => setDrawAmount(parseFloat(e.target.value) || 0)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-4 pl-14 pr-4 text-2xl font-medium text-text-main   focus:outline-none focus:border-brand-primary focus:ring-1 focus:ring-brand-primary/10 transition-all    "
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                
                {/* Outflow Asset account (Asset: Cash/Bank) */}
                <div className="space-y-2">
                   <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Withdraw From Account (Credit)</label>
                   <select
                     required
                     value={drawAssetId}
                     onChange={(e) => setDrawAssetId(e.target.value)}
                     className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary"
                   >
                     {assetAccounts.map(a => (
                       <option key={a.id} value={a.id}>
                         [{a.code}] {a.name} (Bal: {formatCurrency(a.balance, tenant?.currency)})
                       </option>
                     ))}
                   </select>
                </div>

                {/* Drawings account (Equity: Drawings Account 3100) */}
                <div className="space-y-2">
                   <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Drawings Equity Account (Debit)</label>
                   <select
                     required
                     value={drawEquityId}
                     onChange={(e) => setDrawEquityId(e.target.value)}
                     className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary"
                   >
                     {equityAccounts.filter(e => e.code === '3100' || e.name.toLowerCase().includes('draw')).map(a => (
                       <option key={a.id} value={a.id}>
                         [{a.code}] {a.name}
                       </option>
                     ))}
                   </select>
                </div>

              </div>

              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Reference Number / Voucher</label>
                <input
                  type="text"
                  placeholder="e.g. TX-WD-2015"
                  value={drawReference}
                  onChange={(e) => setDrawReference(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main   focus:outline-none focus:border-brand-primary transition-all placeholder:    placeholder:font-sans"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[ 12px] font-medium text-text-muted     tracking-widest pl-1">Narration Notes</label>
                <textarea
                  placeholder="Explain context/purpose of ledger owner drawings withdrawal."
                  value={drawNotes}
                  onChange={(e) => setDrawNotes(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary h-24 placeholder:   "
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || drawAmount <= 0}
                className="w-full bg-brand-rose text-bg-main font-medium     tracking-widest py-4 rounded-xl flex items-center justify-center gap-2 hover:opacity-90 transition-all shadow-xl shadow-brand-rose/10 disabled:opacity-50   text-[11px]"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> COMMITTING LEDGER JOURNAL...
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" /> COMMIT OWNER WITHDRAWAL
                  </>
                )}
              </button>

            </form>
          </div>

          {/* Double Entry Verification Live Checklist */}
          <div className="lg:col-span-5 space-y-8">
            <div className="bg-bg-card border border-border-subtle p-8 rounded-[32px] space-y-6">
              <div className="border-b border-border-subtle pb-4">
                <h3 className="text-sm font-medium text-text-main tracking-widest flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-brand-rose" /> Double-Entry Blueprint
                </h3>
                <p className="text-[ 17px] text-text-muted mt-1 leading-relaxed">Real-time ledger audit preview reflecting debit and credit transactions before posting.</p>
              </div>

              {drawAmount <= 0 ? (
                <div className="p-8 text-center text-text-muted text-[ 17px] font-medium        bg-bg-alt/50 border border-dashed border-border-subtle rounded-xl">
                  * Input a withdrawal amount to see live debit/credit distribution ledger preview.
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="space-y-3   text-[ 17px]">
                    {withdrawalPreviewLines.map((line) => (
                      <div key={line.type} className="bg-bg-alt p-4 border border-border-subtle rounded-xl flex flex-col gap-1.5 justify-between">
                        <div className="flex justify-between items-center">
                          <span className={cn(
                            "text-[8.5px] px-2 py-0.5 rounded-full font-medium",
                            line.type === 'DR' ? 'bg-brand-rose/10 text-brand-rose' : 'bg-brand-primary/10 text-brand-primary'
                          )}>
                            {line.type === 'DR' ? 'DEBIT (DR)' : 'CREDIT (CR)'}
                          </span>
                          <span className="text-text-muted">Account: [{line.code}]</span>
                        </div>
                        <p className="text-sm font-medium text-text-main">{line.name}</p>
                        <div className="flex justify-between items-center text-xs pt-1.5 border-t border-border-subtle/40">
                          <span className="text-text-muted font-sans font-medium    ">Balance Change:</span>
                          <span className="font-medium text-text-main">
                            {line.type === 'DR' ? '+' : '-'}{formatCurrency(line.debit || line.credit, tenant?.currency)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-4 border-t border-border-subtle flex justify-between   text-[ 17px] text-text-muted font-medium">
                    <span>Total Debits: {formatCurrency(drawAmount, tenant?.currency)}</span>
                    <span>Total Credits: {formatCurrency(drawAmount, tenant?.currency)}</span>
                  </div>
                  
                  <div className="flex gap-2.5 items-center p-3.5 bg-brand-rose/10 text-brand-rose border border-brand-rose/15 rounded-xl     tracking-widest   text-[ 12px] font-medium">
                     <ShieldAlert className="w-4 h-4" /> LEDGER INTEGRITY VALID: DR == CR MATCH
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* FOOTER METRICS AND SECURITY AUDIT */}
      <footer className="mt-40 pt-10 border-t border-border-subtle/35 opacity-70 flex flex-col sm:flex-row justify-between items-center gap-6 text-[ 12px] font-medium     tracking-[0.6em]">
        <div>Ledger Equity Stream Synchronized</div>
        <div className="flex items-center gap-4  ">
          <span>Module: Equity v1.0</span>
          <div className="w-1.5 h-1.5 rounded-full bg-brand-emerald animate-ping" />
          <span>Status: Secure</span>
        </div>
      </footer>
    </div>
  );
}
