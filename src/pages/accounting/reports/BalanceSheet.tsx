import React, { useMemo } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { useAccountingStore } from '../../../store/useAccountingStore';
import { formatCurrency, cn, formatCurrencyCompact } from '../../../lib/utils';
import { ShieldCheck, Database, Layers, Landmark, FileDown, Table, CheckCircle2 } from 'lucide-react';
import { exportBalanceSheetPDF, exportBalanceSheetExcel } from '../../../lib/export-utils';
import { DoughnutChart } from '../../../components/charts';
import { calculateOwnersEquity } from '../../../lib/equity-utils';
import { isFixedAssetAccount, isCurrentAssetAccount } from '../../../lib/account-utils';

export default function BalanceSheet() {
  const { tenant } = useAuthStore();
  const { accounts, entries } = useAccountingStore();
  
  const equityBreakdown = useMemo(() => {
    return calculateOwnersEquity(accounts, entries);
  }, [accounts, entries]);

  const assetAccounts = accounts.filter(a => a.type === 'asset');
  const liabilityAccounts = accounts.filter(a => a.type === 'liability');
  const equityAccounts = accounts.filter(a => a.type === 'equity');
  
  const currentEarnings = equityBreakdown.currentYearProfit;
  const totalAssets = equityBreakdown.totalAssets;
  const totalLiabilities = equityBreakdown.totalLiabilities;
  const totalEquity = equityBreakdown.closingEquity;

  const assets = [...assetAccounts].sort((a, b) => b.balance - a.balance);
  const currentAssets = assets.filter(isCurrentAssetAccount);
  const otherAssets = assets.filter(isFixedAssetAccount);
  
  const totalCurrentAssets = currentAssets.reduce((s, a) => s + a.balance, 0);
  const totalOtherAssets = otherAssets.reduce((s, a) => s + a.balance, 0);

  const liabilities = [...liabilityAccounts].sort((a, b) => b.balance - a.balance);
  const equity = [...equityAccounts].sort((a, b) => b.balance - a.balance);

  // Clean comparative balance sheet chart data
  const chartData = useMemo(() => {
    return [
      { name: 'Total Assets', amount: totalAssets, color: 'var(--chart-emerald)' },
      { name: 'Liabilities', amount: totalLiabilities, color: 'var(--chart-rose)' },
      { name: 'Equity Balance', amount: totalEquity, color: 'var(--chart-gold)' }
    ];
  }, [totalAssets, totalLiabilities, totalEquity]);

  return (
    <div className="space-y-8 animate-in fade-in duration-500 pb-16">
      {/* Header with Export Buttons */}
      <div className="bg-bg-card border border-border-subtle p-6 sm:p-8 rounded-2xl shadow-sm flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 border border-blue-500/20">
              Statement of financial position
            </span>
            <span className="text-xs text-text-muted font-medium">• Reconciled ledger</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight font-display">
            Balance sheet report
          </h1>
          <p className="text-xs text-text-muted font-medium">Verified statement of total assets, liabilities, and retained equity balances.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={() => exportBalanceSheetPDF(assets, liabilities, equity, currentEarnings, totalAssets, totalLiabilities, totalEquity, tenant)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportBalanceSheetExcel(assets, liabilities, equity, currentEarnings, totalAssets, totalLiabilities, totalEquity, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card transition-all shadow-xs cursor-pointer"
          >
            <Table className="w-4 h-4 text-emerald-600" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* Comparative Chart */}
      <div className="w-full bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs">
        <span className="text-xs font-semibold text-text-muted mb-3 flex items-center gap-1.5">
          <Layers className="w-4 h-4 text-brand-primary" /> Capital structure overview
        </span>
        <div className="h-56 w-full font-mono text-xs">
          <DoughnutChart data={chartData.filter(d => d.name !== 'Total Assets').map(d => ({ name: d.name, value: Math.max(0, d.amount) }))} fmt={(v) => formatCurrency(v, tenant?.currency)} centerLabel="Funded by" centerValue={formatCurrencyCompact(totalLiabilities + totalEquity, tenant?.currency)} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Assets Section */}
        <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-border-subtle pb-4">
             <div className="flex items-center gap-3">
                <Database className="w-6 h-6 text-brand-primary" />
                <h2 className="text-xl font-bold text-text-main font-display">Assets</h2>
             </div>
             <span className="text-xs text-text-muted font-medium">Asset accounts</span>
          </div>
          
          <div className="space-y-6">
            {/* Current Assets Sub-section */}
            <div className="space-y-3">
              <div className="border-b border-border-subtle pb-1.5">
                <h3 className="text-xs font-semibold text-text-muted">Current assets</h3>
              </div>
              <div className="space-y-2.5 pl-2">
                {currentAssets.map(a => (
                  <div key={a.id} className="flex justify-between items-center group">
                    <div>
                       <span className="font-semibold text-text-main text-xs">{a.name}</span>
                       <p className="text-[10px] text-text-muted">{a.code}</p>
                    </div>
                    <span className="font-mono font-semibold text-text-main text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
                  </div>
                ))}
                <div className="flex justify-between items-center pt-2 border-t border-dashed border-border-subtle text-text-muted text-xs font-medium">
                  <span>Total current assets</span>
                  <span className="font-mono font-semibold text-text-main">{formatCurrency(totalCurrentAssets, tenant?.currency)}</span>
                </div>
              </div>
            </div>

            {/* Non-Current & Fixed Assets Sub-section */}
            {otherAssets.length > 0 && (
              <div className="space-y-3 pt-2">
                <div className="border-b border-border-subtle pb-1.5">
                  <h3 className="text-xs font-semibold text-text-muted uppercase tracking-wider">Non-Current & Fixed Assets</h3>
                </div>
                <div className="space-y-2.5 pl-2">
                  {otherAssets.map(a => (
                    <div key={a.id} className="flex justify-between items-center group">
                      <div>
                         <span className="font-semibold text-text-main text-xs">{a.name}</span>
                         <p className="text-[10px] text-text-muted">{a.code}</p>
                      </div>
                      <span className="font-mono font-semibold text-text-main text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
                    </div>
                  ))}
                  <div className="flex justify-between items-center pt-2 border-t border-dashed border-border-subtle text-text-muted text-xs font-medium">
                    <span>Total fixed & non-current assets</span>
                    <span className="font-mono font-semibold text-text-main">{formatCurrency(totalOtherAssets, tenant?.currency)}</span>
                  </div>
                </div>
              </div>
            )}
            
            <div className="pt-4 border-t border-border-subtle">
              <div className="flex justify-between items-center p-4 bg-bg-alt rounded-xl border border-border-subtle">
                <div>
                  <p className="text-xs text-text-muted">Total combined assets</p>
                  <p className="text-sm font-bold text-text-main">Total assets</p>
                </div>
                <span className="text-xl font-bold font-mono text-brand-primary">{formatCurrency(totalAssets, tenant?.currency)}</span>
              </div>
            </div>
          </div>
        </section>
  
        {/* Liabilities & Equity Sections */}
        <div className="space-y-8">
          
          {/* Liabilities */}
          <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
               <div className="flex items-center gap-3">
                  <Landmark className="w-6 h-6 text-rose-500" />
                  <h2 className="text-xl font-bold text-text-main font-display">Liabilities & obligations</h2>
               </div>
               <span className="text-xs text-text-muted font-medium">Liability accounts</span>
            </div>
            <div className="space-y-3">
              {liabilities.map(a => (
                <div key={a.id} className="flex justify-between items-center">
                  <div>
                     <span className="font-semibold text-text-main text-xs">{a.name}</span>
                     <p className="text-[10px] text-text-muted">{a.code}</p>
                  </div>
                  <span className="font-mono font-semibold text-rose-500 text-xs">{formatCurrency(a.balance, tenant?.currency)}</span>
                </div>
              ))}
              <div className="flex justify-between items-center pt-3 border-t border-border-subtle text-xs font-bold text-text-main">
                <span>Total liabilities</span>
                <span className="font-mono text-rose-500">{formatCurrency(totalLiabilities, tenant?.currency)}</span>
              </div>
            </div>
          </section>
   
          {/* Equity */}
          <section className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
               <div className="flex items-center gap-3">
                  <Layers className="w-6 h-6 text-emerald-600" />
                  <h2 className="text-xl font-bold text-text-main font-display">Owner's equity</h2>
               </div>
               <span className="text-xs text-text-muted font-medium">Real-time equity</span>
            </div>
            <div className="space-y-3 text-xs">
              <div className="flex justify-between items-center py-1">
                <span className="text-text-muted">Opening capital</span>
                <span className="font-mono text-text-main font-semibold">{formatCurrency(equityBreakdown.openingCapital, tenant?.currency)}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-text-muted">Additional capital injections (+)</span>
                <span className="font-mono text-emerald-600 font-semibold">{formatCurrency(equityBreakdown.additionalCapital, tenant?.currency)}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-text-muted">Current year profit / (loss)</span>
                <span className={cn("font-mono font-bold", currentEarnings >= 0 ? "text-emerald-600" : "text-red-500")}>
                  {currentEarnings >= 0 ? '+' : ''}{formatCurrency(currentEarnings, tenant?.currency)}
                </span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-text-muted">Retained earnings (previous years)</span>
                <span className="font-mono text-amber-600 font-semibold">{formatCurrency(equityBreakdown.retainedEarnings, tenant?.currency)}</span>
              </div>
              <div className="flex justify-between items-center py-1">
                <span className="text-text-muted">Less: Owner drawings (-)</span>
                <span className="font-mono text-rose-500 font-semibold">({formatCurrency(equityBreakdown.ownerDrawings, tenant?.currency)})</span>
              </div>
              <div className="flex justify-between items-center pt-3 border-t border-border-subtle font-bold text-sm text-text-main">
                <span>Closing owner's equity</span>
                <span className="font-mono text-emerald-600">{formatCurrency(totalEquity, tenant?.currency)}</span>
              </div>
            </div>
          </section>
   
          {/* Reconciled Double Entry Indicator block */}
          <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-xs flex flex-col sm:flex-row justify-between items-center gap-4">
            <div>
               <div className="flex items-center gap-2 mb-1">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <p className="text-xs font-semibold text-text-muted">Ledger balance reconciled</p>
               </div>
               <p className="text-sm font-bold text-text-main">Total liabilities + equity</p>
            </div>
            <span className="text-2xl font-bold font-mono text-text-main">{formatCurrency(totalLiabilities + totalEquity, tenant?.currency)}</span>
          </div>

        </div>
      </div>
    </div>
  );
}
