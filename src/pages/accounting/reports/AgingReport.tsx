import React, { useEffect } from 'react';
import { ChartCard, PolarAreaChart, StackedBarChart, DoughnutChart, HorizontalBarChart, C } from '../../../components/charts';
import { useContactStore } from '../../../store/useContactStore';
import { useAuthStore } from '../../../store/useAuthStore';
import { useSalesStore } from '../../../store/useSalesStore';
import { usePurchaseStore } from '../../../store/usePurchaseStore';
import { formatCurrency, cn, toDate } from '../../../lib/utils';
import { User, Clock, AlertCircle, FileDown, Table } from 'lucide-react';
import { exportAgingReportPDF, exportAgingReportExcel } from '../../../lib/export-utils';

import ScrollArrows from '../../../components/ScrollArrows';
interface AgingReportProps {
  type: 'customer' | 'supplier';
}

export default function AgingReport({ type }: AgingReportProps) {
  const { contacts } = useContactStore();
  const { tenant } = useAuthStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();

  useEffect(() => {
    if (tenant?.id) {
      const unsubSales = subscribeSales(tenant.id);
      const unsubPurchases = subscribePurchases(tenant.id);
      return () => {
        unsubSales();
        unsubPurchases();
      };
    }
  }, [tenant?.id, subscribeSales, subscribePurchases]);

  const filteredContacts = contacts.filter(c => c.type === type && c.balance !== 0);

  const getAgeInDays = (dateVal: any) => {
    const date = toDate(dateVal);
    const diffTime = Math.abs(new Date().getTime() - date.getTime());
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const getAgingBuckets = (contact: any) => {
    let b0_30 = 0;
    let b31_60 = 0;
    let b61_90 = 0;
    let b90_plus = 0;

    const contactBalance = contact.balance || 0;
    if (contactBalance === 0) {
      return { b0_30, b31_60, b61_90, b90_plus, total: 0 };
    }

    if (type === 'customer') {
      const customerSales = sales.filter(s => s.customerId === contact.id && !s.isVoided && !s.isDeleted);
      if (customerSales.length === 0) {
        return { b0_30: contactBalance, b31_60: 0, b61_90: 0, b90_plus: 0, total: contactBalance };
      }

      let totalCalculatedOutstanding = 0;
      customerSales.forEach(s => {
        const outstanding = s.paymentStatus === 'paid' ? 0 : (s.totalAmount - (s.totalPaid || 0));
        if (outstanding > 0) {
          const age = getAgeInDays(s.date);
          if (age <= 30) b0_30 += outstanding;
          else if (age <= 60) b31_60 += outstanding;
          else if (age <= 90) b61_90 += outstanding;
          else b90_plus += outstanding;
          totalCalculatedOutstanding += outstanding;
        }
      });

      const difference = contactBalance - totalCalculatedOutstanding;
      if (difference !== 0) {
        b0_30 += difference;
      }
    } else {
      const supplierPurchases = purchases.filter(p => p.supplierId === contact.id && !p.isVoided && !p.isDeleted);
      if (supplierPurchases.length === 0) {
        return { b0_30: contactBalance, b31_60: 0, b61_90: 0, b90_plus: 0, total: contactBalance };
      }

      let totalCalculatedOutstanding = 0;
      supplierPurchases.forEach(p => {
        const outstanding = p.paymentStatus === 'paid' ? 0 : (p.totalAmount - (p.totalPaid || 0));
        if (outstanding > 0) {
          const age = getAgeInDays(p.date);
          if (age <= 30) b0_30 += outstanding;
          else if (age <= 60) b31_60 += outstanding;
          else if (age <= 90) b61_90 += outstanding;
          else b90_plus += outstanding;
          totalCalculatedOutstanding += outstanding;
        }
      });

      const difference = contactBalance - totalCalculatedOutstanding;
      if (difference !== 0) {
        b0_30 += difference;
      }
    }

    const totalBalance = filteredContacts.reduce((s, c) => s + c.balance, 0);

    return { b0_30, b31_60, b61_90, b90_plus, total: contactBalance };
  };

  const totalBalance = filteredContacts.reduce((s, c) => s + c.balance, 0);

  const agingTotals = (() => {
    const t = { b0_30: 0, b31_60: 0, b61_90: 0, b90_plus: 0 };
    filteredContacts.forEach((c: any) => { const b: any = getAgingBuckets(c); t.b0_30 += b.b0_30; t.b31_60 += b.b31_60; t.b61_90 += b.b61_90; t.b90_plus += b.b90_plus; });
    return t;
  })();
  const agingBuckets = [
    { name: '0-30 days', value: Math.max(0, agingTotals.b0_30), color: C.emerald },
    { name: '31-60 days', value: Math.max(0, agingTotals.b31_60), color: C.amber },
    { name: '61-90 days', value: Math.max(0, agingTotals.b61_90), color: C.orange },
    { name: '90+ days', value: Math.max(0, agingTotals.b90_plus), color: C.rose },
  ];
  const agingByContact = [...filteredContacts].map((c: any) => { const b: any = getAgingBuckets(c); return { name: c.name, '0-30': Math.max(0, b.b0_30), '31-60': Math.max(0, b.b31_60), '61-90': Math.max(0, b.b61_90), '90+': Math.max(0, b.b90_plus), total: Math.abs(c.balance || 0) }; }).sort((a, b) => b.total - a.total).slice(0, 7);

  return (
    <div className="space-y-8 animate-in slide-in-from-bottom duration-500 pb-16">
      {/* Header Panel with Export Actions */}
      <div className="bg-bg-card border border-border-subtle p-6 sm:p-8 rounded-2xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div>
          <h2 className="text-2xl font-bold text-text-main tracking-tight font-display">
            {type === 'customer' ? 'Receivables aging' : 'Payables aging'}
          </h2>
          <p className="text-xs text-text-muted mt-1">
            Outstanding balance categorization by transaction age buckets
          </p>
        </div>
        <div className="flex flex-wrap gap-3 shrink-0">
          <button 
            onClick={() => exportAgingReportPDF(filteredContacts, type, totalBalance, getAgingBuckets, tenant)}
            className="flex items-center gap-2 bg-brand-primary text-white px-4 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>Export PDF</span>
          </button>
          <button 
            onClick={() => exportAgingReportExcel(filteredContacts, type, totalBalance, getAgingBuckets, tenant)}
            className="flex items-center gap-2 bg-bg-alt border border-border-subtle px-4 py-2.5 rounded-xl text-xs font-semibold hover:bg-bg-card text-text-main transition-all shadow-xs cursor-pointer"
          >
            <Table className="w-4 h-4 text-emerald-600" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {filteredContacts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Age Distribution" subtitle="Outstanding by age" badge="Polar">
            <PolarAreaChart data={agingBuckets} height={250} />
          </ChartCard>
          <ChartCard title="Age Share" subtitle="% of outstanding" badge="Doughnut">
            <DoughnutChart data={agingBuckets} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Top Accounts by Age" subtitle="Bucket mix of biggest balances" badge="Stacked">
            <StackedBarChart data={agingByContact} series={[{ key: '0-30', color: C.emerald }, { key: '31-60', color: C.amber }, { key: '61-90', color: C.orange }, { key: '90+', color: C.rose }]} />
          </ChartCard>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs relative overflow-hidden">
           <p className="text-xs font-medium text-text-muted mb-2">Total outstanding</p>
           <p className="text-2xl font-bold text-text-main tracking-tight">
             {formatCurrency(totalBalance, tenant?.currency)}
           </p>
           <div className="mt-2 flex items-center gap-1.5 text-xs text-rose-500">
              <AlertCircle className="w-3.5 h-3.5" />
              <span>Active balances</span>
           </div>
        </div>
      </div>
 
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-bg-alt border-b border-border-subtle text-xs font-semibold text-text-muted">
                <th className="px-5 py-3.5 text-left">Contact name</th>
                <th className="px-5 py-3.5 text-right">0-30 days</th>
                <th className="px-5 py-3.5 text-right">31-60 days</th>
                <th className="px-5 py-3.5 text-right">61-90 days</th>
                <th className="px-5 py-3.5 text-right">90+ days</th>
                <th className="px-5 py-3.5 text-right">Total balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle font-mono text-xs">
              {filteredContacts.map(contact => {
                const buckets = getAgingBuckets(contact);
                return (
                  <tr key={contact.id} className="hover:bg-bg-alt/50 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle text-text-muted">
                           <User className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-semibold text-text-main font-sans text-sm leading-none">{contact.name}</span>
                          <p className="text-[10px] text-text-muted mt-0.5">ID: {contact.id.slice(0, 8)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right text-text-muted">{formatCurrency(buckets.b0_30, tenant?.currency)}</td>
                    <td className="px-5 py-4 text-right text-text-muted">{formatCurrency(buckets.b31_60, tenant?.currency)}</td>
                    <td className="px-5 py-4 text-right text-brand-primary">{formatCurrency(buckets.b61_90, tenant?.currency)}</td>
                    <td className="px-5 py-4 text-right text-rose-500">{formatCurrency(buckets.b90_plus, tenant?.currency)}</td>
                    <td className="px-5 py-4 text-right font-bold text-sm text-text-main">{formatCurrency(buckets.total, tenant?.currency)}</td>
                  </tr>
                );
              })}
              {filteredContacts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-20 text-center">
                     <div className="flex flex-col items-center gap-3 opacity-60">
                        <Clock className="w-10 h-10 text-text-muted" />
                        <p className="text-sm font-semibold text-text-main">All cleared</p>
                        <p className="text-xs text-text-muted">No outstanding balances found.</p>
                     </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
