import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { recordTransfer } from '../../lib/accounting-engine';
import { 
  ArrowRightLeft, 
  CreditCard, 
  RefreshCw, 
  Info, 
  CheckCircle2, 
  Wallet, 
  Building2, 
  ArrowDownRight, 
  ArrowUpRight,
  History,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import { cn, formatCurrency } from '../../lib/utils';
import { ChartCard, DoughnutChart, HorizontalBarChart, C } from '../../components/charts';
import { deduplicateAccounts, isLiquidPaymentAccount, hasFunds } from '../../lib/account-utils';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';

import ScrollArrows from '../../components/ScrollArrows';
export default function Transfers() {
  const { tenant, user } = useAuthStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { addToast } = useUIStore();
  
  const hasAccess = user?.role === 'admin' || user?.role === 'owner' || user?.role === 'accountant';
  
  const [amount, setAmount] = useState<number | ''>('');
  const [fromAccountId, setFromAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [memo, setMemo] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [success, setSuccess] = useState(false);
  const [mode, setMode] = useState<'liquid' | 'all'>('liquid');
  const [historyFilter, setHistoryFilter] = useState('');

  useEffect(() => {
    if (tenant?.id) {
      const unsubAcc = subscribeAccounts(tenant.id);
      const unsubEnt = subscribeEntries(tenant.id);
      return () => {
        unsubAcc();
        unsubEnt();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries]);

  // All deduplicated accounts
  const dedupedAccounts = useMemo(() => deduplicateAccounts(accounts), [accounts]);

  // Liquid Asset accounts (Cash, Bank, Wallets)
  const liquidAccounts = useMemo(() => {
    return dedupedAccounts.filter(isLiquidPaymentAccount);
  }, [dedupedAccounts]);

  // Selectable accounts based on transfer mode
  const availableAccounts = mode === 'liquid' ? liquidAccounts : dedupedAccounts;

  // Key system cash drawer and bank accounts
  const cashDrawerAccount = useMemo(() => {
    return liquidAccounts.find(a => 
      a.code === '1001' || 
      a.name.toLowerCase().includes('cash drawer') || 
      a.name.toLowerCase().includes('cash in hand') ||
      a.name.toLowerCase().includes('counter cash') ||
      a.name.toLowerCase().includes('pos cash')
    );
  }, [liquidAccounts]);

  const bankAccount = useMemo(() => {
    return liquidAccounts.find(a => 
      a.code === '1010' || 
      a.name.toLowerCase().includes('bank') || 
      a.name.toLowerCase().includes('checking')
    );
  }, [liquidAccounts]);

  // Selected accounts objects
  const selectedFrom = useMemo(() => dedupedAccounts.find(a => a.id === fromAccountId), [dedupedAccounts, fromAccountId]);
  const selectedTo = useMemo(() => dedupedAccounts.find(a => a.id === toAccountId), [dedupedAccounts, toAccountId]);

  // Quick preset apply
  const applyPreset = (preset: 'drawer-to-bank' | 'bank-to-drawer') => {
    if (preset === 'drawer-to-bank') {
      if (cashDrawerAccount) setFromAccountId(cashDrawerAccount.id);
      if (bankAccount) setToAccountId(bankAccount.id);
      setMemo('Cash Drawer deposit to Main Bank');
    } else if (preset === 'bank-to-drawer') {
      if (bankAccount) setFromAccountId(bankAccount.id);
      if (cashDrawerAccount) setToAccountId(cashDrawerAccount.id);
      setMemo('Bank withdrawal to Cash Drawer / Petty Cash');
    }
  };

  // Projected balances
  const numAmount = Number(amount) || 0;
  const fromCurrentBal = selectedFrom?.balance ?? 0;
  const toCurrentBal = selectedTo?.balance ?? 0;
  const fromProjectedBal = fromCurrentBal - numAmount;
  const toProjectedBal = toCurrentBal + numAmount;
  const isOverdrawn = numAmount > 0 && fromCurrentBal < numAmount;

  // Filter transfer entries
  const transferEntries = useMemo(() => {
    return entries.filter(e => {
      const isTransfer = (e.description || '').toLowerCase().includes('transfer') || 
                         (e.reference || '').toLowerCase().includes('tr-') ||
                         (e.reference || '').toLowerCase().includes('transfer');
      if (!isTransfer) return false;
      if (!historyFilter) return true;
      const term = historyFilter.toLowerCase();
      return (
        (e.description || '').toLowerCase().includes(term) ||
        (e.reference || '').toLowerCase().includes(term) ||
        e.lines?.some(l => (l.accountName || '').toLowerCase().includes(term))
      );
    }).slice(0, 30);
  }, [entries, historyFilter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !fromAccountId || !toAccountId || Number(numAmount.toFixed(2)) <= 0) {
      addToast("Please choose both accounts and enter an amount greater than zero.", "error");
      return;
    }
    if (fromAccountId === toAccountId) {
      addToast("Source and destination accounts must be different.", "error");
      return;
    }

    if (selectedFrom && selectedFrom.type === 'asset' && fromCurrentBal < numAmount) {
      addToast(`Cannot transfer: Not enough money in "${selectedFrom.name}". Available: ${formatCurrency(fromCurrentBal, tenant?.currency || 'USD')}`, "error");
      return;
    }

    setIsProcessing(true);
    const path = `tenants/${tenant.id}/journalEntries`;
    try {
      await recordTransfer(tenant.id, {
        amount: numAmount,
        fromAccountId,
        toAccountId,
        memo: memo || `Transfer from ${selectedFrom?.name} to ${selectedTo?.name}`
      }, { id: user?.uid || 'system', email: user?.email || 'admin@accufast.com' });
      
      setAmount('');
      setMemo('');
      setSuccess(true);
      addToast("Funds transferred successfully and journal entry posted.", "success");
      setTimeout(() => setSuccess(false), 5000);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  const transferCharts = useMemo(() => {
    const rows = liquidAccounts.map((a: any) => ({ name: a.name, value: Math.max(0, a.balance || 0) })).filter((a: any) => a.value > 0);
    return { rows };
  }, [liquidAccounts]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-20 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-brand-primary rounded-xl flex items-center justify-center text-white shadow-xs shrink-0">
            <ArrowRightLeft className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
              Fund Transfers
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Transfer funds between cash drawers, till registers, and bank accounts.
            </p>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="flex bg-bg-alt p-1 rounded-xl border border-border-subtle text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setMode('liquid')}
            className={cn(
              "px-3.5 py-1.5 rounded-lg transition-all cursor-pointer",
              mode === 'liquid' ? "bg-brand-primary text-white shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            Cash & Bank
          </button>
          <button
            type="button"
            onClick={() => setMode('all')}
            className={cn(
              "px-3.5 py-1.5 rounded-lg transition-all cursor-pointer",
              mode === 'all' ? "bg-brand-primary text-white shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            All Accounts
          </button>
        </div>
      </div>

      {transferCharts.rows.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <ChartCard title="Liquidity Split" subtitle="Cash, bank and wallet balances" badge="Doughnut">
            <DoughnutChart data={transferCharts.rows} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Balances by Account" subtitle="Where money sits" badge="Ranked">
            <HorizontalBarChart data={transferCharts.rows} yWidth={110} />
          </ChartCard>
        </div>
      )}

      {/* Quick Presets Banner */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => applyPreset('drawer-to-bank')}
          className="flex items-center justify-between p-4 rounded-2xl bg-bg-card border border-border-subtle hover:border-brand-primary/40 hover:bg-bg-alt/50 transition-all text-left group shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-text-main">Deposit Cash Drawer to Bank</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-500 opacity-80" />
              </div>
              <p className="text-[11px] text-text-muted">
                Transfer daily counter / till cash to bank ({formatCurrency(cashDrawerAccount?.balance || 0, tenant?.currency)})
              </p>
            </div>
          </div>
          <ArrowRightLeft className="w-4 h-4 text-text-muted group-hover:text-brand-primary group-hover:translate-x-0.5 transition-all" />
        </button>

        <button
          type="button"
          onClick={() => applyPreset('bank-to-drawer')}
          className="flex items-center justify-between p-4 rounded-2xl bg-bg-card border border-border-subtle hover:border-brand-primary/40 hover:bg-bg-alt/50 transition-all text-left group shadow-xs cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-text-main">Withdraw Bank to Cash Drawer</span>
              </div>
              <p className="text-[11px] text-text-muted">
                Replenish register float or petty cash ({formatCurrency(bankAccount?.balance || 0, tenant?.currency)})
              </p>
            </div>
          </div>
          <ArrowRightLeft className="w-4 h-4 text-text-muted group-hover:text-brand-primary group-hover:translate-x-0.5 transition-all" />
        </button>
      </div>

      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/20 p-4 rounded-2xl flex items-center gap-3 text-emerald-600 animate-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span className="text-xs font-bold">Funds transferred successfully and double-entry transaction posted.</span>
        </div>
      )}

      {/* Main Form & Live Balance Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-8">
        <div className="lg:col-span-3">
          <div className="bg-bg-card p-6 sm:p-8 rounded-3xl border border-border-subtle shadow-xs">
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Amount Input with Shortcuts */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider pl-1">
                    Transfer Amount
                  </label>
                  {selectedFrom && selectedFrom.balance > 0 && (
                    <div className="flex items-center gap-1 text-[10px]">
                      <span className="text-text-muted font-medium">Quick %:</span>
                      {[0.25, 0.5, 0.75, 1].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setAmount(Math.round(selectedFrom.balance * pct * 100) / 100)}
                          className="px-2 py-0.5 rounded bg-bg-alt hover:bg-brand-primary/10 hover:text-brand-primary border border-border-subtle font-mono text-[10px] font-semibold text-text-muted cursor-pointer transition-colors"
                        >
                          {pct === 1 ? '100% (All)' : `${pct * 100}%`}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted font-bold text-sm">
                    {tenant?.currency || 'PKR'}
                  </span>
                  <input 
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    className="w-full bg-bg-alt border border-border-subtle rounded-2xl py-4 pl-16 pr-4 text-2xl font-bold text-text-main font-mono focus:outline-none focus:border-brand-primary transition-all"
                    placeholder="0.00"
                    value={amount}
                    onChange={e => setAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                  />
                </div>
              </div>

              {/* Source and Destination Accounts */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                {/* Source Account */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider pl-1 flex items-center gap-1.5">
                    <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
                    Source (Transfer From)
                  </label>
                  <select 
                    required
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-3.5 text-xs text-text-main font-medium focus:outline-none focus:border-brand-primary cursor-pointer"
                    value={fromAccountId}
                    onChange={e => setFromAccountId(e.target.value)}
                  >
                    <option value="">-- Select Source Account --</option>
                    {availableAccounts.map(a => (
                      <option key={a.id} value={a.id} disabled={!hasFunds(a)}>
                        [{a.code}] {a.name} ({formatCurrency(a.balance, tenant?.currency)}){!hasFunds(a) ? ' – no balance' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Destination Account */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider pl-1 flex items-center gap-1.5">
                    <ArrowDownRight className="w-3.5 h-3.5 text-emerald-500" />
                    Destination (Transfer To)
                  </label>
                  <select 
                    required
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-3.5 text-xs text-text-main font-medium focus:outline-none focus:border-brand-primary cursor-pointer"
                    value={toAccountId}
                    onChange={e => setToAccountId(e.target.value)}
                  >
                    <option value="">-- Select Destination Account --</option>
                    {availableAccounts.map(a => (
                      <option key={a.id} value={a.id}>
                        [{a.code}] {a.name} ({formatCurrency(a.balance, tenant?.currency)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Overdrawn Warning */}
              {isOverdrawn && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl flex items-center gap-2 text-rose-600 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>
                    Cannot transfer: Not enough money in source account. Available: {formatCurrency(fromCurrentBal, tenant?.currency)}.
                  </span>
                </div>
              )}

              {/* Transaction Memo */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-main pl-1">
                  Note / Memo
                </label>
                <input 
                  type="text"
                  placeholder="e.g. Deposit to bank, Transfer to petty cash"
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  value={memo}
                  onChange={e => setMemo(e.target.value)}
                />
              </div>

              <button
                type="submit"
                disabled={isProcessing || !hasAccess || !fromAccountId || !toAccountId || Number(numAmount.toFixed(2)) <= 0 || isOverdrawn}
                className="w-full bg-brand-primary text-white font-semibold py-3.5 rounded-xl flex items-center justify-center gap-2 hover:bg-brand-primary/90 transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer text-sm"
              >
                <RefreshCw className={cn("w-4 h-4", isProcessing && "animate-spin")} />
                {isProcessing ? 'Processing Transfer...' : isOverdrawn ? 'Insufficient Funds' : 'Transfer Money'}
              </button>
            </form>
          </div>
        </div>

        {/* Live Balance Impact Preview Card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-bg-card text-text-main p-6 rounded-3xl border border-border-subtle shadow-xs space-y-5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-muted flex items-center gap-2">
              <Info className="w-4 h-4 text-brand-primary" />
              Live Impact Simulation
            </h2>

            {/* Source preview */}
            <div className="p-4 bg-bg-alt rounded-2xl border border-border-subtle space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted font-medium">Source Account</span>
                <span className="font-bold text-text-main truncate max-w-[150px]">{selectedFrom?.name || 'None Selected'}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-border-subtle">
                <span className="text-text-muted">Current Balance</span>
                <span className="font-mono font-semibold text-text-main">{formatCurrency(fromCurrentBal, tenant?.currency)}</span>
              </div>
              {numAmount > 0 && selectedFrom && (
                <div className="flex items-center justify-between text-xs pt-1 border-t border-dashed border-border-subtle">
                  <span className="text-rose-500 font-medium">Projected Balance</span>
                  <span className={cn("font-mono font-bold", fromProjectedBal < 0 ? "text-rose-600" : "text-text-main")}>
                    {formatCurrency(fromProjectedBal, tenant?.currency)}
                  </span>
                </div>
              )}
            </div>

            {/* Destination preview */}
            <div className="p-4 bg-bg-alt rounded-2xl border border-border-subtle space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted font-medium">Destination Account</span>
                <span className="font-bold text-text-main truncate max-w-[150px]">{selectedTo?.name || 'None Selected'}</span>
              </div>
              <div className="flex items-center justify-between text-xs pt-1 border-t border-border-subtle">
                <span className="text-text-muted">Current Balance</span>
                <span className="font-mono font-semibold text-text-main">{formatCurrency(toCurrentBal, tenant?.currency)}</span>
              </div>
              {numAmount > 0 && selectedTo && (
                <div className="flex items-center justify-between text-xs pt-1 border-t border-dashed border-border-subtle">
                  <span className="text-emerald-500 font-medium">Projected Balance</span>
                  <span className="font-mono font-bold text-emerald-600">
                    {formatCurrency(toProjectedBal, tenant?.currency)}
                  </span>
                </div>
              )}
            </div>

            <div className="p-3.5 bg-brand-primary/5 rounded-2xl border border-brand-primary/10 text-[11px] text-text-muted space-y-1">
              <p className="font-semibold text-text-main">Automatic General Ledger Audit</p>
              <p>
                Every transfer automatically records balanced debit and credit entries in your journal and updates financial statements in real time.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Transfer History Table */}
      <div className="bg-bg-card rounded-3xl border border-border-subtle shadow-xs overflow-hidden">
        <div className="p-5 border-b border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-brand-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">Recent Transfer History</h3>
            <span className="text-[10px] text-text-muted font-mono bg-bg-alt px-2 py-0.5 rounded-full border border-border-subtle">
              {transferEntries.length} Records
            </span>
          </div>
          <input 
            type="text"
            placeholder="Search transfer history..."
            value={historyFilter}
            onChange={e => setHistoryFilter(e.target.value)}
            className="px-3 py-1.5 text-xs bg-bg-alt border border-border-subtle rounded-xl focus:outline-none focus:border-brand-primary w-full sm:w-64"
          />
        </div>

        <ScrollArrows variant="strip">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-bg-alt border-b border-border-subtle text-text-muted text-[10px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4 text-left">Date</th>
                <th className="py-3 px-4 text-left">Description</th>
                <th className="py-3 px-4 text-left">Source Account</th>
                <th className="py-3 px-4 text-left">Destination</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle font-medium">
              {transferEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-text-muted">
                    No transfer transactions found. Transfer funds above to begin your audit log.
                  </td>
                </tr>
              ) : (
                transferEntries.map(e => {
                  const outLine = e.lines?.find(l => l.credit > 0);
                  const inLine = e.lines?.find(l => l.debit > 0);
                  const transferAmt = outLine?.credit || inLine?.debit || 0;
                  const dateStr = e.date?.toDate ? e.date.toDate().toLocaleDateString() : 'Recent';

                  return (
                    <tr key={e.id} className="hover:bg-bg-alt/50 transition-colors">
                      <td className="py-3 px-4 text-text-muted font-mono">{dateStr}</td>
                      <td className="py-3 px-4 text-text-main font-semibold">{e.description}</td>
                      <td className="py-3 px-4 text-rose-500 font-medium">
                        {outLine?.accountName || 'Source'}
                      </td>
                      <td className="py-3 px-4 text-emerald-600 font-medium">
                        {inLine?.accountName || 'Destination'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-text-main">
                        {formatCurrency(transferAmt, tenant?.currency)}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 uppercase">
                          Posted
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
