import React, { useEffect, useState, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { ChartCard, DoughnutChart, WaterfallChart, RadarChart, HorizontalBarChart, C } from '../../components/charts';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  BookOpen, Plus, Trash2, TrendingUp, TrendingDown, Landmark, Wallet, 
  Scale, X, Edit3, SlidersHorizontal, Search, Lock, Download, RefreshCw,
  CheckCircle2, AlertCircle, Building2, ShoppingBag, ShieldCheck
} from 'lucide-react';
import OpeningBalanceAdjustmentModal from '../../components/OpeningBalanceAdjustmentModal';
import { formatCurrency, cn } from '../../lib/utils';
import { exportToCSV } from '../../lib/export-utils';
import { AccountType } from '../../types';
import type { Account } from '../../types';
import { db } from '../../lib/firebase';
import { collection, addDoc, doc, serverTimestamp, updateDoc, onSnapshot } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { recalculateAccountBalances } from '../../lib/accounting-engine';
import { isARAccount, getAccountDisplayName } from '../../lib/account-utils';

import ScrollArrows from '../../components/ScrollArrows';
const TypeIcons: Record<AccountType, any> = {
  [AccountType.ASSET]: TrendingUp,
  [AccountType.LIABILITY]: TrendingDown,
  [AccountType.EQUITY]: Scale,
  [AccountType.INCOME]: Wallet,
  [AccountType.EXPENSE]: Landmark,
};

const TypeColors: Record<AccountType, { bg: string, text: string, border: string }> = {
  [AccountType.ASSET]: { bg: 'bg-emerald-500/10', text: 'text-emerald-500', border: 'border-emerald-500/20' },
  [AccountType.LIABILITY]: { bg: 'bg-amber-500/10', text: 'text-amber-500', border: 'border-amber-500/20' },
  [AccountType.EQUITY]: { bg: 'bg-purple-500/10', text: 'text-purple-500', border: 'border-purple-500/20' },
  [AccountType.INCOME]: { bg: 'bg-blue-500/10', text: 'text-blue-500', border: 'border-blue-500/20' },
  [AccountType.EXPENSE]: { bg: 'bg-rose-500/10', text: 'text-rose-500', border: 'border-rose-500/20' },
};

export default function ChartOfAccounts() {
  const { tenant, user } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [isAdjustingOpening, setIsAdjustingOpening] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isRecalculating, setIsRecalculating] = useState(false);

  // Sales subscription for accurate A/R tracking
  const [sales, setSales] = useState<any[]>([]);

  const [newAccount, setNewAccount] = useState<{
    code: string;
    name: string;
    type: AccountType;
    assetClass?: 'current' | 'other';
  }>({
    code: '',
    name: '',
    type: AccountType.ASSET,
    assetClass: 'current'
  });

  const [editForm, setEditForm] = useState<{
    code: string;
    name: string;
    type: AccountType;
    assetClass?: 'current' | 'other';
  }>({ code: '', name: '', type: AccountType.ASSET, assetClass: 'current' });

  useEffect(() => {
    if (tenant?.id) {
      return subscribeAccounts(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts]);

  // Subscribe to sales for realtime receivables balance verification
  useEffect(() => {
    if (!tenant?.id) return;
    const unsub = onSnapshot(collection(db, 'tenants', tenant.id, 'sales'), (snapshot) => {
      const list: any[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (!data.isDeleted && !data.deleted && !data.isVoided) {
          list.push({ id: docSnap.id, ...data });
        }
      });
      setSales(list);
    });
    return () => unsub();
  }, [tenant?.id]);

  // Automatic reconciliation on mount to heal misattributed COGS/Rent balances in Firestore
  // Only owners/admins/accountants trigger it, at most once per 10 minutes per business, and it now writes only the
  // balances that really changed. (Previously every visitor rewrote every balance on every visit.)
  useEffect(() => {
    if (!tenant?.id) return;
    if (!['owner', 'admin', 'accountant', 'superadmin'].includes(String(user?.role || '').toLowerCase())) return;
    const key = `coa_auto_rebuild_${tenant.id}`;
    let last = 0;
    try { last = Number(localStorage.getItem(key) || 0); } catch { /* storage unavailable */ }
    if (Date.now() - last < 10 * 60 * 1000) return;
    try { localStorage.setItem(key, String(Date.now())); } catch { /* ignore */ }
    recalculateAccountBalances(tenant.id)
      .then((r: any) => {
        if (r && (r.changedAccounts || r.changedContacts)) {
          addToast(`Balances re-synced from the ledger (${r.changedAccounts} account(s), ${r.changedContacts} customer/supplier balance(s) corrected).`, 'success');
        }
      })
      .catch(err => { console.warn('Auto-reconcile notice:', err); });
  }, [tenant?.id, user?.role]);

  // Outstanding Receivables from Sales invoices
  const calculatedReceivables = useMemo(() => {
    return sales.reduce((sum, s) => {
      if (s.amountDue !== undefined && s.amountDue !== null) {
        return sum + Number(s.amountDue || 0);
      }
      if (s.paymentStatus === 'unpaid' || s.paymentMethod === 'credit') {
        return sum + Number(s.total || s.totalAmount || 0);
      }
      if (s.paymentStatus === 'partial' || s.paymentStatus === 'partially_paid') {
        return sum + Math.max(0, Number(s.total || s.totalAmount || 0) - Number(s.amountPaid || 0));
      }
      return sum;
    }, 0);
  }, [sales]);

  const activeAccounts = useMemo(() => {
    return accounts
      .filter(a => !a.isDeleted && !(a as any).deleted)
      .map(a => {
        let t = (a.type || 'asset').toLowerCase();
        if (t === 'revenue') t = 'income';
        
        // Show the ledger balance exactly as stored — the same number Balance Sheet, Trial Balance and Dashboard use.
        // (A previous override replaced a zero Accounts Receivable balance with the sum of open invoices, which made
        //  this page disagree with every other page. Use "Recalculate" to re-sync the stored balance instead.)
        const bal = Number(a.balance || 0);

        return {
          ...a,
          type: t as AccountType,
          balance: bal
        };
      });
  }, [accounts]);

  // Compact Totals for KPI strip
  const totals = useMemo(() => {
    const res = {
      assets: 0,
      liabilities: 0,
      equity: 0,
      income: 0,
      expenses: 0
    };
    activeAccounts.forEach(a => {
      const b = Number(a.balance || 0); // signed, like Balance Sheet / Trial Balance (no Math.abs)
      if (a.type === AccountType.ASSET) res.assets += b;
      else if (a.type === AccountType.LIABILITY) res.liabilities += b;
      else if (a.type === AccountType.EQUITY) res.equity += b;
      else if (a.type === AccountType.INCOME) res.income += b;
      else if (a.type === AccountType.EXPENSE) res.expenses += b;
    });
    return res;
  }, [activeAccounts]);

  const filteredAccounts = useMemo(() => {
    let list = activeAccounts;
    if (selectedType !== 'all') {
      list = list.filter(a => a.type === selectedType);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(a => a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
    }
    return list;
  }, [activeAccounts, selectedType, searchQuery]);

  const grouped = useMemo(() => {
    return filteredAccounts.reduce((acc, curr) => {
      if (!acc[curr.type]) acc[curr.type] = [];
      acc[curr.type].push(curr);
      return acc;
    }, {} as Record<AccountType, typeof accounts>);
  }, [filteredAccounts]);

  const handleRecalculate = async () => {
    if (!tenant?.id) return;
    setIsRecalculating(true);
    try {
      await recalculateAccountBalances(tenant.id);
      const r: any = await recalculateAccountBalances(tenant.id);
      addToast(r && (r.changedAccounts || r.changedContacts) ? `Ledger recalculated: ${r.changedAccounts} account(s) and ${r.changedContacts} customer/supplier balance(s) corrected.` : 'Ledger recalculated: everything already matched.', 'success');
    } catch (err: any) {
      addToast('Error synchronizing ledger: ' + err.message, 'error');
    } finally {
      setIsRecalculating(false);
    }
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    
    try {
      const path = `tenants/${tenant.id}/accounts`;
      await addDoc(collection(db, path), {
        ...newAccount,
        balance: 0,
        createdAt: serverTimestamp()
      });
      setIsAdding(false);
      setNewAccount({ code: '', name: '', type: AccountType.ASSET, assetClass: 'current' });
      addToast(`Ledger account ${newAccount.name} created`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenant.id}/accounts`);
    }
  };

  const handleEdit = (account: Account) => {
    setEditingAccount(account);
    setEditForm({
      code: account.code,
      name: account.name,
      type: account.type,
      assetClass: account.assetClass || 'current'
    });
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !editingAccount) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/accounts`, editingAccount.id), {
        ...editForm,
        updatedAt: serverTimestamp()
      });
      setEditingAccount(null);
      addToast('Ledger account updated successfully', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/accounts/${editingAccount.id}`);
    }
  };

  const handleRestore = async (id: string, name: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/accounts`, id), {
        isDeleted: false,
        restoredAt: serverTimestamp()
      });
      addToast(`Restored Ledger: ${name}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/accounts/${id}`);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/accounts`, id), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });
      addToast(`Ledger ${name} moved to archive`, 'info', {
        label: 'Undo',
        onClick: () => handleRestore(id, name)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `tenants/${tenant.id}/accounts/${id}`);
    }
  };

  const coaCharts = useMemo(() => ({
    mix: [{ name: 'Assets', value: totals.assets, color: C.emerald }, { name: 'Liabilities', value: totals.liabilities, color: C.rose }, { name: 'Equity', value: totals.equity, color: C.amber }, { name: 'Income', value: totals.income, color: C.sky }, { name: 'Expenses', value: totals.expenses, color: C.violet }],
    equation: [{ name: 'Assets', value: totals.assets }, { name: 'Liabilities', value: -totals.liabilities }, { name: 'Equity', value: 0, total: true }],
    top: [...activeAccounts].filter((a: any) => Math.abs(a.balance || 0) > 0).sort((a: any, b: any) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 7).map((a: any) => ({ name: a.name, value: Math.abs(a.balance) })),
    radar: [{ name: 'Assets', v: totals.assets }, { name: 'Liabilities', v: totals.liabilities }, { name: 'Equity', v: totals.equity }, { name: 'Income', v: totals.income }, { name: 'Expenses', v: totals.expenses }],
  }), [totals, activeAccounts]);

  return (
    <div className="space-y-6 pb-16">
      {/* Header & KPI Strip */}
      <header className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-bg-card p-5 sm:p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
              Account Categories
            </span>
            <span className="text-xs text-text-muted font-medium">• Chart of Accounts Standard</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight uppercase">
            Accounts & Categories
          </h1>
          <p className="text-xs text-text-muted font-medium mt-0.5">
            All your cash drawers, bank accounts, money owed by customers, supplier dues, shop income heads, and expense categories.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <button
            onClick={handleRecalculate}
            disabled={isRecalculating}
            className="bg-bg-alt border border-border-subtle hover:bg-bg-card text-text-main px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-xs disabled:opacity-50"
            title="Recalculate and reconcile ledger from journal entries"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 text-brand-primary", isRecalculating && "animate-spin")} />
            <span>{isRecalculating ? 'Syncing...' : 'Sync Balances'}</span>
          </button>

          <button
            onClick={() => {
              const exportData = filteredAccounts.map(a => ({
                Code: a.code,
                Name: a.name,
                Type: a.type,
                Balance: a.balance || 0,
                AssetClass: a.assetClass || 'current',
                SystemAccount: a.isSystem ? 'Yes' : 'No'
              }));
              exportToCSV(exportData, `Chart_of_Accounts`);
            }}
            className="bg-bg-alt border border-border-subtle hover:bg-bg-card text-text-main px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-brand-primary" />
            <span>Export CSV</span>
          </button>

          {(user?.role === 'admin' || user?.role === 'owner') && (
            <>
              <button 
                onClick={() => setIsAdjustingOpening(true)}
                className="bg-bg-alt border border-brand-primary/40 text-brand-primary hover:bg-brand-primary/10 px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-xs"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Opening Balances</span>
              </button>
              <button 
                onClick={() => setIsAdding(true)}
                className="bg-brand-primary text-white px-3.5 py-2 rounded-xl flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider shadow-xs hover:opacity-90 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ Add Category / Account</span>
              </button>
            </>
          )}
        </div>
      </header>

      {activeAccounts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <ChartCard title="Account Classes" subtitle="Balance by type" badge="Doughnut">
            <DoughnutChart data={coaCharts.mix} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Accounting Equation" subtitle="Assets − liabilities" badge="Waterfall">
            <WaterfallChart data={coaCharts.equation} />
          </ChartCard>
          <ChartCard title="Biggest Accounts" subtitle="By absolute balance" badge="Ranked">
            <HorizontalBarChart data={coaCharts.top} yWidth={100} />
          </ChartCard>
          <ChartCard title="Class Profile" subtitle="Relative size of each class" badge="Radar">
            <RadarChart data={coaCharts.radar} series={[{ key: 'v', name: 'Balance', color: C.violet }]} />
          </ChartCard>
        </div>
      )}

      {/* Compact KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-bg-card border border-border-subtle p-3 rounded-xl shadow-xs">
          <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-600 block">Total Assets (What You Own)</span>
          <span className="text-sm sm:text-base font-mono font-bold text-text-main mt-0.5 block">
            {formatCurrency(totals.assets, tenant?.currency)}
          </span>
          <span className="text-[9px] text-text-muted block">Cash, Banks & Stock</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3 rounded-xl shadow-xs">
          <span className="text-[9px] font-bold uppercase tracking-wider text-amber-600 block">Total Liabilities (What You Owe)</span>
          <span className="text-sm sm:text-base font-mono font-bold text-text-main mt-0.5 block">
            {formatCurrency(totals.liabilities, tenant?.currency)}
          </span>
          <span className="text-[9px] text-text-muted block">Supplier Bills & Dues</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3 rounded-xl shadow-xs">
          <span className="text-[9px] font-bold uppercase tracking-wider text-purple-600 block">Total Capital (Equity)</span>
          <span className="text-sm sm:text-base font-mono font-bold text-text-main mt-0.5 block">
            {formatCurrency(totals.equity, tenant?.currency)}
          </span>
          <span className="text-[9px] text-text-muted block">Owner Investment</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3 rounded-xl shadow-xs">
          <span className="text-[9px] font-bold uppercase tracking-wider text-blue-600 block">Total Income (Revenue)</span>
          <span className="text-sm sm:text-base font-mono font-bold text-text-main mt-0.5 block">
            {formatCurrency(totals.income, tenant?.currency)}
          </span>
          <span className="text-[9px] text-text-muted block">Sales & Customer Income</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3 rounded-xl shadow-xs">
          <span className="text-[9px] font-bold uppercase tracking-wider text-rose-600 block">Total Expenses (Costs)</span>
          <span className="text-sm sm:text-base font-mono font-bold text-text-main mt-0.5 block">
            {formatCurrency(totals.expenses, tenant?.currency)}
          </span>
          <span className="text-[9px] text-text-muted block">Buying Costs & Bills</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 bg-bg-card border border-border-subtle rounded-xl shadow-xs">
        <ScrollArrows className="flex items-center gap-1.5 pb-1 md:pb-0">
          <button
            onClick={() => setSelectedType('all')}
            className={cn(
              "px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap",
              selectedType === 'all' ? "bg-brand-primary text-white shadow-xs" : "bg-bg-alt text-text-muted hover:text-text-main"
            )}
          >
            All ({activeAccounts.length})
          </button>
          {Object.values(AccountType).map(t => {
            const count = activeAccounts.filter(a => a.type === t).length;
            const label = t.charAt(0).toUpperCase() + t.slice(1);
            return (
              <button
                key={t}
                onClick={() => setSelectedType(t)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap",
                  selectedType === t ? "bg-brand-primary text-white shadow-xs" : "bg-bg-alt text-text-muted hover:text-text-main"
                )}
              >
                {label} ({count})
              </button>
            );
          })}
        </ScrollArrows>

        <div className="relative md:w-60">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Filter code or name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle rounded-lg pl-8 pr-3 py-1.5 text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary"
          />
        </div>
      </div>

      {/* Grouped Accounts View */}
      <div className="space-y-5">
        {(Object.keys(grouped) as AccountType[]).map(type => {
          const Icon = TypeIcons[type] || TrendingUp;
          const color = TypeColors[type] || TypeColors[AccountType.ASSET];
          const typeAccounts = grouped[type].sort((a, b) => a.code.localeCompare(b.code));
          const typeName = type.charAt(0).toUpperCase() + type.slice(1);

          return (
            <div key={type} className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-bg-alt/40 border-b border-border-subtle flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className={cn("w-7 h-7 rounded-lg flex items-center justify-center border", color.bg, color.text, color.border)}>
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-text-main">{typeName} Accounts</h2>
                    <span className="text-[10px] text-text-muted font-medium">{typeAccounts.length} active ledger accounts</span>
                  </div>
                </div>

                <span className={cn("px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border font-mono", color.bg, color.text, color.border)}>
                  {typeName}
                </span>
              </div>

              <ScrollArrows variant="strip">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-bg-card border-b border-border-subtle text-[9px] font-bold uppercase tracking-wider text-text-muted">
                      <th className="px-5 py-3">Code</th>
                      <th className="px-5 py-3">Account Name & Subtype</th>
                      <th className="px-5 py-3 text-right">Balance</th>
                      <th className="px-5 py-3 text-center">Normal Flow</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {typeAccounts.map(account => {
                      const isAR = isARAccount(account);
                      const isCOGS = account.code === '5500' || account.name.toLowerCase().includes('cost of goods');
                      const isRent = account.code === '5000' || (account.name.toLowerCase().includes('rent') && !isCOGS);

                      return (
                        <tr key={account.id} className="hover:bg-bg-alt/40 transition-colors group">
                          <td className="px-5 py-3.5 font-mono font-bold text-xs text-text-muted group-hover:text-brand-primary">
                            {account.code}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-xs text-text-main uppercase tracking-tight">{account.name}</span>
                              
                              {/* Distinct Badges for Rent vs COGS vs AR */}
                              {isCOGS && (
                                <span className="text-[9px] font-bold font-mono px-2 py-0.5 rounded-md bg-purple-500/10 text-purple-600 border border-purple-500/20">
                                  Direct Cost (COGS)
                                </span>
                              )}
                              {isRent && (
                                <span className="text-[9px] font-bold font-mono px-2 py-0.5 rounded-md bg-rose-500/10 text-rose-600 border border-rose-500/20">
                                  Operating • Facility Rent
                                </span>
                              )}
                              {isAR && (
                                <span className="text-[9px] font-bold font-mono px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-600 border border-blue-500/20">
                                  Customer Receivables (A/R)
                                </span>
                              )}

                              {account.isSystem && (
                                <span className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-bg-alt text-text-muted border border-border-subtle">
                                  <Lock className="w-2.5 h-2.5 text-amber-500" /> System
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono font-bold text-xs text-text-main">
                            {formatCurrency(Math.abs(account.balance), tenant?.currency)}
                          </td>
                          <td className="px-5 py-3.5 text-center">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border font-mono",
                              ['asset', 'expense'].includes(account.type)
                                ? (account.balance >= 0 ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" : "bg-rose-500/10 text-rose-600 border-rose-500/20")
                                : (account.balance >= 0 ? "bg-blue-500/10 text-blue-600 border-blue-500/20" : "bg-amber-500/10 text-amber-600 border-amber-500/20")
                            )}>
                              {account.balance >= 0 ? (['asset', 'expense'].includes(account.type) ? 'Debit' : 'Credit') : (['asset', 'expense'].includes(account.type) ? 'Credit' : 'Debit')}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            {(user?.role === 'admin' || user?.role === 'owner') && (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => handleEdit(account)}
                                  className="p-1.5 bg-bg-alt hover:bg-brand-primary hover:text-(--on-primary) text-text-muted rounded-lg transition-all cursor-pointer"
                                  title="Edit ledger"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                {!account.isSystem && (
                                  <button
                                    onClick={() => handleDelete(account.id, account.name)}
                                    className="p-1.5 bg-bg-alt hover:bg-rose-500 hover:text-white text-text-muted rounded-lg transition-all cursor-pointer"
                                    title="Archive ledger"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollArrows>
            </div>
          );
        })}
      </div>

      {/* Opening Balance Modal */}
      {isAdjustingOpening && (
        <OpeningBalanceAdjustmentModal
          isOpen={isAdjustingOpening}
          onClose={() => setIsAdjustingOpening(false)}
        />
      )}

      {/* Add Ledger Modal */}
      {isAdding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
              <h3 className="text-base font-bold uppercase tracking-tight text-text-main">Add General Ledger</h3>
              <button onClick={() => setIsAdding(false)} className="p-1.5 text-text-muted hover:text-text-main rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Code *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 5050"
                  value={newAccount.code}
                  onChange={(e) => setNewAccount({ ...newAccount, code: e.target.value })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Office Cleaning"
                  value={newAccount.name}
                  onChange={(e) => setNewAccount({ ...newAccount, name: e.target.value })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Type *</label>
                <select
                  value={newAccount.type}
                  onChange={(e) => setNewAccount({ ...newAccount, type: e.target.value as AccountType })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                >
                  <option value={AccountType.ASSET}>Asset</option>
                  <option value={AccountType.LIABILITY}>Liability</option>
                  <option value={AccountType.EQUITY}>Equity</option>
                  <option value={AccountType.INCOME}>Income</option>
                  <option value={AccountType.EXPENSE}>Expense</option>
                </select>
              </div>
              <div className="pt-3 border-t border-border-subtle flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-primary text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs hover:opacity-90 transition-all cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Ledger Modal */}
      {editingAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
          <div className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
              <h3 className="text-base font-bold uppercase tracking-tight text-text-main">Edit Ledger Account</h3>
              <button onClick={() => setEditingAccount(null)} className="p-1.5 text-text-muted hover:text-text-main rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdate} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Code *</label>
                <input
                  type="text"
                  required
                  value={editForm.code}
                  onChange={(e) => setEditForm({ ...editForm, code: e.target.value })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Name *</label>
                <input
                  type="text"
                  required
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Type *</label>
                <select
                  value={editForm.type}
                  onChange={(e) => setEditForm({ ...editForm, type: e.target.value as AccountType })}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                >
                  <option value={AccountType.ASSET}>Asset</option>
                  <option value={AccountType.LIABILITY}>Liability</option>
                  <option value={AccountType.EQUITY}>Equity</option>
                  <option value={AccountType.INCOME}>Income</option>
                  <option value={AccountType.EXPENSE}>Expense</option>
                </select>
              </div>
              <div className="pt-3 border-t border-border-subtle flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingAccount(null)}
                  className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-brand-primary text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs hover:opacity-90 transition-all cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
