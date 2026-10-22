import React, { useState, useEffect } from 'react';
import BgImage from '../components/BgImage';
import { useAuthStore } from '../store/useAuthStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useUserStore } from '../store/useUserStore';
import { useUIStore } from '../store/useUIStore';
import { 
  Settings as SettingsIcon, 
  Globe, 
  Key, 
  RefreshCw, 
  ShieldCheck, 
  CheckCircle2,
  Building2,
  CreditCard,
  Users,
  Eye,
  EyeOff,
  UserCheck,
  Download,
  Plus,
  Boxes,
  Palette,
  Settings2
} from 'lucide-react';
import { cn, formatCurrency, generateSecureCode } from '../lib/utils';
import { AccountType } from '../types';
import { deduplicateAccounts, isCashAccount, isBankAccount, isInventoryAccount } from '../lib/account-utils';
import FinancialPeriodSettings from './settings/FinancialPeriodSettings';
import SecuritySettings from './settings/SecuritySettings';
import CompanySettings from './settings/CompanySettings';
import ERPModulesSettings from './settings/ERPModulesSettings';
import BackupSettings from './settings/BackupSettings';
import LanguageSettings from './settings/LanguageSettings';
import DeveloperSettings from './settings/DeveloperSettings';
import { exportFullAppDataZIP } from '../lib/export-utils';
import { db } from '../lib/firebase';
import { collection, addDoc, doc, setDoc, serverTimestamp } from 'firebase/firestore';

import ScrollArrows from '../components/ScrollArrows';
const countries = [
  { code: 'US', name: 'United States', currency: 'USD', symbol: '$' },
  { code: 'PK', name: 'Pakistan', currency: 'PKR', symbol: 'Rs' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED', symbol: 'د.إ' },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR', symbol: '﷼' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP', symbol: '£' },
  { code: 'EU', name: 'European Union', currency: 'EUR', symbol: '€' },
  { code: 'IN', name: 'India', currency: 'INR', symbol: '₹' },
  { code: 'CA', name: 'Canada', currency: 'CAD', symbol: '$' },
  { code: 'AU', name: 'Australia', currency: 'AUD', symbol: '$' },
  { code: 'CN', name: 'China', currency: 'CNY', symbol: '¥' },
  { code: 'JP', name: 'Japan', currency: 'JPY', symbol: '¥' },
  { code: 'SG', name: 'Singapore', currency: 'SGD', symbol: '$' },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD', symbol: '$' },
  { code: 'CH', name: 'Switzerland', currency: 'CHF', symbol: 'CHF' },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD', symbol: '$' },
  { code: 'SE', name: 'Sweden', currency: 'SEK', symbol: 'kr' },
  { code: 'KR', name: 'South Korea', currency: 'KRW', symbol: '₩' },
  { code: 'NO', name: 'Norway', currency: 'NOK', symbol: 'kr' },
  { code: 'MX', name: 'Mexico', currency: 'MXN', symbol: '$' },
  { code: 'RU', name: 'Russia', currency: 'RUB', symbol: '₽' },
  { code: 'BR', name: 'Brazil', currency: 'BRL', symbol: 'R$' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR', symbol: 'R' },
  { code: 'TR', name: 'Turkey', currency: 'TRY', symbol: '₺' },
  { code: 'ID', name: 'Indonesia', currency: 'IDR', symbol: 'Rp' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR', symbol: 'RM' },
  { code: 'PH', name: 'Philippines', currency: 'PHP', symbol: '₱' },
  { code: 'TH', name: 'Thailand', currency: 'THB', symbol: '฿' },
  { code: 'DK', name: 'Denmark', currency: 'DKK', symbol: 'kr' },
  { code: 'PL', name: 'Poland', currency: 'PLN', symbol: 'zł' },
  { code: 'CL', name: 'Chile', currency: 'CLP', symbol: '$' },
  { code: 'CO', name: 'Colombia', currency: 'COP', symbol: '$' },
  { code: 'EG', name: 'Egypt', currency: 'EGP', symbol: 'E£' },
  { code: 'IL', name: 'Israel', currency: 'ILS', symbol: '₪' },
  { code: 'AR', name: 'Argentina', currency: 'ARS', symbol: '$' },
  { code: 'BD', name: 'Bangladesh', currency: 'BDT', symbol: '৳' },
  { code: 'VN', name: 'Vietnam', currency: 'VND', symbol: '₫' },
  { code: 'UA', name: 'Ukraine', currency: 'UAH', symbol: '₴' },
  { code: 'PE', name: 'Peru', currency: 'PEN', symbol: 'S/.' },
  { code: 'CZ', name: 'Czech Republic', currency: 'CZK', symbol: 'Kč' },
  { code: 'RO', name: 'Romania', currency: 'RON', symbol: 'lei' },
  { code: 'HU', name: 'Hungary', currency: 'HUF', symbol: 'Ft' },
  { code: 'DZ', name: 'Algeria', currency: 'DZD', symbol: 'DA' },
  { code: 'MA', name: 'Morocco', currency: 'MAD', symbol: 'DH' },
  { code: 'NG', name: 'Nigeria', currency: 'NGN', symbol: '₦' },
  { code: 'KE', name: 'Kenya', currency: 'KES', symbol: 'KSh' },
  { code: 'GH', name: 'Ghana', currency: 'GHS', symbol: 'GH₵' },
  { code: 'LK', name: 'Sri Lanka', currency: 'LKR', symbol: 'Rs' },
  { code: 'NP', name: 'Nepal', currency: 'NPR', symbol: 'Rs' },
  { code: 'MM', name: 'Myanmar', currency: 'MMK', symbol: 'K' },
  { code: 'KH', name: 'Cambodia', currency: 'KHR', symbol: '៛' },
  { code: 'LA', name: 'Laos', currency: 'LAK', symbol: '₭' },
  { code: 'QA', name: 'Qatar', currency: 'QAR', symbol: 'ر.ق' },
  { code: 'KW', name: 'Kuwait', currency: 'KWD', symbol: 'د.ك' },
  { code: 'BH', name: 'Bahrain', currency: 'BHD', symbol: '.د.ب' },
  { code: 'OM', name: 'Oman', currency: 'OMR', symbol: 'ر.ع.' },
  { code: 'JO', name: 'Jordan', currency: 'JOD', symbol: 'د.ا' },
  { code: 'LB', name: 'Lebanon', currency: 'LBP', symbol: 'ل.ل' },
  { code: 'IQ', name: 'Iraq', currency: 'IQD', symbol: 'ع.د' },
  { code: 'VE', name: 'Venezuela', currency: 'VES', symbol: 'Bs.S' },
  { code: 'CR', name: 'Costa Rica', currency: 'CRC', symbol: '₡' },
  { code: 'PA', name: 'Panama', currency: 'PAB', symbol: 'B/.' },
  { code: 'UY', name: 'Uruguay', currency: 'UYU', symbol: '$U' },
  { code: 'PY', name: 'Paraguay', currency: 'PYG', symbol: '₲' },
  { code: 'BO', name: 'Bolivia', currency: 'BOB', symbol: 'Bs.' },
  { code: 'IS', name: 'Iceland', currency: 'ISK', symbol: 'kr' },
  { code: 'BG', name: 'Bulgaria', currency: 'BGN', symbol: 'лв' },
  { code: 'TZ', name: 'Tanzania', currency: 'TZS', symbol: 'TSh' },
  { code: 'UG', name: 'Uganda', currency: 'UGX', symbol: 'USh' },
];

const PAGE_PERMISSIONS = [
  { id: 'dashboard', label: 'Dashboard', category: 'General' },
  
  // Masters
  { id: 'accounts', label: 'Chart of Accounts', category: 'Masters' },
  { id: 'customers', label: 'Customers', category: 'Masters' },
  { id: 'suppliers', label: 'Suppliers', category: 'Masters' },
  { id: 'inventory', label: 'Products & Services', category: 'Masters' },
  
  // Transactions
  { id: 'pos', label: 'Sales (POS)', category: 'Transactions' },
  { id: 'invoices', label: 'Sales (Invoices)', category: 'Transactions' },
  { id: 'orders', label: 'Purchase Orders', category: 'Transactions' },
  { id: 'bills', label: 'Purchase Bills', category: 'Transactions' },
  { id: 'expenses', label: 'Expenses', category: 'Transactions' },
  { id: 'receipts', label: 'Receipts (In)', category: 'Transactions' },
  { id: 'payments', label: 'Payments (Out)', category: 'Transactions' },
  
  // Accounting
  { id: 'journal', label: 'Journal Entries / Equity', category: 'Accounting' },
  { id: 'ledger', label: 'General Ledger', category: 'Accounting' },
  { id: 'cash-book', label: 'Cash Book', category: 'Accounting' },
  { id: 'bank-book', label: 'Bank Book', category: 'Accounting' },
  { id: 'transfers', label: 'Bank Transfers', category: 'Accounting' },
  { id: 'assets', label: 'Assets Tracking', category: 'Accounting' },

  // System & Reports
  { id: 'reports', label: 'Financial Reports', category: 'Reports' },
  { id: 'settings', label: 'Settings', category: 'System' },
];

const MANAGEABLE_PAGES = [
  { id: 'dashboard', label: 'Dashboard & Overview', category: 'General' },
  { id: 'pos', label: 'POS Terminal (Quick Sales)', category: 'Sales' },
  { id: 'invoices', label: 'Sales Invoices & Credits', category: 'Sales' },
  { id: 'recurring', label: 'Recurring Invoices', category: 'Sales' },
  { id: 'estimates', label: 'Estimates & Quotations', category: 'Sales' },
  { id: 'bills', label: 'Purchase Bills & Orders', category: 'Purchases' },
  { id: 'inventory', label: 'Products & Stock Control', category: 'Inventory' },
  { id: 'contacts', label: 'Customers & Suppliers', category: 'Contacts' },
  { id: 'accounts', label: 'Chart of Accounts', category: 'Accounting' },
  { id: 'ledger', label: 'General Ledger', category: 'Accounting' },
  { id: 'cash-book', label: 'Cash Book & Vouchers', category: 'Accounting' },
  { id: 'bank-book', label: 'Bank Book & Accounts', category: 'Accounting' },
  { id: 'journal', label: 'Journal Entries & Capital', category: 'Accounting' },
  { id: 'transfers', label: 'Bank Transfers', category: 'Accounting' },
  { id: 'assets', label: 'Fixed Assets Terminal', category: 'Accounting' },
  { id: 'reports', label: 'Financial Statements & Analytics', category: 'Reports' },
  { id: 'settings', label: 'Company Settings & Periods', category: 'System' },
];

export default function Settings() {
  const { tenant, user, updateTenant } = useAuthStore();
  const { refreshInviteCode } = useRealtimeStore();
  const { accounts, subscribeAccounts, ensureMandatoryAccounts } = useAccountingStore();
  const { users, subscribeUsers, updateUser } = useUserStore();
  const { addToast } = useUIStore();
  
  const [activeTab, setActiveTab] = useState<'general' | 'invoice-designer' | 'users' | 'erp-modules' | 'system'>('general');
  const [systemSubTab, setSystemSubTab] = useState<'backup' | 'languages' | 'security' | 'developer'>('backup');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRepairing, setIsRepairing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [success, setSuccess] = useState<string | null>(null);

  const [businessName, setBusinessName] = useState(tenant?.name || '');
  const [businessDetails, setBusinessDetails] = useState(tenant?.businessDetails || '');

  // Invoice visual customizers
  const [invoiceLogoText, setInvoiceLogoText] = useState(tenant?.invoiceLogoText || '');
  const [invoiceLogo, setInvoiceLogo] = useState(tenant?.invoiceLogo || '');
  const [invoiceTitle, setInvoiceTitle] = useState(tenant?.invoiceTitle || '');
  const [invoiceSubtitle, setInvoiceSubtitle] = useState(tenant?.invoiceSubtitle || '');
  const [invoiceFooterText, setInvoiceFooterText] = useState(tenant?.invoiceFooterText || '');
  const [invoiceSigLabel, setInvoiceSigLabel] = useState(tenant?.invoiceSigLabel || '');
  const [invoiceColor, setInvoiceColor] = useState(tenant?.invoiceColor || 'gold');

  const [logoInputMode, setLogoInputMode] = useState<'upload' | 'link'>(
    tenant?.invoiceLogo && (tenant.invoiceLogo.startsWith('http://') || tenant.invoiceLogo.startsWith('https://')) ? 'link' : 'upload'
  );
  const [logoUrlInput, setLogoUrlInput] = useState(
    tenant?.invoiceLogo && (tenant.invoiceLogo.startsWith('http://') || tenant.invoiceLogo.startsWith('https://')) ? tenant.invoiceLogo : ''
  );

  // Quick Custom Account Modal state
  const [isAddingAccountModal, setIsAddingAccountModal] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccType, setNewAccType] = useState<AccountType>(AccountType.ASSET);
  const [newAccTargetArrayField, setNewAccTargetArrayField] = useState<'posCashAccountIds' | 'posBankAccountIds' | 'posSalesAccountIds' | 'posExpenseAccountIds' | null>(null);
  const [newAccTargetPrimaryField, setNewAccTargetPrimaryField] = useState<'posCashAccountId' | 'posBankAccountId' | 'posSalesAccountId' | null>(null);

  useEffect(() => {
    if (tenant) {
      setBusinessName(tenant.name || '');
      setBusinessDetails(tenant.businessDetails || '');
      setInvoiceLogoText(tenant.invoiceLogoText || '');
      setInvoiceLogo(tenant.invoiceLogo || '');
      setInvoiceTitle(tenant.invoiceTitle || '');
      setInvoiceSubtitle(tenant.invoiceSubtitle || '');
      setInvoiceFooterText(tenant.invoiceFooterText || '');
      setInvoiceSigLabel(tenant.invoiceSigLabel || '');
      setInvoiceColor(tenant.invoiceColor || 'gold');

      if (tenant.invoiceLogo && (tenant.invoiceLogo.startsWith('http://') || tenant.invoiceLogo.startsWith('https://'))) {
        setLogoInputMode('link');
        setLogoUrlInput(tenant.invoiceLogo);
      } else {
        setLogoInputMode('upload');
        setLogoUrlInput('');
      }
    }
  }, [tenant]);

  const handleUpdateBusinessProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      await updateTenant({ 
        name: businessName, 
        businessDetails: businessDetails 
      });
      setSuccess("Business Profile updated successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.size > 200 * 1024) {
      addToast?.("Logo image size should be under 200KB. Please choose a smaller image.", "error");
      return;
    }
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const base64String = event.target?.result as string;
      setInvoiceLogo(base64String);
      if (addToast) {
        addToast("Logo uploaded. Click 'Save Invoice Design' to apply.", "success");
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveInvoiceDesign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      await updateTenant({
        invoiceLogoText,
        invoiceLogo,
        invoiceTitle,
        invoiceSubtitle,
        invoiceFooterText,
        invoiceSigLabel,
        invoiceColor
      });
      setSuccess("Custom invoice theme saved successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error: any) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (tenant?.id) {
       subscribeAccounts(tenant.id);
       return subscribeUsers(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts, subscribeUsers]);

  const handleRepairAccounts = async () => {
    if (!tenant?.id) return;
    setIsRepairing(true);
    try {
      await ensureMandatoryAccounts(tenant.id);
      setSuccess("System infrastructure synchronized successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsRepairing(false);
    }
  };

  const togglePagePermission = async (targetUser: any, pageId: string) => {
    const currentPages = targetUser.allowedPages || PAGE_PERMISSIONS.map(p => p.id);
    let newPages;
    if (currentPages.includes(pageId)) {
      newPages = currentPages.filter((id: string) => id !== pageId);
    } else {
      newPages = [...currentPages, pageId];
    }
    await updateUser(targetUser.uid, { allowedPages: newPages });
  };

  const grantAllPermissions = async (targetUser: any) => {
    const allPages = PAGE_PERMISSIONS.map(p => p.id);
    await updateUser(targetUser.uid, { allowedPages: allPages });
  };

  const revokeAllPermissions = async (targetUser: any) => {
    await updateUser(targetUser.uid, { allowedPages: [] });
  };

  const handleRefreshCode = async () => {
    if (!tenant?.id) return;
    setIsRefreshing(true);
    try {
      await refreshInviteCode(tenant.id);
      setSuccess("Organization Secret Key refreshed successfully!");
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleFullAppExport = async () => {
    if (!tenant?.id) return;
    setIsExporting(true);
    setExportProgress(0);
    try {
      await exportFullAppDataZIP(tenant.id, tenant, (progress) => {
        setExportProgress(progress);
      });
      setSuccess("Full application data backup generated & downloaded successfully!");
      setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      console.error("Backup export error:", err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleUpdateCurrency = async (country: typeof countries[0]) => {
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      await updateTenant({
        currency: country.currency,
        currencySymbol: country.symbol,
        country: country.name
      });
      setSuccess(`Currency system switched to ${country.currency} (${country.symbol})`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePosMapping = async (field: 'posCashAccountId' | 'posSalesAccountId' | 'posBankAccountId' | 'posSalesTaxAccountId' | 'posInventoryAccountId' | 'posCogsAccountId', value: string) => {
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      await updateTenant({ [field]: value });
      setSuccess(`Terminal configuration synchronized.`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleMultiAccount = async (
    arrayField: 'posCashAccountIds' | 'posBankAccountIds' | 'posSalesAccountIds' | 'posExpenseAccountIds',
    accountId: string,
    primaryField?: 'posCashAccountId' | 'posBankAccountId' | 'posSalesAccountId'
  ) => {
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      const existingList: string[] = (tenant as any)[arrayField] || (primaryField && (tenant as any)[primaryField] ? [(tenant as any)[primaryField]] : []);
      let newList: string[];
      if (existingList.includes(accountId)) {
        newList = existingList.filter(id => id !== accountId);
      } else {
        newList = [...existingList, accountId];
      }
      const updates: any = { [arrayField]: newList };
      if (primaryField) {
        updates[primaryField] = newList[0] || '';
      }
      await updateTenant(updates);
      setSuccess('Account mappings updated.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateCustomAccountAndMap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !newAccName.trim()) return;
    setIsSaving(true);
    try {
      const code = newAccCode.trim() || generateSecureCode('', 4);
      const accRef = doc(collection(db, `tenants/${tenant.id}/accounts`));
      await setDoc(accRef, {
        id: accRef.id,
        code,
        name: newAccName.trim(),
        type: newAccType,
        assetClass: 'current',
        balance: 0,
        createdAt: serverTimestamp()
      });
      if (newAccTargetArrayField) {
        await handleToggleMultiAccount(newAccTargetArrayField, accRef.id, newAccTargetPrimaryField || undefined);
      }
      addToast(`New account "${newAccName}" created & mapped!`, 'success');
      setNewAccName('');
      setNewAccCode('');
      setIsAddingAccountModal(false);
    } catch (err: any) {
      addToast('Failed to create account: ' + err.message, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const ROLES = [
    { id: 'admin', label: 'Administrator', desc: 'Full System Control' },
    { id: 'accountant', label: 'Accountant', desc: 'Financial & Ledger Access' },
    { id: 'cashier', label: 'Cashier', desc: 'POS & Front-end Operations' }
  ];

  const handleUpdateRole = async (targetUid: string, newRole: string) => {
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      // 1. Update user document
      await updateUser(targetUid, { role: newRole as any });
      // 2. Update tenant roles map (for engine/rule enforcement)
      const currentRoles = tenant.roles || {};
      await updateTenant({ 
        roles: { ...currentRoles, [targetUid]: newRole as any } 
      });
      setSuccess(`Role updated to ${newRole}`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (error) {
      console.error(error);
    } finally {
      setIsSaving(false);
    }
  };

  const getAccountsByType = (type: string) => {
    return deduplicateAccounts(accounts)
      .filter(a => a.type === type)
      .sort((a, b) => a.code.localeCompare(b.code));
  };

  if (user?.role !== 'admin' && user?.role !== 'owner') {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] text-center animate-in fade-in zoom-in duration-500 italic">
        <ShieldCheck className="w-16 h-16 text-text-muted/20 mb-4" />
        <h2 className="text-xl font-bold text-text-main font-display">Administrative Clearance Required</h2>
        <p className="text-text-muted max-w-sm mt-2 font-medium">Only administrators or owners can modify organization-wide settings and security protocols.</p>
      </div>
    );
  }

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 sm:mb-10 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-cyan-600 rounded-xl flex items-center justify-center shadow-xs">
            <SettingsIcon className="text-white w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-500/10 text-cyan-600 border border-cyan-500/20">
                Organization Hub
              </span>
              <span className="text-xs text-text-muted font-normal">• System Control</span>
            </div>
            <h1 className="text-2xl font-semibold text-text-main tracking-tight font-display">
              Settings & Account Mappings
            </h1>
            <p className="text-xs text-text-muted font-normal">Manage organization profiles, default chart accounts, multi-users, backup & restore.</p>
          </div>
        </div>
      </div>

      {success && (
        <div className="mb-6 bg-emerald-50 border border-emerald-100 p-4 rounded-xl flex items-center gap-3 text-emerald-700 animate-in slide-in-from-top-2">
          <CheckCircle2 className="w-5 h-5" />
          <span className="text-sm font-semibold">{success}</span>
        </div>
      )}

      {/* Primary Tab Navigation */}
      <ScrollArrows wrapperClassName="mb-8" className="flex items-center gap-2 sm:gap-2.5 border-b border-border-subtle whitespace-nowrap pb-3">
        <button 
          onClick={() => setActiveTab('general')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'general' 
              ? "bg-brand-primary text-white shadow-xs" 
              : "bg-bg-card border border-border-subtle text-text-muted hover:text-text-main hover:border-brand-primary/40"
          )}
        >
          <Building2 className="w-4 h-4" />
          Company Profile
        </button>

        <button 
          onClick={() => setActiveTab('invoice-designer')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'invoice-designer' 
              ? "bg-brand-primary text-white shadow-xs" 
              : "bg-bg-card border border-border-subtle text-text-muted hover:text-text-main hover:border-brand-primary/40"
          )}
        >
          <Palette className="w-4 h-4" />
          Invoice Designer
        </button>

        <button 
          onClick={() => setActiveTab('users')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'users' 
              ? "bg-brand-primary text-white shadow-xs" 
              : "bg-bg-card border border-border-subtle text-text-muted hover:text-text-main hover:border-brand-primary/40"
          )}
        >
          <Users className="w-4 h-4" />
          Team & Roles
        </button>

        <button 
          onClick={() => setActiveTab('erp-modules')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'erp-modules' 
              ? "bg-brand-primary text-white shadow-xs" 
              : "bg-bg-card border border-border-subtle text-text-muted hover:text-text-main hover:border-brand-primary/40"
          )}
        >
          <Boxes className="w-4 h-4" />
          ERP Modules
        </button>

        <button 
          onClick={() => setActiveTab('system')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
            activeTab === 'system' 
              ? "bg-brand-primary text-white shadow-xs" 
              : "bg-bg-card border border-border-subtle text-text-muted hover:text-text-main hover:border-brand-primary/40"
          )}
        >
          <Settings2 className="w-4 h-4" />
          System & Data
        </button>
      </ScrollArrows>

      {activeTab === 'general' ? (
        <CompanySettings />
      ) : activeTab === 'erp-modules' ? (
        <ERPModulesSettings />
      ) : activeTab === 'users' ? (
        <div className="space-y-6">
          <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
            <div className="flex items-center justify-between bg-bg-card p-6 border-b border-border-subtle">
              <div>
                <h2 className="text-lg font-semibold text-text-main">Active Personnel</h2>
                <p className="text-xs text-text-muted mt-0.5">Manage team access and role permissions</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-bg-main px-3 py-1.5 rounded-xl border border-border-subtle text-xs font-medium text-text-muted">
                  {users.length} Active Member(s)
                </div>
              </div>
            </div>

            <div className="divide-y divide-border-subtle bg-bg-card">
              {users.map(u => {
                const isApproved = u.status === 'approved' && u.approved !== false;
                const isSelf = u.uid === user?.uid;
                const uAllowed = u.allowedPages || [];

                return (
                  <div key={u.uid} className="p-6 hover:bg-bg-main/50 transition-colors animate-in fade-in duration-300">
                    <div className="flex flex-col gap-5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                        <div className="flex items-center gap-4">
                          <div className="w-11 h-11 bg-brand-primary rounded-xl flex items-center justify-center text-white shadow-xs">
                            <Users className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-semibold text-text-main text-sm">{u.name}</h3>
                              <span className={cn(
                                "text-[11px] font-medium px-2 py-0.5 rounded-full border",
                                isApproved
                                  ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                  : "bg-rose-500/10 text-rose-600 border-rose-500/20"
                              )}>
                                {isApproved ? 'Approved' : 'Blocked'}
                              </span>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                                {u.role ? u.role.charAt(0).toUpperCase() + u.role.slice(1) : 'Cashier'}
                              </span>
                            </div>
                            <p className="text-text-muted text-xs font-mono mt-0.5">{u.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 flex-wrap">
                          {/* Role selector dropdown */}
                          {!isSelf && (
                            <select
                              value={u.role || 'cashier'}
                              onChange={async (e) => {
                                const newRole = e.target.value;
                                await handleUpdateRole(u.uid, newRole);
                              }}
                              className="bg-bg-main border border-border-subtle rounded-xl px-3 py-1.5 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer shadow-xs"
                            >
                              <option value="owner">Owner</option>
                              <option value="admin">Admin</option>
                              <option value="accountant">Accountant</option>
                              <option value="cashier">Cashier</option>
                            </select>
                          )}

                          {isSelf ? (
                            <span className="text-xs font-medium text-text-muted bg-bg-main px-3 py-1.5 rounded-lg border border-border-subtle">
                              Current Admin (You)
                            </span>
                          ) : isApproved ? (
                            <button
                              onClick={async () => {
                                await updateUser(u.uid, { approved: false, status: 'rejected' });
                                setSuccess(`Blocked user ${u.name}`);
                                setTimeout(() => setSuccess(null), 3000);
                              }}
                              className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-medium transition-all shadow-xs cursor-pointer"
                            >
                              Block User
                            </button>
                          ) : (
                            <button
                              onClick={async () => {
                                await updateUser(u.uid, { approved: true, status: 'approved' });
                                setSuccess(`Approved user ${u.name}`);
                                setTimeout(() => setSuccess(null), 3000);
                              }}
                              className="px-4 py-2 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl text-xs font-medium transition-all shadow-xs cursor-pointer"
                            >
                              Allow User
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Permissions panel for non-self approved users */}
                      {!isSelf && isApproved && (
                        <div className="mt-2 p-5 bg-bg-main/60 border border-border-subtle rounded-xl space-y-3">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-medium text-text-muted">
                              Modular Page Permissions Checklist
                            </span>
                            <div className="flex gap-2">
                              <button
                                onClick={async () => {
                                  await updateUser(u.uid, { allowedPages: MANAGEABLE_PAGES.map(p => p.id) });
                                }}
                                className="text-xs font-medium text-brand-primary hover:opacity-80 cursor-pointer"
                              >
                                Grant All
                              </button>
                              <span className="text-text-muted opacity-30">|</span>
                              <button
                                onClick={async () => {
                                  await updateUser(u.uid, { allowedPages: [] });
                                }}
                                className="text-xs font-medium text-rose-500 hover:opacity-80 cursor-pointer"
                              >
                                Revoke All
                              </button>
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {MANAGEABLE_PAGES.map(page => {
                              const hasAccess = uAllowed.includes(page.id);
                              return (
                                <label
                                  key={page.id}
                                  className={cn(
                                    "flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer select-none transition-all text-xs font-bold not-italic",
                                    hasAccess 
                                      ? "bg-brand-primary/10 border-brand-primary/30 text-brand-primary" 
                                      : "bg-bg-card border-border-subtle/50 text-text-muted hover:border-border-subtle"
                                  )}
                                >
                                  <input
                                    type="checkbox"
                                    checked={hasAccess}
                                    onChange={async () => {
                                      let updated: string[];
                                      if (hasAccess) {
                                        updated = uAllowed.filter(id => id !== page.id);
                                      } else {
                                        updated = [...uAllowed, page.id];
                                      }
                                      await updateUser(u.uid, { allowedPages: updated });
                                    }}
                                    className="accent-brand-primary w-4 h-4 rounded cursor-pointer"
                                  />
                                  <span>{page.label}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : activeTab === 'invoice-designer' ? (
        <div className="space-y-8">
          <form onSubmit={handleSaveInvoiceDesign} className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Settings Form */}
            <div className="bg-bg-card p-6 sm:p-8 border border-border-subtle rounded-2xl space-y-5">
              <div>
                <h3 className="text-base font-semibold text-text-main font-display">Invoice Visual Designer</h3>
                <p className="text-text-muted text-xs">Stylize client-facing invoices and receipts.</p>
              </div>

              {/* Color Swatches Preset */}
              <div className="space-y-2.5">
                <label className="text-xs font-medium text-text-muted">Accent Palette Color</label>
                <div className="flex flex-wrap items-center gap-3">
                  {[
                    { id: 'gold', color: 'bg-[#a3733a]', label: 'Luxury Gold' },
                    { id: 'emerald', color: 'bg-[#10b981]', label: 'Emerald' },
                    { id: 'indigo', color: 'bg-[#4f46e5]', label: 'Indigo Royal' },
                    { id: 'rose', color: 'bg-[#e11d48]', label: 'Rose Red' },
                    { id: 'slate', color: 'bg-[#475569]', label: 'Slate Charcoal' },
                    { id: 'cyan', color: 'bg-[#0891b2]', label: 'Cyber Cyan' }
                  ].map(preset => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setInvoiceColor(preset.id)}
                      className={cn(
                        "w-9 h-9 rounded-full cursor-pointer border-2 transition-all flex items-center justify-center bg-bg-card",
                        invoiceColor === preset.id ? "border-text-main scale-110 shadow-xs" : "border-transparent hover:scale-105"
                      )}
                      title={preset.label}
                    >
                      <span className={cn("w-6 h-6 rounded-full", preset.color)} />
                    </button>
                  ))}
                </div>
              </div>

              {/* Brand Header */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted">Company Brand Name / Logo Text</label>
                <input
                  type="text"
                  value={invoiceLogoText}
                  onChange={(e) => setInvoiceLogoText(e.target.value)}
                  placeholder={tenant?.name || "Company Name"}
                  maxLength={25}
                  className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary font-semibold"
                />
                <p className="text-[11px] text-text-muted">Maximum 15 characters.</p>
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted">Document Title</label>
                <input
                  type="text"
                  value={invoiceTitle}
                  onChange={(e) => setInvoiceTitle(e.target.value)}
                  placeholder="Invoice Statement"
                  className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              {/* Subtitle */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted">Document Subtitle</label>
                <input
                  type="text"
                  value={invoiceSubtitle}
                  onChange={(e) => setInvoiceSubtitle(e.target.value)}
                  placeholder="Official billing statement"
                  className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              {/* Signature label */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted">Signature Sign-off Label</label>
                <input
                  type="text"
                  value={invoiceSigLabel}
                  onChange={(e) => setInvoiceSigLabel(e.target.value)}
                  placeholder="Authorized Signature / Stamp"
                  className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              {/* Footer notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted">Terms & Notes</label>
                <textarea
                  value={invoiceFooterText}
                  onChange={(e) => setInvoiceFooterText(e.target.value)}
                  placeholder="Thank you for your business."
                  rows={2}
                  className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="w-full py-3 bg-brand-primary text-white font-medium text-xs rounded-xl hover:bg-brand-primary/90 transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs disabled:opacity-50"
                >
                  {isSaving ? "Saving Design..." : "Apply Custom Styles"}
                </button>
              </div>
            </div>

            {/* Dynamic Live Preview Card */}
            <div className="bg-bg-card p-6 sm:p-8 rounded-2xl border border-border-subtle text-text-main space-y-6 flex flex-col justify-between min-h-[500px] shadow-xs">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-text-muted">Real-time PDF Preview</span>
                  <span className="inline-block w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                </div>
                <hr className="border-border-subtle mb-6" />

                {/* Header Bands mimicking PDF top dual accent */}
                <div className="document-sheet rounded-xl overflow-hidden border border-slate-300 bg-white text-slate-900 shadow-xl flex flex-col" style={{ backgroundColor: '#ffffff', color: '#0f172a' }}>
                  {/* Top dual bands */}
                  <div className="h-2 bg-slate-900 w-full" />
                  <div className={cn(
                    "h-1.5 w-full",
                    invoiceColor === 'emerald' ? "bg-[#10b981]" :
                    invoiceColor === 'indigo' ? "bg-[#4f46e5]" :
                    invoiceColor === 'rose' ? "bg-[#e11d48]" :
                    invoiceColor === 'slate' ? "bg-[#475569]" :
                    invoiceColor === 'cyan' ? "bg-[#0891b2]" : "bg-[#a3733a]"
                  )} />

                  {/* Content */}
                  <div className="p-6 space-y-6" style={{ backgroundColor: '#ffffff' }}>
                    <div className="flex justify-between items-start">
                      {/* Logo and Brand pairing */}
                      <div className="flex items-center gap-3">
                        {tenant?.logoUrl ? (
                          <BgImage src={tenant.logoUrl} alt="Company Logo" className="h-9 w-24 shrink-0" fit="contain" position="left center" />
                        ) : null}
                        <div>
                          <h4 className="text-[14px] font-bold tracking-wider text-slate-900 uppercase">
                            {invoiceLogoText || tenant?.name || 'INVOICE'}
                          </h4>
                          {invoiceSubtitle ? (
                            <p className="text-[9px] text-slate-500 font-mono tracking-wider uppercase font-semibold">
                              {invoiceSubtitle}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      {/* Metadata Box */}
                      <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-right max-w-[130px] relative">
                        <div className={cn(
                          "absolute left-0 top-0 bottom-0 w-1",
                          invoiceColor === 'emerald' ? "bg-[#10b981]" :
                          invoiceColor === 'indigo' ? "bg-[#4f46e5]" :
                          invoiceColor === 'rose' ? "bg-[#e11d48]" :
                          invoiceColor === 'slate' ? "bg-[#475569]" :
                          invoiceColor === 'cyan' ? "bg-[#0891b2]" : "bg-[#a3733a]"
                        )} />
                        <p className="text-[8px] text-slate-500 font-bold uppercase font-sans">INVOICE NO</p>
                        <p className="text-[9px] font-bold text-slate-900 font-sans">INV-2026-7789</p>
                        <p className="text-[8px] text-slate-500 font-bold uppercase mt-1 font-sans">CURRENCY</p>
                        <p className="text-[9px] font-bold text-slate-900 font-sans">{tenant?.currency || 'PKR'}</p>
                      </div>
                    </div>

                    {/* Title block */}
                    <div className="border-b border-slate-200 pb-2">
                      <h2 className="text-lg font-bold text-slate-900 tracking-tight uppercase">
                        {invoiceTitle || 'INVOICE STATEMENT'}
                      </h2>
                      <p className="text-[10px] text-slate-600 uppercase mt-0.5">
                        {invoiceSubtitle || 'Official billing statement and sales receipt'}
                      </p>
                    </div>

                    {/* Table Mockup */}
                    <div className="border border-slate-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-900 text-white text-[9px] font-bold uppercase" style={{ backgroundColor: '#0f172a', color: '#ffffff' }}>
                            <th className="p-2">Description</th>
                            <th className="p-2 text-center">Qty</th>
                            <th className="p-2 text-right">Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="text-[9px] text-slate-800 border-b border-slate-200 bg-white">
                            <td className="p-2 font-medium">Standard Consulting Service</td>
                            <td className="p-2 text-center">2.00</td>
                            <td className="p-2 text-right font-mono">{formatCurrency(150, tenant?.currency)}</td>
                          </tr>
                          <tr className="text-[9px] text-slate-800 border-b border-slate-200 bg-slate-50/50">
                            <td className="p-2 font-medium">Hardware Material Components</td>
                            <td className="p-2 text-center">1.00</td>
                            <td className="p-2 text-right font-mono">{formatCurrency(450, tenant?.currency)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Totals Breakdown and Signature line */}
                    <div className="grid grid-cols-2 gap-4 items-end pt-2">
                      {/* Signature line */}
                      <div>
                        <div className="w-28 border-b border-slate-300" />
                        <p className="text-[8px] text-slate-600 mt-1 font-medium">
                          {invoiceSigLabel || 'Authorized Signature / Stamp'}
                        </p>
                      </div>

                      {/* Summary totals */}
                      <div className="space-y-1 text-right text-[9px] text-slate-600">
                        <div className="flex justify-between">
                          <span>Subtotal:</span>
                          <span className="font-semibold text-slate-900 font-mono">{formatCurrency(600, tenant?.currency)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span>Tax (15%):</span>
                          <span className="font-semibold text-slate-900 font-mono">{formatCurrency(90, tenant?.currency)}</span>
                        </div>
                        <div className={cn(
                          "flex justify-between border-t pt-1.5 font-bold text-[10px]",
                          invoiceColor === 'emerald' ? "text-[#059669] border-[#10b981]/30" :
                          invoiceColor === 'indigo' ? "text-[#4338ca] border-[#4f46e5]/30" :
                          invoiceColor === 'rose' ? "text-[#be123c] border-[#e11d48]/30" :
                          invoiceColor === 'slate' ? "text-[#334155] border-[#475569]/30" :
                          invoiceColor === 'cyan' ? "text-[#0e7490] border-[#0891b2]/30" : "text-[#854d0e] border-[#a3733a]/30"
                        )}>
                          <span>TOTAL AMOUNT:</span>
                          <span className="font-mono">{formatCurrency(690, tenant?.currency)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Thin Footer compliance separator */}
                    <div className="border-t border-slate-200 pt-3 text-center">
                      <p className="text-[8px] text-slate-600 max-w-[340px] mx-auto italic leading-normal">
                        {invoiceFooterText || 'Thank you for your valued business. This document constitutes an official transaction statement.'}
                      </p>
                      <p className="text-[8px] text-slate-500 font-semibold tracking-wider uppercase mt-1">
                        {tenant?.name ? `${tenant.name} · OFFICIAL BILLING RECORD` : 'OFFICIAL BILLING RECORD'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center text-[10px] text-text-muted italic">
                * Note: Real PDF documents utilize vector rendering of all borders and emblems.
              </div>
            </div>
          </form>
        </div>
      ) : activeTab === 'system' ? (
        <div className="space-y-6">
          {/* Sub-tabs for System & Data */}
          <div className="flex flex-wrap items-center gap-2 bg-bg-card p-1.5 rounded-2xl border border-border-subtle w-fit shadow-xs">
            <button
              type="button"
              onClick={() => setSystemSubTab('backup')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                systemSubTab === 'backup'
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-text-muted hover:text-text-main"
              )}
            >
              <Download className="w-3.5 h-3.5" />
              Backup & Recovery
            </button>
            <button
              type="button"
              onClick={() => setSystemSubTab('languages')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                systemSubTab === 'languages'
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-text-muted hover:text-text-main"
              )}
            >
              <Globe className="w-3.5 h-3.5" />
              Languages & Translations
            </button>
            <button
              type="button"
              onClick={() => setSystemSubTab('security')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                systemSubTab === 'security'
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-text-muted hover:text-text-main"
              )}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Security & Clearance
            </button>
            <button
              type="button"
              onClick={() => setSystemSubTab('developer')}
              className={cn(
                "px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5",
                systemSubTab === 'developer'
                  ? "bg-brand-primary text-white shadow-xs"
                  : "text-text-muted hover:text-text-main"
              )}
            >
              <Key className="w-3.5 h-3.5" />
              API & Integrations
            </button>
          </div>

          <div className="pt-2">
            {systemSubTab === 'backup' && <BackupSettings />}
            {systemSubTab === 'languages' && <LanguageSettings />}
            {systemSubTab === 'security' && <SecuritySettings />}
            {systemSubTab === 'developer' && <DeveloperSettings />}
          </div>
        </div>
      ) : null}
      {/* Quick Add Custom Account Modal */}
      {isAddingAccountModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-7 max-w-md w-full shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border-subtle pb-4">
              <div>
                <h3 className="text-base font-semibold text-text-main">Create Custom Account</h3>
                <p className="text-xs text-text-muted mt-0.5">Add a new financial account and map it immediately</p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddingAccountModal(false)}
                className="p-1.5 text-text-muted hover:text-text-main hover:bg-bg-alt rounded-lg transition-all cursor-pointer text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateCustomAccountAndMap} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-muted block">Account Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Counter 2 Cash, Merchant Account"
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2.5 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary"
                  value={newAccName}
                  onChange={e => setNewAccName(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-muted block">Account Code (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. 1012"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2.5 text-xs font-medium text-text-main font-mono focus:outline-none focus:border-brand-primary"
                    value={newAccCode}
                    onChange={e => setNewAccCode(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-muted block">Account Type</label>
                  <select
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2.5 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary appearance-none cursor-pointer"
                    value={newAccType}
                    onChange={e => setNewAccType(e.target.value as AccountType)}
                  >
                    <option value={AccountType.ASSET}>Asset (Cash / Bank)</option>
                    <option value={AccountType.INCOME}>Income (Revenue)</option>
                    <option value={AccountType.EXPENSE}>Expense (Operations)</option>
                    <option value={AccountType.LIABILITY}>Liability</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddingAccountModal(false)}
                  className="flex-1 py-2.5 bg-bg-alt border border-border-subtle rounded-xl text-xs font-medium text-text-muted hover:text-text-main transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || !newAccName.trim()}
                  className="flex-1 py-2.5 bg-brand-primary hover:bg-brand-accent text-white rounded-xl text-xs font-medium transition-all shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? "Creating..." : "Create & Map"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
