import React, { useState, useEffect, useMemo } from 'react';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { postJournalEntry } from '../../lib/accounting-engine';
import { deduplicateAccounts, isLiquidPaymentAccount, getPaymentBlocker, hasFunds } from '../../lib/account-utils';
import { cn } from '../../lib/utils';
import { ArrowUpCircle, ArrowDownCircle, Plus } from 'lucide-react';

interface CashTransactionsProps {
  defaultType?: 'receipt' | 'payment';
}

export default function CashTransactions({ defaultType = 'receipt' }: CashTransactionsProps) {
  const { tenant, user } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();

  const [type, setType] = useState<'receipt' | 'payment'>(defaultType);
  const [cashAccountId, setCashAccountId] = useState('');
  const [otherAccountId, setOtherAccountId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState(`TX-${Date.now().toString().slice(-6)}`);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      return subscribeAccounts(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts]);

  const liquidAccounts = useMemo(
    () => deduplicateAccounts(accounts).filter(isLiquidPaymentAccount),
    [accounts]
  );

  const allActiveAccounts = useMemo(
    () => deduplicateAccounts(accounts),
    [accounts]
  );

  useEffect(() => {
    if (liquidAccounts.length > 0 && !cashAccountId) {
      const preferred = liquidAccounts.find(hasFunds) || liquidAccounts[0];
      if (preferred) setCashAccountId(preferred.id);
    }
  }, [liquidAccounts, cashAccountId]);

  const { addToast } = useUIStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !cashAccountId || !otherAccountId || !amount) return;

    if (cashAccountId === otherAccountId) {
      addToast('Settlement account and target account must be different.', 'error');
      return;
    }

    const selectedCashAcc = accounts.find(a => a.id === cashAccountId);
    const blocker = getPaymentBlocker({
      amount,
      outgoing: type === 'payment',
      account: selectedCashAcc
    });
    if (blocker) {
      addToast(blocker, 'error');
      return;
    }

    setIsProcessing(true);
    const amt = parseFloat(amount);

    const lines = type === 'receipt'
      ? [
          { accountId: cashAccountId, debit: amt, credit: 0 },
          { accountId: otherAccountId, debit: 0, credit: amt }
        ]
      : [
          { accountId: otherAccountId, debit: amt, credit: 0 },
          { accountId: cashAccountId, debit: 0, credit: amt }
        ];

    try {
      await postJournalEntry(tenant.id, {
        date: new Date(),
        reference,
        description: `${type === 'receipt' ? 'Receipt' : 'Payment'}: ${description}`,
        lines
      }, { id: user?.uid || 'system', email: user?.email || 'system', role: user?.role });

      setAmount('');
      setDescription('');
      setReference(`TX-${Date.now().toString().slice(-6)}`);
      addToast(`${type === 'receipt' ? 'Receipt' : 'Payment'} recorded successfully.`, 'success');
    } catch (error: any) {
      console.error(error);
      addToast(error?.message || 'Failed to record transaction', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const currencyLabel = tenant?.currency || 'USD';

  return (
    <div className="max-w-4xl mx-auto space-y-5 pb-12 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card p-5 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <span className="text-xs font-medium text-emerald-600">Cash Vouchers</span>
          <h1 className="text-xl font-semibold text-text-main tracking-tight font-display">
            Cash Transactions
          </h1>
        </div>

        <div className="flex bg-bg-alt p-1 rounded-xl gap-1 border border-border-subtle shrink-0">
          <button
            type="button"
            onClick={() => setType('receipt')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
              type === 'receipt' ? "bg-bg-card text-emerald-600 border border-border-subtle shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            Receipt In
          </button>
          <button
            type="button"
            onClick={() => setType('payment')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer",
              type === 'payment' ? "bg-bg-card text-rose-600 border border-border-subtle shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            Payment Out
          </button>
        </div>
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden p-5 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-muted block">Cash / Bank Account</label>
              <select
                className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-3 font-medium text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-xs cursor-pointer"
                value={cashAccountId}
                onChange={e => setCashAccountId(e.target.value)}
                required
              >
                <option value="">Select account...</option>
                {liquidAccounts.map(a => (
                  <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-muted block">Target Account</label>
              <select
                className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-3 font-medium text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-xs cursor-pointer"
                value={otherAccountId}
                onChange={e => setOtherAccountId(e.target.value)}
                required
              >
                <option value="">Select account...</option>
                {allActiveAccounts.filter(a => a.id !== cashAccountId).map(a => (
                  <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-muted block">Reference</label>
              <input
                className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-3 font-medium text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-xs"
                value={reference}
                onChange={e => setReference(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text-muted block">Amount ({currencyLabel})</label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-text-muted">{currencyLabel}</span>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-14 pr-4 py-3 font-semibold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-sm font-mono"
                  placeholder="0.00"
                  value={amount}
                  onChange={e => setAmount(e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-text-muted block">Description</label>
            <textarea
              className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-3 font-medium text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-xs h-24 resize-none"
              placeholder="Enter transaction details..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              required
            />
          </div>

          <button
            type="submit"
            disabled={isProcessing}
            className={cn(
              "w-full py-3.5 rounded-xl font-semibold text-xs text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50",
              type === 'receipt' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
            )}
          >
            {type === 'receipt' ? <ArrowUpCircle className="w-4 h-4" /> : <ArrowDownCircle className="w-4 h-4" />}
            {isProcessing ? 'Saving...' : type === 'receipt' ? 'Record Receipt' : 'Record Payment'}
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: 'Bank Interest' },
          { label: 'Owner Capital' },
          { label: 'Loan Repayment' }
        ].map(sh => (
          <button
            key={sh.label}
            type="button"
            onClick={() => setDescription(sh.label)}
            className="p-3.5 bg-bg-card border border-border-subtle rounded-xl flex items-center gap-2.5 hover:border-brand-primary transition-all group shadow-xs cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-bg-alt flex items-center justify-center group-hover:bg-brand-primary group-hover:text-white transition-all text-text-muted">
              <Plus className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-medium text-text-muted group-hover:text-text-main">{sh.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

