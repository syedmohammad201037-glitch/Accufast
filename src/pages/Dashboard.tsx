import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../store/useAuthStore';
import { useLanguageStore } from '../store/useLanguageStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useInventoryStore } from '../store/useInventoryStore';
import { useSalesStore } from '../store/useSalesStore';
import { usePurchaseStore } from '../store/usePurchaseStore';
import { useExpenseStore } from '../store/useExpenseStore';
import { useContactStore } from '../store/useContactStore';
import { motion, AnimatePresence } from 'motion/react';
import {
  ComboChart, GroupedBarChart, StackedBarChart, MultiLineChart, GradientAreaChart,
  HorizontalBarChart, DoughnutChart, ScatterPlot, ChartCard, C, PALETTE,
} from '../components/charts';
import { computeDashboardAnalytics } from '../lib/dashboard-analytics';
import {
  TrendingUp,
  TrendingDown,
  Package,
  DollarSign,
  Users,
  Truck,
  Building2,
  Calendar as CalendarIcon,
  Layers,
  FileCheck,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
  Clock,
  Receipt,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  Wallet,
  Scale,
  X,
  Search,
  Filter,
  Eye,
  ExternalLink,
  Info,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  ShoppingCart,
  UtensilsCrossed,
  Dumbbell,
  CalendarCheck,
  FolderKanban,
  Factory,
  Building,
  BookOpen
} from 'lucide-react';
import { toDate, formatCurrency, makeCurrencyFmt, cn } from '../lib/utils';
import { deduplicateAccounts, isCashAccount, isBankAccount, isLiquidPaymentAccount } from '../lib/account-utils';
import { AccountType } from '../types';
import type { JournalEntry, Product, Contact } from '../types';
import { isModuleActive, BUSINESS_TYPES } from '../lib/business-modules';
import AnimatedCounter from '../components/AnimatedCounter';
import KpiCard, { pctChange } from '../components/KpiCard';
import ModernChartTooltip from '../components/ChartTooltip';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameDay, isToday, addMonths, subMonths, subDays, startOfYear } from 'date-fns';

import ScrollArrows from '../components/ScrollArrows';
type TimeFrame = '7d' | 'month' | '30d' | '90d' | 'ytd' | 'all';
type DetailModalType = 'revenue' | 'expenses' | 'profit' | 'liquid' | 'receivables' | 'payables' | 'stock' | 'warehouses' | null;

export default function Dashboard() {
  const { tenant } = useAuthStore();
  const { t } = useLanguageStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { contacts, subscribeContacts } = useContactStore();

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(new Date());
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [timeframe, setTimeframe] = useState<TimeFrame>('month');
  const [activeModal, setActiveModal] = useState<DetailModalType>(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [txnSearch, setTxnSearch] = useState('');
  const [txnStatusFilter, setTxnStatusFilter] = useState<'all' | 'posted' | 'draft'>('all');
  const [selectedEntryDetail, setSelectedEntryDetail] = useState<JournalEntry | null>(null);
  const [chartViewMode, setChartViewMode] = useState<'combo' | 'grouped' | 'stacked' | 'line'>('combo');
  const [liquidityViewMode, setLiquidityViewMode] = useState<'bar' | 'donut'>('bar');
  const [analyticsTab, setAnalyticsTab] = useState<'categories' | 'products'>('categories');

  // Subscribe to all real-time collections
  useEffect(() => {
    if (tenant?.id) {
      const unsubA = subscribeAccounts(tenant.id);
      const unsubE = subscribeEntries(tenant.id);
      const unsubP = subscribeProducts(tenant.id);
      const unsubS = subscribeSales(tenant.id);
      const unsubPur = subscribePurchases(tenant.id);
      const unsubExp = subscribeExpenses(tenant.id);
      const unsubC = subscribeContacts(tenant.id);

      return () => {
        unsubA();
        unsubE();
        unsubP();
        unsubS();
        unsubPur();
        unsubExp();
        unsubC();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries, subscribeProducts, subscribeSales, subscribePurchases, subscribeExpenses, subscribeContacts]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setNowTick(Date.now());
    setTimeout(() => setIsRefreshing(false), 600);
  };

  // Robust Unified Calculations using POSTED JOURNAL ENTRIES as the Accounting Source of Truth
  const stats = useMemo(() => {
    const deduped = deduplicateAccounts(accounts);
    const cashAccounts = deduped.filter(isCashAccount);
    const bankAccounts = deduped.filter(isBankAccount);

    const cashBal = cashAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
    const bankBal = bankAccounts.reduce((sum, a) => sum + (a.balance || 0), 0);
    const totalCashBank = cashBal + bankBal;

    let cashPct = 50;
    let bankPct = 50;
    if (totalCashBank > 0) {
      cashPct = Math.round((cashBal / totalCashBank) * 100);
      bankPct = 100 - cashPct;
    }

    const cashBankAll = deduped
      .filter(isLiquidPaymentAccount)
      .reduce((sum, a) => sum + (a.balance || 0), 0);

    // Active posted journal entries are the accounting source of truth
    const activeEntries = entries.filter(e => e.status === 'posted' && !e.isVoided && !e.isDeleted);

    let totalRevenue = 0;
    let totalCogs = 0;
    let totalOperatingExpenses = 0;

    activeEntries.forEach(entry => {
      entry.lines?.forEach(line => {
        const acc = accounts.find(a => a.id === line.accountId || a.code === line.accountId);
        if (!acc) return;
        const debit = Number(line.debit) || 0;
        const credit = Number(line.credit) || 0;

        if (acc.type === AccountType.INCOME || (acc.code && acc.code.startsWith('4'))) {
          totalRevenue += (credit - debit);
        } else if (acc.type === AccountType.EXPENSE || (acc.code && acc.code.startsWith('5'))) {
          const isCogs = acc.code === '5500' || acc.code === '5000' || acc.code === '5100' || (acc.code && (acc.code.startsWith('50') || acc.code.startsWith('51'))) ||
            (acc.name && (acc.name.toLowerCase().includes('cost of goods') || acc.name.toLowerCase().includes('cogs') || acc.name.toLowerCase().includes('cost of sales') || acc.name.toLowerCase().includes('purchase') || acc.name.toLowerCase().includes('kharidari') || acc.name.toLowerCase().includes('merchandise')));
          if (isCogs) {
            totalCogs += (debit - credit);
          } else {
            totalOperatingExpenses += (debit - credit);
          }
        }
      });
    });

    // If journal entries are not yet posted or empty, seamlessly fallback to live sales, purchases & expenses
    if (totalRevenue === 0 && sales.length > 0) {
      sales.forEach(s => {
        if (!s.isVoided && !(s as any).deleted && !s.isDeleted) {
          totalRevenue += Number(s.totalAmount || (s as any).total || 0);
        }
      });
    }
    if (totalCogs === 0 && sales.length > 0) {
      sales.forEach(s => {
        if (!s.isVoided && !(s as any).deleted && !s.isDeleted) {
          const itemCogs = (s.items || []).reduce((sum: number, it: any) => {
            const prod = products.find(p => p.id === it.productId || p.name === it.name);
            const unitCost = Number(it.cost) || Number(prod?.cost) || 0;
            const qty = Number(it.quantity) || 1;
            return sum + (unitCost * qty);
          }, 0);
          totalCogs += Number(s.cogsAmount) || itemCogs;
        }
      });
    }
    if (totalOperatingExpenses === 0 && expenses.length > 0) {
      expenses.forEach(e => {
        if (!(e as any).isVoided && !(e as any).deleted && !e.isDeleted) {
          totalOperatingExpenses += Number(e.amount || 0);
        }
      });
    }

    const totalExpense = totalCogs + totalOperatingExpenses;
    const netProfit = totalRevenue - totalExpense;

    // Stock Valuation (Product stockLevel multiplied by cost)
    const stockValuation = products
      .filter(p => !p.isDeleted)
      .reduce((sum, p) => {
        const qty = p.stockLevel !== undefined && p.stockLevel !== null ? p.stockLevel : (p.openingQty || 0);
        const costPrice = p.cost || 0;
        return sum + (qty * costPrice);
      }, 0);

    const lowStock = products.filter(p => !p.isDeleted && (p.stockLevel ?? p.openingQty ?? 0) <= (p.minStockLevel || p.minStock || 5));

    // Accounts Receivables (Code 1100 AR account balance derived from posted ledger)
    const arAcc = accounts.find(a => (String(a.type).toLowerCase() === 'asset') && (a.code === '1100' || a.name.toLowerCase().includes('receivable')));
    const totalReceivables = arAcc ? (arAcc.balance || 0) : 0;

    // Accounts Payables (Code 2000 AP account balance derived from posted ledger)
    const apAcc = accounts.find(a => (String(a.type).toLowerCase() === 'liability') && (a.code === '2000' || (a.name.toLowerCase().includes('payable') && !a.name.toLowerCase().includes('tax') && !a.name.toLowerCase().includes('loan'))));
    const totalPayables = apAcc ? (apAcc.balance || 0) : 0;

    const activeCustomersCount = contacts.filter(c => c.type === 'customer' || !c.type).length;
    const activeSuppliersCount = contacts.filter(c => c.type === 'supplier').length;

    return {
      cashBalance: cashBankAll || totalCashBank,
      cashVal: cashBal,
      bankVal: bankBal,
      cashPct,
      bankPct,
      revenue: Number(totalRevenue.toFixed(2)),
      cogs: Number(totalCogs.toFixed(2)),
      operatingExpenses: Number(totalOperatingExpenses.toFixed(2)),
      expenses: Number(totalExpense.toFixed(2)),
      profit: Number(netProfit.toFixed(2)),
      margin: totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0,
      receivables: Number(totalReceivables.toFixed(2)),
      payables: Number(totalPayables.toFixed(2)),
      stockValue: Number(stockValuation.toFixed(2)),
      lowStockProducts: lowStock.slice(0, 10),
      lowStockCount: lowStock.length,
      customersCount: activeCustomersCount,
      suppliersCount: activeSuppliersCount,
      totalProductsCount: products.filter(p => !p.isDeleted).length
    };
  }, [accounts, entries, products, contacts, sales, purchases, expenses]);

  // Re-evaluate "today" every 5 minutes (and on manual refresh) so day/week buckets roll over on their own
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNowTick(Date.now()), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, []);

  // Every chart below is computed from the live store snapshots by one engine (see lib/dashboard-analytics.ts)
  const analytics = useMemo(
    () => computeDashboardAnalytics({ accounts, entries, sales, purchases, expenses, products, contacts, timeframe, now: nowTick }),
    [accounts, entries, sales, purchases, expenses, products, contacts, timeframe, nowTick]
  );

  // Compact on axes ("Rs. 12.5k"), full amount in tooltips ("Rs. 12,500.00")
  const money = useMemo(() => makeCurrencyFmt(tenant?.currency), [tenant?.currency, tenant?.currencySymbol]);
  const pct = (v: number) => `${Math.round(v * 10) / 10}%`;

  const momData = useMemo(
    () => analytics.period.map(p => ({ monthKey: p.name, revenue: p.revenue, cogs: p.cogs, expenses: p.expenses, profit: p.profit })),
    [analytics]
  );
  const chartData = useMemo(
    () => analytics.period.map(p => ({ name: p.name, revenue: p.revenue, cogs: p.cogs, expense: p.expenses })),
    [analytics]
  );

  // KPI cards: totals are the SUM of the chart periods for the selected timeframe, so every card matches the charts below.
  const kpiTotals = analytics.kpi.totals;
  const kpiPrev = analytics.kpi.previous;
  const periodLabel = timeframe === 'all' ? 'all time' : timeframe === 'ytd' ? 'this year' : `last ${timeframe.replace('d', ' days')}`;
  const prevLabel = timeframe === '7d' ? 'prev. 7 days' : timeframe === '30d' ? 'prev. 30 days' : timeframe === '90d' ? 'prev. 90 days' : 'prev. period';
  const periodMargin = kpiTotals.revenue > 0 ? Math.round((kpiTotals.profit / kpiTotals.revenue) * 100) : 0;

  // Document counts inside the selected window (same range the charts use)
  const periodCounts = useMemo(() => {
    const { rangeStart, rangeEnd } = analytics.kpi;
    const inRange = (d: any) => { const t = toDate(d).getTime(); return t >= rangeStart && t < rangeEnd; };
    return {
      sales: sales.filter(x => !x.isVoided && !x.isDeleted && inRange(x.date ?? (x as any).createdAt)).length,
      outflows: purchases.filter(x => !x.isVoided && !x.isDeleted && inRange(x.date)).length
        + expenses.filter(x => !(x as any).isVoided && !x.isDeleted && inRange(x.date ?? (x as any).createdAt)).length,
    };
  }, [analytics.kpi, sales, purchases, expenses]);

  // Cash & Bank sparkline: running balance built backwards from today's real balance, so the last point = actual balance.
  const kpiSparklines = useMemo(() => {
    const nets = analytics.kpi.cashNet;
    const total = nets.reduce((s, v) => s + v, 0);
    let run = stats.cashBalance - total;
    const liquid = nets.map(n => { run += n; return { v: Math.round(run * 100) / 100 }; });
    return {
      revenue: analytics.kpi.revenue,
      expenses: analytics.kpi.expenses,
      profit: analytics.kpi.profit,
      liquid,
      cashStart: stats.cashBalance - total,
    };
  }, [analytics.kpi, stats.cashBalance]);

  // Liquidity breakdown (realtime from Firestore accounts)
  const liquidityChartData = useMemo(() => {
    const liquidAccounts = deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);
    return liquidAccounts.map(a => ({
      name: a.name,
      Balance: a.balance || 0,
      code: a.code
    }));
  }, [accounts]);

  // Product categories list
  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    products.forEach(p => {
      if (p.category) cats.add(p.category);
    });
    return Array.from(cats);
  }, [products]);

  // Filtered recent transaction entries
  const filteredEntries = useMemo(() => {
    return [...entries]
      .filter(e => !e.isVoided && !e.isDeleted)
      .filter(e => {
        if (txnStatusFilter !== 'all' && e.status !== txnStatusFilter) return false;
        if (!txnSearch.trim()) return true;
        const q = txnSearch.toLowerCase();
        const refMatch = e.reference?.toLowerCase().includes(q);
        const descMatch = e.description?.toLowerCase().includes(q);
        const lineMatch = e.lines?.some(l => l.accountName?.toLowerCase().includes(q) || l.memo?.toLowerCase().includes(q));
        return refMatch || descMatch || lineMatch;
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [entries, txnSearch, txnStatusFilter]);

  // Calendar helpers
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    return eachDayOfInterval({ start: monthStart, end: monthEnd });
  }, [currentMonth]);

  const getEntriesForDate = (date: Date) => {
    return entries.filter(e => {
      if (e.isVoided || e.isDeleted) return false;
      const entryDate = toDate(e.date);
      return isSameDay(entryDate, date);
    });
  };

  const navigateMonth = (direction: 'prev' | 'next') => {
    setCurrentMonth(prev => direction === 'prev' ? subMonths(prev, 1) : addMonths(prev, 1));
  };

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden space-y-4 pb-8 animate-in fade-in duration-300">
      
      {/* Clean Minimal Executive Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-bg-card p-4 sm:p-5 rounded-2xl border border-border-subtle shadow-2xs">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1.5 text-xs text-text-muted">
            <div className="flex items-center gap-1.5">
              <span className="relative flex w-1.5 h-1.5">
                <span className="absolute inline-flex w-full h-full rounded-full bg-emerald-500 opacity-75 animate-ping" />
                <span className="relative inline-flex rounded-full w-1.5 h-1.5 bg-emerald-500" />
              </span>
              <span className="font-medium text-text-main">{t('dashboard.live_realtime', 'Realtime Ledger')}</span>
            </div>
            <span aria-hidden="true" className="text-border-subtle">·</span>
            <span className="font-mono">
              {format(new Date(), 'EEEE, MMM d, yyyy')}
            </span>
            {tenant?.businessType && (
              <>
                <span aria-hidden="true" className="text-border-subtle">·</span>
                <span className="text-text-muted capitalize">
                  {BUSINESS_TYPES.find(b => b.id === tenant.businessType)?.name || tenant.businessType}
                </span>
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-[28px] font-semibold text-text-main tracking-tight font-display truncate">
            {tenant?.name || 'Accufast'} <span className="font-normal text-text-muted">Overview</span>
          </h1>
        </div>

        {/* Timeframe selector & Sync */}
        <div className="flex items-center gap-2 min-w-0 max-w-full">
          {/* Timeframe segmented control */}
          <ScrollArrows wrapperClassName="min-w-0" className="flex bg-bg-alt/80 border border-border-subtle p-1 rounded-xl items-center shadow-2xs">
            {[
              { id: '7d', label: '7D' },
              { id: 'month', label: 'Month' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: 'ytd', label: 'YTD' },
              { id: 'all', label: 'ALL' },
            ].map(tf => (
              <button
                key={tf.id}
                type="button"
                onClick={() => setTimeframe(tf.id as TimeFrame)}
                className={cn(
                  "px-3 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer min-h-8 tap-auto uppercase",
                  timeframe === tf.id
                    ? "bg-bg-card text-text-main shadow-xs font-semibold"
                    : "text-text-muted hover:text-text-main hover:bg-bg-card/50"
                )}
              >
                {tf.label}
              </button>
            ))}
          </ScrollArrows>

          {/* Sync / Refresh */}
          <button
            type="button"
            onClick={handleManualRefresh}
            className="w-9 h-9 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-text-muted hover:text-text-main transition-all flex items-center justify-center cursor-pointer shadow-2xs shrink-0"
            title={t('common.sync', 'Force refresh real-time state')}
            aria-label="Refresh Dashboard"
          >
            <RefreshCw className={cn("w-3.5 h-3.5 text-text-muted", isRefreshing && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Primary Action & Navigation Command Strip */}
      <ScrollArrows className="flex items-center gap-2 pb-0.5">
        <Link 
          to="/app/sales/invoices" 
          className="px-3.5 py-2 bg-text-main text-bg-main hover:opacity-90 rounded-xl text-xs font-semibold tracking-wide flex items-center gap-1.5 transition-all shadow-xs shrink-0"
        >
          <Receipt className="w-3.5 h-3.5" />
          <span>New Invoice</span>
        </Link>
        {isModuleActive(tenant, 'pos') && (
          <Link 
            to="/app/pos" 
            className="px-3.5 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-main transition-all flex items-center gap-1.5 shadow-2xs shrink-0"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-text-muted" />
            <span>POS Counter</span>
          </Link>
        )}
        <Link 
          to="/app/accounting/receivables" 
          className="px-3.5 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-main transition-all flex items-center gap-1.5 shadow-2xs shrink-0"
        >
          <ArrowDownLeft className="w-3.5 h-3.5 text-sky-500" />
          <span>Receivables</span>
        </Link>
        <Link 
          to="/app/accounting/payables" 
          className="px-3.5 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-main transition-all flex items-center gap-1.5 shadow-2xs shrink-0"
        >
          <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
          <span>Payables</span>
        </Link>
        {isModuleActive(tenant, 'inventory') && (
          <Link 
            to="/app/inventory" 
            className="px-3.5 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-main transition-all flex items-center gap-1.5 shadow-2xs shrink-0"
          >
            <Package className="w-3.5 h-3.5 text-emerald-500" />
            <span>Inventory</span>
          </Link>
        )}
        <Link 
          to="/app/accounting/day-book" 
          className="px-3.5 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-main transition-all flex items-center gap-1.5 shadow-2xs shrink-0"
        >
          <BookOpen className="w-3.5 h-3.5 text-text-muted" />
          <span>Day Book</span>
        </Link>
      </ScrollArrows>

      {/* Primary KPIs: values follow the selected timeframe, deltas compare with the previous equal period */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard
          title="Revenue"
          icon={TrendingUp}
          color="#FE9F43"
          solid
          value={<AnimatedCounter value={kpiTotals.revenue} currency={tenant?.currency || 'USD'} />}
          subText={`${periodCounts.sales} sales · ${periodLabel}`}
          data={kpiSparklines.revenue}
          delta={kpiPrev ? pctChange(kpiTotals.revenue, kpiPrev.revenue) : null}
          deltaLabel={prevLabel}
          onClick={() => setActiveModal('revenue')}
        />
        <KpiCard
          title="Expenses"
          icon={TrendingDown}
          color="#092C4C"
          solid
          value={<AnimatedCounter value={kpiTotals.expenses} currency={tenant?.currency || 'USD'} />}
          subText={`${periodCounts.outflows} outflows · ${periodLabel}`}
          data={kpiSparklines.expenses}
          delta={kpiPrev ? pctChange(kpiTotals.expenses, kpiPrev.expenses) : null}
          invertDelta
          deltaLabel={prevLabel}
          onClick={() => setActiveModal('expenses')}
        />
        <KpiCard
          title="Net Profit"
          icon={DollarSign}
          color="#0F9385"
          solid
          value={<AnimatedCounter value={kpiTotals.profit} currency={tenant?.currency || 'USD'} />}
          subText={`${periodMargin}% margin · ${periodLabel}`}
          data={kpiSparklines.profit}
          delta={kpiPrev ? pctChange(kpiTotals.profit, kpiPrev.profit) : null}
          deltaLabel={prevLabel}
          onClick={() => setActiveModal('profit')}
        />
        <KpiCard
          title="Cash & Bank"
          icon={Wallet}
          color="#165EF0"
          solid
          value={<AnimatedCounter value={stats.cashBalance} currency={tenant?.currency || 'USD'} />}
          subText={`${stats.cashPct}% Cash · ${stats.bankPct}% Bank`}
          data={kpiSparklines.liquid}
          delta={timeframe === 'all' ? null : pctChange(stats.cashBalance, kpiSparklines.cashStart)}
          deltaLabel={`vs start of period`}
          onClick={() => setActiveModal('liquid')}
        />
      </div>

      {/* Secondary Quick Balance & Operations KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setActiveModal('receivables')}
          className="text-left bg-bg-card border border-border-subtle rounded-xl p-3 sm:p-3.5 cursor-pointer hover:border-text-muted/40 transition-all flex flex-col justify-between shadow-2xs min-w-0 overflow-hidden card-move card-rise"
        >
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-medium truncate">Receivables</span>
            <ArrowDownLeft className="w-3.5 h-3.5 text-sky-500 shrink-0 ml-1" />
          </div>
          <div 
            className="text-sm xs:text-base sm:text-lg font-bold text-text-main font-mono tabular-nums truncate block leading-tight"
            title={formatCurrency(stats.receivables, tenant?.currency || 'USD')}
          >
            {formatCurrency(stats.receivables, tenant?.currency || 'USD')}
          </div>
          <div className="mt-1 text-[10.5px] text-text-muted truncate">
            {stats.customersCount} clients
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('payables')}
          className="text-left bg-bg-card border border-border-subtle rounded-xl p-3 sm:p-3.5 cursor-pointer hover:border-text-muted/40 transition-all flex flex-col justify-between shadow-2xs min-w-0 overflow-hidden card-move card-rise"
        >
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-medium truncate">Payables</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-500 shrink-0 ml-1" />
          </div>
          <div 
            className="text-sm xs:text-base sm:text-lg font-bold text-text-main font-mono tabular-nums truncate block leading-tight"
            title={formatCurrency(stats.payables, tenant?.currency || 'USD')}
          >
            {formatCurrency(stats.payables, tenant?.currency || 'USD')}
          </div>
          <div className="mt-1 text-[10.5px] text-text-muted truncate">
            {stats.suppliersCount} vendors
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('stock')}
          className="text-left bg-bg-card border border-border-subtle rounded-xl p-3 sm:p-3.5 cursor-pointer hover:border-text-muted/40 transition-all flex flex-col justify-between shadow-2xs min-w-0 overflow-hidden card-move card-rise"
        >
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-medium truncate">Inventory</span>
            <Package className="w-3.5 h-3.5 text-emerald-500 shrink-0 ml-1" />
          </div>
          <div 
            className="text-sm xs:text-base sm:text-lg font-bold text-text-main font-mono tabular-nums truncate block leading-tight"
            title={formatCurrency(stats.stockValue, tenant?.currency || 'USD')}
          >
            {formatCurrency(stats.stockValue, tenant?.currency || 'USD')}
          </div>
          <div className="mt-1 text-[10.5px] text-text-muted truncate">
            {stats.totalProductsCount} SKUs
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('liquid')}
          className="text-left bg-bg-card border border-border-subtle rounded-xl p-3 sm:p-3.5 cursor-pointer hover:border-text-muted/40 transition-all flex flex-col justify-between shadow-2xs min-w-0 overflow-hidden card-move card-rise"
        >
          <div className="flex items-center justify-between text-text-muted mb-1">
            <span className="text-xs font-medium truncate">Liquidity Ratio</span>
            <Scale className="w-3.5 h-3.5 text-violet-500 shrink-0 ml-1" />
          </div>
          <div 
            className="text-sm xs:text-base sm:text-lg font-bold text-text-main font-mono tabular-nums truncate block leading-tight"
            title={stats.payables > 0 ? `${(stats.cashBalance / stats.payables).toFixed(1)}× coverage` : 'Solvent'}
          >
            {stats.payables > 0 ? `${(stats.cashBalance / stats.payables).toFixed(1)}×` : 'Solvent'}
          </div>
          <div className="mt-1 text-[10.5px] text-text-muted truncate">
            {stats.payables > 0 ? 'Cash vs payables' : 'No supplier dues'}
          </div>
        </button>
      </div>

      {/* FULL-PAGE EXPANSIVE PRIMARY FINANCIAL OVERVIEW CHART */}
      <div className="w-full bg-bg-card border border-border-subtle rounded-xl p-4 sm:p-5 space-y-3 card-move card-rise">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-border-subtle">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-xs text-text-main">
                {t('dashboard.monthly_financial_trajectory', 'Revenue vs Expenses vs Net Profit')}
              </h3>
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[9.5px] font-mono text-text-muted bg-bg-alt border border-border-subtle">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                </span>
                Realtime
              </span>
            </div>
            <p className="text-[11.5px] text-text-muted font-normal">
              Revenue, expenses and net profit for the selected period
            </p>
          </div>
          <div className="flex items-center flex-wrap gap-2.5">
            <div className="flex items-center gap-3 text-[11px] text-text-muted">
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" />
                <span>{t('dashboard.revenue', 'Revenue')}</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                <span>COGS</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                <span>{t('dashboard.expenses', 'Expenses')}</span>
              </span>
              <span className="flex items-center gap-1.5 font-medium">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500" />
                <span>{t('dashboard.net_profit', 'Net Profit')}</span>
              </span>
            </div>

            <span className="text-[10px] font-mono text-text-muted bg-bg-alt px-2 py-1 rounded border border-border-subtle">
              {timeframe.toUpperCase()}
            </span>
          </div>
        </div>

        <div className="h-[260px] sm:h-[300px] w-full">
          <ComboChart data={momData} xKey="monthKey" fmt={money} series={[{ key: 'revenue', name: 'Revenue', color: C.indigo }, { key: 'cogs', name: 'COGS', color: C.amber }, { key: 'expenses', name: 'Expenses', color: C.rose }, { key: 'profit', name: 'Net Profit', color: C.emerald, type: 'line' } as any]} />
        </div>
      </div>

      {/* Three focused charts (+ the main chart above = 4 total) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ChartCard title="Cash Flow" subtitle="Money in vs money out" badge="Line" h={240}>
          <MultiLineChart data={analytics.period} xKey="name" fmt={money} series={[{ key: 'cashIn', name: 'Cash in', color: C.emerald }, { key: 'cashOut', name: 'Cash out', color: C.amber }]} />
        </ChartCard>
        <ChartCard title="Expense Breakdown" subtitle="Where the money goes" badge="Donut" h={240}>
          <DoughnutChart data={analytics.expenseBreakdown} fmt={money} centerLabel="Total" centerValue={money(analytics.expenseBreakdown.reduce((sum, r) => sum + r.value, 0))} />
        </ChartCard>
        <ChartCard title="Top Products" subtitle="Best sellers by sales value" badge="Bar" h={240}>
          <HorizontalBarChart data={analytics.topProducts} fmt={money} yWidth={100} series={[{ key: 'value', name: 'Sales' }]} />
        </ChartCard>
      </div>

      {/* LOWER SECTION: VERIFIED LEDGER ENTRIES FEED & FINANCIAL CALENDAR */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        
        {/* Realtime Ledger Feed (2 cols) */}
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-bg-card border border-border-subtle rounded-xl p-4 sm:p-5 space-y-3 card-move card-rise">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-border-subtle">
              <div className="flex items-center gap-1.5">
                <FileCheck className="w-3.5 h-3.5 text-text-muted" />
                <h3 className="font-medium text-xs text-text-main">
                  {t('accounting.posted_entries', 'Posted General Ledger Entries')}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted" />
                  <input
                    type="text"
                    value={txnSearch}
                    onChange={(e) => setTxnSearch(e.target.value)}
                    placeholder={`${t('common.search', 'Search ref, account')}...`}
                    className="pl-7 pr-6 py-1 text-[11px] bg-bg-alt border border-border-subtle rounded-lg text-text-main focus:outline-none focus:border-text-muted w-36 sm:w-48 font-normal"
                  />
                  {txnSearch && (
                    <button onClick={() => setTxnSearch('')} className="absolute right-2 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-main">
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>

                {/* Status Filter */}
                <select
                  value={txnStatusFilter}
                  onChange={(e) => setTxnStatusFilter(e.target.value as any)}
                  className="px-2 py-1 text-[11px] bg-bg-alt border border-border-subtle rounded-lg text-text-main font-normal focus:outline-none"
                >
                  <option value="all">{t('common.all_status', 'All Status')}</option>
                  <option value="posted">{t('common.posted', 'Posted')}</option>
                  <option value="draft">{t('common.draft', 'Draft')}</option>
                </select>
              </div>
            </div>

            {/* Transactions List */}
            <div className="space-y-1.5 max-h-[290px] overflow-y-auto custom-scrollbar pr-1">
              {filteredEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-text-muted space-y-1.5">
                  <p>{t('accounting.no_journal_entries', 'No journal entries match your search criteria.')}</p>
                  {txnSearch && (
                    <button onClick={() => setTxnSearch('')} className="text-text-main font-medium hover:underline text-[11px]">
                      {t('common.clear_filter', 'Clear Search Filter')}
                    </button>
                  )}
                </div>
              ) : (
                filteredEntries.map((entry) => {
                  const entrySum = entry.lines?.reduce((tot, current) => tot + (current.debit || 0), 0) || 0;
                  return (
                    <div 
                      key={entry.id} 
                      onClick={() => setSelectedEntryDetail(entry)}
                      className="flex justify-between items-center text-xs border border-border-subtle hover:border-text-muted/40 bg-bg-card hover:bg-bg-alt p-2.5 rounded-lg transition-all cursor-pointer group"
                    >
                      <div className="space-y-0.5 min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-text-main font-mono text-[11.5px] transition-colors">{entry.reference || 'JE-ENTRY'}</span>
                          <span className="text-[9.5px] font-mono text-text-muted">
                            · {entry.lines?.length || 0} {t('accounting.splits', 'splits')}
                          </span>
                        </div>
                        <div className="text-[10.5px] text-text-muted truncate font-normal">
                          {entry.description || t('accounting.general_ledger_entry', 'General Ledger Entry')} &bull; <span className="font-mono">{toDate(entry.date).toLocaleDateString()}</span>
                        </div>
                      </div>

                      <div className="text-right flex items-center gap-2.5 shrink-0">
                        <div>
                          <span className="font-semibold text-text-main font-mono text-xs block">
                            {formatCurrency(entrySum, tenant?.currency || 'USD')}
                          </span>
                          <span className="text-[10px] font-mono text-text-muted capitalize">
                            {entry.status || t('common.posted', 'Posted')}
                          </span>
                        </div>
                        <Eye className="w-3.5 h-3.5 text-text-muted opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

          </div>
        </div>

        {/* Right Side: Financial Calendar & Day Log */}
        <div className="space-y-3 lg:col-span-1">
          <div className="bg-bg-card border border-border-subtle rounded-xl p-4 sm:p-5 card-move card-rise">
            
            <div className="flex items-center justify-between mb-3 pb-2 border-b border-border-subtle">
              <div className="flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-text-muted" />
                <h3 className="font-medium text-xs text-text-main">
                  {t('dashboard.financial_calendar', 'Financial Calendar')}
                </h3>
              </div>
              
              <div className="flex items-center gap-1">
                <button
                  onClick={() => navigateMonth('prev')}
                  className="p-1 hover:bg-bg-alt rounded-md text-text-muted hover:text-text-main cursor-pointer"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button 
                  onClick={() => setCurrentMonth(new Date())}
                  className="text-[11.5px] font-medium text-text-main hover:text-text-muted px-1 py-0.5 rounded hover:bg-bg-alt"
                  title={t('dashboard.jump_today', 'Jump to today')}
                >
                  {format(currentMonth, 'MMM yyyy')}
                </button>
                <button
                  onClick={() => navigateMonth('next')}
                  className="p-1 hover:bg-bg-alt rounded-md text-text-muted hover:text-text-main cursor-pointer"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 mb-1.5">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, idx) => (
                <div key={idx} className="text-[10px] text-text-muted text-center font-normal py-0.5">
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1">
              {Array.from({ length: startOfMonth(currentMonth).getDay() }).map((_, i) => (
                <div key={`empty-${i}`} className="aspect-square" />
              ))}
              {calendarDays.map(day => {
                const entriesForDay = getEntriesForDate(day);
                const isSelected = selectedDate && isSameDay(day, selectedDate);
                const isDayToday = isToday(day);
                const hasEntries = entriesForDay.length > 0;

                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "aspect-square rounded-md flex flex-col items-center justify-center transition-all text-[11px] font-normal relative p-0.5 cursor-pointer",
                      isSelected
                        ? "bg-text-main text-bg-main shadow-xs font-medium"
                        : isDayToday
                          ? "bg-bg-alt text-text-main border border-border-subtle"
                          : "hover:bg-bg-alt text-text-muted",
                      hasEntries && !isSelected && "bg-bg-alt/40"
                    )}
                  >
                    <span>{format(day, 'd')}</span>
                    {hasEntries && (
                      <div className={cn("w-1 h-1 rounded-full absolute bottom-0.5", isSelected ? "bg-bg-main" : "bg-text-muted")} />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedDate && (
              <div className="mt-3 pt-2.5 border-t border-border-subtle">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-medium text-text-main text-[11.5px]">{format(selectedDate, 'MMM d, yyyy')}</span>
                  <span className="text-[10px] font-mono text-text-muted">
                    {getEntriesForDate(selectedDate).length} {t('accounting.transactions', 'txns')}
                  </span>
                </div>
                <div className="space-y-1 max-h-[110px] overflow-y-auto custom-scrollbar">
                  {getEntriesForDate(selectedDate).map(entry => (
                    <div 
                      key={entry.id} 
                      onClick={() => setSelectedEntryDetail(entry)}
                      className="p-1.5 bg-bg-alt/50 hover:bg-bg-alt rounded-md text-[11px] flex items-center justify-between cursor-pointer transition-colors"
                    >
                      <span className="font-normal text-text-main truncate max-w-[120px]">{entry.description || t('accounting.transaction', 'Transaction')}</span>
                      <span className="font-semibold text-text-main font-mono text-[10.5px]">
                        {formatCurrency(entry.lines?.reduce((s, l) => s + (l.debit || 0), 0) || 0, tenant?.currency || 'USD')}
                      </span>
                    </div>
                  ))}
                  {getEntriesForDate(selectedDate).length === 0 && (
                    <p className="text-[10px] text-text-muted italic text-center py-1.5">{t('accounting.no_entries_logged', 'No entries logged on this date')}</p>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>

      </div>

      {/* KPI DRILL-DOWN OVERLAY MODALS */}
      <AnimatePresence>
        {activeModal && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-bg-card border border-border-subtle rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            >
              {/* Modal Header */}
              <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-bg-alt/30">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-bg-alt rounded-lg text-text-main border border-border-subtle">
                    {activeModal === 'revenue' && <TrendingUp className="w-4 h-4 text-text-main" />}
                    {activeModal === 'expenses' && <TrendingDown className="w-4 h-4 text-text-main" />}
                    {activeModal === 'profit' && <DollarSign className="w-4 h-4 text-text-main" />}
                    {activeModal === 'liquid' && <Wallet className="w-4 h-4 text-text-main" />}
                    {activeModal === 'receivables' && <Users className="w-4 h-4 text-text-main" />}
                    {activeModal === 'payables' && <Truck className="w-4 h-4 text-text-main" />}
                    {activeModal === 'stock' && <Package className="w-4 h-4 text-text-main" />}
                    {activeModal === 'warehouses' && <Building2 className="w-4 h-4 text-text-main" />}
                  </div>
                  <div>
                    <h2 className="text-base font-medium text-text-main capitalize">
                      {activeModal} {t('dashboard.indicator_breakdown', 'Detailed Indicator Breakdown')}
                    </h2>
                    <p className="text-xs text-text-muted">{t('dashboard.realtime_ledger_data', 'Realtime data retrieved directly from ledger')}</p>
                  </div>
                </div>

                <button
                  onClick={() => setActiveModal(null)}
                  className="p-1.5 hover:bg-bg-alt rounded-lg text-text-muted hover:text-text-main cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar">
                
                {/* Revenue Modal */}
                {activeModal === 'revenue' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl">
                        <span className="text-xs font-medium text-text-muted block">{t('dashboard.total_revenue', 'Total Revenue')} · {periodLabel}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(kpiTotals.revenue, tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl">
                        <span className="text-xs font-medium text-text-muted block">{t('sales.orders', 'Logged Sales Orders')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{sales.length} {t('sales.orders', 'Orders')}</span>
                      </div>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('sales.recent_orders', 'Recent Sales Orders')}</h4>
                    <div className="space-y-2">
                      {sales.slice(0, 6).map(s => (
                        <div key={s.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{(s as any).orderNumber || s.invoiceNumber || s.id}</span>
                            <span className="text-[10.5px] text-text-muted">{s.customerName || t('pos.walk_in_customer', 'Walk-in Customer')} &bull; {toDate(s.createdAt || s.date).toLocaleDateString()}</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency(s.totalAmount, tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                      {sales.length === 0 && <p className="text-xs text-text-muted italic py-4 text-center">{t('sales.no_sales_found', 'No sales orders found.')}</p>}
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/pos" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('pos.open_terminal', 'Open POS Terminal')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Liquid Capital Modal */}
                {activeModal === 'liquid' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl">
                        <span className="text-xs font-medium text-text-muted block">{t('pos.cash', 'Cash Balances')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(stats.cashVal, tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl">
                        <span className="text-xs font-medium text-text-muted block">{t('pos.bank', 'Bank Balances')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(stats.bankVal, tenant?.currency || 'PKR')}</span>
                      </div>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('accounting.liquid_accounts', 'Liquid Accounts List')}</h4>
                    <div className="space-y-2">
                      {accounts.filter(isLiquidPaymentAccount).map(acc => (
                        <div key={acc.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{acc.name} ({acc.code})</span>
                            <span className="text-[10px] text-text-muted capitalize">{acc.type}</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency(acc.balance || 0, tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/accounting/chart-of-accounts" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('accounting.chart_of_accounts', 'Manage Chart of Accounts')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Receivables Modal */}
                {activeModal === 'receivables' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-medium text-text-muted block">{t('accounting.receivables', 'Total Accounts Receivable')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(stats.receivables, tenant?.currency || 'PKR')}</span>
                      </div>
                      <span className="text-xs font-normal text-text-muted bg-bg-card px-2.5 py-1 rounded border border-border-subtle">
                        {stats.customersCount} {t('contacts.customers', 'Customers')}
                      </span>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('accounting.customer_balances', 'Customer Balances')}</h4>
                    <div className="space-y-2">
                      {contacts.filter(c => c.type === 'customer' || !c.type).slice(0, 8).map(c => (
                        <div key={c.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{c.name}</span>
                            <span className="text-[10px] text-text-muted">{c.phone || c.email || t('contacts.customer_contact', 'Customer Contact')}</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency(c.balance || c.openingReceivable || 0, tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/contacts/customers" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('contacts.view_all_customers', 'View All Customers')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Payables Modal */}
                {activeModal === 'payables' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-medium text-text-muted block">{t('accounting.payables', 'Total Accounts Payable')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(stats.payables, tenant?.currency || 'PKR')}</span>
                      </div>
                      <span className="text-xs font-normal text-text-muted bg-bg-card px-2.5 py-1 rounded border border-border-subtle">
                        {stats.suppliersCount} {t('contacts.suppliers', 'Suppliers')}
                      </span>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('accounting.supplier_balances', 'Supplier Balances')}</h4>
                    <div className="space-y-2">
                      {contacts.filter(c => c.type === 'supplier').slice(0, 8).map(c => (
                        <div key={c.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{c.name}</span>
                            <span className="text-[10px] text-text-muted">{c.phone || c.email || t('contacts.supplier_contact', 'Supplier Contact')}</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency(c.balance || c.openingPayable || 0, tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/contacts/suppliers" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('contacts.view_all_suppliers', 'View All Suppliers')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Stock Modal */}
                {activeModal === 'stock' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-medium text-text-muted block">{t('inventory.stock_valuation', 'Total Stock Valuation')}</span>
                        <span className="text-xl font-medium font-mono text-text-main">{formatCurrency(stats.stockValue, tenant?.currency || 'PKR')}</span>
                      </div>
                      <span className="text-xs font-normal text-text-muted bg-bg-card px-2.5 py-1 rounded border border-border-subtle">
                        {stats.totalProductsCount} {t('inventory.catalog_skus', 'SKUs')}
                      </span>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('inventory.reorder_alerts', 'Low Stock Reorder Alerts')}</h4>
                    <div className="space-y-2">
                      {stats.lowStockProducts.map(p => (
                        <div key={p.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{p.name}</span>
                            <span className="text-[10px] text-text-muted">{t('inventory.quantity', 'Qty')}: {p.stockLevel ?? p.openingQty ?? 0} ({t('inventory.min_stock', 'Min Threshold')}: {p.minStockLevel || p.minStock || 5})</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency((p.stockLevel ?? p.openingQty ?? 0) * (p.cost || 0), tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                      {stats.lowStockProducts.length === 0 && (
                        <p className="text-xs text-text-muted font-normal py-3 text-center bg-bg-alt rounded-lg border border-border-subtle">
                          {t('inventory.all_stock_healthy', 'All product inventory stock levels are healthy!')}
                        </p>
                      )}
                    </div>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/inventory" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('inventory.title', 'Inventory Catalog')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Warehouses Modal */}
                {activeModal === 'warehouses' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl">
                      <span className="text-xs font-medium text-text-muted block">{t('inventory.storage_locations', 'Storage Locations')}</span>
                      <span className="text-xl font-normal text-text-main">{t('inventory.central_depot', 'Central Warehouse Depot')}</span>
                    </div>

                    <p className="text-xs text-text-muted">
                      {t('inventory.depot_desc', 'Your business primary depot handles central inventory stocking, goods receipts, and POS fulfillment.')}
                    </p>

                    <div className="pt-2 flex justify-end">
                      <Link to="/app/inventory/warehouses" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        {t('inventory.manage_warehouses', 'Manage Storage Facilities')} <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Net Profit Modal */}
                {activeModal === 'profit' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-medium text-text-muted block">Net Operating Profit · {periodLabel}</span>
                        <span className={cn(
                          "text-2xl font-bold font-mono tracking-tight",
                          kpiTotals.profit >= 0 ? "text-emerald-500" : "text-rose-500"
                        )}>
                          {formatCurrency(kpiTotals.profit, tenant?.currency || 'PKR')}
                        </span>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-bg-card border border-border-subtle text-text-muted">
                        {periodMargin}% Net Margin
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg">
                        <span className="text-[10px] font-semibold text-text-muted uppercase block">Sales Revenue</span>
                        <span className="text-sm font-bold font-mono text-text-main">
                          {formatCurrency(kpiTotals.revenue, tenant?.currency || 'PKR')}
                        </span>
                      </div>
                      <div className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg">
                        <span className="text-[10px] font-semibold text-text-muted uppercase block">Cost of Goods</span>
                        <span className="text-sm font-bold font-mono text-amber-500">
                          {formatCurrency(kpiTotals.cogs, tenant?.currency || 'PKR')}
                        </span>
                      </div>
                      <div className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg">
                        <span className="text-[10px] font-semibold text-text-muted uppercase block">Gross Profit</span>
                        <span className="text-sm font-bold font-mono text-emerald-500">
                          {formatCurrency(kpiTotals.grossProfit, tenant?.currency || 'PKR')}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 bg-bg-alt/30 border border-border-subtle rounded-xl space-y-2 text-xs">
                      <div className="flex justify-between items-center text-text-muted">
                        <span>Gross Sales Revenue:</span>
                        <span className="font-mono text-text-main font-semibold">{formatCurrency(kpiTotals.revenue, tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="flex justify-between items-center text-text-muted">
                        <span>Less: Cost of Goods Sold:</span>
                        <span className="font-mono text-amber-500 font-semibold">- {formatCurrency(kpiTotals.cogs, tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="flex justify-between items-center text-text-main font-semibold pt-1 border-t border-border-subtle">
                        <span>Gross Profit Retained:</span>
                        <span className="font-mono text-emerald-500">{formatCurrency(kpiTotals.grossProfit, tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="flex justify-between items-center text-text-muted">
                        <span>Less: Operating Expenses:</span>
                        <span className="font-mono text-rose-500 font-semibold">- {formatCurrency(Math.max(0, kpiTotals.expenses - kpiTotals.cogs), tenant?.currency || 'PKR')}</span>
                      </div>
                      <div className="flex justify-between items-center text-text-main font-bold pt-1.5 border-t border-border-subtle text-sm">
                        <span>Net Operating Profit:</span>
                        <span className={cn("font-mono", kpiTotals.profit >= 0 ? "text-emerald-500" : "text-rose-500")}>
                          {formatCurrency(kpiTotals.profit, tenant?.currency || 'PKR')}
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <Link to="/app/accounting/reports/profit-and-loss" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-medium flex items-center gap-1.5">
                        View Full Profit & Loss <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

                {/* Expenses Modal */}
                {activeModal === 'expenses' && (
                  <div className="space-y-4">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                      <div>
                        <span className="text-xs font-medium text-text-muted block">Total Spendings · {periodLabel}</span>
                        <span className="text-xl font-bold font-mono text-text-main">{formatCurrency(kpiTotals.expenses, tenant?.currency || 'PKR')}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg">
                        <span className="text-[10px] font-semibold text-text-muted uppercase block">Cost of Goods</span>
                        <span className="text-base font-bold font-mono text-amber-500">{formatCurrency(kpiTotals.cogs, tenant?.currency || 'PKR')}</span>
                        <span className="text-[10.5px] text-text-muted block mt-0.5">Sold product inventory cost</span>
                      </div>
                      <div className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg">
                        <span className="text-[10px] font-semibold text-text-muted uppercase block">Operating Expenses</span>
                        <span className="text-base font-bold font-mono text-rose-500">{formatCurrency(Math.max(0, kpiTotals.expenses - kpiTotals.cogs), tenant?.currency || 'PKR')}</span>
                        <span className="text-[10.5px] text-text-muted block mt-0.5">Operational overhead & vouchers</span>
                      </div>
                    </div>

                    <h4 className="font-medium text-xs text-text-muted pt-2">{t('expenses.direct_expenses', 'Recent Operating Expenses')}</h4>
                    <div className="space-y-2">
                      {expenses.slice(0, 6).map(e => (
                        <div key={e.id} className="p-3 bg-bg-alt/50 border border-border-subtle rounded-lg flex items-center justify-between text-xs">
                          <div>
                            <span className="font-normal text-text-main block">{e.description || t('expenses.title', 'Expense Entry')}</span>
                            <span className="text-[10px] text-text-muted">{toDate(e.date).toLocaleDateString()}</span>
                          </div>
                          <span className="font-normal font-mono text-text-main">{formatCurrency(e.amount, tenant?.currency || 'PKR')}</span>
                        </div>
                      ))}
                      {expenses.length === 0 && <p className="text-xs text-text-muted italic py-3 text-center">{t('expenses.no_expenses', 'No direct expense vouchers logged.')}</p>}
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <Link to="/app/finance/expenses" onClick={() => setActiveModal(null)} className="px-3.5 py-2 bg-text-main text-bg-main rounded-lg text-xs font-normal flex items-center gap-1.5">
                        Manage Expenses <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                )}

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* JOURNAL ENTRY DETAIL MODAL */}
      <AnimatePresence>
        {selectedEntryDetail && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-bg-card border border-border-subtle rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden"
            >
              <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-bg-alt/30">
                <div>
                  <h2 className="text-base font-medium text-text-main flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-text-muted" />
                    {t('accounting.journal_entry', 'Journal Entry')} {selectedEntryDetail.reference || selectedEntryDetail.id}
                  </h2>
                  <p className="text-xs text-text-muted">
                    {toDate(selectedEntryDetail.date).toLocaleDateString()} &bull; {selectedEntryDetail.description || t('common.no_description', 'No description')}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedEntryDetail(null)}
                  className="p-1.5 hover:bg-bg-alt rounded-lg text-text-muted hover:text-text-main cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 custom-scrollbar">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border-subtle text-text-muted">
                      <th className="pb-2 font-medium text-xs">{t('accounting.account', 'Account')}</th>
                      <th className="pb-2 font-medium text-xs text-right">{t('accounting.debit', 'Debit')}</th>
                      <th className="pb-2 font-medium text-xs text-right">{t('accounting.credit', 'Credit')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50">
                    {selectedEntryDetail.lines?.map((line, idx) => (
                      <tr key={idx} className="hover:bg-bg-alt/30">
                        <td className="py-2.5 font-normal text-text-main">
                          {line.accountName || accounts.find(a => a.id === line.accountId)?.name || t('accounting.account', 'Account')}
                          {line.memo && <span className="block text-[10px] text-text-muted">{line.memo}</span>}
                        </td>
                        <td className="py-2.5 text-right font-mono font-normal text-text-main">
                          {line.debit > 0 ? formatCurrency(line.debit, tenant?.currency || 'PKR') : '-'}
                        </td>
                        <td className="py-2.5 text-right font-mono font-normal text-text-main">
                          {line.credit > 0 ? formatCurrency(line.credit, tenant?.currency || 'PKR') : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 border-t border-border-subtle bg-bg-alt/30 flex justify-end">
                <button
                  onClick={() => setSelectedEntryDetail(null)}
                  className="px-4 py-2 bg-bg-card hover:bg-bg-alt border border-border-subtle text-text-main rounded-lg text-xs font-normal"
                >
                  {t('common.close', 'Close')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
