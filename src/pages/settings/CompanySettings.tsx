import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { doc, setDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import {
  Building2,
  Lock,
  Unlock,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  FileText,
  Calculator,
  Wallet,
  Landmark,
  ShieldAlert,
  Scale,
  Edit3,
  Sparkles,
  AlertTriangle
} from 'lucide-react';
import { AccountType } from '../../types';
import { postJournalEntry } from '../../lib/accounting-engine';
import DeleteStoreAndAccountModal from '../../components/DeleteStoreAndAccountModal';
import { cn } from '../../lib/utils';
import { BUSINESS_TYPES, getTenantBusinessType } from '../../lib/business-modules';

const CURRENCIES = [
  { code: 'PKR', symbol: 'Rs.', label: 'PKR - Pakistani Rupee (Rs.)' },
  { code: 'USD', symbol: '$', label: 'USD - US Dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'EUR - Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'GBP - British Pound (£)' },
  { code: 'AED', symbol: 'د.إ', label: 'AED - UAE Dirham (د.إ)' },
  { code: 'SAR', symbol: '﷼', label: 'SAR - Saudi Riyal (﷼)' },
  { code: 'INR', symbol: '₹', label: 'INR - Indian Rupee (₹)' },
  { code: 'CAD', symbol: 'C$', label: 'CAD - Canadian Dollar (C$)' },
  { code: 'AUD', symbol: 'A$', label: 'AUD - Australian Dollar (A$)' },
  { code: 'CNY', symbol: '¥', label: 'CNY - Chinese Yuan (¥)' },
  { code: 'JPY', symbol: '¥', label: 'JPY - Japanese Yen (¥)' },
  { code: 'SGD', symbol: 'S$', label: 'SGD - Singapore Dollar (S$)' },
  { code: 'TRY', symbol: '₺', label: 'TRY - Turkish Lira (₺)' },
  { code: 'MYR', symbol: 'RM', label: 'MYR - Malaysian Ringgit (RM)' },
  { code: 'BDT', symbol: '৳', label: 'BDT - Bangladeshi Taka (৳)' },
  { code: 'OMR', symbol: 'ر.ع.', label: 'OMR - Omani Rial (ر.ع.)' },
  { code: 'QAR', symbol: 'ر.ق', label: 'QAR - Qatari Riyal (ر.ق)' },
  { code: 'KWD', symbol: 'د.ك', label: 'KWD - Kuwaiti Dinar (د.ك)' },
  { code: 'BHD', symbol: '.د.ب', label: 'BHD - Bahraini Dinar (.د.ب)' },
];

export default function CompanySettings() {
  const { tenant, user, updateTenant } = useAuthStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { addToast } = useUIStore();

  const [isSaving, setIsSaving] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [deleteModalMode, setDeleteModalMode] = useState<'store' | 'account' | null>(null);

  const userRole = (user?.role || '').toLowerCase();
  const isOwnerOrAdmin = userRole === 'owner' || userRole === 'admin' || userRole === 'superadmin';

  // Business Info
  const [name, setName] = useState(tenant?.name || '');
  const [ownerName, setOwnerName] = useState(tenant?.ownerName || '');
  const [businessType, setBusinessType] = useState(tenant?.businessType || 'General Store');
  const [taxId, setTaxId] = useState(tenant?.taxId || '');
  const [phone, setPhone] = useState(tenant?.phone || '');
  const [email, setEmail] = useState(tenant?.email || '');
  const [address, setAddress] = useState(tenant?.address || '');
  const [city, setCity] = useState(tenant?.city || '');
  const [country, setCountry] = useState(tenant?.country || 'Pakistan');
  const [logoUrl, setLogoUrl] = useState(tenant?.invoiceLogo || '');

  // Preferences & Period
  const [financialYearStart, setFinancialYearStart] = useState(tenant?.financialYearStart || '2026-01-01');
  const [accountingStartDate, setAccountingStartDate] = useState(tenant?.accountingStartDate || '2026-01-01');
  const [currency, setCurrency] = useState(tenant?.currency || 'PKR');
  const [currencySymbol, setCurrencySymbol] = useState(tenant?.currencySymbol || 'Rs.');
  const [defaultTaxPercent, setDefaultTaxPercent] = useState<number>(tenant?.defaultTaxPercent || 18);
  const [invoicePrefix, setInvoicePrefix] = useState(tenant?.invoicePrefix || 'INV-');
  const [costingMethod, setCostingMethod] = useState<'FIFO' | 'WAC'>(tenant?.costingMethod || 'FIFO');

  // Adjustment Modal
  const [isAdjustmentModalOpen, setIsAdjustmentModalOpen] = useState(false);
  const [adjAccountId, setAdjAccountId] = useState('');
  const [adjAmount, setAdjAmount] = useState<number>(0);
  const [adjType, setAdjType] = useState<'debit' | 'credit'>('debit');
  const [adjReason, setAdjReason] = useState('');

  useEffect(() => {
    if (tenant?.id) {
      const unsubAcc = subscribeAccounts(tenant.id);
      const unsubEnt = subscribeEntries(tenant.id);
      return () => {
        unsubAcc();
        unsubEnt();
      };
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries]);

  useEffect(() => {
    if (tenant) {
      setName(tenant.name || '');
      setOwnerName(tenant.ownerName || '');
      setBusinessType(tenant.businessType || 'General Store');
      setTaxId(tenant.taxId || '');
      setPhone(tenant.phone || '');
      setEmail(tenant.email || '');
      setAddress(tenant.address || '');
      setCity(tenant.city || '');
      setCountry(tenant.country || 'Pakistan');
      setLogoUrl(tenant.invoiceLogo || '');
      setFinancialYearStart(tenant.financialYearStart || '2026-01-01');
      setAccountingStartDate(tenant.accountingStartDate || '2026-01-01');
      setCurrency(tenant.currency || 'PKR');
      setCurrencySymbol(tenant.currencySymbol || 'Rs.');
      setDefaultTaxPercent(tenant.defaultTaxPercent || 18);
      setInvoicePrefix(tenant.invoicePrefix || 'INV-');
      setCostingMethod(tenant.costingMethod || 'FIFO');
    }
  }, [tenant]);

  // Check if transactions exist (excluding opening balance entry OB-0001)
  const hasRecordedTransactions = useMemo(() => {
    return entries.some(e => e.reference !== 'OPENING_BALANCE' && e.status === 'posted');
  }, [entries]);

  const handleSaveCompanyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    // Strict validation
    if (!name.trim()) {
      addToast('Company/Business Name is required.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const updatedBusinessDetails = [
        address,
        city,
        country,
        phone ? `Phone: ${phone}` : '',
        email ? `Email: ${email}` : '',
        taxId ? `Tax ID/NTN: ${taxId}` : ''
      ].filter(Boolean).join(', ');

      const safeYearStart = (hasRecordedTransactions ? tenant.financialYearStart : financialYearStart) || tenant?.financialYearStart || financialYearStart || '2026-01-01';
      const safeAccountingStart = (hasRecordedTransactions ? tenant.accountingStartDate : accountingStartDate) || tenant?.accountingStartDate || accountingStartDate || '2026-01-01';

      await updateTenant({
        name: name.trim(),
        ownerName: ownerName?.trim() || '',
        businessType: businessType || tenant?.businessType || 'retail',
        taxId: taxId?.trim() || '',
        phone: phone?.trim() || '',
        email: email?.trim() || '',
        address: address?.trim() || '',
        city: city?.trim() || '',
        country: country?.trim() || '',
        businessDetails: updatedBusinessDetails || tenant?.businessDetails || '',
        invoiceLogo: logoUrl || '',
        financialYearStart: safeYearStart,
        accountingStartDate: safeAccountingStart,
        currency: currency || tenant?.currency || 'PKR',
        currencySymbol: currencySymbol || tenant?.currencySymbol || 'Rs',
        defaultTaxPercent: Number(defaultTaxPercent) || 0,
        invoicePrefix: invoicePrefix?.trim() || 'INV-',
        costingMethod: costingMethod || 'FIFO'
      });

      setSuccess('Company profile and settings updated successfully!');
      addToast('Company settings saved successfully', 'success');
      setTimeout(() => setSuccess(null), 3500);
    } catch (err: any) {
      addToast(`Error saving settings: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePostAdjustmentEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !adjAccountId || adjAmount <= 0 || !adjReason.trim()) {
      addToast('Please fill in all required adjustment fields.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const selectedAcc = accounts.find(a => a.id === adjAccountId);
      const accName = selectedAcc ? selectedAcc.name : 'Target Account';

      // Offset account is Opening Balance Equity (3010) or Retained Earnings
      const equityAcc = accounts.find(a => a.code === '3010') || accounts.find(a => a.type === AccountType.EQUITY);
      const equityAccId = equityAcc?.id || '3010';
      const equityAccName = equityAcc?.name || 'Opening Balance Equity';

      const isDebit = adjType === 'debit';
      const isAssetOrExpense = ['asset', 'expense'].includes((selectedAcc?.type || '').toLowerCase());
      const debitTarget = isDebit ? (isAssetOrExpense ? adjAmount : 0) : (isAssetOrExpense ? 0 : adjAmount);
      const creditTarget = isDebit ? (isAssetOrExpense ? 0 : adjAmount) : (isAssetOrExpense ? adjAmount : 0);

      const journalLines = [
        {
          accountId: adjAccountId,
          debit: debitTarget,
          credit: creditTarget,
          description: `Adjustment Entry: ${adjReason}`
        },
        {
          accountId: equityAccId,
          debit: creditTarget,
          credit: debitTarget,
          description: `Audit Offset: ${adjReason}`
        }
      ];

      await postJournalEntry(
        tenant.id,
        {
          date: new Date(),
          reference: `ADJ-${Date.now().toString().slice(-6)}`,
          description: `Balance Adjustment: ${adjReason}`,
          lines: journalLines
        },
        user ? { id: user.uid, email: user.email, role: user.role } : undefined
      );

      addToast('Adjustment entry posted successfully through accounting engine!', 'success');
      setIsAdjustmentModalOpen(false);
      setAdjAccountId('');
      setAdjAmount(0);
      setAdjReason('');
    } catch (err: any) {
      addToast(`Failed to post adjustment: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-text-main font-display flex items-center gap-2">
            <Building2 className="w-5 h-5 text-brand-primary" />
            Company & Financial Settings
          </h2>
          <p className="text-xs text-text-muted">Manage business identity, financial start dates, and ledger rules.</p>
        </div>
      </div>

      {success && (
        <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center gap-3 text-emerald-800 text-xs font-bold animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Editing Rules & Period Lock Banner */}
      <div className={`p-5 rounded-2xl border ${hasRecordedTransactions ? 'bg-amber-500/10 border-amber-500/20 text-amber-900' : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-900'} space-y-3`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {hasRecordedTransactions ? (
              <Lock className="w-5 h-5 text-amber-600 shrink-0" />
            ) : (
              <Unlock className="w-5 h-5 text-emerald-600 shrink-0" />
            )}
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wider text-text-main">
                {hasRecordedTransactions ? 'Opening Balances & Start Date Locked' : 'First-Time Setup Mode Active'}
              </h3>
              <p className="text-[11px] text-text-muted font-medium">
                {hasRecordedTransactions
                  ? 'Active accounting transactions exist in this period. Opening balances cannot be directly changed to preserve audit trail compliance.'
                  : 'No transactions recorded yet. You can freely edit opening balances and accounting start date.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {hasRecordedTransactions && (
              <button
                type="button"
                onClick={() => setIsAdjustmentModalOpen(true)}
                className="px-4 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-sm hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" /> Post Adjustment Entry
              </button>
            )}
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event('open-setup-wizard'))}
              className="px-4 py-2 bg-brand-primary/10 border border-brand-primary/30 text-brand-primary hover:bg-brand-primary hover:text-bg-main text-xs font-medium rounded-xl shadow-sm transition-all cursor-pointer flex items-center gap-1.5 uppercase tracking-wider"
            >
              <Sparkles className="w-3.5 h-3.5" /> Setup Wizard & CRUD Options
            </button>
          </div>
        </div>
      </div>

      {/* Main Settings Form */}
      <form onSubmit={handleSaveCompanyProfile} className="space-y-6">

        {/* 1. Business Info */}
        <div className="bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
            <Building2 className="w-4 h-4 text-brand-primary" />
            Business Identity & Contact Info
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Business Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Owner / Contact Person</label>
              <input
                type="text"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Phone Number</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-text-main uppercase">Business Sector / Archetype</label>
                <span className="text-[10px] text-brand-primary font-semibold bg-brand-primary/10 px-2 py-0.5 rounded-full border border-brand-primary/20">
                  8 Core Archetypes
                </span>
              </div>
              <select
                value={businessType}
                onChange={(e) => setBusinessType(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer"
              >
                {BUSINESS_TYPES.map(bt => (
                  <option key={bt.id} value={bt.id}>
                    {bt.name} — {bt.category}
                  </option>
                ))}
              </select>
              <p className="text-[10px] text-text-muted font-normal">
                To toggle individual sub-modules for your business, visit the <strong>ERP Modules</strong> tab.
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Tax Registration / NTN / STRN</label>
              <input
                type="text"
                placeholder="e.g. 1234567-8"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-text-main uppercase">Street Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
          </div>
        </div>

        {/* 2. Financial Period & Preferences */}
        <div className="bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
            <Calculator className="w-4 h-4 text-brand-primary" />
            Financial Period & Business Preferences
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Financial Year Start</label>
              <input
                type="date"
                value={financialYearStart}
                disabled={hasRecordedTransactions}
                onChange={(e) => setFinancialYearStart(e.target.value)}
                className={`w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none ${hasRecordedTransactions ? 'opacity-60 cursor-not-allowed' : ''}`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Accounting Migration Start Date</label>
              <input
                type="date"
                value={accountingStartDate}
                disabled={hasRecordedTransactions}
                onChange={(e) => setAccountingStartDate(e.target.value)}
                className={`w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none ${hasRecordedTransactions ? 'opacity-60 cursor-not-allowed' : ''}`}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-text-main">Bookkeeping currency</label>
              <select
                value={currency}
                onChange={(e) => {
                  const selected = CURRENCIES.find(c => c.code === e.target.value);
                  setCurrency(e.target.value);
                  if (selected) {
                    setCurrencySymbol(selected.symbol);
                  }
                }}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-semibold text-text-main focus:outline-none"
              >
                {CURRENCIES.map(curr => (
                  <option key={curr.code} value={curr.code}>{curr.label}</option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-text-main">Currency symbol</label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                placeholder="e.g. Rs., $, €"
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-semibold text-text-main focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Default Sales Tax / VAT %</label>
              <input
                type="number"
                value={defaultTaxPercent}
                onChange={(e) => setDefaultTaxPercent(Number(e.target.value))}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-bold text-text-main uppercase">Invoice Number Prefix</label>
              <input
                type="text"
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value)}
                className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Danger Zone: Permanent Store & Account Deletion */}
        <div className="bg-red-600/10 p-6 rounded-3xl border border-red-600/25 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-red-600 text-white">
                  Danger Zone
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                  Owner / Admin Permission Required
                </span>
              </div>
              <h3 className="text-sm font-bold uppercase tracking-tight text-text-main mt-1.5 flex items-center gap-2 font-display">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                Delete Store / Organization From Database
              </h3>
              <p className="text-xs text-text-muted font-medium mt-1 leading-relaxed">
                Store aur is ke tamam accounts, products, invoices, customer/supplier records database se permanently delete ho jaenge. Store sirf <span className="font-bold text-red-600">Owner</span> ya <span className="font-bold text-red-600">Admin</span> hi delete kr skta he.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={() => setDeleteModalMode('store')}
              disabled={!isOwnerOrAdmin}
              className={cn(
                "py-3 px-5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-sm",
                isOwnerOrAdmin
                  ? "bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                  : "bg-red-600/20 text-red-400 cursor-not-allowed opacity-60"
              )}
              title={!isOwnerOrAdmin ? "Only Store Owner or Admin can delete this store" : "Permanently delete store"}
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Store Completely</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteModalMode('account')}
              className="py-3 px-5 rounded-xl border border-red-600/30 bg-bg-card hover:bg-bg-alt text-red-600 text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete My Account</span>
            </button>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 bg-brand-primary text-white font-bold text-xs uppercase tracking-wider rounded-xl shadow-lg hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-2"
          >
            <Save className="w-4 h-4" />
            {isSaving ? 'Saving Changes...' : 'Save Company Settings'}
          </button>
        </div>

      </form>

      {/* Delete Confirmation Modal */}
      {deleteModalMode && (
        <DeleteStoreAndAccountModal
          isOpen={true}
          mode={deleteModalMode}
          onClose={() => setDeleteModalMode(null)}
        />
      )}

      {/* Adjustment Entry Modal */}
      {isAdjustmentModalOpen && (
        <div className="fixed inset-0 z-[120] bg-black/70 flex items-center justify-center p-4">
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 max-w-lg w-full shadow-xl space-y-5">
            <div className="flex items-center justify-between border-b border-border-subtle pb-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-text-main flex items-center gap-2">
                <Scale className="w-4 h-4 text-brand-primary" />
                Post Accounting Adjustment Entry
              </h3>
              <button
                onClick={() => setIsAdjustmentModalOpen(false)}
                className="text-text-muted hover:text-text-main cursor-pointer text-xs font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handlePostAdjustmentEntry} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-text-main uppercase">Select Target Account</label>
                <select
                  value={adjAccountId}
                  onChange={(e) => setAdjAccountId(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main"
                >
                  <option value="">Select Account...</option>
                  {accounts.map(a => (
                    <option key={a.id} value={a.id}>
                      [{a.code}] {a.name} ({a.type}) - Current: {tenant?.currencySymbol || 'Rs.'}{a.balance}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-text-main uppercase">Adjustment Direction</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main"
                  >
                    <option value="debit">Increase Asset / Expense (Debit)</option>
                    <option value="credit">Increase Liability / Income (Credit)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold text-text-main uppercase">Adjustment Amount</label>
                  <input
                    type="number"
                    value={adjAmount}
                    onChange={(e) => setAdjAmount(Number(e.target.value))}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-bold text-text-main uppercase">Audit Trail Reason / Justification</label>
                <textarea
                  rows={3}
                  placeholder="e.g. Correction of opening stock valuation following physical audit count"
                  value={adjReason}
                  onChange={(e) => setAdjReason(e.target.value)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAdjustmentModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-border-subtle text-text-muted font-bold text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-brand-primary text-white font-bold text-xs uppercase tracking-wider rounded-xl hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {isSaving ? 'Posting...' : 'Post Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
