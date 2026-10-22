import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { 
  Scale, 
  Plus, 
  Calendar, 
  Search, 
  Filter, 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  CheckCircle2, 
  AlertTriangle, 
  FileSpreadsheet, 
  Printer, 
  Edit, 
  Trash2,
  PieChart,
  BarChart2
} from 'lucide-react';
import { collection, query, onSnapshot, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { Budget } from '../../types';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { exportToExcelXLSX, exportAccountingReportPDF } from '../../lib/export-utils';
import { ChartCard, GroupedBarChart, GaugeChart, FloatingRangeChart, DoughnutChart, C } from '../../components/charts';

import ScrollArrows from '../../components/ScrollArrows';
export default function Budgets() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>(new Date().getFullYear().toString());
  const [showModal, setShowModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  // Form states
  const [targetAccountId, setTargetAccountId] = useState('');
  const [targetDepartment, setTargetDepartment] = useState('Operations');
  const [budgetAmount, setBudgetAmount] = useState(100000);
  const [budgetPeriod, setBudgetPeriod] = useState(new Date().getFullYear().toString());
  const [budgetNotes, setBudgetNotes] = useState('');

  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = subscribeAccounts(tenant.id);
    const u2 = subscribeEntries(tenant.id);

    const bQ = query(collection(db, 'tenants', tenant.id, 'budgets'));
    const unsubBudgets = onSnapshot(bQ, (snap) => {
      const list: Budget[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as Budget);
      });
      setBudgets(list);
    });

    return () => {
      u1?.();
      u2?.();
      unsubBudgets();
    };
  }, [tenant?.id]);

  // Compute Actual Spending from General Ledger for each Budget
  const budgetComparisons = useMemo(() => {
    return budgets
      .filter(b => b.period.startsWith(selectedYear))
      .map(b => {
        const account = accounts.find(a => a.id === b.accountId);
        const accName = account?.name || b.accountName || 'Unknown Account';
        const isExpense = account?.type === 'expense';
        const isIncome = account?.type === 'income';

        // Sum actual debits/credits in ledger for this account in the target year
        let actualSpent = 0;
        entries.forEach(entry => {
          if (entry.isVoided) return;
          const entryYear = toDate(entry.date).getFullYear().toString();
          if (entryYear === selectedYear) {
            entry.lines?.forEach(line => {
              if (line.accountId === b.accountId) {
                if (isExpense) {
                  actualSpent += (line.debit || 0) - (line.credit || 0);
                } else if (isIncome) {
                  actualSpent += (line.credit || 0) - (line.debit || 0);
                } else {
                  actualSpent += (line.debit || 0) - (line.credit || 0);
                }
              }
            });
          }
        });

        const variance = isIncome ? actualSpent - b.budgetAmount : b.budgetAmount - actualSpent;
        const percentConsumed = b.budgetAmount > 0 ? (actualSpent / b.budgetAmount) * 100 : 0;
        const isFavorable = isIncome ? actualSpent >= b.budgetAmount : actualSpent <= b.budgetAmount;

        return {
          id: b.id,
          accountId: b.accountId,
          accountName: accName,
          accountType: account?.type || 'expense',
          department: b.departmentName || 'General',
          period: b.period,
          budgetAmount: b.budgetAmount,
          actualAmount: actualSpent,
          variance,
          percentConsumed,
          isFavorable,
          notes: b.notes
        };
      });
  }, [budgets, selectedYear, accounts, entries]);

  // Overall aggregates
  const totalBudgeted = useMemo(() => {
    return budgetComparisons.reduce((acc, b) => acc + b.budgetAmount, 0);
  }, [budgetComparisons]);

  const totalActual = useMemo(() => {
    return budgetComparisons.reduce((acc, b) => acc + b.actualAmount, 0);
  }, [budgetComparisons]);

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!targetAccountId) {
      addToast?.('Please select a General Ledger Account.', 'error');
      return;
    }

    const selectedAcc = accounts.find(a => a.id === targetAccountId);

    try {
      const payload: Partial<Budget> = {
        accountId: targetAccountId,
        accountName: selectedAcc?.name || '',
        departmentName: targetDepartment,
        budgetAmount: Number(budgetAmount) || 0,
        period: budgetPeriod,
        notes: budgetNotes,
        updatedAt: serverTimestamp()
      };

      if (editingBudget) {
        await updateDoc(doc(db, 'tenants', tenant.id, 'budgets', editingBudget.id), payload);
        addToast?.('Budget target updated.', 'success');
      } else {
        await addDoc(collection(db, 'tenants', tenant.id, 'budgets'), {
          ...payload,
          createdAt: serverTimestamp()
        });
        addToast?.('New budget target established.', 'success');
      }

      setShowModal(false);
      resetForm();
    } catch (err: any) {
      addToast?.(`Error saving budget: ${err.message}`, 'error');
    }
  };

  const resetForm = () => {
    setEditingBudget(null);
    setTargetAccountId('');
    setTargetDepartment('Operations');
    setBudgetAmount(100000);
    setBudgetPeriod(selectedYear);
    setBudgetNotes('');
  };

  const handleEdit = (b: Budget) => {
    setEditingBudget(b);
    setTargetAccountId(b.accountId);
    setTargetDepartment(b.departmentName || 'Operations');
    setBudgetAmount(b.budgetAmount);
    setBudgetPeriod(b.period);
    setBudgetNotes(b.notes || '');
    setShowModal(true);
  };

  const handleDelete = async (id: string) => {
    if (!tenant?.id) return;
    if (await confirmAction('Are you sure you want to delete this budget target?', 'Delete Budget', true)) {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'budgets', id));
      addToast?.('Budget target removed.', 'info');
    }
  };

  const handleExportXLSX = () => {
    if (budgetComparisons.length === 0) {
      addToast?.('No budget data to export.', 'info');
      return;
    }
    const data = budgetComparisons.map(b => ({
      'Account': b.accountName,
      'Department': b.department,
      'Period': b.period,
      'Budget Target': b.budgetAmount,
      'Actual Ledger Amount': b.actualAmount,
      'Variance': b.variance,
      '% Consumed': `${b.percentConsumed.toFixed(1)}%`,
      'Variance Status': b.isFavorable ? 'Favorable' : 'Unfavorable'
    }));
    exportToExcelXLSX(data, 'BudgetVariance', `Budget_vs_Actual_${selectedYear}`);
    addToast?.('Budget variance report exported to Excel.', 'success');
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-brand-primary/10 text-brand-primary rounded-xl flex items-center justify-center shrink-0">
            <Scale className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
              Budgets
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Establish department budget targets and track variance against actuals.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Year selector */}
          <div className="flex items-center gap-1.5 bg-bg-alt border border-border-subtle px-3 py-1.5 rounded-xl text-xs font-semibold">
            <Calendar className="w-3.5 h-3.5 text-brand-primary" />
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-transparent border-none text-xs font-semibold focus:outline-none cursor-pointer"
            >
              <option value="2026">FY 2026</option>
              <option value="2025">FY 2025</option>
              <option value="2024">FY 2024</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => { resetForm(); setShowModal(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Target</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Allocated Budget</span>
              <div className="p-1.5 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                <Scale className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(totalBudgeted, tenant?.currency || 'USD')}
            >
              {formatCurrency(totalBudgeted, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">{budgetComparisons.length} active targets</p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Actual Spent</span>
              <div className="p-1.5 bg-blue-500/10 text-blue-600 rounded-lg shrink-0">
                <DollarSign className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-blue-600 tabular-nums truncate block"
              title={formatCurrency(totalActual, tenant?.currency || 'USD')}
            >
              {formatCurrency(totalActual, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">
            {totalBudgeted > 0 ? `${((totalActual / totalBudgeted) * 100).toFixed(1)}% consumed` : '0% consumed'}
          </p>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Net Variance</span>
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg shrink-0">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className={cn(
                "text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight tabular-nums truncate block",
                totalBudgeted - totalActual >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
              title={formatCurrency(totalBudgeted - totalActual, tenant?.currency || 'USD')}
            >
              {formatCurrency(totalBudgeted - totalActual, tenant?.currency || 'USD')}
            </p>
          </div>
          <p className="text-[10px] text-text-muted block truncate mt-2">Budget headroom remaining</p>
        </div>
      </div>

      {/* Budget charts */}
      {budgetComparisons.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard className="lg:col-span-2" title="Budget vs Actual" subtitle="By account" badge="Grouped">
            <GroupedBarChart data={budgetComparisons.slice(0, 8).map(b => ({ name: b.accountName, Budget: b.budgetAmount, Actual: b.actualAmount }))} series={[{ key: 'Budget', color: C.indigo }, { key: 'Actual', color: C.amber }]} />
          </ChartCard>
          <ChartCard title="Budget Used" subtitle="Total consumed" badge="Gauge" h={200}>
            <GaugeChart value={totalBudgeted > 0 ? Math.min(150, (totalActual / totalBudgeted) * 100) : 0} max={150} thresholds={[0.55, 0.67]} label="% of budget consumed" height={190} />
          </ChartCard>
          <ChartCard title="Variance Range" subtitle="Spend vs budget limit per line" badge="Range" h={220}>
            <FloatingRangeChart data={budgetComparisons.slice(0, 8).map(b => ({ name: b.accountName, min: Math.min(b.budgetAmount, b.actualAmount), max: Math.max(b.budgetAmount, b.actualAmount) }))} />
          </ChartCard>
          <ChartCard title="Budget by Department" subtitle="Allocation split" badge="Doughnut" h={220}>
            <DoughnutChart data={Object.entries(budgetComparisons.reduce((m: Record<string, number>, b) => { m[b.department] = (m[b.department] || 0) + b.budgetAmount; return m; }, {})).map(([name, value]) => ({ name, value }))} fmt={(v) => formatCurrency(v, tenant?.currency || 'PKR')} />
          </ChartCard>
        </div>
      )}

      {/* Comparison Table */}
      <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border-subtle flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-4 h-4 text-brand-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
              Budget vs. Actual Variance Ledger ({selectedYear})
            </h3>
          </div>

          <button
            type="button"
            onClick={handleExportXLSX}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-lg text-xs font-medium text-text-muted hover:text-text-main transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel</span>
          </button>
        </div>

        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">GL Account</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3 font-mono text-right">Budget Target</th>
                <th className="px-4 py-3 font-mono text-right">Actual Ledger</th>
                <th className="px-4 py-3 font-mono text-right">Variance</th>
                <th className="px-4 py-3">Consumption</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {budgetComparisons.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-text-muted">
                    <Scale className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No budget targets defined for {selectedYear}</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Click "New Budget Target" above to start financial planning.</p>
                  </td>
                </tr>
              ) : (
                budgetComparisons.map(b => (
                  <tr key={b.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-text-main">{b.accountName}</div>
                      <div className="text-[10px] text-text-muted uppercase tracking-wider">{b.accountType}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-text-muted">{b.department}</td>
                    <td className="px-4 py-3 text-right font-mono font-medium">
                      {formatCurrency(b.budgetAmount, tenant?.currency || 'PKR')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-blue-600">
                      {formatCurrency(b.actualAmount, tenant?.currency || 'PKR')}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      <span className={b.isFavorable ? "text-emerald-600" : "text-rose-600"}>
                        {b.variance >= 0 ? '+' : ''}{formatCurrency(b.variance, tenant?.currency || 'PKR')}
                      </span>
                    </td>
                    <td className="px-4 py-3 min-w-[140px]">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[10px] font-mono">
                          <span>{b.percentConsumed.toFixed(0)}%</span>
                          <span>{b.percentConsumed > 100 ? 'Over' : 'Under'}</span>
                        </div>
                        <div className="w-full h-1.5 bg-bg-alt rounded-full overflow-hidden">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              b.percentConsumed > 100 ? "bg-rose-500" :
                              b.percentConsumed > 80 ? "bg-amber-500" : "bg-emerald-500"
                            )}
                            style={{ width: `${Math.min(b.percentConsumed, 100)}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={cn(
                        "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider",
                        b.isFavorable 
                          ? "bg-emerald-500/10 text-emerald-700 border border-emerald-500/20" 
                          : "bg-rose-500/10 text-rose-700 border border-rose-500/20"
                      )}>
                        {b.isFavorable ? 'Favorable' : 'Unfavorable'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            const raw = budgets.find(item => item.id === b.id);
                            if (raw) handleEdit(raw);
                          }}
                          className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-brand-primary rounded-lg transition-colors cursor-pointer"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(b.id)}
                          className="p-1.5 hover:bg-bg-alt text-text-muted hover:text-rose-600 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-md rounded-2xl p-6 shadow-xl space-y-4">
            <h2 className="text-base font-semibold text-text-main font-display">
              {editingBudget ? 'Edit Budget Target' : 'Create Budget Target'}
            </h2>

            <form onSubmit={handleSaveBudget} className="space-y-3 text-xs">
              <div>
                <label className="block text-text-muted font-medium mb-1">GL Account (Expense or Income) *</label>
                <select
                  required
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                >
                  <option value="">Select Account...</option>
                  {accounts.filter(a => a.type === 'expense' || a.type === 'income').map(a => (
                    <option key={a.id} value={a.id}>
                      {a.code ? `[${a.code}] ` : ''}{a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Department</label>
                  <select
                    value={targetDepartment}
                    onChange={(e) => setTargetDepartment(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="Operations">Operations</option>
                    <option value="Sales & Marketing">Sales & Marketing</option>
                    <option value="Logistics & Warehousing">Logistics & Warehousing</option>
                    <option value="Administration">Administration</option>
                  </select>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Fiscal Year</label>
                  <input
                    type="text"
                    value={budgetPeriod}
                    onChange={(e) => setBudgetPeriod(e.target.value)}
                    placeholder="2026"
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Budget Allocation Amount *</label>
                <input
                  type="number"
                  required
                  min={1}
                  value={budgetAmount}
                  onChange={(e) => setBudgetAmount(Number(e.target.value))}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main font-mono text-sm focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Notes & Justification</label>
                <textarea
                  rows={2}
                  value={budgetNotes}
                  onChange={(e) => setBudgetNotes(e.target.value)}
                  placeholder="Budget authorization remarks..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                >
                  Save Budget Target
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
