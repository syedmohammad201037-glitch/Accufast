import { useState, useEffect } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { 
  Lock, 
  Unlock, 
  Calendar, 
  CheckCircle2, 
  ShieldCheck, 
  SlidersHorizontal,
  Building2,
  FileSpreadsheet,
  Globe,
  Clock,
  BookOpen,
  Scale
} from 'lucide-react';
import { format } from 'date-fns';
import OpeningBalanceAdjustmentModal from '../../components/OpeningBalanceAdjustmentModal';

export default function FinancialPeriodSettings() {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();
  const [isSaving, setIsSaving] = useState(false);
  const [isAdjustingOpening, setIsAdjustingOpening] = useState(false);

  // Form states initialized with tenant settings
  const [lockedUntil, setLockedUntil] = useState(
    tenant?.lockedUntil ? format(tenant.lockedUntil.toDate(), 'yyyy-MM-dd') : ''
  );
  const [fiscalYearStartMonth, setFiscalYearStartMonth] = useState<number>(
    tenant?.fiscalYearStartMonth || 1
  );
  const [accountingMethod, setAccountingMethod] = useState<'accrual' | 'cash'>(
    tenant?.accountingMethod || 'accrual'
  );
  const [fiscalYearFormat, setFiscalYearFormat] = useState<string>(
    tenant?.fiscalYearFormat || 'FY_YYYY'
  );
  const [taxPeriodFrequency, setTaxPeriodFrequency] = useState<'monthly' | 'quarterly' | 'semi-annual' | 'annual'>(
    tenant?.taxPeriodFrequency || 'monthly'
  );

  useEffect(() => {
    if (tenant) {
      if (tenant.lockedUntil) {
        setLockedUntil(format(tenant.lockedUntil.toDate(), 'yyyy-MM-dd'));
      }
      if (tenant.fiscalYearStartMonth) setFiscalYearStartMonth(tenant.fiscalYearStartMonth);
      if (tenant.accountingMethod) setAccountingMethod(tenant.accountingMethod);
      if (tenant.fiscalYearFormat) setFiscalYearFormat(tenant.fiscalYearFormat);
      if (tenant.taxPeriodFrequency) setTaxPeriodFrequency(tenant.taxPeriodFrequency);
    }
  }, [tenant]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    setIsSaving(true);
    try {
      const lockDate = lockedUntil ? new Date(lockedUntil) : null;
      await updateDoc(doc(db, `tenants/${tenant.id}`), {
        lockedUntil: lockDate,
        fiscalYearStartMonth,
        accountingMethod,
        fiscalYearFormat,
        taxPeriodFrequency,
        updatedAt: serverTimestamp()
      });
      addToast("Financial period & accounting rules updated successfully!", "success");
    } catch (error) {
      console.error(error);
      addToast("Failed to update financial period settings.", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const MONTHS = [
    { value: 1, label: 'January 1 (Standard Calendar Year - CY)' },
    { value: 4, label: 'April 1 (UK / India / Canada Fiscal Year)' },
    { value: 7, label: 'July 1 (Pakistan / Australia / Egypt / Bangladesh Fiscal Year)' },
    { value: 10, label: 'October 1 (US Federal / Costa Rica Fiscal Year)' },
    { value: 2, label: 'February 1' },
    { value: 3, label: 'March 1' },
    { value: 5, label: 'May 1' },
    { value: 6, label: 'June 1' },
    { value: 8, label: 'August 1' },
    { value: 9, label: 'September 1' },
    { value: 11, label: 'November 1' },
    { value: 12, label: 'December 1' },
  ];

  return (
    <section className="bg-bg-card rounded-[32px] border border-border-subtle shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-6 md:p-8 border-b border-border-subtle flex items-center justify-between bg-bg-main/30">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-brand-primary rounded-2xl flex items-center justify-center shadow-lg shadow-brand-primary/10">
            <Lock className="w-6 h-6 text-bg-main" />
          </div>
          <div>
            <h2 className="text-xl font-bold uppercase tracking-tight text-text-main font-display">
              Financial Period & Fiscal Control
            </h2>
            <p className="text-xs text-text-muted mt-0.5">
              Configure fiscal year boundaries, accounting basis, audit lock dates, and tax periods.
            </p>
          </div>
        </div>

        {lockedUntil ? (
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase bg-amber-500/10 text-amber-600 border border-amber-500/20 font-mono">
            <Lock className="w-3.5 h-3.5" /> Frozen Until {lockedUntil}
          </span>
        ) : (
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 font-mono">
            <Unlock className="w-3.5 h-3.5" /> Ledger Active
          </span>
        )}
      </div>

      <div className="p-6 md:p-8">
        <form onSubmit={handleSave} className="space-y-8 max-w-4xl">
          {/* Section 1: Fiscal Year & Accounting Standard */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
              <Calendar className="w-4 h-4 text-brand-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
                1. Fiscal Year Boundaries & Accounting Method
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-text-main block">
                  Fiscal Year Start Month
                </label>
                <select
                  value={fiscalYearStartMonth}
                  onChange={(e) => setFiscalYearStartMonth(Number(e.target.value))}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  {MONTHS.map(m => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-text-muted">
                  Determines the start month for annual reports, profit/loss statements, and balance sheets.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-text-main block">
                  Accounting Method Standard
                </label>
                <select
                  value={accountingMethod}
                  onChange={(e) => setAccountingMethod(e.target.value as any)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="accrual">Accrual Basis (GAAP / IFRS - Recommended)</option>
                  <option value="cash">Cash Basis (Recognize only on cash settlement)</option>
                </select>
                <p className="text-[10px] text-text-muted">
                  Accrual matches revenues and expenses when invoices/bills occur regardless of cash transfer.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-text-main block">
                  Fiscal Naming Format
                </label>
                <select
                  value={fiscalYearFormat}
                  onChange={(e) => setFiscalYearFormat(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="FY_YYYY">FY 2026 (Single Year Label)</option>
                  <option value="FY_YYYY_YY">FY 2025-26 (Split Fiscal Span)</option>
                  <option value="CY_YYYY">CY 2026 (Calendar Year)</option>
                </select>
                <p className="text-[10px] text-text-muted">
                  Sets default display title on official financial statements.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-text-main block">
                  Tax Return Period Frequency
                </label>
                <select
                  value={taxPeriodFrequency}
                  onChange={(e) => setTaxPeriodFrequency(e.target.value as any)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="monthly">Monthly VAT / Sales Tax Return (12 Periods)</option>
                  <option value="quarterly">Quarterly Tax Filings (4 Periods: Q1, Q2, Q3, Q4)</option>
                  <option value="semi-annual">Semi-Annual Tax Filings (2 Periods)</option>
                  <option value="annual">Annual Single Tax Period</option>
                </select>
                <p className="text-[10px] text-text-muted">
                  Configures tax analysis breakdowns and sales tax liability reports.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Audit Lock & Period Closing */}
          <div className="space-y-4 pt-4 border-t border-border-subtle">
            <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
              <ShieldCheck className="w-4 h-4 text-brand-primary" />
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
                2. Audit Freeze & Historical Period Locking
              </h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="p-5 bg-bg-alt rounded-2xl border border-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-main">
                    Close Books Until Date
                  </span>
                </div>
                <input 
                  type="date"
                  className="w-full bg-bg-card border border-border-subtle rounded-xl p-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-sm"
                  value={lockedUntil}
                  onChange={e => setLockedUntil(e.target.value)}
                />
                <p className="text-[11px] text-text-muted leading-relaxed">
                  All transactions (invoices, sales, expenses, journal entries) on or before this date will be globally locked from modification or deletion.
                </p>
              </div>

              <div className="p-5 bg-bg-alt rounded-2xl border border-border-subtle space-y-3">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold uppercase tracking-wider text-text-main">
                    Period Closing Integrity
                  </span>
                </div>
                <p className="text-xs text-text-muted leading-relaxed font-medium">
                  Prevents back-dated entries from compromising certified balance sheets, tax returns, or historical profit distributions.
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setIsAdjustingOpening(true)}
                    className="px-4 py-2 bg-bg-card hover:bg-border-subtle border border-border-subtle text-text-main rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-sm transition-all"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-brand-primary" />
                    Adjust Opening Balances
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-6 border-t border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-[11px] text-text-muted font-medium">
              Changes apply immediately to all financial reports and ledger posting engines.
            </p>

            <button 
              type="submit"
              disabled={isSaving}
              className="px-8 py-3.5 bg-brand-primary text-bg-main rounded-xl font-bold text-xs uppercase tracking-wider flex items-center gap-2 hover:opacity-90 disabled:opacity-50 transition-all shadow-md cursor-pointer"
            >
              {isSaving ? 'Saving Configurations...' : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Save Period Rules
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <OpeningBalanceAdjustmentModal
        isOpen={isAdjustingOpening}
        onClose={() => setIsAdjustingOpening(false)}
      />
    </section>
  );
}
