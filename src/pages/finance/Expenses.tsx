import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { recordExpense } from '../../lib/accounting-engine';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { toDate, formatCurrencyCompact } from '../../lib/utils';
import { useExpenseStore } from '../../store/useExpenseStore';
import { useUIStore } from '../../store/useUIStore';
import { deduplicateAccounts, isLiquidPaymentAccount, getPaymentBlocker, hasFunds } from '../../lib/account-utils';
import { db } from '../../lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { motion, AnimatePresence } from 'motion/react';
import { GradientAreaChart, HorizontalBarChart, DoughnutChart, StepLineChart, ChartCard, C } from '../../components/charts';
import { 
  Wallet, 
  Plus, 
  Search, 
  Receipt, 
  Calendar, 
  CreditCard, 
  History, 
  Trash2, 
  FileText, 
  Filter, 
  SlidersHorizontal, 
  ArrowUpDown, 
  RefreshCw, 
  BarChart2, 
  CheckCircle2, 
  CalendarRange, 
  ChevronRight,
  TrendingUp
} from 'lucide-react';
import { cn, formatCurrency } from '../../lib/utils';
import { format } from 'date-fns';

import { parseLocalDate } from '../../lib/date-utils';
type TimePeriod = 
  | 'all'
  | 'today'
  | 'yesterday'
  | 'this-week'
  | 'last-7-days'
  | 'last-14-days'
  | 'last-30-days'
  | 'this-month'
  | 'last-month'
  | 'this-quarter'
  | 'last-quarter'
  | 'this-year'
  | 'last-year'
  | 'custom';

export default function Expenses() {
  const { tenant, user } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { addToast } = useUIStore();
  
  const hasAccess = user?.role === 'admin' || user?.role === 'owner' || user?.role === 'accountant';
  
  const [activeTab, setActiveTab] = useState<'record' | 'history'>('history');
  
  // Record expense states
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [expenseAccountId, setExpenseAccountId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [expenseDate, setExpenseDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [isProcessing, setIsProcessing] = useState(false);

  // History filtering states
  const [selectedPeriod, setSelectedPeriod] = useState<TimePeriod>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [minAmount, setMinAmount] = useState<number | ''>('');
  const [maxAmount, setMaxAmount] = useState<number | ''>('');
  const [sortBy, setSortBy] = useState<'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc'>('date-desc');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      const unsubAccounts = subscribeAccounts(tenant.id);
      const unsubExpenses = subscribeExpenses(tenant.id);
      return () => {
        unsubAccounts();
        unsubExpenses();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeExpenses]);

  const expenseAccounts = deduplicateAccounts(accounts).filter(a => a.type === 'expense');
  const assetAccounts = deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);

  const expenseFormBlocker = getPaymentBlocker({
    amount: amount || 0,
    account: accounts.find(a => a.id === paymentAccountId),
    outgoing: true,
    format: (n) => formatCurrency(n, tenant?.currency || 'USD'),
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !expenseAccountId || !paymentAccountId) {
      addToast("Please fill all required fields.", "error");
      return;
    }

    // Amount must be > 0 and the paying account must hold enough balance (an account with 0 can't pay anything)
    const selectedPayAcc = accounts.find(a => a.id === paymentAccountId);
    const blocker = getPaymentBlocker({ amount, account: selectedPayAcc, outgoing: true, format: (n) => formatCurrency(n, tenant?.currency || 'USD') });
    if (blocker) {
      addToast(blocker, "error");
      return;
    }

    setIsProcessing(true);
    const path = `tenants/${tenant.id}/expenses`;
    try {
      await recordExpense(tenant.id, {
        description,
        amount,
        expenseAccountId,
        paymentAccountId,
        customDate: expenseDate ? parseLocalDate(expenseDate) : undefined
      }, { id: user.uid, email: user.email });
      
      setDescription('');
      setAmount(0);
      setExpenseDate(format(new Date(), 'yyyy-MM-dd'));
      addToast("Expense successfully saved!", 'success');
      setActiveTab('history');
    } catch (error: any) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async (id: string, desc: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/expenses`, id), {
        deleted: false,
        restoredAt: serverTimestamp()
      });
      addToast(`Restored: ${desc}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/expenses/${id}`);
    }
  };

  const handleDelete = async (id: string, desc: string) => {
    if (!tenant?.id) return;
    const path = `tenants/${tenant.id}/expenses/${id}`;
    try {
      await updateDoc(doc(db, path), {
        deleted: true,
        deletedAt: serverTimestamp()
      });
      addToast("Expense record archived securely", 'info', {
        label: 'Undo',
        onClick: () => handleRestore(id, desc)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  // Live memory filter pipeline
  const filteredExpenses = useMemo(() => {
    return expenses.filter(exp => {
      // Filter out deleted/archived expenses
      if ((exp as any).deleted) return false;

      // 1. Memo Search Node
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const descMatch = exp.description.toLowerCase().includes(q);
        const idMatch = exp.id?.toLowerCase().includes(q);
        if (!descMatch && !idMatch) return false;
      }

      // 2. Classifications Filter
      if (categoryFilter !== 'all' && exp.expenseAccountId !== categoryFilter) {
        return false;
      }

      // 3. Asset Payment Source Control
      if (paymentFilter !== 'all' && exp.paymentAccountId !== paymentFilter) {
        return false;
      }

      // 4. Value Limits
      if (minAmount !== '' && exp.amount < minAmount) return false;
      if (maxAmount !== '' && exp.amount > maxAmount) return false;

      // 5. Dynamic Custom Time Periods Engine (Vast Selection Options)
      const expDate = toDate(exp.date);
      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      
      const startOfYesterday = new Date(startOfToday);
      startOfYesterday.setDate(startOfYesterday.getDate() - 1);

      if (selectedPeriod === 'all') {
        // Pass validation
      } else if (selectedPeriod === 'today') {
        if (expDate < startOfToday) return false;
      } else if (selectedPeriod === 'yesterday') {
        if (expDate < startOfYesterday || expDate >= startOfToday) return false;
      } else if (selectedPeriod === 'this-week') {
        const day = now.getDay();
        const startOfWeek = new Date(startOfToday);
        startOfWeek.setDate(startOfWeek.getDate() - day);
        if (expDate < startOfWeek) return false;
      } else if (selectedPeriod === 'last-7-days') {
        const start7 = new Date(startOfToday);
        start7.setDate(start7.getDate() - 7);
        if (expDate < start7) return false;
      } else if (selectedPeriod === 'last-14-days') {
        const start14 = new Date(startOfToday);
        start14.setDate(start14.getDate() - 14);
        if (expDate < start14) return false;
      } else if (selectedPeriod === 'last-30-days') {
        const start30 = new Date(startOfToday);
        start30.setDate(start30.getDate() - 30);
        if (expDate < start30) return false;
      } else if (selectedPeriod === 'this-month') {
        const startMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        if (expDate < startMonth) return false;
      } else if (selectedPeriod === 'last-month') {
        const startLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const endLastMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        if (expDate < startLastMonth || expDate >= endLastMonth) return false;
      } else if (selectedPeriod === 'this-quarter') {
        const quarter = Math.floor(now.getMonth() / 3);
        const startQuarter = new Date(now.getFullYear(), quarter * 3, 1);
        if (expDate < startQuarter) return false;
      } else if (selectedPeriod === 'last-quarter') {
        const quarter = Math.floor(now.getMonth() / 3);
        const startLastQuarter = new Date(now.getFullYear(), (quarter - 1) * 3, 1);
        const endLastQuarter = new Date(now.getFullYear(), quarter * 3, 1);
        if (expDate < startLastQuarter || expDate >= endLastQuarter) return false;
      } else if (selectedPeriod === 'this-year') {
        const startYear = new Date(now.getFullYear(), 0, 1);
        if (expDate < startYear) return false;
      } else if (selectedPeriod === 'last-year') {
        const startLastYear = new Date(now.getFullYear() - 1, 0, 1);
        const endLastYear = new Date(now.getFullYear(), 0, 1);
        if (expDate < startLastYear || expDate >= endLastYear) return false;
      } else if (selectedPeriod === 'custom') {
        if (customStartDate) {
          const sd = new Date(customStartDate);
          sd.setHours(0, 0, 0, 0);
          if (expDate < sd) return false;
        }
        if (customEndDate) {
          const ed = new Date(customEndDate);
          ed.setHours(23, 59, 59, 999);
          if (expDate > ed) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const dateA = toDate(a.date).getTime();
      const dateB = toDate(b.date).getTime();
      if (sortBy === 'date-desc') return dateB - dateA;
      if (sortBy === 'date-asc') return dateA - dateB;
      if (sortBy === 'amount-desc') return b.amount - a.amount;
      if (sortBy === 'amount-asc') return a.amount - b.amount;
      return dateB - dateA;
    });
  }, [expenses, searchQuery, categoryFilter, paymentFilter, minAmount, maxAmount, selectedPeriod, customStartDate, customEndDate, sortBy]);

  // Dynamic analytic segments
  const filteredMetrics = useMemo(() => {
    const total = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);
    const count = filteredExpenses.length;
    const average = count > 0 ? total / count : 0;
    const max = count > 0 ? Math.max(...filteredExpenses.map(exp => exp.amount)) : 0;

    // Category allocation calculations
    const categoryMap: Record<string, number> = {};
    filteredExpenses.forEach(exp => {
      const categoryName = accounts.find(a => a.id === exp.expenseAccountId)?.name || 'General Expenses';
      categoryMap[categoryName] = (categoryMap[categoryName] || 0) + exp.amount;
    });

    const categoryAlloc = Object.entries(categoryMap).map(([name, val]) => ({
      name,
      amount: val,
      percentage: total > 0 ? Math.round((val / total) * 100) : 0
    })).sort((a, b) => b.amount - a.amount);

    // Payment source allocations
    const paymentMap: Record<string, number> = {};
    filteredExpenses.forEach(exp => {
      const paymentName = accounts.find(a => a.id === exp.paymentAccountId)?.name || 'Reserve Balances';
      paymentMap[paymentName] = (paymentMap[paymentName] || 0) + exp.amount;
    });

    const paymentAlloc = Object.entries(paymentMap).map(([name, val]) => ({
      name,
      amount: val,
      percentage: total > 0 ? Math.round((val / total) * 100) : 0
    })).sort((a, b) => b.amount - a.amount);

    return { total, count, average, max, categoryAlloc, paymentAlloc };
  }, [filteredExpenses, accounts]);

  // Generate chronological trend data for Recharts
  const chartData = useMemo(() => {
    const sortedChronologically = [...filteredExpenses].sort((a, b) => 
      toDate(a.date).getTime() - toDate(b.date).getTime()
    );
    
    const dateMap: Record<string, number> = {};
    sortedChronologically.forEach(exp => {
      const dateStr = format(toDate(exp.date), 'dd MMM');
      dateMap[dateStr] = (dateMap[dateStr] || 0) + exp.amount;
    });

    return Object.entries(dateMap).map(([name, amount]) => ({ name, amount }));
  }, [filteredExpenses]);

  // Clean custom date helper
  const resetFilters = () => {
    setSelectedPeriod('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setCategoryFilter('all');
    setPaymentFilter('all');
    setSearchQuery('');
    setMinAmount('');
    setMaxAmount('');
    setSortBy('date-desc');
  };

  return (
    <div className="space-y-8 pb-24 animate-in fade-in duration-300">
      
      {/* Main Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-rose-600 rounded-xl flex items-center justify-center shadow-sm">
            <Wallet className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-600 border border-rose-500/20">
                Finance
              </span>
            </div>
            <h1 className="text-2xl font-bold text-text-main tracking-tight font-display">
              Expenses
            </h1>
            <p className="text-xs text-text-muted">Record and manage your company expenses.</p>
          </div>
        </div>

        {/* Action Tabs */}
        <div className="flex bg-bg-alt p-1 rounded-xl border border-border-subtle">
          <button 
            onClick={() => setActiveTab('history')}
            className={cn(
              "px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
              activeTab === 'history' ? "bg-rose-600 text-white shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            <History className="w-3.5 h-3.5" />
            <span>History</span>
          </button>
          <button 
            onClick={() => setActiveTab('record')}
            className={cn(
              "px-4 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
              activeTab === 'record' ? "bg-rose-600 text-white shadow-xs" : "text-text-muted hover:text-text-main"
            )}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>

      {activeTab === 'record' ? (
        /* Record Expense Form */
        <div className="bg-bg-card p-6 md:p-8 rounded-2xl border border-border-subtle shadow-xs relative overflow-hidden">
          <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* Description */}
              <div className="space-y-2 md:col-span-2">
                <label className="text-xs font-semibold text-text-main block">Expense Description</label>
                <div className="relative">
                  <Receipt className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-50" />
                  <input 
                    required
                    maxLength={140}
                    placeholder="e.g., Office Rent, Internet Bill, Travel"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-11 pr-4 text-sm font-medium text-text-main focus:outline-none focus:border-brand-primary transition-all"
                    value={description}
                    onChange={e => setDescription(e.target.value)}
                  />
                </div>
              </div>

              {/* Amount */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-main block">Amount</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 text-text-muted text-sm font-semibold">
                    {tenant?.currency || 'USD'}
                  </span>
                  <input 
                    type="number"
                    required
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-14 pr-4 text-xl text-text-main focus:outline-none focus:border-brand-primary transition-all font-bold"
                    value={amount || ''}
                    onChange={e => setAmount(parseFloat(e.target.value))}
                  />
                </div>
              </div>

              {/* Category */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-main block">Expense Category</label>
                <div>
                  <select 
                    required
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-sm font-medium text-text-main focus:outline-none focus:border-brand-primary appearance-none cursor-pointer"
                    value={expenseAccountId}
                    onChange={e => setExpenseAccountId(e.target.value)}
                  >
                    <option value="">Select Category</option>
                    {expenseAccounts.map(a => (
                      <option key={a.id} value={a.id}>[{a.code}] {a.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Payment Account */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-main block">Pay From (Account)</label>
                <div className="relative">
                  <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-50" />
                  <select 
                    required
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-11 pr-4 text-sm font-medium text-text-main focus:outline-none focus:border-brand-primary appearance-none cursor-pointer"
                    value={paymentAccountId}
                    onChange={e => setPaymentAccountId(e.target.value)}
                  >
                    <option value="">Select Account</option>
                    {assetAccounts.map(a => (
                      <option key={a.id} value={a.id} disabled={!hasFunds(a)}>
                        [{a.code}] {a.name} — Balance: {formatCurrency(a.balance, tenant?.currency || 'USD')}{!hasFunds(a) ? ' (no balance)' : ''}
                      </option>
                    ))}
                  </select>
                  {expenseFormBlocker && paymentAccountId && amount > 0 && (
                    <p className="text-[11px] text-rose-600" role="alert">{expenseFormBlocker}</p>
                  )}
                </div>
              </div>

              {/* Date */}
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-main block">Date</label>
                <div className="relative">
                  <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-50" />
                  <input 
                    type="date"
                    required
                    value={expenseDate}
                    onChange={e => setExpenseDate(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-11 pr-4 text-sm font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  />
                </div>
              </div>

            </div>

            {/* Save Button */}
            <button
              type="submit"
              disabled={isProcessing || !hasAccess || !!expenseFormBlocker}
              className="w-full bg-rose-600 hover:bg-rose-700 active:scale-[0.99] disabled:opacity-50 text-white font-semibold py-3.5 rounded-xl shadow-xs transition-all text-sm cursor-pointer flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isProcessing ? "Saving..." : "Save Expense"}</span>
            </button>
          </form>
        </div>
      ) : (
        /* History & Summary */
        <div className="space-y-8">
          
          {/* Symmetrical High-End Statistics Widget Panel */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            
            {/* Total Expenses Card */}
            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 relative overflow-hidden shadow-xs flex flex-col justify-between group min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Expenses</span>
                  <div className="p-1.5 bg-rose-500/10 rounded-lg text-rose-600 shrink-0">
                    <Receipt className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
                  title={formatCurrency(filteredMetrics.total, tenant?.currency || 'USD')}
                >
                  {formatCurrency(filteredMetrics.total, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">All recorded costs</span>
            </div>

            {/* Average Unit Expense Card */}
            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 relative overflow-hidden shadow-xs flex flex-col justify-between group min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Average Expense</span>
                  <div className="p-1.5 bg-blue-500/10 rounded-lg text-blue-600 shrink-0">
                    <Wallet className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
                  title={formatCurrency(filteredMetrics.average, tenant?.currency || 'USD')}
                >
                  {formatCurrency(filteredMetrics.average, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Per transaction average</span>
            </div>

            {/* Total Transactions Card */}
            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 relative overflow-hidden shadow-xs flex flex-col justify-between group min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Transactions</span>
                  <div className="p-1.5 bg-amber-500/10 rounded-lg text-amber-600 shrink-0">
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block">
                  {filteredMetrics.count} <span className="text-xs font-normal text-text-muted">entries</span>
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Filter period count</span>
            </div>

            {/* Highest Expense Card */}
            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 relative overflow-hidden shadow-xs flex flex-col justify-between group min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Highest Outflow</span>
                  <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-600 shrink-0">
                    <TrendingUp className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
                  title={formatCurrency(filteredMetrics.max, tenant?.currency || 'USD')}
                >
                  {formatCurrency(filteredMetrics.max, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Largest single outflow</span>
            </div>

          </div>

          {/* Multi-Chart Analytical Hub */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            
            {/* Expense Trend Chart (Area) - Span 2 Columns */}
            <div className="lg:col-span-2 bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm flex flex-col justify-between group hover:border-brand-primary/20 transition-all">
              <div className="mb-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand-rose animate-pulse" />
                  <h3 className="text-xs font-bold tracking-wide text-text-main uppercase font-display">
                    Expense Outflow Trend
                  </h3>
                </div>
                <p className="text-[11px] text-text-muted">
                  Daily timeline tracking your capital outflows
                </p>
              </div>

              <div className="h-[240px] w-full">
                {chartData.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center h-full p-4 bg-bg-alt/10 rounded-2xl border border-dashed border-border-subtle">
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider">No Data Available</p>
                    <p className="text-[10px] text-text-muted/60 mt-1 max-w-xs">No transactions match your chosen filters.</p>
                  </div>
                ) : (
                  <GradientAreaChart data={chartData} legend={false} fmt={(v) => formatCurrencyCompact(v, tenant?.currency || 'USD')} series={[{ key: 'amount', name: 'Spend', color: C.rose }]} />
                )}
              </div>
            </div>

            {/* Category Allocation Chart (Bar Chart) - 1 Column */}
            <div className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-sm flex flex-col justify-between group hover:border-brand-primary/20 transition-all">
              <div className="mb-4 space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-brand-gold animate-pulse" />
                  <h3 className="text-xs font-bold tracking-wide text-text-main uppercase font-display">
                    Category Breakdown
                  </h3>
                </div>
                <p className="text-[11px] text-text-muted">
                  Proportional share of your expenditures
                </p>
              </div>

              <div className="h-[240px] w-full">
                {filteredMetrics.categoryAlloc.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center h-full p-4 bg-bg-alt/10 rounded-2xl border border-dashed border-border-subtle">
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider">No Data Available</p>
                  </div>
                ) : (
                  <HorizontalBarChart data={filteredMetrics.categoryAlloc.slice(0, 6)} valueKey="amount" yWidth={110} fmt={(v) => formatCurrencyCompact(v, tenant?.currency || 'USD')} />
                )}
              </div>
            </div>

          </div>

          {/* Core Custom Time Filter and Vast Parameter Section */}
          <div className="bg-bg-card border border-border-subtle rounded-3xl p-6.5 space-y-5">
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-border-subtle/40 pb-4 font-mono">
              <div className="flex items-center gap-2">
                <Filter className="w-4 h-4 text-text-main" />
                <span className="text-xs font-bold uppercase tracking-wider text-text-main">Vast Filtering Dashboard & Custom Time Period selectors</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  className={cn(
                    "text-[10px] font-bold uppercase tracking-wide px-3.5 py-2.5 rounded-xl border transition-all flex items-center gap-1.5",
                    showAdvancedFilters 
                      ? "bg-text-main text-bg-main border-transparent" 
                      : "bg-bg-alt text-text-muted border-border-subtle hover:text-text-main"
                  )}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {showAdvancedFilters ? "Collapse parameters" : "Expand parameters"}
                </button>
                <button
                  onClick={resetFilters}
                  className="text-[10px] font-bold uppercase tracking-wide px-3.5 py-2.5 rounded-xl border border-border-subtle bg-bg-alt text-text-muted hover:text-text-main transition-all flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Reset variables
                </button>
              </div>
            </div>

            {/* Symmetrical Selectors Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 font-mono">
              
              {/* VAST TIME PERIOD SELECTION SYSTEM */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Primary time period</span>
                <div className="relative">
                  <CalendarRange className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40" />
                  <select
                    value={selectedPeriod}
                    onChange={(e) => {
                      setSelectedPeriod(e.target.value as TimePeriod);
                    }}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-10 pr-4 text-[11px] font-bold text-text-main focus:outline-none cursor-pointer hover:border-text-main/20 transition-all italic"
                  >
                    <option value="all">All Available Records</option>
                    <option value="today">Today</option>
                    <option value="yesterday">Yesterday</option>
                    <option value="this-week">This Week</option>
                    <option value="last-7-days">Last 7 Days</option>
                    <option value="last-14-days">Last 14 Days</option>
                    <option value="last-30-days">Last 30 Days</option>
                    <option value="this-month">This Month</option>
                    <option value="last-month">Last Month</option>
                    <option value="this-quarter">This Quarter</option>
                    <option value="last-quarter">Last Quarter</option>
                    <option value="this-year">This Year</option>
                    <option value="last-year">Last Year</option>
                    <option value="custom">Custom Date Range...</option>
                  </select>
                </div>
              </div>

              {/* Dynamic Categories filter */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Category directive</span>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-[11px] font-bold text-text-main focus:outline-none cursor-pointer hover:border-text-main/20 transition-all italic"
                >
                  <option value="all">All Category Classes</option>
                  {expenseAccounts.map(a => (
                    <option key={a.id} value={a.id}>[{a.code}] {a.name}</option>
                  ))}
                </select>
              </div>

              {/* Dynamic Liquid Reserves account filter */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Liquidity node</span>
                <select
                  value={paymentFilter}
                  onChange={(e) => setPaymentFilter(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 px-4 text-[11px] font-bold text-text-main focus:outline-none cursor-pointer hover:border-text-main/20 transition-all italic"
                >
                  <option value="all">All Payment Sources</option>
                  {assetAccounts.map(a => (
                    <option key={a.id} value={a.id}>[{a.code}] {a.name}</option>
                  ))}
                </select>
              </div>

              {/* Search text match */}
              <div className="space-y-1.5">
                <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Search description</span>
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40" />
                  <input
                    type="text"
                    placeholder="Search expenses..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl py-3 pl-10 pr-4 text-[11px] font-bold text-text-main focus:outline-none placeholder:text-[10px] placeholder:font-normal placeholder:opacity-50"
                  />
                </div>
              </div>

            </div>

            {/* Custom Date Range Picker inputs (only when custom time period is checked) */}
            {selectedPeriod === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-bg-alt/50 border border-border-subtle p-4 rounded-2xl animate-in slide-in-from-top-2 duration-200 font-mono">
                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Range start boundary</span>
                  <div className="relative">
                    <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40" />
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="w-full bg-bg-card border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold text-text-main focus:outline-none cursor-pointer hover:border-text-main/20 transition-all italic"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Range end boundary</span>
                  <div className="relative">
                    <Calendar className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40" />
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="w-full bg-bg-card border border-border-subtle rounded-xl py-2.5 pl-10 pr-4 text-xs font-bold text-text-main focus:outline-none cursor-pointer hover:border-text-main/20 transition-all italic"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Advanced expand slider and amount thresholds */}
            {showAdvancedFilters && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-bg-alt/30 border border-border-subtle/70 p-4.5 rounded-2xl animate-in slide-in-from-top-2 duration-300 font-mono">
                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Minimum amount ({tenant?.currency || 'USD'})</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g., 50"
                    value={minAmount}
                    onChange={(e) => setMinAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-bg-card border border-border-subtle rounded-xl py-2.5 px-4 text-xs font-bold text-text-main focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Maximum amount ({tenant?.currency || 'USD'})</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g., 5000"
                    value={maxAmount}
                    onChange={(e) => setMaxAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    className="w-full bg-bg-card border border-border-subtle rounded-xl py-2.5 px-4 text-xs font-bold text-text-main focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block pl-1">Sorted indexing sequence</span>
                  <div className="relative">
                    <ArrowUpDown className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted opacity-40" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as any)}
                      className="w-full bg-bg-card border border-border-subtle rounded-xl py-2.5 pl-9 pr-4 text-xs font-bold text-text-main focus:outline-none cursor-pointer italic"
                    >
                      <option value="date-desc">Newest Date First</option>
                      <option value="date-asc">Oldest Date First</option>
                      <option value="amount-desc">Highest Value First</option>
                      <option value="amount-asc">Lowest Value First</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Categorization allocation breakdown visual progress bars (Only rendered when there are matches) */}
            {filteredExpenses.length > 0 && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-2 font-mono text-xs">
                
                {/* Category Allocation */}
                <div className="bg-bg-alt/40 border border-border-subtle p-4 rounded-2xl space-y-3">
                  <div className="flex items-center gap-1.5 border-b border-border-subtle/30 pb-2">
                    <BarChart2 className="w-3.5 h-3.5 text-text-main" />
                    <span className="text-[9.5px] font-bold text-text-main uppercase">Category Allocation Breakdown</span>
                  </div>
                  <div className="space-y-2 max-h-[140px] overflow-y-auto scrollbar-none">
                    {filteredMetrics.categoryAlloc.slice(0, 4).map((alloc, idx) => (
                      <div key={idx} className="space-y-1 text-[10.5px]">
                        <div className="flex justify-between font-bold">
                          <span className="truncate text-text-main">{alloc.name}</span>
                          <span className="text-text-muted">{formatCurrency(alloc.amount, tenant?.currency || 'USD')} ({alloc.percentage}%)</span>
                        </div>
                        <div className="w-full bg-border-subtle/50 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-text-main h-full" style={{ width: `${alloc.percentage}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Account Liquid Allocation */}
                <div className="bg-bg-alt/40 border border-border-subtle p-4 rounded-2xl space-y-3">
                  <div className="flex items-center gap-1.5 border-b border-border-subtle/30 pb-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-text-main" />
                    <span className="text-[9.5px] font-bold text-text-main uppercase">Payment Node Distribution</span>
                  </div>
                  <div className="space-y-2 max-h-[140px] overflow-y-auto scrollbar-none">
                    {filteredMetrics.paymentAlloc.slice(0, 4).map((alloc, idx) => (
                      <div key={idx} className="space-y-1 text-[10.5px]">
                        <div className="flex justify-between font-bold">
                          <span className="truncate text-text-main">{alloc.name}</span>
                          <span className="text-text-muted">{formatCurrency(alloc.amount, tenant?.currency || 'USD')} ({alloc.percentage}%)</span>
                        </div>
                        <div className="w-full bg-border-subtle/50 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-emerald-500 h-full" style={{ width: `${alloc.percentage}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

          </div>

          {/* LIST RESULTS */}
          <div className="grid grid-cols-1 gap-5">
            {filteredExpenses.map((exp, idx) => {
              const category = accounts.find(a => a.id === exp.expenseAccountId);
              return (
                <div 
                  key={exp.id || idx} 
                  className="bg-bg-card border border-border-subtle rounded-[24px] p-6 hover:shadow-md transition-all group relative overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-1.5 h-full bg-text-main opacity-20" />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                    <div className="flex items-start gap-4">
                      
                      {/* Expense item icon */}
                      <div className="w-11 h-11 rounded-xl bg-bg-alt border border-border-subtle flex items-center justify-center text-text-muted group-hover:bg-text-main group-hover:text-bg-main transition-all shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>

                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[10px] font-mono font-bold text-text-muted opacity-55 uppercase tracking-wide">
                            #{exp.id?.slice(-8).toUpperCase()}
                          </span>
                          <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest px-2.5 py-0.5 rounded-md bg-bg-alt border border-border-subtle font-mono">
                            Category: {category?.name || 'EXPENSE'}
                          </span>
                        </div>
                        
                        {/* Expense text with simple search string highlights */}
                        <h3 className="text-lg font-bold text-text-main uppercase tracking-tight truncate max-w-[280px] sm:max-w-[420px]">
                          {exp.description}
                        </h3>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-6.5 border-t sm:border-t-0 border-border-subtle/40 pt-4 sm:pt-0">
                      <div className="text-left sm:text-right font-mono">
                        <p className="text-xl font-bold text-text-main tracking-tighter leading-none font-display">
                          {formatCurrency(exp.amount, tenant?.currency || 'USD')}
                        </p>
                        <p className="text-[9px] font-bold text-text-muted uppercase tracking-wider mt-1.5 opacity-60">
                          Posted: {format(toDate(exp.date), 'dd MMM yyyy')}
                        </p>
                      </div>
                      
                      {/* Delete action button */}
                      <button 
                        onClick={() => handleDelete(exp.id, exp.description)}
                        className="p-3.5 rounded-xl bg-bg-alt/75 text-text-muted hover:text-red-500 hover:bg-red-500/10 hover:border-red-500/20 transition-all border border-border-subtle shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}

            {/* Zero matching items placeholder */}
            {filteredExpenses.length === 0 && (
              <div className="bg-bg-card border border-dashed border-border-subtle/70 rounded-[32px] p-20 text-center flex flex-col items-center justify-center">
                <Receipt className="w-12 h-12 text-text-muted opacity-25 mb-4" />
                <p className="text-xs font-bold uppercase tracking-[0.4em] text-text-muted">Zero matching ledger entries found</p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-text-muted/60 mt-1 max-w-sm leading-relaxed">
                  Try broadening your chosen period select constraints or resetting search matches.
                </p>
              </div>
            )}
          </div>

        </div>
      )}

    </div>
  );
}
