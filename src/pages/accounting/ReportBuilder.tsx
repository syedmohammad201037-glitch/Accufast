import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useSalesStore } from '../../store/useSalesStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useExpenseStore } from '../../store/useExpenseStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useContactStore } from '../../store/useContactStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  FileSpreadsheet, 
  BarChart3, 
  Filter, 
  Download, 
  Printer, 
  Search, 
  Layers, 
  Calendar, 
  Database, 
  CheckCircle2, 
  TrendingUp, 
  DollarSign, 
  Table, 
  BarChart2,
  PieChart as PieIcon,
  RefreshCw
} from 'lucide-react';
import { format, subDays, startOfYear, endOfDay, isWithinInterval } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { exportToExcelXLSX, exportToCSV, exportAccountingReportPDF } from '../../lib/export-utils';

import ScrollArrows from '../../components/ScrollArrows';
type DataSource = 'sales' | 'purchases' | 'ledger' | 'expenses' | 'inventory' | 'customers' | 'suppliers';

export default function ReportBuilder() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();

  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { entries, accounts, subscribeEntries, subscribeAccounts } = useAccountingStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { contacts, subscribeContacts } = useContactStore();

  // Query configuration states
  const [dataSource, setDataSource] = useState<DataSource>('sales');
  const [groupBy, setGroupBy] = useState<string>('party');
  const [dateRange, setDateRange] = useState<'all' | 'today' | 'last30' | 'ytd'>('last30');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'table' | 'chart'>('table');

  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = subscribeSales(tenant.id);
    const u2 = subscribePurchases(tenant.id);
    const u3 = subscribeEntries(tenant.id);
    const u4 = subscribeAccounts(tenant.id);
    const u5 = subscribeExpenses(tenant.id);
    const u6 = subscribeProducts(tenant.id);
    const u7 = subscribeContacts(tenant.id);
    return () => {
      u1?.(); u2?.(); u3?.(); u4?.(); u5?.(); u6?.(); u7?.();
    };
  }, [tenant?.id]);

  // Compute date filter boundary
  const dateInterval = useMemo(() => {
    const now = new Date();
    if (dateRange === 'today') {
      return { start: subDays(now, 1), end: endOfDay(now) };
    }
    if (dateRange === 'last30') {
      return { start: subDays(now, 30), end: endOfDay(now) };
    }
    if (dateRange === 'ytd') {
      return { start: startOfYear(now), end: endOfDay(now) };
    }
    return null;
  }, [dateRange]);

  // Build report dataset
  const reportData = useMemo(() => {
    const groups: Record<string, {
      dimension: string;
      subDimension?: string;
      count: number;
      totalAmount: number;
      secondaryAmount: number;
    }> = {};

    if (dataSource === 'sales') {
      sales.forEach(sale => {
        if (sale.isVoided) return;
        const d = toDate(sale.createdAt || sale.date);
        if (dateInterval && !isWithinInterval(d, dateInterval)) return;

        let dim = 'Walk-in Customer';
        if (groupBy === 'party') dim = sale.customerName || 'Walk-in Customer';
        else if (groupBy === 'method') dim = (sale.paymentMethod || 'cash').toUpperCase();
        else if (groupBy === 'date') dim = format(d, 'yyyy-MM-dd');

        if (!groups[dim]) {
          groups[dim] = { dimension: dim, count: 0, totalAmount: 0, secondaryAmount: 0 };
        }
        groups[dim].count += 1;
        groups[dim].totalAmount += sale.totalAmount || 0;
        groups[dim].secondaryAmount += (sale.taxAmount || (sale as any).tax || 0);
      });
    } else if (dataSource === 'purchases') {
      purchases.forEach((pur: any) => {
        if (pur.isVoided) return;
        const d = toDate(pur.date);
        if (dateInterval && !isWithinInterval(d, dateInterval)) return;

        let dim = pur.supplierName || 'General Supplier';
        if (groupBy === 'method') dim = (pur.paymentMethod || 'cash').toUpperCase();
        else if (groupBy === 'date') dim = format(d, 'yyyy-MM-dd');

        if (!groups[dim]) {
          groups[dim] = { dimension: dim, count: 0, totalAmount: 0, secondaryAmount: 0 };
        }
        groups[dim].count += 1;
        groups[dim].totalAmount += pur.totalAmount || 0;
      });
    } else if (dataSource === 'expenses') {
      expenses.forEach((exp: any) => {
        if (exp.isVoided || exp.isDeleted) return;
        const d = toDate(exp.date);
        if (dateInterval && !isWithinInterval(d, dateInterval)) return;

        const acc = accounts.find(a => a.id === (exp.expenseAccountId || exp.accountId))?.name || 'General Expense';
        let dim = acc;
        if (groupBy === 'date') dim = format(d, 'yyyy-MM-dd');

        if (!groups[dim]) {
          groups[dim] = { dimension: dim, count: 0, totalAmount: 0, secondaryAmount: 0 };
        }
        groups[dim].count += 1;
        groups[dim].totalAmount += exp.amount || 0;
      });
    } else if (dataSource === 'inventory') {
      products.forEach(prod => {
        let dim = prod.category || 'General Products';
        if (groupBy === 'party') dim = prod.name;

        if (!groups[dim]) {
          groups[dim] = { dimension: dim, count: 0, totalAmount: 0, secondaryAmount: 0 };
        }
        const qty = prod.stockLevel || (prod as any).stock || 0;
        const costVal = prod.cost || (prod as any).costPrice || 0;
        const sellVal = prod.price || (prod as any).sellingPrice || 0;
        const valuation = qty * costVal;
        groups[dim].count += qty;
        groups[dim].totalAmount += valuation;
        groups[dim].secondaryAmount += qty * sellVal;
      });
    } else if (dataSource === 'ledger') {
      entries.forEach(entry => {
        if (entry.isVoided) return;
        const d = toDate(entry.date);
        if (dateInterval && !isWithinInterval(d, dateInterval)) return;

        entry.lines?.forEach(line => {
          const acc = accounts.find(a => a.id === line.accountId)?.name || line.accountName || 'Account';
          let dim = acc;
          if (groupBy === 'date') dim = format(d, 'yyyy-MM-dd');

          if (!groups[dim]) {
            groups[dim] = { dimension: dim, count: 0, totalAmount: 0, secondaryAmount: 0 };
          }
          groups[dim].count += 1;
          groups[dim].totalAmount += (line.debit || 0);
          groups[dim].secondaryAmount += (line.credit || 0);
        });
      });
    }

    return Object.values(groups)
      .filter(item => !searchQuery || item.dimension.toLowerCase().includes(searchQuery.toLowerCase()))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }, [dataSource, groupBy, dateInterval, sales, purchases, expenses, products, entries, accounts, searchQuery]);

  const totalAggregatedAmount = useMemo(() => {
    return reportData.reduce((sum, item) => sum + item.totalAmount, 0);
  }, [reportData]);

  const handleExportXLSX = () => {
    if (reportData.length === 0) {
      addToast?.('No report rows to export.', 'info');
      return;
    }
    const data = reportData.map(r => ({
      'Dimension / Group': r.dimension,
      'Record / Item Count': r.count,
      'Primary Total': r.totalAmount,
      'Secondary Total': r.secondaryAmount
    }));
    exportToExcelXLSX(data, 'CustomReport', `CustomReport_${dataSource}_${Date.now()}`);
    addToast?.('Report exported to Excel (.xlsx)', 'success');
  };

  const handleExportPDF = () => {
    if (reportData.length === 0) {
      addToast?.('No data to export.', 'info');
      return;
    }
    const headers = ['Dimension', 'Count / Quantity', 'Total Valuation / Amount', 'Secondary Metric'];
    const rows = reportData.map(r => [
      r.dimension,
      r.count.toString(),
      formatCurrency(r.totalAmount, tenant?.currency || 'PKR'),
      formatCurrency(r.secondaryAmount, tenant?.currency || 'PKR')
    ]);
    exportAccountingReportPDF(
      `ADVANCED REPORT: ${dataSource.toUpperCase()}`,
      `Grouped by ${groupBy.toUpperCase()} — Generated: ${format(new Date(), 'PPpp')}`,
      headers,
      rows,
      tenant
    );
    addToast?.('Custom report PDF generated.', 'success');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <BarChart3 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Advanced Financial & Operational Report Builder
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Build custom multi-dimensional reports, group by customer, supplier, category, or payment method, and export to XLSX/PDF.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportXLSX}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-lg text-xs font-semibold text-emerald-700 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Excel (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-brand-primary text-white hover:bg-brand-primary/90 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-xs"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Query Customizer Bar */}
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">
            Data Source
          </label>
          <select
            value={dataSource}
            onChange={(e) => setDataSource(e.target.value as any)}
            className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
          >
            <option value="sales">Sales Invoices & POS</option>
            <option value="purchases">Purchase Bills</option>
            <option value="expenses">Expenses Ledger</option>
            <option value="inventory">Inventory & Valuation</option>
            <option value="ledger">General Ledger Transactions</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">
            Group By Dimension
          </label>
          <select
            value={groupBy}
            onChange={(e) => setGroupBy(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
          >
            <option value="party">Customer / Supplier / Entity</option>
            <option value="method">Payment Method</option>
            <option value="date">Daily Date</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">
            Date Window
          </label>
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as any)}
            className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
          >
            <option value="all">All Historical Records</option>
            <option value="today">Today Only</option>
            <option value="last30">Last 30 Days</option>
            <option value="ytd">Year-to-Date (YTD)</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-1">
            Search Dimension
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              placeholder="Filter results..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-bg-alt border border-border-subtle pl-9 pr-3 py-2 rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>
        </div>
      </div>

      {/* Aggregate KPI */}
      <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex items-center justify-between">
        <div>
          <span className="text-xs text-text-muted">Total Aggregated Value</span>
          <p className="text-xl font-bold text-brand-primary font-mono mt-0.5">
            {formatCurrency(totalAggregatedAmount, tenant?.currency || 'PKR')}
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs text-text-muted">Matched Groups</span>
          <p className="text-base font-semibold text-text-main mt-0.5">{reportData.length} entries</p>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Dimension Group</th>
                <th className="px-4 py-3 text-center">Transactions / Qty</th>
                <th className="px-4 py-3 font-mono text-right">Primary Valuation / Total</th>
                <th className="px-4 py-3 font-mono text-right">Secondary Total</th>
                <th className="px-4 py-3 text-right">% Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {reportData.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-text-muted">
                    <BarChart3 className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No records match the current query</p>
                  </td>
                </tr>
              ) : (
                reportData.map((row, idx) => {
                  const share = totalAggregatedAmount > 0 ? (row.totalAmount / totalAggregatedAmount) * 100 : 0;
                  return (
                    <tr key={idx} className="hover:bg-bg-alt/40 transition-colors">
                      <td className="px-4 py-3 font-semibold text-text-main">{row.dimension}</td>
                      <td className="px-4 py-3 text-center font-mono font-medium text-text-muted">{row.count}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-brand-primary">
                        {formatCurrency(row.totalAmount, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-text-muted">
                        {formatCurrency(row.secondaryAmount, tenant?.currency || 'PKR')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-text-muted">
                        {share.toFixed(1)}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {reportData.length > 0 && (
              <tfoot className="bg-bg-alt/80 border-t border-border-subtle font-semibold">
                <tr>
                  <td className="px-4 py-3 text-xs">Total Summary ({reportData.length} groups):</td>
                  <td className="px-4 py-3 text-center font-mono">
                    {reportData.reduce((acc, r) => acc + r.count, 0)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-sm text-brand-primary">
                    {formatCurrency(totalAggregatedAmount, tenant?.currency || 'PKR')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-text-muted">
                    {formatCurrency(reportData.reduce((acc, r) => acc + r.secondaryAmount, 0), tenant?.currency || 'PKR')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">100.0%</td>
                </tr>
              </tfoot>
            )}
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
