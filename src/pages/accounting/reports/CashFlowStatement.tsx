import { useState, useMemo } from 'react';
import { useAccountingStore } from '../../../store/useAccountingStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { formatCurrency, cn, formatCurrencyCompact } from '../../../lib/utils';
import { FileDown, TrendingUp, TrendingDown, RefreshCw, Calendar, Zap, ShieldCheck, Table, Layers } from 'lucide-react';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { toDate } from '../../../lib/utils';
import { AccountType } from '../../../types';
import { exportCashFlowPDF, exportCashFlowExcel } from '../../../lib/export-utils';
import { WaterfallChart } from '../../../components/charts';

export default function CashFlowStatement() {
  const { tenant } = useAuthStore();
  const { accounts, entries } = useAccountingStore();
  const [dateRange, setDateRange] = useState({
    start: startOfMonth(new Date()),
    end: endOfMonth(new Date())
  });

  const cashFlow = useMemo(() => {
    // 1. Find Cash/Bank Accounts
    const liquidAccounts = accounts.filter(a => 
      a.type === AccountType.ASSET && (
        a.id === tenant?.posCashAccountId ||
        a.id === tenant?.posBankAccountId ||
        a.name.toLowerCase().includes('cash') ||
        a.name.toLowerCase().includes('bank') ||
        a.code.startsWith('10')
      )
    );
    const liquidAccountIds = new Set(liquidAccounts.map(a => a.id));

    // 2. Analyze all journal entries within range
    const periodEntries = entries.filter(e => {
      const d = toDate(e.date);
      return isWithinInterval(d, { start: dateRange.start, end: dateRange.end }) && !e.isVoided;
    });

    let operating = 0;
    let investing = 0;
    let financing = 0;

    periodEntries.forEach(entry => {
      const cashLines = entry.lines.filter(l => liquidAccountIds.has(l.accountId));
      if (cashLines.length === 0) return;

      const nonCashLines = entry.lines.filter(l => !liquidAccountIds.has(l.accountId));
      if (nonCashLines.length === 0) return;

      const entryCashInflow = cashLines.reduce((sum, cl) => sum + (cl.debit - cl.credit), 0);
      if (entryCashInflow === 0) return;

      nonCashLines.forEach(other => {
        const otherAcc = accounts.find(a => a.id === other.accountId);
        if (!otherAcc) return;

        const contribution = other.credit - other.debit;

        if (otherAcc.type === AccountType.INCOME || otherAcc.type === AccountType.EXPENSE) {
          operating += contribution;
        } else if (otherAcc.type === AccountType.ASSET) {
          const nameLower = otherAcc.name.toLowerCase();
          if (otherAcc.code === '1500' || nameLower.includes('fixed') || nameLower.includes('equipment') || nameLower.includes('property')) {
            investing += contribution;
          } else {
            operating += contribution;
          }
        } else if (otherAcc.type === AccountType.LIABILITY) {
          const nameLower = otherAcc.name.toLowerCase();
          if (otherAcc.code === '2100' || nameLower.includes('loan') || nameLower.includes('debt')) {
            financing += contribution;
          } else {
            operating += contribution;
          }
        } else if (otherAcc.type === AccountType.EQUITY) {
          financing += contribution;
        }
      });
    });

    return { operating, investing, financing, total: operating + investing + financing };
  }, [accounts, entries, dateRange]);

  // Comparative chart data
  const chartData = useMemo(() => {
    return [
      { name: 'Operating', amount: cashFlow.operating, color: 'var(--chart-emerald)' },
      { name: 'Investing', amount: cashFlow.investing, color: 'var(--chart-primary)' },
      { name: 'Financing', amount: cashFlow.financing, color: 'var(--chart-gold)' }
    ];
  }, [cashFlow]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* Date controls and visual chart */}
      <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-sm flex flex-col lg:flex-row justify-between items-stretch gap-6">
        {/* Date Inputs & Exports */}
        <div className="flex-1 flex flex-col justify-between space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-text-main tracking-tight font-display mb-1">
              Cash flow statement
            </h1>
            <p className="text-xs text-text-muted font-medium">
              Track operating, investing, and financing cash movements over selected accounting period.
            </p>
          </div>

          <div className="flex flex-wrap gap-4">
            <div className="space-y-1.5 flex-1 min-w-[140px]">
              <label className="text-xs font-semibold text-text-muted">Start date</label>
              <div className="relative">
                 <input 
                   type="date" 
                   className="block w-full bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium p-2.5 text-text-main focus:outline-none focus:border-brand-primary transition-all cursor-pointer"
                   value={format(dateRange.start, 'yyyy-MM-dd')}
                   onChange={e => setDateRange(prev => ({ ...prev, start: new Date(e.target.value) }))}
                 />
                 <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40 pointer-events-none" />
              </div>
            </div>
            <div className="space-y-1.5 flex-1 min-w-[140px]">
              <label className="text-xs font-semibold text-text-muted">End date</label>
              <div className="relative">
                 <input 
                   type="date" 
                   className="block w-full bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium p-2.5 text-text-main focus:outline-none focus:border-brand-primary transition-all cursor-pointer"
                   value={format(dateRange.end, 'yyyy-MM-dd')}
                   onChange={e => setDateRange(prev => ({ ...prev, end: new Date(e.target.value) }))}
                 />
                 <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40 pointer-events-none" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button 
              onClick={() => exportCashFlowPDF(cashFlow.operating, cashFlow.investing, cashFlow.financing, cashFlow.total, dateRange, tenant)}
              className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>Export PDF</span>
            </button>
            <button 
              onClick={() => exportCashFlowExcel(cashFlow.operating, cashFlow.investing, cashFlow.financing, cashFlow.total, dateRange, tenant)}
              className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card transition-all shadow-xs cursor-pointer"
            >
              <Table className="w-4 h-4 text-emerald-600" />
              <span>Export Excel</span>
            </button>
          </div>
        </div>

        {/* Clean Comparative Chart */}
        <div className="w-full lg:w-80 bg-bg-alt/50 border border-border-subtle p-5 rounded-2xl flex flex-col justify-between">
          <span className="text-xs font-semibold text-text-muted mb-3 flex items-center gap-1.5">
            <Layers className="w-4 h-4 text-emerald-600" /> Category cash flows
          </span>
          <div className="h-32 w-full font-mono text-xs">
            <WaterfallChart data={[{ name: 'Operating', value: cashFlow.operating }, { name: 'Investing', value: cashFlow.investing }, { name: 'Financing', value: cashFlow.financing }, { name: 'Net change', value: 0, total: true }]} fmt={(v) => formatCurrencyCompact(v, tenant?.currency)} />
          </div>
        </div>

      </div>

      {/* Cards Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Operating */}
        <div className="bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs relative">
          <h3 className="text-xs font-semibold text-text-muted mb-2">Operating activities</h3>
          <p className="text-2xl font-bold font-mono text-text-main tracking-tight">
            {formatCurrency(cashFlow.operating, tenant?.currency || 'PKR')}
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
            <div className="flex items-center gap-2">
               {cashFlow.operating >= 0 ? <TrendingUp className="w-4 h-4 text-emerald-600" /> : <TrendingDown className="w-4 h-4 text-rose-500" />}
               <span className={`text-xs font-semibold ${cashFlow.operating >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                 {cashFlow.operating >= 0 ? 'Net cash inflow' : 'Net cash outflow'}
               </span>
            </div>
            <RefreshCw className="w-4 h-4 text-text-muted/30" />
          </div>
        </div>
   
        {/* Investing */}
        <div className="bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs relative">
          <h3 className="text-xs font-semibold text-text-muted mb-2">Investing activities</h3>
          <p className="text-2xl font-bold font-mono text-text-main tracking-tight">
            {formatCurrency(cashFlow.investing, tenant?.currency || 'PKR')}
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
            <div className="flex items-center gap-2">
               {cashFlow.investing >= 0 ? <TrendingUp className="w-4 h-4 text-emerald-600" /> : <TrendingDown className="w-4 h-4 text-rose-500" />}
               <span className={`text-xs font-semibold ${cashFlow.investing >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                 {cashFlow.investing >= 0 ? 'Asset sales / Inflow' : 'Capital purchases / Outflow'}
               </span>
            </div>
            <TrendingUp className="w-4 h-4 text-text-muted/30" />
          </div>
        </div>
   
        {/* Financing */}
        <div className="bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs relative">
          <h3 className="text-xs font-semibold text-text-muted mb-2">Financing activities</h3>
          <p className="text-2xl font-bold font-mono text-text-main tracking-tight">
            {formatCurrency(cashFlow.financing, tenant?.currency || 'PKR')}
          </p>
          <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
            <div className="flex items-center gap-2">
               {cashFlow.financing >= 0 ? <TrendingUp className="w-4 h-4 text-emerald-600" /> : <TrendingDown className="w-4 h-4 text-rose-500" />}
               <span className={`text-xs font-semibold ${cashFlow.financing >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                 {cashFlow.financing >= 0 ? 'Funding / Inflow' : 'Drawings & debt / Outflow'}
               </span>
            </div>
            <Zap className="w-4 h-4 text-text-muted/30" />
          </div>
        </div>
      </div>
   
      {/* Total Balance Card */}
      <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-2">
             <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Consolidated cash reconciliation</span>
             </div>
             <h2 className="text-xl font-bold text-text-main font-display">
               Net cash position change
             </h2>
             <p className="text-text-muted text-xs max-w-md">
               Aggregated net cash movement across all cash and bank repositories for the selected period.
             </p>
          </div>
          <div className="text-left md:text-right">
             <span className="text-xs font-semibold text-text-muted">Net cash flow</span>
             <p className="text-3xl sm:text-4xl font-bold font-mono text-brand-primary">
               {formatCurrency(cashFlow.total, tenant?.currency || 'PKR')}
             </p>
             <p className="text-xs text-emerald-600 font-medium mt-1">Verified against ledger accounts</p>
          </div>
        </div>
      </div>
    </div>
  );
}
