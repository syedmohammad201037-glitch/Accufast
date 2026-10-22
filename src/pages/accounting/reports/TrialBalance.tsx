import React, { useMemo } from 'react';
import { useAuthStore } from '../../../store/useAuthStore';
import { ChartCard, DoughnutChart, HorizontalBarChart, GaugeChart, GroupedBarChart, C } from '../../../components/charts';
import { useAccountingStore } from '../../../store/useAccountingStore';
import { formatCurrency } from '../../../lib/utils';
import { FileDown, Table, CheckCircle2, AlertTriangle } from 'lucide-react';
import { exportTrialBalancePDF, exportTrialBalanceExcel } from '../../../lib/export-utils';

import ScrollArrows from '../../../components/ScrollArrows';
export default function TrialBalance() {
  const { tenant } = useAuthStore();
  const { accounts: rawAccounts } = useAccountingStore();
  
  const accounts = useMemo(() => {
    return [...rawAccounts]
      .filter(a => !a.isDeleted)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [rawAccounts]);

  const totalDebit = useMemo(() => {
    return accounts.reduce((sum, a) => sum + (['asset', 'expense'].includes(a.type) ? a.balance : 0), 0);
  }, [accounts]);

  const totalCredit = useMemo(() => {
    return accounts.reduce((sum, a) => sum + (!['asset', 'expense'].includes(a.type) ? a.balance : 0), 0);
  }, [accounts]);

  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.01;

  const tbCharts = useMemo(() => {
    const types = ['asset', 'liability', 'equity', 'income', 'expense'];
    const cols = [C.emerald, C.rose, C.amber, C.sky, C.violet];
    const byType = types.map((t, i) => ({ name: t[0].toUpperCase() + t.slice(1), value: Math.max(0, accounts.filter((a: any) => a.type === t).reduce((s: number, a: any) => s + (a.balance || 0), 0)), color: cols[i] }));
    const top = [...accounts].filter((a: any) => Math.abs(a.balance || 0) > 0).sort((a: any, b: any) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 8).map((a: any) => ({ name: a.name, value: Math.abs(a.balance) }));
    return { byType, top, sides: [{ name: 'Totals', Debit: totalDebit, Credit: totalCredit }] };
  }, [accounts, totalDebit, totalCredit]);

  return (
    <div className="space-y-6 pb-16">
      {/* Header Panel */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight font-display">
            Trial balance <span className="text-brand-primary">statement</span>
          </h2>
          <p className="text-xs text-text-muted font-medium mt-0.5">
            General ledger reconciliation statement listing debit and credit account balances.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button 
            onClick={() => exportTrialBalancePDF(accounts, totalDebit, totalCredit, tenant)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all cursor-pointer shadow-xs"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportTrialBalanceExcel(accounts, totalDebit, totalCredit, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card text-text-main transition-all cursor-pointer shadow-xs"
          >
            <Table className="w-4 h-4 text-emerald-500" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {accounts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3.5">
          <ChartCard title="Balances by Type" subtitle="Account class split" badge="Doughnut">
            <DoughnutChart data={tbCharts.byType} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Largest Balances" subtitle="Top accounts" badge="Ranked">
            <HorizontalBarChart data={tbCharts.top} yWidth={100} />
          </ChartCard>
          <ChartCard title="Debit vs Credit" subtitle="Should match" badge="Grouped">
            <GroupedBarChart data={tbCharts.sides} series={[{ key: 'Debit', color: C.indigo }, { key: 'Credit', color: C.amber }]} />
          </ChartCard>
          <ChartCard title="Ledger Balance" subtitle="Credit ÷ debit" badge="Gauge" h={190}>
            <GaugeChart value={totalDebit > 0 ? Math.min(100, (Math.min(totalDebit, totalCredit) / Math.max(totalDebit, totalCredit)) * 100) : 100} thresholds={[0.9, 0.99]} label="balanced" height={180} />
          </ChartCard>
        </div>
      )}

      {/* Reconciliation Status Card */}
      <div className={`p-4 rounded-2xl border flex items-center justify-between ${isBalanced ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' : 'bg-rose-500/10 border-rose-500/20 text-rose-600'}`}>
        <div className="flex items-center gap-3">
          {isBalanced ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" /> : <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />}
          <div>
            <h4 className="text-xs font-semibold">
              {isBalanced ? 'Trial balance reconciled (Debits = Credits)' : 'Trial balance imbalance detected'}
            </h4>
            <p className="text-[11px] opacity-80 font-medium">
              {isBalanced ? 'The total debits match total credits perfectly.' : `Difference of ${formatCurrency(Math.abs(totalDebit - totalCredit), tenant?.currency)} recorded.`}
            </p>
          </div>
        </div>
        <div className="font-mono font-semibold text-xs px-3 py-1 rounded-xl bg-bg-card border border-border-subtle text-text-main shadow-xs">
          {isBalanced ? 'Balanced' : 'Unbalanced'}
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
        <ScrollArrows variant="strip">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-alt/80 border-b border-border-subtle text-xs font-semibold text-text-muted">
                <th className="px-6 py-3.5">Account code</th>
                <th className="px-6 py-3.5">Account name & category</th>
                <th className="px-6 py-3.5 text-right text-emerald-600">Debit balance ({tenant?.currency || 'PKR'})</th>
                <th className="px-6 py-3.5 text-right text-rose-600">Credit balance ({tenant?.currency || 'PKR'})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/50 text-xs">
              {accounts.map(account => {
                const isDebit = ['asset', 'expense'].includes(account.type);
                return (
                  <tr key={account.id} className="hover:bg-bg-alt/30 transition-colors">
                    <td className="px-6 py-3 font-mono font-semibold text-text-muted">{account.code}</td>
                    <td className="px-6 py-3 font-semibold text-text-main">
                      {account.name}
                      <span className="text-[10px] font-mono text-text-muted ml-2 font-normal">({account.type})</span>
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-semibold text-emerald-600">
                      {isDebit ? formatCurrency(account.balance, tenant?.currency) : '--'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono font-semibold text-rose-600">
                      {!isDebit ? formatCurrency(account.balance, tenant?.currency) : '--'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-bg-alt border-t border-border-subtle text-text-main">
                <td colSpan={2} className="px-6 py-4">
                  <span className="text-[11px] font-semibold text-text-muted block">Reconciliation totals</span>
                  <span className="text-sm font-bold text-text-main">Total trial balance</span>
                </td>
                <td className="px-6 py-4 text-right font-mono">
                  <span className="text-[10px] font-semibold text-emerald-600 block">Total debits</span>
                  <span className="text-lg font-bold text-emerald-600">
                    {formatCurrency(totalDebit, tenant?.currency)}
                  </span>
                </td>
                <td className="px-6 py-4 text-right font-mono">
                  <span className="text-[10px] font-semibold text-rose-600 block">Total credits</span>
                  <span className="text-lg font-bold text-rose-600">
                    {formatCurrency(totalCredit, tenant?.currency)}
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
