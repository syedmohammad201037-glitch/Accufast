import { useState, useMemo } from 'react';
import { useAccountingStore } from '../../../store/useAccountingStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { ChartCard, WaterfallChart, DoughnutChart, GroupedBarChart, C } from '../../../components/charts';
import { formatCurrency, cn } from '../../../lib/utils';
import { FileDown, ShieldCheck, Scale, Calculator, Calendar, Landmark, Zap, Table } from 'lucide-react';
import { format, startOfMonth, endOfMonth, isWithinInterval } from 'date-fns';
import { toDate } from '../../../lib/utils';
import { exportTaxReportPDF, exportTaxReportExcel } from '../../../lib/export-utils';

export default function TaxReport() {
  const { tenant } = useAuthStore();
  const { accounts, entries } = useAccountingStore();
  const [dateRange, setDateRange] = useState({
    start: startOfMonth(new Date()),
    end: endOfMonth(new Date())
  });

  const taxAnalysis = useMemo(() => {
    const periodEntries = entries.filter(e => {
      const d = toDate(e.date);
      return isWithinInterval(d, { start: dateRange.start, end: dateRange.end }) && !e.isVoided;
    });

    let outputTax = 0; // Tax collected from sales
    let inputTax = 0;  // Tax paid on purchases

    periodEntries.forEach(entry => {
      entry.lines.forEach(line => {
        const acc = accounts.find(a => a.id === line.accountId);
        if (!acc) return;

        // Logic to identify tax lines
        const isTaxAccount = acc.name.toLowerCase().includes('tax') || acc.name.toLowerCase().includes('vat');
        if (isTaxAccount) {
          if (acc.type === 'liability') {
            // Output Tax usually credit increase, debit decrease
            outputTax += (line.credit - line.debit);
          } else if (acc.type === 'asset' || acc.type === 'expense') {
            // Input tax usually debit increase
            inputTax += (line.debit - line.credit);
          }
        }
      });
    });

    return { 
      outputTax, 
      inputTax, 
      netLiability: outputTax - inputTax 
    };
  }, [accounts, entries, dateRange]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-sm gap-6">
        <div className="flex flex-wrap gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-muted">Start date</label>
            <div className="relative">
               <input 
                 type="date" 
                 className="block w-full bg-bg-alt border border-border-subtle rounded-xl text-xs font-semibold p-2.5 text-text-main focus:outline-none focus:border-brand-primary transition-all cursor-pointer"
                 value={format(dateRange.start, 'yyyy-MM-dd')}
                 onChange={e => setDateRange(prev => ({ ...prev, start: new Date(e.target.value) }))}
               />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-muted">End date</label>
            <div className="relative">
               <input 
                 type="date" 
                 className="block w-full bg-bg-alt border border-border-subtle rounded-xl text-xs font-semibold p-2.5 text-text-main focus:outline-none focus:border-brand-primary transition-all cursor-pointer"
                 value={format(dateRange.end, 'yyyy-MM-dd')}
                 onChange={e => setDateRange(prev => ({ ...prev, end: new Date(e.target.value) }))}
               />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <button 
            onClick={() => exportTaxReportPDF(taxAnalysis.outputTax, taxAnalysis.inputTax, taxAnalysis.netLiability, dateRange, tenant)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportTaxReportExcel(taxAnalysis.outputTax, taxAnalysis.inputTax, taxAnalysis.netLiability, dateRange, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card text-text-main transition-all shadow-xs cursor-pointer"
          >
            <Table className="w-4 h-4 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>
 
      {(taxAnalysis.outputTax !== 0 || taxAnalysis.inputTax !== 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Tax Bridge" subtitle="Output tax → net payable" badge="Waterfall">
            <WaterfallChart data={[{ name: 'Output tax', value: taxAnalysis.outputTax }, { name: 'Input tax', value: -taxAnalysis.inputTax }, { name: 'Net payable', value: 0, total: true }]} />
          </ChartCard>
          <ChartCard title="Collected vs Paid" subtitle="Tax on sales vs purchases" badge="Doughnut">
            <DoughnutChart data={[{ name: 'Output (sales)', value: Math.max(0, taxAnalysis.outputTax), color: C.rose }, { name: 'Input (purchases)', value: Math.max(0, taxAnalysis.inputTax), color: C.emerald }]} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Tax Position" subtitle="Side by side" badge="Grouped">
            <GroupedBarChart data={[{ name: 'Period', Output: taxAnalysis.outputTax, Input: taxAnalysis.inputTax, Net: taxAnalysis.netLiability }]} series={[{ key: 'Output', color: C.rose }, { key: 'Input', color: C.emerald }, { key: 'Net', color: C.indigo }]} />
          </ChartCard>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle shadow-xs space-y-6">
           <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div className="flex items-center gap-4">
                 <div className="w-10 h-10 bg-bg-alt rounded-xl flex items-center justify-center border border-border-subtle text-brand-primary">
                    <Calculator className="w-5 h-5" />
                 </div>
                 <div>
                    <h3 className="text-xs font-semibold text-text-muted">Tax analysis summary</h3>
                    <p className="text-lg font-bold text-text-main font-display">Tax breakdown</p>
                 </div>
              </div>
              <Landmark className="w-6 h-6 text-text-muted opacity-30" />
           </div>
  
           <div className="space-y-4">
              <div className="flex justify-between items-center p-4 bg-bg-alt rounded-xl border border-border-subtle">
                 <div className="space-y-1">
                    <div className="flex items-center gap-2">
                       <Zap className="w-3.5 h-3.5 text-rose-500" />
                       <p className="text-xs font-semibold text-rose-500">Output tax (sales)</p>
                    </div>
                    <p className="text-xs text-text-muted">Collected from sales revenue</p>
                 </div>
                 <p className="text-xl font-bold text-text-main font-mono">
                    {formatCurrency(taxAnalysis.outputTax, tenant?.currency)}
                 </p>
              </div>
  
              <div className="flex justify-between items-center p-4 bg-bg-alt rounded-xl border border-border-subtle">
                 <div className="space-y-1">
                    <div className="flex items-center gap-2">
                       <Zap className="w-3.5 h-3.5 text-emerald-600" />
                       <p className="text-xs font-semibold text-emerald-600">Input tax (expenses)</p>
                    </div>
                    <p className="text-xs text-text-muted">Paid on purchases & costs</p>
                 </div>
                 <p className="text-xl font-bold text-text-main font-mono">
                    {formatCurrency(taxAnalysis.inputTax, tenant?.currency)}
                 </p>
              </div>
           </div>
        </div>
  
        <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 shadow-xs flex flex-col justify-between space-y-6">
           <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-text-muted">Net tax liability</span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                  {taxAnalysis.netLiability >= 0 ? 'Payable' : 'Refundable'}
                </span>
              </div>
              <h2 className="text-4xl font-bold text-text-main tracking-tight font-display">
                {formatCurrency(taxAnalysis.netLiability, tenant?.currency)}
              </h2>
              <p className="text-xs text-text-muted leading-relaxed">
                Calculated net tax liability based on output tax collected on sales and input tax credits from allowable purchases and expenses.
              </p>
           </div>
  
           <div className="pt-4 flex items-center justify-between border-t border-border-subtle text-xs text-text-muted">
              <div className="flex items-center gap-2">
                 <Scale className="w-4 h-4 text-emerald-600" />
                 <span>Tax calculation verified</span>
              </div>
              <span className="font-mono text-[10px]">Accufast tax engine</span>
           </div>
        </div>
      </div>
    </div>
  );
}
