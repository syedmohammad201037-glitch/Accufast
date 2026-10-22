import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { formatCurrency, cn } from '../../lib/utils';
import { FileBarChart, PieChart as PieChartIcon, Activity, Table, Clock, ShieldCheck, Download, Printer } from 'lucide-react';
import ProfitAndLoss from './reports/ProfitAndLoss';
import BalanceSheet from './reports/BalanceSheet';
import TrialBalance from './reports/TrialBalance';
import AgingReport from './reports/AgingReport';
import AuditTrail from './reports/AuditTrail';
import CashFlowStatement from './reports/CashFlowStatement';
import TaxReport from './reports/TaxReport';
import YearEndProcess from './YearEndProcess';

type ReportTab = 'pnl' | 'balance' | 'trial' | 'aging_ar' | 'aging_ap' | 'audit' | 'cashflow' | 'tax' | 'closure';

export default function Reports() {
  const { tenant } = useAuthStore();
  const { subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { subscribeContacts } = useContactStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const typeParam = searchParams.get('type');

  const [activeTab, setActiveTab] = useState<ReportTab>(() => {
    const validTabs: ReportTab[] = ['pnl', 'balance', 'trial', 'aging_ar', 'aging_ap', 'audit', 'cashflow', 'tax', 'closure'];
    if (typeParam && validTabs.includes(typeParam as ReportTab)) {
      return typeParam as ReportTab;
    }
    return 'pnl';
  });

  useEffect(() => {
    if (typeParam) {
      const validTabs: ReportTab[] = ['pnl', 'balance', 'trial', 'aging_ar', 'aging_ap', 'audit', 'cashflow', 'tax', 'closure'];
      if (validTabs.includes(typeParam as ReportTab)) {
        setActiveTab(typeParam as ReportTab);
      }
    }
  }, [typeParam]);

  useEffect(() => {
    if (tenant?.id) {
      subscribeAccounts(tenant.id);
      subscribeEntries(tenant.id);
      subscribeContacts(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries, subscribeContacts]);

  const tabs = [
    { id: 'pnl', label: 'Profit & Loss', icon: Activity },
    { id: 'balance', label: 'Balance Sheet', icon: PieChartIcon },
    { id: 'trial', label: 'Trial Balance', icon: Table },
    { id: 'aging_ar', label: 'Customer Aging', icon: Clock },
    { id: 'aging_ap', label: 'Supplier Aging', icon: Clock },
    { id: 'cashflow', label: 'Cash Flow', icon: Activity },
    { id: 'tax', label: 'Tax Report', icon: ShieldCheck },
    { id: 'closure', label: 'Year-End Close', icon: ShieldCheck },
    { id: 'audit', label: 'Audit Log', icon: ShieldCheck },
  ];

  return (
    <div className="pb-24 animate-in fade-in duration-300">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
            Financial Reports
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Comprehensive business statements covering profit & loss, balance sheet, aging, and cash flow.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => window.print()} 
            className="px-4 py-2 bg-bg-alt hover:bg-bg-card border border-border-subtle text-text-main rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-xs transition-all"
            title="Print Report"
          >
            <Printer className="w-3.5 h-3.5 text-text-muted" />
            <span>Print</span>
          </button>
          <div className="px-3.5 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 rounded-xl text-xs font-semibold flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Reconciled</span>
          </div>
        </div>
      </header>
 
      <nav className="flex flex-wrap gap-2 mb-8 bg-bg-card p-2 rounded-2xl border border-border-subtle shadow-xs">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as ReportTab);
              setSearchParams({ type: tab.id });
            }}
            className={cn(
              "flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-xs transition-all cursor-pointer",
              activeTab === tab.id 
                ? "bg-brand-primary text-white font-semibold shadow-xs" 
                : "text-text-muted hover:bg-bg-alt hover:text-text-main"
            )}
          >
            <tab.icon className={cn("w-4 h-4", activeTab === tab.id ? "text-white" : "text-text-muted")} />
            <span>{tab.label}</span>
          </button>
        ))}
      </nav>

      <main className="min-h-[500px] relative">
        {activeTab === 'pnl' && <ProfitAndLoss />}
        {activeTab === 'balance' && <BalanceSheet />}
        {activeTab === 'trial' && <TrialBalance />}
        {activeTab === 'aging_ar' && <AgingReport type="customer" />}
        {activeTab === 'aging_ap' && <AgingReport type="supplier" />}
        {activeTab === 'cashflow' && <CashFlowStatement />}
        {activeTab === 'tax' && <TaxReport />}
        {activeTab === 'closure' && <YearEndProcess />}
        {activeTab === 'audit' && <AuditTrail />}
      </main>
    </div>
  );
}
