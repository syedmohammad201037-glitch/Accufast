import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { ChartCard, DoughnutChart, GroupedBarChart, GaugeChart, C } from '../../components/charts';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useSalesStore } from '../../store/useSalesStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useExpenseStore } from '../../store/useExpenseStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  BookOpen, 
  Calendar, 
  Search, 
  Filter, 
  Download, 
  FileSpreadsheet, 
  FileCode, 
  Receipt, 
  CreditCard, 
  DollarSign, 
  Coins, 
  Wallet, 
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Printer,
  CheckCircle2
} from 'lucide-react';
import { format, startOfDay, endOfDay, isSameDay, addDays, subDays } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { exportToExcelXLSX, exportToCSV, exportAccountingReportPDF } from '../../lib/export-utils';

import ScrollArrows from '../../components/ScrollArrows';
type DayBookFilter = 'all' | 'sales' | 'purchases' | 'expenses' | 'receipts' | 'payments' | 'journals';

export default function DayBook() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const { entries, accounts, subscribeEntries, subscribeAccounts } = useAccountingStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { expenses, subscribeExpenses } = useExpenseStore();

  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [filterType, setFilterType] = useState<DayBookFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (tenant?.id) {
      const u1 = subscribeEntries(tenant.id);
      const u2 = subscribeAccounts(tenant.id);
      const u3 = subscribeSales(tenant.id);
      const u4 = subscribePurchases(tenant.id);
      const u5 = subscribeExpenses(tenant.id);
      return () => {
        u1?.(); u2?.(); u3?.(); u4?.(); u5?.();
      };
    }
  }, [tenant?.id]);

  // Consolidate all financial vouchers occurring on selectedDate
  const dayTransactions = useMemo(() => {
    const list: Array<{
      id: string;
      time: string;
      voucherNumber: string;
      type: 'sales' | 'purchases' | 'expenses' | 'receipts' | 'payments' | 'journals';
      typeLabel: string;
      partyName: string;
      description: string;
      debitAccount: string;
      creditAccount: string;
      amount: number;
      paymentMethod?: string;
      status: string;
    }> = [];

    // 1. Sales
    sales.forEach(sale => {
      const d = toDate(sale.createdAt || sale.date);
      if (isSameDay(d, selectedDate) && !sale.isVoided) {
        list.push({
          id: sale.id,
          time: format(d, 'HH:mm:ss'),
          voucherNumber: sale.invoiceNumber || sale.id,
          type: 'sales',
          typeLabel: 'Sales Invoice',
          partyName: sale.customerName || 'Walk-in Customer',
          description: `Sale of ${sale.items?.length || 0} line items`,
          debitAccount: sale.paymentMethod === 'credit' ? 'Accounts Receivable (1100)' : 'Cash / Bank (1010)',
          creditAccount: 'Sales Revenue (4000)',
          amount: sale.totalAmount || 0,
          paymentMethod: sale.paymentMethod,
          status: sale.paymentStatus || 'completed'
        });
      }
    });

    // 2. Purchases
    purchases.forEach(pur => {
      const d = toDate(pur.date);
      if (isSameDay(d, selectedDate) && !pur.isVoided) {
        list.push({
          id: pur.id,
          time: format(d, 'HH:mm:ss'),
          voucherNumber: pur.billNumber || pur.id,
          type: 'purchases',
          typeLabel: 'Purchase Bill',
          partyName: pur.supplierName || 'Supplier',
          description: `Purchase Bill for goods received`,
          debitAccount: 'Merchandise Inventory (1200)',
          creditAccount: pur.paymentStatus === 'paid' ? 'Cash / Bank (1010)' : 'Accounts Payable (2000)',
          amount: pur.totalAmount || 0,
          paymentMethod: pur.paymentMethod,
          status: pur.paymentStatus || 'posted'
        });
      }
    });

    // 3. Expenses
    expenses.forEach((exp: any) => {
      const d = toDate(exp.date);
      if (isSameDay(d, selectedDate) && !exp.isVoided && !exp.isDeleted) {
        const expAcc = accounts.find(a => a.id === (exp.expenseAccountId || exp.accountId))?.name || 'Operational Expense';
        const payAcc = accounts.find(a => a.id === exp.paymentAccountId)?.name || 'Cash in Hand';
        list.push({
          id: exp.id,
          time: format(d, 'HH:mm:ss'),
          voucherNumber: `EXP-${exp.id.slice(0, 6).toUpperCase()}`,
          type: 'expenses',
          typeLabel: 'Expense Voucher',
          partyName: 'Operational Expense',
          description: exp.description || 'Business expenditure',
          debitAccount: expAcc,
          creditAccount: payAcc,
          amount: exp.amount || 0,
          status: 'posted'
        });
      }
    });

    // 4. Journal Entries
    entries.forEach(entry => {
      const d = toDate(entry.date);
      if (isSameDay(d, selectedDate) && !entry.isVoided) {
        const debitLine = entry.lines?.find(l => (l.debit || 0) > 0);
        const creditLine = entry.lines?.find(l => (l.credit || 0) > 0);
        const debitAcc = accounts.find(a => a.id === debitLine?.accountId)?.name || debitLine?.accountName || 'Debit Account';
        const creditAcc = accounts.find(a => a.id === creditLine?.accountId)?.name || creditLine?.accountName || 'Credit Account';
        const total = (entry.lines || []).reduce((acc, l) => acc + (l.debit || 0), 0);

        list.push({
          id: entry.id,
          time: format(d, 'HH:mm:ss'),
          voucherNumber: entry.entryNumber || entry.reference || `JV-${entry.id.slice(0, 6)}`,
          type: 'journals',
          typeLabel: 'Journal Voucher',
          partyName: 'General Journal',
          description: entry.description || 'Double-entry ledger entry',
          debitAccount: debitAcc,
          creditAccount: creditAcc,
          amount: total,
          status: entry.status || 'posted'
        });
      }
    });

    // Sort by time ascending
    return list.sort((a, b) => a.time.localeCompare(b.time));
  }, [selectedDate, sales, purchases, expenses, entries, accounts]);

  // Filtered transactions
  const filteredTransactions = useMemo(() => {
    return dayTransactions.filter(item => {
      const matchesType = filterType === 'all' || item.type === filterType;
      const matchesQuery = !searchQuery || 
        item.voucherNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.partyName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.debitAccount.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.creditAccount.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesType && matchesQuery;
    });
  }, [dayTransactions, filterType, searchQuery]);

  // Aggregate Metrics
  const totalVolume = useMemo(() => {
    return filteredTransactions.reduce((sum, item) => sum + item.amount, 0);
  }, [filteredTransactions]);

  const salesVolume = useMemo(() => {
    return dayTransactions.filter(t => t.type === 'sales').reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const purchasesVolume = useMemo(() => {
    return dayTransactions.filter(t => t.type === 'purchases').reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const expenseVolume = useMemo(() => {
    return dayTransactions.filter(t => t.type === 'expenses').reduce((sum, t) => sum + t.amount, 0);
  }, [dayTransactions]);

  const handleExportXLSX = () => {
    if (filteredTransactions.length === 0) {
      addToast?.('No transactions found for the selected date.', 'info');
      return;
    }
    const exportData = filteredTransactions.map(t => ({
      'Time': t.time,
      'Voucher #': t.voucherNumber,
      'Type': t.typeLabel,
      'Party / Entity': t.partyName,
      'Description': t.description,
      'Debit Account': t.debitAccount,
      'Credit Account': t.creditAccount,
      'Amount': t.amount,
      'Payment Method': t.paymentMethod || 'N/A',
      'Status': t.status
    }));
    exportToExcelXLSX(exportData, 'DayBook', `DayBook_${format(selectedDate, 'yyyyMMdd')}`);
    addToast?.('Day Book exported to Excel successfully', 'success');
  };

  const handleExportPDF = () => {
    if (filteredTransactions.length === 0) {
      addToast?.('No transactions to export.', 'info');
      return;
    }
    const headers = ['Time', 'Voucher #', 'Type', 'Party', 'Debit A/C', 'Credit A/C', 'Amount'];
    const rows = filteredTransactions.map(t => [
      t.time,
      t.voucherNumber,
      t.typeLabel,
      t.partyName,
      t.debitAccount,
      t.creditAccount,
      formatCurrency(t.amount, tenant?.currency || 'PKR')
    ]);
    exportAccountingReportPDF(
      'DAILY ACCOUNTING DAY BOOK',
      `Date: ${format(selectedDate, 'MMMM dd, yyyy')} — Company: ${tenant?.name || 'Accufast Enterprise'}`,
      headers,
      rows,
      tenant
    );
    addToast?.('Day Book PDF report generated', 'success');
  };

  const dayCharts = useMemo(() => ({
    mix: [{ name: 'Sales', value: Math.max(0, salesVolume), color: C.emerald }, { name: 'Purchases', value: Math.max(0, purchasesVolume), color: C.amber }, { name: 'Expenses', value: Math.max(0, expenseVolume), color: C.rose }],
    net: salesVolume > 0 ? Math.max(0, Math.min(100, ((salesVolume - purchasesVolume - expenseVolume) / salesVolume) * 100)) : 0,
  }), [salesVolume, purchasesVolume, expenseVolume]);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
              Day Book
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Daily transaction ledger across sales, purchases, and expenses.
            </p>
          </div>
        </div>

        {/* Date Selector Navigation */}
        <div className="flex items-center gap-2 bg-bg-alt/70 border border-border-subtle p-1.5 rounded-xl">
          <button
            type="button"
            onClick={() => setSelectedDate(prev => subDays(prev, 1))}
            className="p-1.5 hover:bg-bg-card text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
            title="Previous Day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          
          <div className="flex items-center gap-2 px-3 py-1 bg-bg-card border border-border-subtle rounded-lg text-xs font-medium text-text-main">
            <Calendar className="w-3.5 h-3.5 text-brand-primary" />
            <input
              type="date"
              value={format(selectedDate, 'yyyy-MM-dd')}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(new Date(e.target.value));
              }}
              className="bg-transparent border-none text-xs font-medium text-text-main focus:outline-none cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDate(prev => addDays(prev, 1))}
            className="p-1.5 hover:bg-bg-card text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
            title="Next Day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSelectedDate(new Date())}
            className="px-2.5 py-1 text-[11px] font-semibold bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-(--on-primary) rounded-lg transition-colors cursor-pointer"
          >
            Today
          </button>
        </div>
      </div>

      {dayTransactions.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <ChartCard title="Today's Mix" subtitle="Sales, purchases and expenses" badge="Doughnut">
            <DoughnutChart data={dayCharts.mix} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Volume Compared" subtitle="Selected day" badge="Grouped">
            <GroupedBarChart data={[{ name: 'Day', Sales: salesVolume, Purchases: purchasesVolume, Expenses: expenseVolume }]} series={[{ key: 'Sales', color: C.emerald }, { key: 'Purchases', color: C.amber }, { key: 'Expenses', color: C.rose }]} />
          </ChartCard>
          <ChartCard title="Day Margin" subtitle="Left after purchases and expenses" badge="Gauge" h={190}>
            <GaugeChart value={dayCharts.net} thresholds={[0.1, 0.3]} label="of sales kept" height={180} />
          </ChartCard>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Volume</span>
              <div className="p-1.5 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                <ArrowRightLeft className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(totalVolume, tenant?.currency || 'USD')}
            >
              {formatCurrency(totalVolume, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">{filteredTransactions.length} vouchers today</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Sales Revenue</span>
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg shrink-0">
                <Receipt className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-emerald-600 tabular-nums truncate block"
              title={formatCurrency(salesVolume, tenant?.currency || 'USD')}
            >
              {formatCurrency(salesVolume, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">Sales billed today</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Purchases</span>
              <div className="p-1.5 bg-blue-500/10 text-blue-600 rounded-lg shrink-0">
                <CreditCard className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-blue-600 tabular-nums truncate block"
              title={formatCurrency(purchasesVolume, tenant?.currency || 'USD')}
            >
              {formatCurrency(purchasesVolume, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">Bills entered today</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Expenses</span>
              <div className="p-1.5 bg-amber-500/10 text-amber-600 rounded-lg shrink-0">
                <DollarSign className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-amber-600 tabular-nums truncate block"
              title={formatCurrency(expenseVolume, tenant?.currency || 'USD')}
            >
              {formatCurrency(expenseVolume, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">Recorded operational costs</p>
        </div>
      </div>

      {/* Control Strip */}
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'sales', 'purchases', 'expenses', 'journals'] as const).map(type => (
            <button
              key={type}
              type="button"
              onClick={() => setFilterType(type)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-all cursor-pointer",
                filterType === type 
                  ? "bg-brand-primary text-white shadow-xs" 
                  : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
              )}
            >
              {type === 'all' ? 'All Registers' : type}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Search voucher, party, account..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-bg-alt border border-border-subtle pl-9 pr-3 py-1.5 rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>

          <button
            type="button"
            onClick={handleExportXLSX}
            className="p-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
            title="Export to Excel (.xlsx)"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="p-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
            title="Print / Export PDF"
          >
            <Printer className="w-4 h-4 text-brand-primary" />
          </button>
        </div>
      </div>

      {/* Transaction Table */}
      <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full min-w-[720px] text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Voucher #</th>
                <th className="px-4 py-3">Register</th>
                <th className="px-4 py-3">Party / Particulars</th>
                <th className="px-4 py-3">Debit Account (Dr)</th>
                <th className="px-4 py-3">Credit Account (Cr)</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-text-muted">
                    <BookOpen className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No transactions recorded on {format(selectedDate, 'MMM dd, yyyy')}</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Use the date controls or create transactions to populate the day book.</p>
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-mono text-[11px] text-text-muted whitespace-nowrap">
                      {tx.time}
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-brand-primary whitespace-nowrap">
                      {tx.voucherNumber}
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider",
                        tx.type === 'sales' ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20" :
                        tx.type === 'purchases' ? "bg-blue-500/10 text-blue-600 border border-blue-500/20" :
                        tx.type === 'expenses' ? "bg-amber-500/10 text-amber-600 border border-amber-500/20" :
                        "bg-purple-500/10 text-purple-600 border border-purple-500/20"
                      )}>
                        {tx.typeLabel}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-[200px]">
                      <div className="font-medium truncate">{tx.partyName}</div>
                      <div className="text-[11px] text-text-muted truncate">{tx.description}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-emerald-700 max-w-[150px] truncate">
                      {tx.debitAccount}
                    </td>
                    <td className="px-4 py-3 font-medium text-rose-700 max-w-[150px] truncate">
                      {tx.creditAccount}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold whitespace-nowrap">
                      {formatCurrency(tx.amount, tenant?.currency || 'PKR')}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-100 rounded text-[10px] font-medium capitalize">
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {filteredTransactions.length > 0 && (
              <tfoot className="bg-bg-alt/80 border-t border-border-subtle font-semibold">
                <tr>
                  <td colSpan={6} className="px-4 py-3 text-right text-xs">
                    Total Transactions ({filteredTransactions.length}):
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-sm text-brand-primary">
                    {formatCurrency(totalVolume, tenant?.currency || 'PKR')}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
