import React, { useMemo } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useAccountingStore } from '../../../store/useAccountingStore';
import { useSalesStore } from '../../../store/useSalesStore';
import { useExpenseStore } from '../../../store/useExpenseStore';
import { useInventoryStore } from '../../../store/useInventoryStore';
import { formatCurrency, cn, formatCurrencyCompact } from '../../../lib/utils';
import { ArrowUpRight, ArrowDownRight, Activity, Zap, FileDown, Table, Layers, ShoppingBag } from 'lucide-react';
import { exportProfitAndLossPDF, exportProfitAndLossExcel } from '../../../lib/export-utils';
import { WaterfallChart, C } from '../../../components/charts';

export default function ProfitAndLoss() {
  const { tenant } = useAuthStore();
  const { accounts } = useAccountingStore();
  const { sales } = useSalesStore();
  const { expenses: expenseDocs } = useExpenseStore();
  const { products } = useInventoryStore();

  const isCogsAccount = (a: any) =>
    a.code === '5500' || a.code === '5000' || a.code === '5100' ||
    (a.code && (String(a.code).startsWith('50') || String(a.code).startsWith('51'))) ||
    (a.name && (a.name.toLowerCase().includes('cost of goods') || a.name.toLowerCase().includes('cogs') || a.name.toLowerCase().includes('cost of sales') || a.name.toLowerCase().includes('purchase') || a.name.toLowerCase().includes('kharidari') || a.name.toLowerCase().includes('merchandise')));

  const incomeAccounts = accounts.filter(a => a.type === 'income');
  const expenseAccounts = accounts.filter(a => a.type === 'expense');
  const cogsAccounts = expenseAccounts.filter(isCogsAccount);
  const operatingExpenseAccounts = expenseAccounts.filter(a => !isCogsAccount(a));

  let totalIncome = incomeAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  let totalCogs = cogsAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);
  let totalOperatingExpenses = operatingExpenseAccounts.reduce((s, a) => s + (Number(a.balance) || 0), 0);

  // Live document fallback if ledger accounts have not yet been posted
  if (totalIncome === 0 && sales.length > 0) {
    sales.filter(s => !s.isVoided && !(s as any).deleted && !s.isDeleted).forEach(s => {
      totalIncome += Number(s.totalAmount || (s as any).total || 0);
      const itemCost = (s.items || []).reduce((sum: number, it: any) => {
        const prod = products.find(p => p.id === it.productId || p.name === it.name);
        const cost = Number(it.cost) || Number(prod?.cost) || 0;
        const qty = Number(it.quantity) || 1;
        return sum + (cost * qty);
      }, 0);
      totalCogs += Number(s.cogsAmount) || itemCost;
    });
  }
  if (totalOperatingExpenses === 0 && expenseDocs.length > 0) {
    expenseDocs.filter(e => !(e as any).isVoided && !(e as any).deleted && !e.isDeleted).forEach(e => {
      totalOperatingExpenses += Number(e.amount || 0);
    });
  }

  const grossProfit = totalIncome - totalCogs;
  const totalExpenses = totalCogs + totalOperatingExpenses;
  const netProfit = grossProfit - totalOperatingExpenses;

  const income = [...incomeAccounts].sort((a, b) => b.balance - a.balance);
  const cogsList = [...cogsAccounts].sort((a, b) => b.balance - a.balance);
  const opexList = [...operatingExpenseAccounts].sort((a, b) => b.balance - a.balance);

  // Clean waterfall chart showing Revenue -> COGS -> Gross Profit -> Operating Expenses -> Net Profit
  const waterfallData = useMemo(() => {
    return [
      { name: 'Revenue', value: totalIncome },
      { name: 'COGS', value: -totalCogs },
      { name: 'Gross Profit', value: 0, total: true },
      { name: 'Operating Expenses', value: -totalOperatingExpenses },
      { name: 'Net Profit', value: 0, total: true }
    ];
  }, [totalIncome, totalCogs, totalOperatingExpenses]);

  return (
    <div className="space-y-8 sm:space-y-12 animate-in fade-in duration-700 pb-32">
      {/* Top Banner and Summary Card */}
      <div className="bg-bg-card border border-border-subtle p-6 sm:p-8 rounded-3xl shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
              Income Statement
            </span>
            <span className="text-xs text-text-muted font-medium">• P&L Performance Report</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
            Profit & Loss Statement
          </h1>
          <p className="text-xs text-text-muted font-medium">Real-time revenue, expense breakdown, net profit margin, and financial performance statements.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={() => exportProfitAndLossPDF(income, opexList, totalIncome, totalExpenses, netProfit, tenant, cogsList, totalCogs, grossProfit)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportProfitAndLossExcel(income, opexList, totalIncome, totalExpenses, netProfit, tenant, cogsList, totalCogs, grossProfit)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card transition-all shadow-xs cursor-pointer"
          >
            <Table className="w-4 h-4 text-emerald-600" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Cards: Revenue, COGS, Gross Profit, Net Profit */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-muted">Total Revenue</span>
            <ArrowUpRight className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono tracking-tight text-text-main">
              {formatCurrency(totalIncome, tenant?.currency)}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-1">Recognized customer turnover</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-muted">Cost of Goods Sold (COGS)</span>
            <ShoppingBag className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono tracking-tight text-amber-600">
              {formatCurrency(totalCogs, tenant?.currency)}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-1">
            {totalIncome > 0 ? `${((totalCogs / totalIncome) * 100).toFixed(1)}% of sales` : 'Direct product inventory costs'}
          </p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-muted">Gross Profit</span>
            <Activity className="w-4 h-4 text-brand-primary" />
          </div>
          <div className="mt-3">
            <span className="text-2xl font-bold font-mono tracking-tight text-emerald-600">
              {formatCurrency(grossProfit, tenant?.currency)}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-1">
            {totalIncome > 0 ? `${((grossProfit / totalIncome) * 100).toFixed(1)}% gross margin` : 'Revenue minus product costs'}
          </p>
        </div>

        <div className={cn(
          "p-5 rounded-2xl border shadow-xs transition-all",
          netProfit >= 0 ? "bg-bg-card border-emerald-500/30" : "bg-bg-card border-rose-500/30"
        )}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-text-muted">Net Profit / (Loss)</span>
            <span className={cn(
              "px-2 py-0.5 rounded-full text-[10px] font-semibold flex items-center gap-1",
              netProfit >= 0 ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"
            )}>
              {netProfit >= 0 ? <Zap className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
              {netProfit >= 0 ? "Net Profit" : "Net Loss"}
            </span>
          </div>
          <div className="mt-3">
            <span className={cn(
              "text-2xl font-bold font-mono tracking-tight",
              netProfit >= 0 ? "text-emerald-600" : "text-rose-600"
            )}>
              {formatCurrency(netProfit, tenant?.currency)}
            </span>
          </div>
          <p className="text-[11px] text-text-muted mt-1">
            {totalIncome > 0 ? `${((netProfit / totalIncome) * 100).toFixed(1)}% net margin` : 'After all expenses'}
          </p>
        </div>
      </div>

      {/* Waterfall Chart */}
      <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
        <span className="text-xs font-semibold text-text-muted mb-3 flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-brand-primary" /> P&L Flow: Revenue → COGS → Gross Profit → Operating Expenses → Net Profit
        </span>
        <div className="h-56 w-full font-mono text-xs">
          <WaterfallChart data={waterfallData} fmt={(v) => formatCurrencyCompact(v, tenant?.currency)} />
        </div>
      </div>
 
      {/* Accounts Breakdown Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Income Accounts */}
        <section className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
             <div className="flex items-center gap-2">
                <ArrowUpRight className="w-5 h-5 text-emerald-600" />
                <h2 className="text-sm font-bold text-text-main font-display">Revenue</h2>
             </div>
             <span className="text-[10px] text-text-muted font-medium font-mono">{income.length} accounts</span>
          </div>
          <div className="space-y-3">
            {income.map(a => (
              <div key={a.id} className="flex justify-between items-center text-xs">
                <div>
                   <span className="font-semibold text-text-main">{a.name}</span>
                   <p className="text-[10px] text-text-muted">{a.code}</p>
                </div>
                <span className="font-mono font-semibold text-emerald-600 text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
              </div>
            ))}
            {income.length === 0 && (
              <p className="text-xs text-text-muted py-2">No posted revenue ledger accounts.</p>
            )}
            <div className="pt-3 border-t border-border-subtle">
               <div className="flex justify-between items-center p-3 bg-bg-alt rounded-xl border border-border-subtle">
                  <p className="text-xs font-bold text-text-main">Total Revenue</p>
                  <span className="font-mono text-sm font-bold text-emerald-600">{formatCurrency(totalIncome, tenant?.currency)}</span>
               </div>
            </div>
          </div>
        </section>

        {/* COGS Accounts */}
        <section className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
             <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-600" />
                <h2 className="text-sm font-bold text-text-main font-display">Cost of Goods (COGS)</h2>
             </div>
             <span className="text-[10px] text-text-muted font-medium font-mono">{cogsList.length} accounts</span>
          </div>
          <div className="space-y-3">
            {cogsList.map(a => (
              <div key={a.id} className="flex justify-between items-center text-xs">
                <div>
                   <span className="font-semibold text-text-main">{a.name}</span>
                   <p className="text-[10px] text-text-muted">{a.code}</p>
                </div>
                <span className="font-mono font-semibold text-amber-600 text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
              </div>
            ))}
            {cogsList.length === 0 && (
              <div className="text-xs text-text-muted py-2">
                <p>Derived from sales items unit costs.</p>
              </div>
            )}
            <div className="pt-3 border-t border-border-subtle">
               <div className="flex justify-between items-center p-3 bg-bg-alt rounded-xl border border-border-subtle">
                  <p className="text-xs font-bold text-text-main">Total COGS</p>
                  <span className="font-mono text-sm font-bold text-amber-600">{formatCurrency(totalCogs, tenant?.currency)}</span>
               </div>
            </div>
          </div>
        </section>
    
        {/* Operating Expense Accounts */}
        <section className="bg-bg-card border border-border-subtle rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
             <div className="flex items-center gap-2">
                <ArrowDownRight className="w-5 h-5 text-rose-500" />
                <h2 className="text-xl font-bold text-text-main font-display">Operating Expenses</h2>
             </div>
             <span className="text-[10px] text-text-muted font-medium font-mono">{opexList.length} accounts</span>
          </div>
          <div className="space-y-3">
            {opexList.map(a => (
              <div key={a.id} className="flex justify-between items-center text-xs">
                <div>
                   <span className="font-semibold text-text-main">{a.name}</span>
                   <p className="text-[10px] text-text-muted">{a.code}</p>
                </div>
                <span className="font-mono font-semibold text-rose-500 text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
              </div>
            ))}
            {opexList.length === 0 && (
              <p className="text-xs text-text-muted py-2">No operating expenses logged.</p>
            )}
            <div className="pt-3 border-t border-border-subtle">
               <div className="flex justify-between items-center p-3 bg-bg-alt rounded-xl border border-border-subtle">
                  <p className="text-xs font-bold text-text-main">Total Operating Expenses</p>
                  <span className="font-mono text-sm font-bold text-rose-500">{formatCurrency(totalOperatingExpenses, tenant?.currency)}</span>
               </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
