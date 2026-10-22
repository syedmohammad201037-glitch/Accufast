import React, { useState, useEffect } from 'react';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useUIStore } from '../../store/useUIStore';
import { postJournalEntry } from '../../lib/accounting-engine';
import { formatCurrency, cn } from '../../lib/utils';
import { Wallet, ArrowUpCircle, ArrowDownCircle, CheckCircle, Plus } from 'lucide-react';

interface CashTransactionsProps {
  defaultType?: 'receipt' | 'payment';
}

export default function CashTransactions({ defaultType = 'receipt' }: CashTransactionsProps) {
  const { tenant } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();

  const [type, setType] = useState<'receipt' | 'payment'>(defaultType);
  const [cashAccountId, setCashAccountId] = useState('');
  const [otherAccountId, setOtherAccountId] = useState('');
  const [contactId, setContactId] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState(`TX-${Date.now().toString().slice(-6)}`);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      subscribeAccounts(tenant.id);
      subscribeContacts(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts, subscribeContacts]);

  useEffect(() => {
    // Auto-select first cash/bank account
    const defaultAccount = accounts.find(a => a.name.toLowerCase().includes('cash') || a.code.startsWith('101'));
    if (defaultAccount && !cashAccountId) setCashAccountId(defaultAccount.id);
  }, [accounts, cashAccountId]);

  const { addToast } = useUIStore();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !cashAccountId || !otherAccountId || !amount) return;

    setIsProcessing(true);
    const amt = parseFloat(amount);
    
    // Receipt: Cash/Bank (Debit) & Revenue/Equity/Liability (Credit)
    // Payment: Expense/Asset/Liability (Debit) & Cash/Bank (Credit)
    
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
        description: `${type.toUpperCase()}: ${description}`,
        lines
      });
      
      setAmount('');
      setDescription('');
      setReference(`TX-${Date.now().toString().slice(-6)}`);
      addToast(`${type.toUpperCase()} recorded successfully!`, 'success');
    } catch (error) {
      console.error(error);
      addToast('Failed to record transaction', 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12 animate-in fade-in duration-300">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              Cash Vouchers
            </span>
            <span className="text-xs text-text-muted font-medium">• Direct Receipts & Payments</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
            Cash Transactions
          </h1>
          <p className="text-xs text-text-muted font-medium">Record direct cash receipts and cash disbursements with automated ledger entries.</p>
        </div>

        <div className="flex bg-bg-alt p-1.5 rounded-xl gap-1 border border-border-subtle shrink-0">
          <button 
            type="button"
            onClick={() => setType('receipt')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer",
              type === 'receipt' ? "bg-bg-card text-emerald-600 border border-border-subtle shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            Receipt In
          </button>
          <button 
            type="button"
            onClick={() => setType('payment')}
            className={cn(
              "px-4 py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer",
              type === 'payment' ? "bg-bg-card text-rose-600 border border-border-subtle shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            Payment Out
          </button>
        </div>
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-3xl shadow-sm overflow-hidden p-6 md:p-8">
        <form onSubmit={handleSubmit} className="space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">Settlement Account</label>
              <select 
                className="w-full bg-bg-alt border-none rounded-2xl px-5 py-4 font-bold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-sm appearance-none cursor-pointer"
                value={cashAccountId}
                onChange={e => setCashAccountId(e.target.value)}
                required
              >
                {accounts.filter(a => a.name.toLowerCase().includes('cash') || a.code.startsWith('101') || a.name.toLowerCase().includes('bank')).map(a => (
                  <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                ))}
              </select>
            </div>
 
            <div className="space-y-4">
              <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">Target Account (Contra)</label>
              <select 
                className="w-full bg-bg-alt border-none rounded-2xl px-5 py-4 font-bold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-sm appearance-none cursor-pointer"
                value={otherAccountId}
                onChange={e => setOtherAccountId(e.target.value)}
                required
              >
                <option value="">Select Account...</option>
                {accounts.map(a => (
                  <option key={a.id} value={a.id}>{a.code} - {a.name}</option>
                ))}
              </select>
            </div>
          </div>
 
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
             <div className="space-y-4">
               <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">Reference Signal</label>
               <input 
                 className="w-full bg-bg-alt border-none rounded-2xl px-5 py-4 font-bold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-sm"
                 value={reference}
                 onChange={e => setReference(e.target.value)}
                 required
               />
             </div>
 
             <div className="space-y-4">
               <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">Amount (Base Currency)</label>
               <div className="relative">
                 <span className="absolute left-5 top-1/2 -translate-y-1/2 font-bold text-text-muted opacity-40">PKR</span>
                 <input 
                   type="number"
                   step="0.01"
                   className="w-full bg-bg-alt border-none rounded-2xl pl-16 pr-5 py-4 font-bold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-lg tracking-tight"
                   placeholder="0.00"
                   value={amount}
                   onChange={e => setAmount(e.target.value)}
                   required
                 />
               </div>
             </div>
          </div>
 
          <div className="space-y-4">
            <label className="text-[11px] font-bold text-text-muted uppercase tracking-wider block">Narrative / Description</label>
            <textarea 
              className="w-full bg-bg-alt border-none rounded-2xl px-5 py-4 font-bold text-text-main focus:ring-2 focus:ring-brand-primary transition-all text-sm h-32"
              placeholder="Record the purpose of this settlement..."
              value={description}
              onChange={e => setDescription(e.target.value)}
              required
            />
          </div>
 
          <button 
            type="submit"
            disabled={isProcessing}
            className={`w-full py-5 rounded-2xl font-bold uppercase tracking-widest text-white shadow-2xl transition-all flex items-center justify-center gap-3 ${type === 'receipt' ? 'bg-emerald-600 shadow-emerald-200/50 hover:bg-emerald-500' : 'bg-red-600 shadow-red-200/50 hover:bg-red-500'} disabled:opacity-50`}
          >
            {type === 'receipt' ? <ArrowUpCircle className="w-5 h-5" /> : <ArrowDownCircle className="w-5 h-5" />}
            {isProcessing ? 'SYNCHRONIZING...' : `EXECUTE ${type.toUpperCase()}`}
          </button>
        </form>
      </div>
 
      <div className="mt-8 grid grid-cols-3 gap-6">
        {[
          { label: 'Bank Interest', icon: Plus },
          { label: 'Owner Capital', icon: Plus },
          { label: 'Loan Repayment', icon: Plus }
        ].map(sh => (
          <button 
            key={sh.label}
            onClick={() => setDescription(sh.label)}
            className="p-4 bg-bg-card border border-border-subtle rounded-2xl flex items-center gap-3 hover:border-brand-primary transition-all group shadow-sm"
          >
            <div className="w-8 h-8 rounded-lg bg-bg-alt flex items-center justify-center group-hover:bg-brand-primary group-hover:text-(--on-primary) transition-all text-text-muted">
              <sh.icon className="w-4 h-4" />
            </div>
            <span className="text-[11px] font-bold text-text-muted uppercase tracking-wider group-hover:text-text-main">{sh.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
