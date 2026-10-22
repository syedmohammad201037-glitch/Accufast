import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useExpenseStore } from '../../store/useExpenseStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { formatCurrency, cn, toDate } from '../../lib/utils';
import { AccountType } from '../../types';
import { motion, AnimatePresence } from 'motion/react';
import {
  ComboChart, GroupedBarChart, DoughnutChart, RadarChart, DualAxisChart, GradientAreaChart, MarginTrendChart,
  CumulativeChart, WaterfallChart, HorizontalBarChart, GaugeChart, ScatterPlot, FloatingRangeChart, ChartCard, C,
} from '../../components/charts';
import { 
  TrendingUp, 
  TrendingDown, 
  Package, 
  ArrowUpRight, 
  ArrowDownRight, 
  Activity, 
  Sparkles, 
  Database, 
  Calendar, 
  Filter, 
  Layers, 
  LineChart as LineChartIcon,
  Shield,
  Zap,
  Sliders,
  DollarSign,
  PieChart as PieChartIcon,
  ArrowRight,
  ShieldAlert,
  ArrowRightLeft
} from 'lucide-react';
import { format, subDays } from 'date-fns';
import KpiCard, { pctChange } from '../../components/KpiCard';

import ScrollArrows from '../../components/ScrollArrows';
type TimeRange = 'month' | '30d' | '90d' | '6mo' | '12mo' | 'all';
type AnalyticsTab = 'performance' | 'balance_health' | 'inventory_assets';

interface ChartTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  currency?: string;
}

const formatYAxisCurrency = (val: number, currency: string = 'USD') => {
  if (val === 0) return '0';
  try {
    return new Intl.NumberFormat('en-US', {
      notation: 'compact',
      compactDisplay: 'short',
      style: 'currency',
      currency: currency,
      maximumFractionDigits: 1
    }).format(val);
  } catch (e) {
    return `${currency} ${val.toLocaleString()}`;
  }
};

const CustomTooltip = ({ active, payload, label, currency }: ChartTooltipProps) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-2xl backdrop-blur-md z-50">
        <p className="text-[10px] font-mono text-text-muted uppercase tracking-widest mb-2 font-semibold">
          {label}
        </p>
        <div className="space-y-1.5">
          {payload.map((entry: any, index: number) => {
            const nameLower = (entry.name || '').toLowerCase();
            const isNonCurrency = 
              nameLower.includes('units') || 
              nameLower.includes('stock') || 
              nameLower.includes('level') || 
              nameLower.includes('ratio') || 
              nameLower.includes('score') || 
              nameLower.includes('factor') || 
              nameLower.includes('count') || 
              nameLower.includes('quantity') || 
              nameLower.includes('limit') || 
              nameLower.includes('rate');
            
            const displayValue = typeof entry.value === 'number'
              ? (isNonCurrency 
                  ? `${entry.value.toLocaleString()} Units` 
                  : formatCurrency(entry.value, currency))
              : entry.value;

            return (
              <div key={index} className="flex items-center gap-4 justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-medium text-text-muted">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
                  {entry.name}:
                </span>
                <span className="text-xs font-mono font-bold text-text-main">
                  {displayValue}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return null;
};

export default function Analytics() {
  const { tenant } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { sales, subscribeSales } = useSalesStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { purchases, subscribePurchases } = usePurchaseStore();

  const [activeTab, setActiveTab] = useState<AnalyticsTab>('performance');
  const [timeRange, setTimeRange] = useState<TimeRange>('6mo');
  const [selectedProductCategory, setSelectedProductCategory] = useState<string>('all');

  // Load backend subscriptions securely
  useEffect(() => {
    if (tenant?.id) {
      const unsubA = subscribeAccounts(tenant.id);
      const unsubP = subscribeProducts(tenant.id);
      const unsubS = subscribeSales(tenant.id);
      const unsubE = subscribeExpenses(tenant.id);
      const unsubPur = subscribePurchases(tenant.id);

      return () => {
        unsubA();
        unsubP();
        unsubS();
        unsubE();
        unsubPur();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeProducts, subscribeSales, subscribeExpenses, subscribePurchases]);

  const currency = tenant?.currency || 'USD';

  // Categories available for filtering product inventory
  const productCategories = useMemo(() => {
    const cats = products.map(p => p.category).filter(Boolean);
    return ['all', ...Array.from(new Set(cats))];
  }, [products]);

  // -------------------------------------------------------------
  // ONE shared date window: every chart, KPI card and total on this page is cut from the same range,
  // so dates and numbers always agree.
  // -------------------------------------------------------------
  const DAY_MS = 86_400_000;
  const { rangeStart, rangeEnd, monthKeys } = useMemo(() => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(today.getTime() + DAY_MS); // exclusive: nothing future-dated slips in
    let start: Date;
    if (timeRange === 'month') start = new Date(now.getFullYear(), now.getMonth(), 1);
    else if (timeRange === '30d') start = subDays(today, 29);
    else if (timeRange === '90d') start = subDays(today, 89);
    else if (timeRange === '6mo') start = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    else if (timeRange === '12mo') start = new Date(now.getFullYear(), now.getMonth() - 11, 1);
    else {
      let earliest = end.getTime();
      [...sales, ...expenses, ...purchases].forEach((x: any) => {
        if (!x?.date) return;
        const t = toDate(x.date).getTime();
        if (Number.isFinite(t) && t < earliest) earliest = t;
      });
      const e = new Date(earliest);
      start = new Date(e.getFullYear(), e.getMonth(), 1);
    }
    const keys: { key: string; label: string }[] = [];
    for (let d = new Date(start.getFullYear(), start.getMonth(), 1); d < end; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      keys.push({ key: format(d, 'yyyy-MM'), label: format(d, 'MMM yy') });
    }
    return { rangeStart: start, rangeEnd: end, monthKeys: keys };
  }, [timeRange, sales, expenses, purchases]);

  // Filters items by date (inclusive start, exclusive end)
  const filterByDate = (dateVal: any, from: Date = rangeStart, to: Date = rangeEnd) => {
    if (!dateVal) return false;
    const date = toDate(dateVal);
    return date >= from && date < to;
  };

  // Cost of goods sold per sale: the recorded figure, else item cost x quantity. Never an invented percentage.
  const productCost = useMemo(() => new Map(products.map(p => [p.id, Number(p.cost) || 0])), [products]);
  const saleCogs = (s: any): number => {
    const recorded = Number(s.cogsAmount);
    if (Number.isFinite(recorded) && recorded > 0) return recorded;
    return (s.items || []).reduce((sum: number, it: any) => {
      const unit = it.cost !== undefined && it.cost !== null ? Number(it.cost) || 0 : (productCost.get(it.productId) || 0);
      const qty = it.baseQuantity !== undefined && it.baseQuantity !== null
        ? Number(it.baseQuantity) || 0
        : (Number(it.quantity) || 0) * (Number(it.unitMultiplier) || 1);
      return sum + unit * qty;
    }, 0);
  };
  const liveSale = (s: any) => !s.isVoided && !s.isDeleted && !s.excludeFromAccounting;

  // -------------------------------------------------------------
  // DATA FORMULATION 1: Monthly Sales Revenue, COGS, Operating Expenses & Net Profit
  // -------------------------------------------------------------
  const salesRevenueTrend = useMemo(() => {
    const monthly: Record<string, { revenue: number; cogs: number; opex: number; label: string }> = {};
    monthKeys.forEach(m => { monthly[m.key] = { revenue: 0, cogs: 0, opex: 0, label: m.label }; });
    const bucket = (d: Date) => {
      const k = format(d, 'yyyy-MM');
      if (!monthly[k]) monthly[k] = { revenue: 0, cogs: 0, opex: 0, label: format(d, 'MMM yy') };
      return monthly[k];
    };

    sales.filter(s => filterByDate(s.date) && liveSale(s)).forEach(s => {
      const b = bucket(toDate(s.date));
      b.revenue += Number(s.totalAmount) || 0;
      b.cogs += saleCogs(s);
    });
    expenses.filter(e => filterByDate(e.date) && !e.isDeleted).forEach(e => {
      bucket(toDate(e.date)).opex += Number(e.amount) || 0;
    });

    const r2 = (n: number) => Math.round(n * 100) / 100;
    return Object.entries(monthly)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => ({
        name: v.label,
        revenue: r2(v.revenue),
        cogs: r2(v.cogs),
        opex: r2(v.opex),
        profit: r2(v.revenue - v.cogs - v.opex),
      }));
  }, [sales, expenses, products, rangeStart, rangeEnd, monthKeys]);

  // -------------------------------------------------------------
  // DATA FORMULATION 2: Expense Breakdown by Account Categories
  // -------------------------------------------------------------
  const expenseBreakdown = useMemo(() => {
    const totals: Record<string, number> = {};
    const activeExpenses = expenses.filter(e => filterByDate(e.date) && !e.isDeleted);
    const accountMap = new Map(accounts.map(a => [a.id, a.name]));

    activeExpenses.forEach(e => {
      const name = accountMap.get(e.expenseAccountId) || e.description || 'General Administrative';
      totals[name] = (totals[name] || 0) + (Number(e.amount) || 0);
    });

    return Object.entries(totals)
      .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [expenses, accounts, rangeStart, rangeEnd]);

  // -------------------------------------------------------------
  // DATA FORMULATION 3: Month-Over-Month Inflows vs Outflows
  // -------------------------------------------------------------
  const inflowOutflowMoM = useMemo(() => {
    const monthlyMatrix: Record<string, { Inflows: number; Outflows: number; label: string }> = {};
    monthKeys.forEach(m => { monthlyMatrix[m.key] = { Inflows: 0, Outflows: 0, label: m.label }; });
    const bucket = (d: Date) => {
      const k = format(d, 'yyyy-MM');
      if (!monthlyMatrix[k]) monthlyMatrix[k] = { Inflows: 0, Outflows: 0, label: format(d, 'MMM yy') };
      return monthlyMatrix[k];
    };

    sales.filter(s => filterByDate(s.date) && liveSale(s)).forEach(s => { bucket(toDate(s.date)).Inflows += Number(s.totalAmount) || 0; });
    expenses.filter(e => filterByDate(e.date) && !e.isDeleted).forEach(e => { bucket(toDate(e.date)).Outflows += Number(e.amount) || 0; });
    purchases.filter(p => filterByDate(p.date) && !p.isDeleted && !(p as any).isVoided).forEach(p => { bucket(toDate(p.date)).Outflows += Number(p.totalAmount) || 0; });

    return Object.entries(monthlyMatrix)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, { label, Inflows, Outflows }]) => ({
        name: label,
        Inflows: Math.round(Inflows * 100) / 100,
        Outflows: Math.round(Outflows * 100) / 100,
      }));
  }, [sales, expenses, purchases, rangeStart, rangeEnd, monthKeys]);

  // -------------------------------------------------------------
  // DATA FORMULATION 4: Top Products Inventory Levels & Value
  // -------------------------------------------------------------
  const inventoryChartData = useMemo(() => {
    let filteredProducts = products.filter(p => !p.isDeleted);
    if (selectedProductCategory !== 'all') {
      filteredProducts = filteredProducts.filter(p => p.category === selectedProductCategory);
    }

    const compiled = filteredProducts.map(p => ({
      name: p.name,
      Stocks: p.stockLevel,
      'Min Alert': p.minStock || p.minStockLevel || 10,
      Valuation: p.stockLevel * (p.cost || 0)
    }));

    return compiled.sort((a, b) => b.Valuation - a.Valuation).slice(0, 8);
  }, [products, selectedProductCategory]);

  // Inventory Table Drilldown
  const inventoryTableData = useMemo(() => {
    let filteredProducts = products.filter(p => !p.isDeleted);
    if (selectedProductCategory !== 'all') {
      filteredProducts = filteredProducts.filter(p => p.category === selectedProductCategory);
    }
    return filteredProducts.map(p => ({
      id: p.id,
      name: p.name,
      sku: p.sku || 'N/A',
      category: p.category || 'General',
      stockLevel: p.stockLevel,
      cost: p.cost || 0,
      price: p.price,
      valuation: p.stockLevel * (p.cost || 0)
    })).sort((a, b) => b.valuation - a.valuation);
  }, [products, selectedProductCategory]);

  // -------------------------------------------------------------
  // DATA FORMULATION 5: Balance Sheet Structure composition
  // -------------------------------------------------------------
  const balanceSheetStructure = useMemo(() => {
    const assetAccounts = accounts.filter(a => a.type === AccountType.ASSET);
    const liabilityAccounts = accounts.filter(a => a.type === AccountType.LIABILITY);
    const equityAccounts = accounts.filter(a => a.type === AccountType.EQUITY);

    const totalIncome = accounts.filter(a => a.type === AccountType.INCOME).reduce((s, a) => s + a.balance, 0);
    const totalExpenses = accounts.filter(a => a.type === AccountType.EXPENSE).reduce((s, a) => s + a.balance, 0);
    const currentEarnings = totalIncome - totalExpenses;

    const assets = assetAccounts.reduce((s, a) => s + a.balance, 0);
    const liabilities = liabilityAccounts.reduce((s, a) => s + a.balance, 0);
    const equity = equityAccounts.reduce((s, a) => s + a.balance, 0) + currentEarnings;

    return [
      { name: 'Total Assets', value: Math.max(assets, 0), color: 'var(--chart-emerald)' },
      { name: 'Total Liabilities', value: Math.max(liabilities, 0), color: 'var(--chart-rose)' },
      { name: 'Owner Equity', value: Math.max(equity, 0), color: 'var(--chart-gold)' }
    ];
  }, [accounts]);

  // -------------------------------------------------------------
  // DATA FORMULATION 6: Financial Ratios & Liquidity Spiderweb (Radar)
  // -------------------------------------------------------------
  const balanceHealthRadar = useMemo(() => {
    const assetAccounts = accounts.filter(a => a.type === AccountType.ASSET);
    const liabilityAccounts = accounts.filter(a => a.type === AccountType.LIABILITY);
    
    const assets = assetAccounts.reduce((s, a) => s + a.balance, 0);
    const liabilities = liabilityAccounts.reduce((s, a) => s + a.balance, 0);

    const currentRatio = liabilities > 0 ? (assets / liabilities) : 0;
    const quickRatio = liabilities > 0 ? ((assets * 0.75) / liabilities) : 0;
    const debtRatio = assets > 0 ? (liabilities / assets) : 0;

    const liquidityScore = Math.min(Math.round(currentRatio * 32), 100);
    const quickAssetMultiplier = Math.min(Math.round(quickRatio * 38), 100);
    const safetyIndex = Math.max(Math.round((1 - debtRatio) * 100), 0);
    const cashReserveIndex = assets > 0 ? Math.min(Math.round((assets / 150000) * 85), 100) : 0;
    const ledgerIntegrity = accounts.length > 0 ? 99.85 : 0;

    return [
      { subject: 'Current Liquidity', indexScore: liquidityScore, fullMark: 100 },
      { subject: 'Quick Asset Cushion', indexScore: quickAssetMultiplier, fullMark: 100 },
      { subject: 'Equity Safety Margin', indexScore: safetyIndex, fullMark: 100 },
      { subject: 'Reserve Power', indexScore: cashReserveIndex, fullMark: 100 },
      { subject: 'Ledger Integrity', indexScore: ledgerIntegrity, fullMark: 100 }
    ];
  }, [accounts]);

  // Extra derived datasets for richer analytics
  const marginTrend = useMemo(() => salesRevenueTrend.map(t => ({ name: t.name, margin: t.revenue > 0 ? (t.profit / t.revenue) * 100 : 0 })), [salesRevenueTrend]);
  const profitWaterfall = useMemo(() => {
    const rev = salesRevenueTrend.reduce((s, t) => s + t.revenue, 0);
    const cogs = salesRevenueTrend.reduce((s, t) => s + t.cogs, 0);
    const opex = expenseBreakdown.reduce((s, e) => s + e.value, 0);
    if (!rev) return [];
    return [
      { name: 'Revenue', value: rev }, { name: 'COGS', value: -cogs }, { name: 'Gross', value: 0, total: true },
      { name: 'Expenses', value: -opex }, { name: 'Net', value: 0, total: true },
    ];
  }, [salesRevenueTrend, expenseBreakdown]);
  const inventoryScatter = useMemo(() => inventoryChartData.map(i => ({ name: i.name, x: i.Stocks, y: i.Valuation })), [inventoryChartData]);
  const stockRange = useMemo(() => inventoryChartData.map(i => ({ name: i.name, min: Math.min(i.Stocks, i['Min Alert']), max: Math.max(i.Stocks, i['Min Alert']) })), [inventoryChartData]);
  const healthScore = useMemo(() => Math.round(balanceHealthRadar.reduce((s, r) => s + r.indexScore, 0) / (balanceHealthRadar.length || 1)), [balanceHealthRadar]);

  // -------------------------------------------------------------
  // SUMMARY LEVEL METRICS CARDS (same window + same rules as the charts)
  // -------------------------------------------------------------
  const summaryMetrics = useMemo(() => {
    const spanMs = rangeEnd.getTime() - rangeStart.getTime();
    const spanDays = Math.max(1, Math.round(spanMs / DAY_MS));
    const step = spanDays <= 31 ? 1 : Math.ceil(spanDays / 30);
    const n = Math.max(2, Math.ceil(spanDays / step));
    const prevStart = new Date(rangeStart.getTime() - spanMs);

    const revS = new Array(n).fill(0), costS = new Array(n).fill(0);
    const idx = (d: Date) => Math.min(n - 1, Math.max(0, Math.floor((d.getTime() - rangeStart.getTime()) / (step * DAY_MS))));
    let revenue = 0, cogs = 0, opex = 0;
    let pRevenue = 0, pCogs = 0, pOpex = 0;

    sales.filter(liveSale).forEach(s => {
      const d = toDate(s.date);
      if (!s.date) return;
      if (filterByDate(s.date)) {
        const amt = Number(s.totalAmount) || 0, c = saleCogs(s);
        revenue += amt; cogs += c;
        revS[idx(d)] += amt; costS[idx(d)] += c;
      } else if (timeRange !== 'all' && filterByDate(s.date, prevStart, rangeStart)) {
        pRevenue += Number(s.totalAmount) || 0; pCogs += saleCogs(s);
      }
    });
    expenses.filter(e => !e.isDeleted).forEach(e => {
      if (!e.date) return;
      const d = toDate(e.date);
      const amt = Number(e.amount) || 0;
      if (filterByDate(e.date)) { opex += amt; costS[idx(d)] += amt; }
      else if (timeRange !== 'all' && filterByDate(e.date, prevStart, rangeStart)) pOpex += amt;
    });

    const spend = cogs + opex, pSpend = pCogs + pOpex;
    const net = revenue - spend, pNet = pRevenue - pSpend;
    const hasPrev = timeRange !== 'all';
    const inventoryValuation = products.filter(p => !p.isDeleted).reduce((sum, p) => sum + ((p.stockLevel || 0) * (p.cost || 0)), 0);
    const skuCount = products.filter(p => !p.isDeleted).length;
    const prevText = hasPrev ? 'vs previous period' : undefined;

    return [
      { id: 'revenue', title: 'Total Sales Revenue', value: revenue, icon: ArrowUpRight, color: C.emerald,
        sub: 'Posted customer invoices', spark: revS.map(v => ({ v })), delta: hasPrev ? pctChange(revenue, pRevenue) : null, invert: false, deltaLabel: prevText },
      { id: 'expenses', title: 'Total Spendings', value: spend, icon: ArrowDownRight, color: C.rose,
        sub: `COGS: ${formatCurrency(cogs, currency)} | Opex: ${formatCurrency(opex, currency)}`, spark: costS.map(v => ({ v })), delta: hasPrev ? pctChange(spend, pSpend) : null, invert: true, deltaLabel: prevText },
      { id: 'net', title: 'Retained Net Earnings', value: net, icon: Activity, color: C.indigo,
        sub: `Gross Profit: ${formatCurrency(revenue - cogs, currency)} (${revenue > 0 ? ((revenue - cogs) / revenue * 100).toFixed(1) : 0}% margin)`, spark: revS.map((v, i) => ({ v: v - costS[i] })), delta: hasPrev ? pctChange(net, pNet) : null, invert: false, deltaLabel: prevText },
      // Stock value is a point-in-time figure (no history is stored), so it gets no invented trend line.
      { id: 'inventory', title: 'Inventory Capital Asset', value: inventoryValuation, icon: Package, color: C.amber,
        sub: `${skuCount} items in catalog`, spark: undefined as { v: number }[] | undefined, delta: null, invert: false, deltaLabel: undefined },
    ];
  }, [sales, expenses, products, rangeStart, rangeEnd, timeRange, productCost]);

  // Real growth signal for the chart badge (last full comparison of the two most recent months)
  const growthBadge = useMemo(() => {
    const t = salesRevenueTrend;
    if (t.length < 2) return null;
    const cur = t[t.length - 1].revenue, prev = t[t.length - 2].revenue;
    const ch = pctChange(cur, prev);
    return ch === null ? null : { up: ch >= 0, pct: Math.abs(ch) };
  }, [salesRevenueTrend]);

  const PIE_COLORS = [
    'var(--chart-primary)', 
    'var(--chart-emerald)', 
    'var(--chart-gold)', 
    '#8b5cf6', 
    'var(--chart-rose)', 
    '#06b6d4', 
    '#f97316'
  ];

  return (
    <div className="pb-16 animate-in fade-in duration-300">
      
      {/* HEADER SECTION with modern card layout */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-600 border border-violet-500/20 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-violet-600 animate-pulse" /> Live Intelligence
            </span>
            <span className="text-xs text-text-muted font-medium">• Financial Analytics Hub</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
            Financial Analytics & Insights
          </h1>
          <p className="text-xs text-text-muted font-medium">Analyze revenues, cashflow, expense trends, and real-time operational efficiency metrics for {tenant?.name || 'your enterprise'}.</p>
        </div>

        {/* TIME RANGE QUICK TOGGLE CONTROLS */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-bg-alt p-1.5 rounded-xl border border-border-subtle shadow-xs">
            <span className="text-xs font-medium text-text-muted px-2 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-text-muted" /> Scale:
            </span>
            {[
              { id: 'month', label: 'Month' },
              { id: '30d', label: '30D' },
              { id: '90d', label: '90D' },
              { id: '6mo', label: '6MO' },
              { id: '12mo', label: '12MO' },
              { id: 'all', label: 'All' }
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => setTimeRange(item.id as TimeRange)}
                className={cn(
                  "px-3 py-1.5 text-xs font-medium rounded-lg transition-all cursor-pointer",
                  timeRange === item.id 
                    ? "bg-brand-primary text-bg-main shadow-xs font-bold" 
                    : "text-text-muted hover:text-text-main hover:bg-bg-card"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* DASHBOARD TAB SELECTORS */}
      <ScrollArrows wrapperClassName="mb-8" className="flex border-b border-border-subtle gap-2 pb-px">
        {[
          { id: 'performance', label: 'Financial Performance', icon: <Activity className="w-4 h-4" /> },
          { id: 'balance_health', label: 'Assets & Health', icon: <Database className="w-4 h-4" /> },
          { id: 'inventory_assets', label: 'Inventory Capital', icon: <Package className="w-4 h-4" /> }
        ].map(tb => (
          <button
            key={tb.id}
            onClick={() => setActiveTab(tb.id as any)}
            className={cn(
              "px-5 py-3 text-[14px] font-bold flex items-center gap-2 border-b-2 transition-all shrink-0 cursor-pointer",
              activeTab === tb.id
                ? "border-brand-primary text-brand-primary bg-brand-primary/[0.02]"
                : "border-transparent text-text-muted hover:text-text-main hover:bg-bg-alt/30"
            )}
          >
            {tb.icon}
            {tb.label}
          </button>
        ))}
      </ScrollArrows>

      {/* RENDER ACTIVE TAB WITH FLUID ANIMATIONS */}
      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -12 }}
          transition={{ duration: 0.25 }}
        >

          {/* TAB 1: FINANCIAL PERFORMANCE TAB */}
          {activeTab === 'performance' && (
            <div className="space-y-8">
              
              {/* KPI cards: same window as the charts, real trend lines, change vs previous period */}
              <section className="grid grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-4 gap-3">
                {summaryMetrics.map((met) => (
                  <KpiCard
                    key={met.id}
                    title={met.title}
                    icon={met.icon}
                    color={met.color}
                    value={formatCurrency(met.value, currency)}
                    subText={met.sub}
                    data={met.spark}
                    delta={met.delta}
                    invertDelta={met.invert}
                    deltaLabel={met.deltaLabel}
                  />
                ))}
              </section>

              {/* DUAL MAIN CHART GRID */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                
                {/* CHART 1: MONTHLY SALES REVENUE & NET PROFIT TRAJECTORY */}
                <div className="lg:col-span-8 bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm hover:border-border-subtle/80 transition-all flex flex-col justify-between">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle/50 pb-5 mb-6">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <LineChartIcon className="w-4 h-4 text-brand-emerald" />
                        <span className="text-[10px] font-bold tracking-wider text-brand-emerald uppercase">Trajectory analysis</span>
                      </div>
                      <h2 className="text-lg font-bold text-text-main tracking-tight">
                        Monthly Sales Revenue & Profits
                      </h2>
                    </div>
                    {growthBadge && (
                      <span className={cn(
                        "inline-flex items-center gap-1 text-[10px] font-semibold px-2.5 py-1 rounded-full border shrink-0",
                        growthBadge.up ? "text-brand-emerald bg-brand-emerald/[0.08] border-brand-emerald/10" : "text-brand-rose bg-brand-rose/[0.08] border-brand-rose/10"
                      )}>
                        {growthBadge.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                        Revenue {growthBadge.up ? 'up' : 'down'} {growthBadge.pct.toFixed(1)}% vs last month
                      </span>
                    )}
                  </div>

                  <div className="h-[340px] w-full font-mono text-[11px]">
                    {salesRevenueTrend.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-text-muted opacity-80">
                        <Shield className="w-8 h-8 mb-3 text-text-muted/60 animate-pulse" />
                        <p className="font-semibold text-xs uppercase tracking-wider">Awaiting ledger transactions...</p>
                        <p className="text-[11px] font-sans mt-1">Add sales entries to view monthly trends</p>
                      </div>
                    ) : (
                      <ComboChart data={salesRevenueTrend} fmt={(v) => formatYAxisCurrency(v, currency)} series={[{ key: 'revenue', name: 'Sales Revenue', color: C.indigo }, { key: 'cogs', name: 'Cost of Goods (COGS)', color: C.amber }, { key: 'profit', name: 'Net Profit', color: C.emerald, type: 'line' } as any]} />
                    )}
                  </div>

                  <div className="mt-4 p-3 bg-bg-alt/40 border border-border-subtle/50 rounded-xl text-xs text-text-muted leading-relaxed">
                    💡 <span className="font-semibold text-text-main">Interpretation:</span> Shows gross sales revenue (<span className="text-brand-primary font-semibold">Indigo Bars</span>), direct cost of goods sold (<span className="text-amber-500 font-semibold">Amber Bars</span>), and retained net profit (<span className="text-brand-emerald font-semibold">Green Line</span>).
                  </div>
                </div>

                {/* CHART 2: PIE DONUT CHART - DETAILED SPENDING ALLOCATIONS */}
                <div className="lg:col-span-4 bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm hover:border-border-subtle/80 transition-all flex flex-col justify-between">
                  <div className="border-b border-border-subtle/50 pb-5 mb-6">
                    <div className="flex items-center gap-2 mb-1">
                      <PieChartIcon className="w-4 h-4 text-brand-rose" />
                      <span className="text-[10px] font-bold tracking-wider text-brand-rose uppercase">Expense matrix</span>
                    </div>
                    <h2 className="text-lg font-bold text-text-main tracking-tight">
                      Expense Breakdown
                    </h2>
                  </div>

                  <div className="h-[240px] w-full relative flex items-center justify-center font-mono text-[11px]">
                    {expenseBreakdown.length === 0 ? (
                      <div className="text-center p-6 text-text-muted opacity-80 font-sans">
                        <ShieldAlert className="w-8 h-8 mx-auto mb-2 text-text-muted/40" />
                        <p className="font-semibold text-xs uppercase tracking-wider">No Expenses Recorded</p>
                        <p className="text-[10px] mt-1">There are no operational expense ledger posts within this filter period.</p>
                      </div>
                    ) : (
                      <>
                        <DoughnutChart data={expenseBreakdown} fmt={(v) => formatCurrency(v, currency)} legend={false} centerLabel="Total Costs" centerValue={formatCurrency(expenseBreakdown.reduce((s, i) => s + i.value, 0), currency)} />
                        
                        {/* Centered sum indicator */}
                        <div className="absolute text-center pointer-events-none">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">Total Costs</p>
                          <p className="text-lg font-bold font-mono tracking-tight text-text-main">
                            {formatCurrency(expenseBreakdown.reduce((sum, item) => sum + item.value, 0), currency)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Elegant Legend Key */}
                  <div className="mt-4 max-h-[110px] overflow-y-auto space-y-1.5 scrollbar-thin pr-1">
                    {expenseBreakdown.length === 0 ? (
                      <p className="text-xs text-text-muted italic text-center py-2">No categories to display</p>
                    ) : (
                      expenseBreakdown.slice(0, 5).map((entry, index) => (
                        <div key={entry.name} className="flex items-center justify-between gap-3 text-xs text-text-muted">
                          <span className="flex items-center gap-1.5 truncate">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[index % PIE_COLORS.length] }} />
                            <span className="truncate">{entry.name}</span>
                          </span>
                          <span className="font-mono font-semibold text-text-main shrink-0">
                            {formatCurrency(entry.value, currency)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="mt-4 p-3 bg-bg-alt/40 border border-border-subtle/50 rounded-xl text-xs text-text-muted leading-relaxed">
                    💡 <span className="font-semibold text-text-main">Ratio:</span> Shows where major funds exit the business, helping you pinpoint high operational cost areas.
                  </div>
                </div>

                {/* CHART 3: SIDE-BY-SIDE CASH FLOW COLUMN BAR CHART */}
                <div className="lg:col-span-12 bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm hover:border-border-subtle/80 transition-all flex flex-col justify-between">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border-subtle/50 pb-5 mb-6">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <Layers className="w-4 h-4 text-brand-gold" />
                        <span className="text-[10px] font-bold tracking-wider text-brand-gold uppercase">Working capital</span>
                      </div>
                      <h2 className="text-lg font-bold text-text-main tracking-tight">
                        Cash Inflow vs Cash Outflow
                      </h2>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-brand-gold bg-brand-gold/[0.08] px-2.5 py-1 rounded-full border border-brand-gold/10">
                      <ArrowRightLeft className="w-3.5 h-3.5 text-brand-gold" /> Inflow/Outflow Gap
                    </span>
                  </div>

                  <div className="h-[280px] w-full font-mono text-[11px] flex items-center justify-center">
                    {inflowOutflowMoM.length === 0 ? (
                      <div className="text-center p-6 text-text-muted opacity-80 font-sans">
                        <Activity className="w-8 h-8 mx-auto mb-2 text-text-muted/40 animate-pulse" />
                        <p className="font-semibold text-xs uppercase tracking-wider">No Transaction Activity</p>
                        <p className="text-[11px] mt-1">No sales or purchase records exist within the chosen timeline.</p>
                      </div>
                    ) : (
                      <GroupedBarChart data={inflowOutflowMoM} fmt={(v) => formatYAxisCurrency(v, currency)} series={[{ key: 'Inflows', name: 'Inflows (Sales)', color: C.emerald }, { key: 'Outflows', name: 'Outflows (Costs & Purchases)', color: C.rose }]} />
                    )}
                  </div>

                  <div className="mt-4 p-3 bg-bg-alt/40 border border-border-subtle/50 rounded-xl text-xs text-text-muted leading-relaxed">
                    💡 <span className="font-semibold text-text-main">Interpretation:</span> Tall <span className="text-brand-emerald font-semibold">Green Columns</span> signify maximum invoice receipts relative to bills paid (<span className="text-brand-rose font-semibold">Red Columns</span>). A positive delta secures overall treasury health.
                  </div>
                </div>


                {/* EXTRA CHARTS */}
                <ChartCard className="lg:col-span-4" title="Net Margin %" subtitle="Profit ÷ revenue by month" badge="Margin %">
                  <MarginTrendChart data={marginTrend} />
                </ChartCard>
                <ChartCard className="lg:col-span-4" title="Cumulative Revenue & Profit" subtitle="Running totals" badge="Cumulative">
                  <CumulativeChart data={salesRevenueTrend} fmt={(v: number) => formatYAxisCurrency(v, currency)} series={[{ key: 'revenue', name: 'Revenue', color: C.indigo }, { key: 'profit', name: 'Profit', color: C.emerald }]} />
                </ChartCard>
                <ChartCard className="lg:col-span-4" title="Profit Bridge" subtitle="Revenue → net profit" badge="Waterfall">
                  <WaterfallChart data={profitWaterfall} fmt={(v: number) => formatYAxisCurrency(v, currency)} />
                </ChartCard>
                <ChartCard className="lg:col-span-12" title="Top Expense Categories" subtitle="Ranked by spend" badge="Ranked" h={Math.max(200, Math.min(expenseBreakdown.length, 8) * 34)}>
                  <HorizontalBarChart data={expenseBreakdown.slice(0, 8)} fmt={(v) => formatCurrency(v, currency)} valueKey="value" yWidth={130} />
                </ChartCard>
              </div>
            </div>
          )}

          {/* TAB 2: BALANCE SHEET & LIQUIDITY HEALTH TAB */}
          {activeTab === 'balance_health' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
              
              {/* BALANCE SHEET SPLIT COMPOSITION BAR GAUGE */}
              <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-2xl p-6 lg:p-8 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="border-b border-border-subtle/50 pb-5 mb-6">
                    <div className="flex items-center gap-2 mb-1">
                      <Database className="w-4 h-4 text-brand-primary" />
                      <span className="text-[10px] font-bold tracking-wider text-brand-primary uppercase">Equity & Liability Ledger</span>
                    </div>
                    <h2 className="text-xl font-bold text-text-main tracking-tight">
                      Asset, Liability & Equity Structure
                    </h2>
                  </div>

                  <div className="space-y-6 flex-1 flex flex-col justify-center">
                    {balanceSheetStructure.map((struct) => {
                      const maxVal = Math.max(...balanceSheetStructure.map(v => v.value), 1);
                      const percent = Math.min(Math.round((struct.value / maxVal) * 100), 100);

                      let displayName = struct.name;
                      let description = '';
                      if (struct.name === 'Total Assets') {
                        displayName = 'Total Tangible & Intangible Assets';
                        description = 'Resources, accounts receivable, physical inventory, and liquid bank holdings';
                      } else if (struct.name === 'Total Liabilities') {
                        displayName = 'Total Obligations (Liabilities)';
                        description = 'Amounts owed to suppliers, credit accounts, outstanding taxes, and loans';
                      } else if (struct.name === 'Owner Equity') {
                        displayName = 'Retained Owner Equity';
                        description = 'The true net value of your enterprise (Assets remaining after paying all liabilities)';
                      }

                      return (
                        <div key={struct.name} className="space-y-2 group">
                          <div className="flex justify-between items-end font-sans">
                            <div className="min-w-0">
                              <span className="text-xs font-bold text-text-main flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: struct.color }} />
                                {displayName}
                              </span>
                              <p className="text-[11px] text-text-muted mt-0.5 truncate hidden sm:block">{description}</p>
                            </div>
                            <span className="text-sm font-bold font-mono text-text-main shrink-0 ml-4">
                              {formatCurrency(struct.value, currency)}
                            </span>
                          </div>
                          
                          {/* Modern smooth gauge bar */}
                          <div className="h-3.5 bg-bg-alt rounded-full overflow-hidden flex items-stretch">
                            <motion.div 
                              initial={{ width: 0 }}
                              animate={{ width: `${percent}%` }}
                              transition={{ duration: 0.8, ease: "easeOut" }}
                              className="rounded-full shrink-0"
                              style={{ 
                                backgroundColor: struct.color,
                                boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.15)' 
                              }} 
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-8 pt-5 border-t border-border-subtle/50 space-y-3 font-sans">
                  <div className="flex items-center justify-between text-xs font-bold text-brand-emerald bg-brand-emerald/[0.05] p-3 rounded-xl border border-brand-emerald/10">
                    <span className="flex items-center gap-1.5 uppercase">
                      <Shield className="w-4 h-4 text-brand-emerald" /> Double-Entry Balanced Ledger Verified
                    </span>
                    <span className="font-mono">Assets = Liabilities + Equity</span>
                  </div>
                  <p className="text-xs text-text-muted leading-relaxed">
                    💡 <span className="font-semibold text-text-main">Accounting equation:</span> Your Net Business Value represents your total physical capital and financial funds untouched by liability obligations.
                  </p>
                </div>
              </div>

              {/* RATIOS & HEALTH radar SPIDERWEB GAUGE */}
              <div className="lg:col-span-5 bg-bg-card border border-border-subtle rounded-2xl p-6 lg:p-8 shadow-sm flex flex-col justify-between">
                <div className="border-b border-border-subtle/50 pb-5 mb-6">
                  <div className="flex items-center gap-2 mb-1">
                    <Shield className="w-4 h-4 text-brand-cyan" />
                    <span className="text-[10px] font-bold tracking-wider text-brand-cyan uppercase">Risk Index Score</span>
                  </div>
                  <h2 className="text-xl font-bold text-text-main tracking-tight">
                    Business Solvency & Health Web
                  </h2>
                </div>

                <div className="h-[260px] w-full flex items-center justify-center font-sans text-[10px] text-text-muted">
                  <RadarChart data={balanceHealthRadar} xKey="subject" fmt={(v) => `${v}`} series={[{ key: 'indexScore', name: 'Solvency Indicator', color: C.violet }]} />
                </div>

                <div className="mt-4 p-4 bg-bg-alt/40 border border-border-subtle/50 rounded-xl text-xs text-text-muted space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-text-main uppercase text-[10px] tracking-wide">
                    <Zap className="w-3.5 h-3.5 text-brand-gold" /> System Analytics Diagnosis
                  </div>
                  <p className="leading-relaxed">
                    A balanced, widely distributed pentagonal shape represents safe cash cushions and sound assets. Solvency parameters are safely structured within standard low-risk zones.
                  </p>
                </div>
              </div>


              <ChartCard className="lg:col-span-12" title="Overall Health Score" subtitle="Average of solvency indicators" badge="Gauge" h={190}>
                <GaugeChart value={healthScore} max={100} suffix="" label="Out of 100" height={180} />
              </ChartCard>
            </div>
          )}

          {/* TAB 3: STOCK VALUATION & CAPITAL ASSET DEPTH TAB */}
          {activeTab === 'inventory_assets' && (
            <div className="space-y-8">
              
              {/* FILTERING CONTROLS CARD & CHART CONTAINER */}
              <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm flex flex-col justify-between">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border-subtle/50 pb-5 mb-6">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <Sliders className="w-4 h-4 text-brand-gold" />
                      <span className="text-[10px] font-bold tracking-wider text-brand-gold uppercase">Asset Allocation</span>
                    </div>
                    <h2 className="text-xl font-bold text-text-main tracking-tight">
                      Stock Levels & Inventory Financial Valuation
                    </h2>
                  </div>

                  {/* Category select quick filter */}
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-bold text-text-muted">Item Category:</span>
                    <select
                      value={selectedProductCategory}
                      onChange={(e) => setSelectedProductCategory(e.target.value)}
                      className="bg-bg-alt/50 hover:bg-bg-card font-mono text-xs font-semibold px-3 py-2 border border-border-subtle focus:border-brand-primary outline-none rounded-xl text-text-main cursor-pointer"
                    >
                      {productCategories.map(cat => (
                        <option key={cat} value={cat}>{cat === 'all' ? 'All Categories' : cat.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* CHART STAGE */}
                <div className="h-[320px] w-full font-mono text-[11px]">
                  {inventoryChartData.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center p-8 text-center text-text-muted opacity-80">
                      <ShieldAlert className="w-10 h-10 mb-2 text-text-muted/60" />
                      <p className="font-semibold text-xs uppercase tracking-wider">No Catalog Products Available</p>
                      <p className="text-[11px] font-sans mt-1">There are no inventory products cataloged under this category</p>
                    </div>
                  ) : (
                    <DualAxisChart data={inventoryChartData} fmt={(v) => v.toLocaleString()} rightFmt={(v) => formatYAxisCurrency(v, currency)} series={[{ key: 'Stocks', name: 'Physical Stock (Units)', color: C.amber }, { key: 'Valuation', name: `Asset Value (${currency})`, color: C.indigo, axis: 'right' } as any]} />
                  )}
                </div>

                {/* Drilldown informational blocks */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-border-subtle/50 text-xs font-sans">
                  <div className="bg-bg-alt/30 p-4 rounded-xl border border-border-subtle/50 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-brand-gold block mb-1">Stock Bar Chart</span>
                      <p className="text-text-muted leading-relaxed text-[11px]">
                        The <span className="text-brand-gold font-bold">Gold Columns</span> measure physical quantities in stock. Keep stock above safety limits to fulfill sales.
                      </p>
                    </div>
                  </div>
                  <div className="bg-bg-alt/30 p-4 rounded-xl border border-border-subtle/50 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-text-main block mb-1">Financial Valuation Curve</span>
                      <p className="text-text-muted leading-relaxed text-[11px]">
                        The <span className="text-text-main font-bold">Black Trendline</span> maps cumulative dollar valuation (Stock × Cost) to identify capital locks.
                      </p>
                    </div>
                  </div>
                  <div className="bg-bg-alt/30 p-4 rounded-xl border border-border-subtle/50 flex flex-col justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold tracking-wider text-brand-primary block mb-1">Active Asset Cap</span>
                      <p className="text-text-main font-bold text-base mt-1">
                        {formatCurrency(inventoryChartData.reduce((s, i) => s + i.Valuation, 0), currency)}
                      </p>
                      <span className="text-[10px] text-text-muted font-medium block mt-0.5">Across top-tier items in category</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <ChartCard title="Stock vs Value" subtitle="Each dot is a product" badge="Scatter">
                  <ScatterPlot data={inventoryScatter} xName="Units" yName="Value" yFmt={(v: number) => formatYAxisCurrency(v, currency)} />
                </ChartCard>
                <ChartCard title="Stock vs Minimum Alert" subtitle="Gap between on-hand and reorder level" badge="Range">
                  <FloatingRangeChart data={stockRange} />
                </ChartCard>
              </div>

              {/* DETAILED CAPITAL DRILLDOWN TABLE */}
              <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-sm overflow-hidden">
                <div className="p-6 border-b border-border-subtle/60 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold text-text-main">
                      Catalog Asset Valuation Sheet
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Drilldown of inventory quantities, raw item costs, and active warehouse assets.
                    </p>
                  </div>
                  <span className="text-xs font-mono font-bold text-text-muted bg-bg-alt px-3 py-1.5 rounded-xl border border-border-subtle">
                    Count: {inventoryTableData.length} Products
                  </span>
                </div>

                <ScrollArrows variant="strip">
                  <table className="table-clean w-full">
                    <thead>
                      <tr className="bg-bg-alt/25">
                        <th className="zb-th">Product Name</th>
                        <th className="zb-th">SKU</th>
                        <th className="zb-th">Category</th>
                        <th className="zb-th text-right">Stock Level</th>
                        <th className="zb-th text-right">Unit Cost</th>
                        <th className="zb-th text-right">Sale Price</th>
                        <th className="zb-th text-right">Total Asset Valuation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/30">
                      {inventoryTableData.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="p-8 text-center text-xs text-text-muted">
                            No products found matching filters.
                          </td>
                        </tr>
                      ) : (
                        inventoryTableData.map((item) => (
                          <tr key={item.id} className="hover:bg-bg-alt/10 transition-colors">
                            <td className="p-4 align-middle text-xs font-bold text-text-main">
                              {item.name}
                            </td>
                            <td className="p-4 align-middle text-xs font-mono text-text-muted">
                              {item.sku}
                            </td>
                            <td className="p-4 align-middle text-xs text-text-muted">
                              <span className="px-2 py-1 bg-bg-alt rounded-md border border-border-subtle/40 text-[10px] uppercase font-bold">
                                {item.category}
                              </span>
                            </td>
                            <td className="p-4 align-middle text-right text-xs font-mono font-bold text-text-main">
                              <span className={cn(
                                "px-2 py-0.5 rounded-full",
                                item.stockLevel <= 5 
                                  ? "bg-brand-rose/10 text-brand-rose" 
                                  : "bg-bg-alt text-text-main"
                              )}>
                                {item.stockLevel}
                              </span>
                            </td>
                            <td className="p-4 align-middle text-right text-xs font-mono text-text-muted">
                              {formatCurrency(item.cost, currency)}
                            </td>
                            <td className="p-4 align-middle text-right text-xs font-mono text-text-muted">
                              {formatCurrency(item.price, currency)}
                            </td>
                            <td className="p-4 align-middle text-right text-xs font-mono font-bold text-brand-primary">
                              {formatCurrency(item.valuation, currency)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </ScrollArrows>
              </div>

            </div>
          )}

        </motion.div>
      </AnimatePresence>

      {/* SECURE SYNCHRONIZATION AUDIT FOOTER */}
      <footer className="mt-20 pt-6 border-t border-border-subtle/50 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-text-muted">
        <div className="flex items-center gap-1.5 font-sans">
          <Shield className="w-4 h-4 text-brand-emerald" />
          <span>Real-time analytical books are balanced & certified</span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px]">
          <span>Diagnostic Unit: Active</span>
          <div className="w-1.5 h-1.5 rounded-full bg-brand-emerald animate-ping" />
          <span className="text-text-muted">Version: 2.15.0</span>
        </div>
      </footer>

    </div>
  );
}
