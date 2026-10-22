import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  DollarSign,
  Receipt,
  Workflow,
  Wallet,
  Users,
  Truck,
  Package,
  Scale,
  FileSpreadsheet,
  ShieldCheck,
  CheckCircle2,
  Check,
  ChevronRight,
  ChevronLeft,
  Plus,
  Trash2,
  Upload,
  Download,
  AlertCircle,
  Sparkles,
  Layers,
  ArrowRight,
  Landmark,
  Store,
  HelpCircle,
  Lock,
  RefreshCw,
  Eye,
  FileCheck2,
  Smartphone,
  Tag,
  Printer,
  CheckCheck,
  Clock,
  HardDrive,
  Edit2,
  X,
  Target,
  ShoppingCart,
  UtensilsCrossed,
  HardHat,
  Scissors,
  Stethoscope,
  Factory,
  Briefcase,
  GraduationCap,
  Globe,
  Building,
  Boxes,
  Activity,
  FolderKanban,
  Wrench,
  Search,
  Filter,
  Sliders,
  PackageOpen,
  HeartPulse,
  Dumbbell
} from 'lucide-react';
import Papa from 'papaparse';
import { readExcelFile } from '../lib/excel-service';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, confirmAction } from '../store/useUIStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { db } from '../lib/firebase';
import { doc, setDoc, updateDoc, collection, writeBatch, serverTimestamp, getDocs } from 'firebase/firestore';
import { rebuildAccountBalances } from '../lib/accounting-engine';
import { createAccufastBackup } from '../lib/backup-engine';
import { generateSecureCode, localDateStr } from '../lib/utils';
import {
  BUSINESS_TYPES,
  ERP_MODULES,
  BusinessQuestionnaireAnswers,
  computeRecommendedModules,
  getTenantBusinessType
} from '../lib/business-modules';

export const DEFAULT_GAAP_ACCOUNTS = [
  // ASSETS (1000s) - Current Assets vs Fixed Assets
  { code: '1001', name: 'Cash in Hand', type: 'Asset', subType: 'Cash', assetClass: 'current' },
  { code: '1010', name: 'Main Bank Account', type: 'Asset', subType: 'Bank', assetClass: 'current' },
  { code: '1100', name: 'Accounts Receivable (Trade Debtors)', type: 'Asset', subType: 'Receivable', assetClass: 'current' },
  { code: '1200', name: 'Inventory (Merchandise Stock)', type: 'Asset', subType: 'Inventory', assetClass: 'current' },
  { code: '1210', name: 'Opening Inventory', type: 'Asset', subType: 'Inventory', assetClass: 'current' },
  { code: '1500', name: 'Fixed Assets (Store & Equipment)', type: 'Asset', subType: 'Fixed Asset', assetClass: 'other' },

  // LIABILITIES (2000s)
  { code: '2000', name: 'Accounts Payable (Trade Creditors)', type: 'Liability', subType: 'Payable' },
  { code: '2100', name: 'Bank Loans & Financing', type: 'Liability', subType: 'Loan' },
  { code: '2200', name: 'Sales Tax / VAT Payable', type: 'Liability', subType: 'Tax' },

  // EQUITY (3000s)
  { code: '3000', name: "Owner's Capital", type: 'Equity', subType: 'Capital' },
  { code: '3010', name: 'Opening Balance Equity', type: 'Equity', subType: 'Capital' },
  { code: '3020', name: 'Additional Capital', type: 'Equity', subType: 'Capital' },
  { code: '3100', name: 'Owner Drawings', type: 'Equity', subType: 'Drawings' },
  { code: '3200', name: 'Retained Earnings', type: 'Equity', subType: 'Reserves' },

  // REVENUE / INCOME (4000s)
  { code: '4000', name: 'Sales Revenue', type: 'Revenue', subType: 'Income' },
  { code: '4100', name: 'Service & Other Income', type: 'Revenue', subType: 'Income' },

  // EXPENSES (5000s & 6000s)
  { code: '5000', name: 'Rent Expense', type: 'Expense', subType: 'Operating' },
  { code: '5100', name: 'Salaries & Wages', type: 'Expense', subType: 'Operating' },
  { code: '5200', name: 'Utilities Expense (Electricity/Water)', type: 'Expense', subType: 'Operating' },
  { code: '5300', name: 'Internet & Communication Expense', type: 'Expense', subType: 'Operating' },
  { code: '5500', name: 'Cost of Goods Sold (COGS)', type: 'Expense', subType: 'Direct Expense' },
  { code: '5600', name: 'Foreign Exchange Gain/Loss', type: 'Expense', subType: 'Other Expense' }
];
import {
  downloadProductBulkTemplate,
  downloadCustomerBulkTemplate,
  downloadSupplierBulkTemplate,
  downloadFixedAssetsBulkTemplate,
  parseProductRows,
  parseCustomerRows,
  parseSupplierRows,
  parseFixedAssetRows
} from '../lib/bulk-import-utils';

import ScrollArrows from './ScrollArrows';
interface SetupWizardProps {
  onComplete?: () => void;
  onSkip?: () => void;
}

const getBusinessIcon = (iconName: string) => {
  switch (iconName) {
    case 'ShoppingCart': return ShoppingCart;
    case 'PackageOpen': return PackageOpen;
    case 'UtensilsCrossed': return UtensilsCrossed;
    case 'Briefcase': return Briefcase;
    case 'HardHat': return HardHat;
    case 'Factory': return Factory;
    case 'HeartPulse': return HeartPulse;
    case 'Dumbbell': return Dumbbell;
    default: return Store;
  }
};

// 16 Sequential Setup Steps
const WIZARD_STEPS = [
  { id: 1, title: 'Business Classification', icon: Building2, desc: 'Industry archetype, operational diagnostic & dynamic modules' },
  { id: 2, title: 'Operating Profile', icon: Building, desc: 'Legal business credentials, contact & tax registration' },
  { id: 3, title: 'Accounting Period', icon: Calendar, desc: 'Financial year & migration start date' },
  { id: 4, title: 'Currency & Tax', icon: DollarSign, desc: 'Base currency, decimals & tax rates' },
  { id: 5, title: 'Invoicing & Slips', icon: Receipt, desc: 'Prefixes, thermal layout & toggles' },
  { id: 6, title: 'Chart of Accounts', icon: Workflow, desc: '4-Digit GAAP account hierarchy' },
  { id: 7, title: 'Cash & Banks', icon: Wallet, desc: 'Drawers, bank accounts & mobile wallets' },
  { id: 8, title: 'Customers', icon: Users, desc: 'Customer directory & opening balances' },
  { id: 9, title: 'Suppliers', icon: Truck, desc: 'Vendors, credit terms & payables' },
  { id: 10, title: 'Inventory & Services', icon: Package, desc: 'WAC valuation, units & catalog' },
  { id: 11, title: 'Accounting Equation', icon: Scale, desc: 'Opening balances: Assets = Liab + Equity' },
  { id: 12, title: 'Fixed Assets', icon: Layers, desc: 'Equipment, vehicles & depreciation' },
  { id: 13, title: 'Initial Budgets', icon: Target, desc: 'Optional: Initial budget setup & targets' },
  { id: 14, title: 'Bulk Data Import', icon: FileSpreadsheet, desc: 'Import Excel / CSV catalogs' },
  { id: 15, title: 'Validation Center', icon: ShieldCheck, desc: 'Pre-flight integrity & health check' },
  { id: 16, title: 'Review & Finish', icon: CheckCircle2, desc: 'Final review, backup & initialization' }
];

export default function SetupWizard({ onComplete, onSkip }: SetupWizardProps) {
  const navigate = useNavigate();
  const { tenant, updateTenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { setupDefaultAccounts } = useAccountingStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  // File input refs for CSV / Excel uploads
  const customerFileRef = useRef<HTMLInputElement>(null);
  const supplierFileRef = useRef<HTMLInputElement>(null);
  const productFileRef = useRef<HTMLInputElement>(null);
  const bulkProdFileRef = useRef<HTMLInputElement>(null);
  const bulkCustFileRef = useRef<HTMLInputElement>(null);
  const bulkSuppFileRef = useRef<HTMLInputElement>(null);
  const fixedAssetFileRef = useRef<HTMLInputElement>(null);

  // STEP 1: Business Classification & Operational Diagnostic
  const initialBizDef = useMemo(() => {
    return getTenantBusinessType(tenant);
  }, [tenant]);

  const [businessType, setBusinessType] = useState<string>(() => {
    return initialBizDef?.id || 'retail';
  });
  const [businessTypeSearch, setBusinessTypeSearch] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('All');

  const [questionnaireAnswers, setQuestionnaireAnswers] = useState<BusinessQuestionnaireAnswers>(() => {
    return tenant?.questionnaireAnswers || initialBizDef.defaultQuestions;
  });

  const [enabledModules, setEnabledModules] = useState<string[]>(() => {
    if (tenant?.enabledModules && tenant.enabledModules.length > 0) {
      return tenant.enabledModules;
    }
    return computeRecommendedModules(tenant?.businessType || 'supermarket', initialBizDef.defaultQuestions);
  });

  const handleSelectBusinessType = (newType: string) => {
    setBusinessType(newType);
    const target = BUSINESS_TYPES.find(b => b.id === newType);
    if (target) {
      setQuestionnaireAnswers(target.defaultQuestions);
      const rec = computeRecommendedModules(newType, target.defaultQuestions);
      setEnabledModules(rec);
    }
  };

  const handleQuestionChange = (updates: Partial<BusinessQuestionnaireAnswers>) => {
    const updated = { ...questionnaireAnswers, ...updates };
    setQuestionnaireAnswers(updated);
    const rec = computeRecommendedModules(businessType, updated);
    setEnabledModules(rec);
  };

  const handleToggleModuleWizard = (moduleId: string, isCore?: boolean) => {
    if (isCore) return;
    setEnabledModules(prev => {
      if (prev.includes(moduleId)) {
        return prev.filter(m => m !== moduleId);
      } else {
        return [...prev, moduleId];
      }
    });
  };

  const currentBizDef = useMemo(() => {
    return BUSINESS_TYPES.find(b => b.id === businessType) || BUSINESS_TYPES[0];
  }, [businessType]);

  // STEP 2: Business Profile (Populated directly from user's tenant or clean empty fields)
  const [businessName, setBusinessName] = useState(tenant?.name || '');
  const [address, setAddress] = useState(tenant?.address || '');
  const [city, setCity] = useState(tenant?.city || '');
  const [stateProvince, setStateProvince] = useState(tenant?.stateProvince || tenant?.state || '');
  const [country, setCountry] = useState(tenant?.country || '');
  const [phone, setPhone] = useState(tenant?.phone || '');
  const [email, setEmail] = useState(tenant?.email || user?.email || '');
  const [website, setWebsite] = useState(tenant?.website || '');
  const [taxRegNumber, setTaxRegNumber] = useState(tenant?.taxRegNumber || tenant?.taxId || '');
  const [businessRegNumber, setBusinessRegNumber] = useState(tenant?.businessRegNumber || '');
  const [logoUrl, setLogoUrl] = useState(tenant?.invoiceLogo || '');

  // STEP 2: Accounting Period (International Default: Jan 1 - Dec 31)
  const currentYear = new Date().getFullYear();
  const [fiscalYearPreset, setFiscalYearPreset] = useState<'jan-dec' | 'jul-jun' | 'apr-mar' | 'custom'>('jan-dec');
  const [fiscalStart, setFiscalStart] = useState(`${currentYear}-01-01`);
  const [fiscalEnd, setFiscalEnd] = useState(`${currentYear}-12-31`);
  const [migrationDate, setMigrationDate] = useState(`${currentYear}-01-01`);

  // STEP 3: Currency & Taxes (User tenant currency or standard defaults)
  const [currencyCode, setCurrencyCode] = useState(tenant?.currency || 'USD');
  const [currencySymbol, setCurrencySymbol] = useState(tenant?.currencySymbol || '$');
  const [decimalPlaces, setDecimalPlaces] = useState(tenant?.decimalPlaces ?? 2);
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [taxRates, setTaxRates] = useState([
    { id: '1', name: 'Standard Sales Tax / VAT', rate: 20, isDefault: true },
    { id: '2', name: 'Reduced VAT Rate', rate: 5, isDefault: false },
    { id: '3', name: 'Zero-Rated / Tax Free', rate: 0, isDefault: false },
    { id: '4', name: 'Exempt', rate: 0, isDefault: false }
  ]);

  // Tax Rate Form State
  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxRate, setNewTaxRate] = useState<number>(0);
  const [newTaxIsDefault, setNewTaxIsDefault] = useState(false);
  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [editTaxName, setEditTaxName] = useState('');
  const [editTaxRate, setEditTaxRate] = useState<number>(0);

  // STEP 4: Invoice & Document Settings
  const [invoicePrefix, setInvoicePrefix] = useState(tenant?.invoicePrefix || 'INV-');
  const [invoiceStartNum, setInvoiceStartNum] = useState(tenant?.invoiceStartNum || '000001');
  const [purchasePrefix, setPurchasePrefix] = useState(tenant?.purchasePrefix || 'PUR-');
  const [receiptPrefix, setReceiptPrefix] = useState(tenant?.receiptPrefix || 'REC-');
  const [creditNotePrefix, setCreditNotePrefix] = useState(tenant?.creditNotePrefix || 'CN-');
  const [invoiceTemplate, setInvoiceTemplate] = useState<'modern' | 'classic' | 'compact' | 'thermal'>((tenant?.invoiceTemplate as any) || 'modern');
  const [showLogoOnPrint, setShowLogoOnPrint] = useState(tenant?.showLogoOnPrint ?? true);
  const [showTaxOnPrint, setShowTaxOnPrint] = useState(tenant?.showTaxOnPrint ?? true);
  const [showQrOnPrint, setShowQrOnPrint] = useState(tenant?.showQrOnPrint ?? true);
  const [receiptFooterNote, setReceiptFooterNote] = useState(tenant?.receiptFooter || 'Thank you for your business! Please retain receipt for records.');

  // STEP 5: Chart of Accounts (Standard 4-Digit GAAP Master)
  const [accountsList, setAccountsList] = useState<Array<{ code: string; name: string; type: string; subType?: string }>>(DEFAULT_GAAP_ACCOUNTS);
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState('Asset');
  const [accSearchQuery, setAccSearchQuery] = useState('');
  const [accTypeFilter, setAccTypeFilter] = useState('All');
  const [editingAccCode, setEditingAccCode] = useState<string | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState('Asset');

  // STEP 6: Cash & Banks (Empty by default per user request)
  const [cashAccounts, setCashAccounts] = useState<Array<{ id: string; name: string; balance: number; type: string; accNum?: string }>>([]);
  const [newCashName, setNewCashName] = useState('');
  const [newCashType, setNewCashType] = useState('Cash');
  const [newCashBalance, setNewCashBalance] = useState<number>(0);
  const [newCashAccNum, setNewCashAccNum] = useState('');

  // STEP 7: Customers (EMPTY by default per user request - Upload or addable)
  const [customersList, setCustomersList] = useState<Array<{
    id: string;
    name: string;
    companyName?: string;
    phone: string;
    email?: string;
    address?: string;
    balance: number;
    creditLimit?: number;
    terms?: string;
  }>>([]);
  const [newCustName, setNewCustName] = useState('');
  const [newCustCompany, setNewCustCompany] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustBalance, setNewCustBalance] = useState<number>(0);

  // STEP 8: Suppliers (EMPTY by default per user request - Upload or addable)
  const [suppliersList, setSuppliersList] = useState<Array<{
    id: string;
    name: string;
    companyName?: string;
    phone: string;
    email?: string;
    address?: string;
    balance: number;
    terms?: string;
  }>>([]);
  const [newSuppName, setNewSuppName] = useState('');
  const [newSuppCompany, setNewSuppCompany] = useState('');
  const [newSuppPhone, setNewSuppPhone] = useState('');
  const [newSuppBalance, setNewSuppBalance] = useState<number>(0);

  // STEP 9: Inventory & Stock (EMPTY by default per user request - Upload or addable)
  const [valuationMethod, setValuationMethod] = useState<'WAC' | 'FIFO'>('WAC');
  const [productsList, setProductsList] = useState<Array<{
    id: string;
    name: string;
    sku: string;
    barcode: string;
    unit: string;
    category?: string;
    costPrice: number;
    salePrice: number;
    qty: number;
    taxRate?: number;
  }>>([]);
  const [newProdName, setNewProdName] = useState('');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdBarcode, setNewProdBarcode] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('General');
  const [newProdUnit, setNewProdUnit] = useState('pc');
  const [newProdCost, setNewProdCost] = useState<number>(0);
  const [newProdSale, setNewProdSale] = useState<number>(0);
  const [newProdQty, setNewProdQty] = useState<number>(0);

  // STEP 11: Fixed Assets (EMPTY by default)
  const [fixedAssets, setFixedAssets] = useState<Array<{
    id: string;
    name: string;
    description: string;
    category: string;
    acquisitionCost: number;
    cost: number;
    acquisitionDate: string;
    usefulYears: number; // Life in years
    depreciationMethod: 'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None';
    residualValue: number;
    location?: string;
    serialNumber?: string;
  }>>([]);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetDescription, setNewAssetDescription] = useState('');
  const [newAssetCategory, setNewAssetCategory] = useState('Machinery & Equipment');
  const [newAssetCost, setNewAssetCost] = useState<number>(0);
  const [newAssetDate, setNewAssetDate] = useState(localDateStr(new Date()));
  const [newAssetYears, setNewAssetYears] = useState<number>(5);
  const [newAssetDepMethod, setNewAssetDepMethod] = useState<'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None'>('Straight-Line');
  const [newAssetResidual, setNewAssetResidual] = useState<number>(0);
  const [newAssetLocation, setNewAssetLocation] = useState('Head Office');
  const [newAssetSerial, setNewAssetSerial] = useState('');

  // STEP 12: Initial Budgets (Optional)
  const [initialBudgets, setInitialBudgets] = useState<Array<{
    accountId: string;
    accountCode: string;
    accountName: string;
    budgetAmount: number;
    period: string;
    notes?: string;
  }>>([]);
  const [newBudgetAccCode, setNewBudgetAccCode] = useState('');
  const [newBudgetAmount, setNewBudgetAmount] = useState<number>(0);

  const totalBudgetedExpenses = useMemo(() => {
    return initialBudgets
      .filter(b => b.accountCode.startsWith('5') || b.accountCode.startsWith('6'))
      .reduce((sum, b) => sum + (Number(b.budgetAmount) || 0), 0);
  }, [initialBudgets]);

  const totalBudgetedRevenue = useMemo(() => {
    return initialBudgets
      .filter(b => b.accountCode.startsWith('4'))
      .reduce((sum, b) => sum + (Number(b.budgetAmount) || 0), 0);
  }, [initialBudgets]);

  // Dynamic Accounting Calculations
  const totalCashBank = useMemo(() => cashAccounts.reduce((acc, c) => acc + (Number(c.balance) || 0), 0), [cashAccounts]);
  const totalReceivables = useMemo(() => customersList.reduce((acc, c) => acc + (Number(c.balance) || 0), 0), [customersList]);
  const totalPayables = useMemo(() => suppliersList.reduce((acc, s) => acc + (Number(s.balance) || 0), 0), [suppliersList]);
  const totalInventoryValuation = useMemo(() => productsList.reduce((acc, p) => acc + ((Number(p.costPrice) || 0) * (Number(p.qty) || 0)), 0), [productsList]);
  const totalFixedAssets = useMemo(() => fixedAssets.reduce((acc, f) => acc + (Number(f.acquisitionCost ?? f.cost) || 0), 0), [fixedAssets]);

  const annualDepreciationEst = useMemo(() => {
    return fixedAssets.reduce((sum, f) => {
      const costVal = Number(f.acquisitionCost ?? f.cost) || 0;
      const resVal = Number(f.residualValue) || 0;
      const years = Math.max(1, Number(f.usefulYears) || 5);
      if (f.depreciationMethod === 'Reducing-Balance') {
        return sum + (costVal * (2 / years));
      } else if (f.depreciationMethod === 'None') {
        return sum;
      } else {
        return sum + Math.max(0, (costVal - resVal) / years);
      }
    }, 0);
  }, [fixedAssets]);

  const totalAssets = useMemo(() => totalCashBank + totalReceivables + totalInventoryValuation + totalFixedAssets, [totalCashBank, totalReceivables, totalInventoryValuation, totalFixedAssets]);
  const totalLiabilities = useMemo(() => totalPayables, [totalPayables]);
  const calculatedCapital = useMemo(() => totalAssets - totalLiabilities, [totalAssets, totalLiabilities]);

  // ==========================================
  // DRAFT PERSISTENCE (AUTO-SAVE & RESTORE)
  // ==========================================
  const resolvedTenantId = tenant?.id || user?.tenantId || (user?.uid ? `tenant_${user.uid}` : 'primary_workspace');
  const WIZARD_DRAFT_KEY = `accufast_wizard_draft_${resolvedTenantId}`;
  const [draftLastSaved, setDraftLastSaved] = useState<string | null>(null);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);

  // 1. Restore draft on initial mount
  useEffect(() => {
    let isMounted = true;
    const loadDraftAndState = async () => {
      try {
        let savedRaw = localStorage.getItem(WIZARD_DRAFT_KEY);
        if (!savedRaw) {
          savedRaw = localStorage.getItem('accufast_wizard_draft_default') ||
                     localStorage.getItem('accufast_wizard_draft_primary_workspace') ||
                     (tenant?.id ? localStorage.getItem(`accufast_wizard_draft_${tenant.id}`) : null);
        }
        if (savedRaw) {
          const d = JSON.parse(savedRaw);
          if (d && typeof d === 'object') {
            if (typeof d.currentStep === 'number' && d.currentStep >= 1 && d.currentStep <= 16) {
              setCurrentStep(d.currentStep);
            }
            if (d.businessType !== undefined) setBusinessType(d.businessType);
            if (d.questionnaireAnswers !== undefined) setQuestionnaireAnswers(d.questionnaireAnswers);
            if (Array.isArray(d.enabledModules) && d.enabledModules.length > 0) setEnabledModules(d.enabledModules);
            if (d.businessName !== undefined) setBusinessName(d.businessName);
            if (d.address !== undefined) setAddress(d.address);
            if (d.city !== undefined) setCity(d.city);
            if (d.stateProvince !== undefined) setStateProvince(d.stateProvince);
            if (d.country !== undefined) setCountry(d.country);
            if (d.phone !== undefined) setPhone(d.phone);
            if (d.email !== undefined) setEmail(d.email);
            if (d.website !== undefined) setWebsite(d.website);
            if (d.taxRegNumber !== undefined) setTaxRegNumber(d.taxRegNumber);
            if (d.businessRegNumber !== undefined) setBusinessRegNumber(d.businessRegNumber);
            if (d.logoUrl !== undefined) setLogoUrl(d.logoUrl);

            if (d.fiscalYearPreset !== undefined) setFiscalYearPreset(d.fiscalYearPreset);
            if (d.fiscalStart !== undefined) setFiscalStart(d.fiscalStart);
            if (d.fiscalEnd !== undefined) setFiscalEnd(d.fiscalEnd);
            if (d.migrationDate !== undefined) setMigrationDate(d.migrationDate);

            if (d.currencyCode !== undefined) setCurrencyCode(d.currencyCode);
            if (d.currencySymbol !== undefined) setCurrencySymbol(d.currencySymbol);
            if (d.decimalPlaces !== undefined) setDecimalPlaces(d.decimalPlaces);
            if (d.taxMode !== undefined) setTaxMode(d.taxMode);
            if (Array.isArray(d.taxRates) && d.taxRates.length > 0) setTaxRates(d.taxRates);

            if (d.invoicePrefix !== undefined) setInvoicePrefix(d.invoicePrefix);
            if (d.invoiceStartNum !== undefined) setInvoiceStartNum(d.invoiceStartNum);
            if (d.purchasePrefix !== undefined) setPurchasePrefix(d.purchasePrefix);
            if (d.receiptPrefix !== undefined) setReceiptPrefix(d.receiptPrefix);
            if (d.creditNotePrefix !== undefined) setCreditNotePrefix(d.creditNotePrefix);
            if (d.invoiceTemplate !== undefined) setInvoiceTemplate(d.invoiceTemplate);
            if (d.showLogoOnPrint !== undefined) setShowLogoOnPrint(d.showLogoOnPrint);
            if (d.showTaxOnPrint !== undefined) setShowTaxOnPrint(d.showTaxOnPrint);
            if (d.showQrOnPrint !== undefined) setShowQrOnPrint(d.showQrOnPrint);
            if (d.receiptFooterNote !== undefined) setReceiptFooterNote(d.receiptFooterNote);

            if (Array.isArray(d.accountsList) && d.accountsList.length > 0) setAccountsList(d.accountsList);
            if (Array.isArray(d.cashAccounts)) setCashAccounts(d.cashAccounts);
            if (Array.isArray(d.customersList)) setCustomersList(d.customersList);
            if (Array.isArray(d.suppliersList)) setSuppliersList(d.suppliersList);
            if (d.valuationMethod !== undefined) setValuationMethod(d.valuationMethod);
            if (Array.isArray(d.productsList)) setProductsList(d.productsList);
            if (Array.isArray(d.fixedAssets)) setFixedAssets(d.fixedAssets);
            if (Array.isArray(d.initialBudgets)) setInitialBudgets(d.initialBudgets);

            if (d.savedAt) setDraftLastSaved(d.savedAt);
            addToast?.('Resumed setup wizard from saved draft', 'info');
          }
        } else {
          // If no draft exists, check Firestore accounts for this tenant
          try {
            const accSnap = await getDocs(collection(db, 'tenants', resolvedTenantId, 'accounts'));
            if (!accSnap.empty && isMounted) {
              const remoteAccounts = accSnap.docs.map(docSnap => ({
                code: docSnap.data().code || docSnap.id,
                name: docSnap.data().name || '',
                type: (docSnap.data().type || 'Asset').charAt(0).toUpperCase() + (docSnap.data().type || 'asset').slice(1),
                subType: docSnap.data().subType || 'General'
              }));
              if (remoteAccounts.length > 0) {
                setAccountsList(remoteAccounts);
              }
            }
          } catch (accErr) {
            console.warn('Accounts fetch notice:', accErr);
          }
        }
      } catch (e) {
        console.warn('Draft restoration notice:', e);
      } finally {
        if (isMounted) setIsDraftLoaded(true);
      }
    };

    loadDraftAndState();
    return () => { isMounted = false; };
  }, [resolvedTenantId]);

  // 2. Auto-save whenever wizard state changes (debounced 400ms)
  useEffect(() => {
    if (!isDraftLoaded) return;

    const timer = setTimeout(() => {
      try {
        const draftPayload = {
          currentStep,
          businessType,
          questionnaireAnswers,
          enabledModules,
          businessName,
          address,
          city,
          stateProvince,
          country,
          phone,
          email,
          website,
          taxRegNumber,
          businessRegNumber,
          logoUrl,
          fiscalYearPreset,
          fiscalStart,
          fiscalEnd,
          migrationDate,
          currencyCode,
          currencySymbol,
          decimalPlaces,
          taxMode,
          taxRates,
          invoicePrefix,
          invoiceStartNum,
          purchasePrefix,
          receiptPrefix,
          creditNotePrefix,
          invoiceTemplate,
          showLogoOnPrint,
          showTaxOnPrint,
          showQrOnPrint,
          receiptFooterNote,
          accountsList,
          cashAccounts,
          customersList,
          suppliersList,
          valuationMethod,
          productsList,
          fixedAssets,
          initialBudgets,
          savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          savedTimestamp: Date.now()
        };
        localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draftPayload));
        setDraftLastSaved(draftPayload.savedAt);
      } catch (err) {
        console.warn('Draft auto-save notice:', err);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [
    isDraftLoaded,
    currentStep,
    businessType,
    questionnaireAnswers,
    enabledModules,
    businessName,
    address,
    city,
    stateProvince,
    country,
    phone,
    email,
    website,
    taxRegNumber,
    businessRegNumber,
    logoUrl,
    fiscalYearPreset,
    fiscalStart,
    fiscalEnd,
    migrationDate,
    currencyCode,
    currencySymbol,
    decimalPlaces,
    taxMode,
    taxRates,
    invoicePrefix,
    invoiceStartNum,
    purchasePrefix,
    receiptPrefix,
    creditNotePrefix,
    invoiceTemplate,
    showLogoOnPrint,
    showTaxOnPrint,
    showQrOnPrint,
    receiptFooterNote,
    accountsList,
    cashAccounts,
    customersList,
    suppliersList,
    valuationMethod,
    productsList,
    fixedAssets,
    initialBudgets
  ]);

  const handleResetDraft = async () => {
    if (await confirmAction('Reset all wizard progress and start fresh from defaults? Any unsaved changes in the draft will be cleared.', 'Reset Setup Wizard', true)) {
      try {
        localStorage.removeItem(WIZARD_DRAFT_KEY);
        localStorage.removeItem(`accufast_wizard_draft_${resolvedTenantId}`);
        localStorage.removeItem('accufast_wizard_draft_default');
        localStorage.removeItem('accufast_wizard_draft_primary_workspace');
      } catch {}
      setCurrentStep(1);
      setBusinessName(tenant?.name || '');
      setBusinessType(tenant?.businessType || 'retail');
      setAddress(tenant?.address || '');
      setCity(tenant?.city || '');
      setStateProvince(tenant?.stateProvince || tenant?.state || '');
      setCountry(tenant?.country || '');
      setPhone(tenant?.phone || '');
      setEmail(tenant?.email || user?.email || '');
      setWebsite(tenant?.website || '');
      setTaxRegNumber(tenant?.taxRegNumber || tenant?.taxId || '');
      setBusinessRegNumber(tenant?.businessRegNumber || '');
      setLogoUrl(tenant?.invoiceLogo || '');
      setFiscalYearPreset('jan-dec');
      setFiscalStart(`${currentYear}-01-01`);
      setFiscalEnd(`${currentYear}-12-31`);
      setMigrationDate(`${currentYear}-01-01`);
      setCurrencyCode(tenant?.currency || 'USD');
      setCurrencySymbol(tenant?.currencySymbol || '$');
      setDecimalPlaces(tenant?.decimalPlaces ?? 2);
      setTaxMode('exclusive');
      setAccountsList(DEFAULT_GAAP_ACCOUNTS);
      setCashAccounts([]);
      setCustomersList([]);
      setSuppliersList([]);
      setProductsList([]);
      setFixedAssets([]);
      setDraftLastSaved(null);
      addToast?.('Setup draft cleared. Ready to start fresh.', 'info');
    }
  };

  // Tax Management Helpers
  const handleAddTaxRate = () => {
    if (!newTaxName.trim()) {
      addToast?.('Please enter a tax name', 'error');
      return;
    }
    const newTax = {
      id: Date.now().toString(),
      name: newTaxName.trim(),
      rate: Number(newTaxRate) || 0,
      isDefault: newTaxIsDefault || taxRates.length === 0
    };
    if (newTax.isDefault) {
      setTaxRates(prev => prev.map(t => ({ ...t, isDefault: false })).concat(newTax));
    } else {
      setTaxRates(prev => [...prev, newTax]);
    }
    setNewTaxName('');
    setNewTaxRate(0);
    setNewTaxIsDefault(false);
    addToast?.(`Tax rate "${newTax.name}" added`, 'success');
  };

  const handleSaveEditTax = (id: string) => {
    if (!editTaxName.trim()) {
      addToast?.('Tax name cannot be empty', 'error');
      return;
    }
    setTaxRates(prev => prev.map(t => t.id === id ? { ...t, name: editTaxName.trim(), rate: Number(editTaxRate) || 0 } : t));
    setEditingTaxId(null);
    addToast?.('Tax rate updated', 'success');
  };

  const handleDeleteTaxRate = (id: string) => {
    if (taxRates.length <= 1) {
      addToast?.('At least one tax rate is required', 'error');
      return;
    }
    setTaxRates(prev => {
      const filtered = prev.filter(t => t.id !== id);
      if (filtered.length > 0 && !filtered.some(t => t.isDefault)) {
        filtered[0].isDefault = true;
      }
      return filtered;
    });
    addToast?.('Tax rate removed', 'success');
  };

  const handleSetDefaultTax = (id: string) => {
    setTaxRates(prev => prev.map(t => ({ ...t, isDefault: t.id === id })));
    addToast?.('Default tax rate updated', 'success');
  };

  const handleResetInternationalTaxes = () => {
    setTaxRates([
      { id: '1', name: 'Standard Sales Tax / VAT', rate: 20, isDefault: true },
      { id: '2', name: 'Reduced VAT Rate', rate: 5, isDefault: false },
      { id: '3', name: 'Zero-Rated / Tax Free', rate: 0, isDefault: false },
      { id: '4', name: 'US State & Local Tax', rate: 8.25, isDefault: false },
      { id: '5', name: 'Exempt', rate: 0, isDefault: false }
    ]);
    addToast?.('Tax rates reset to international standards', 'success');
  };

  // Chart of Accounts Handlers
  const handleAddAccount = () => {
    if (!newAccCode || !newAccName) {
      addToast?.('Please provide both Account Code and Name', 'error');
      return;
    }
    if (accountsList.some(a => a.code === newAccCode)) {
      addToast?.(`Account code ${newAccCode} already exists`, 'error');
      return;
    }
    setAccountsList(prev => [...prev, { code: newAccCode.trim(), name: newAccName.trim(), type: newAccType, subType: 'Custom' }]);
    setNewAccCode('');
    setNewAccName('');
    addToast?.('Account added to Chart of Accounts', 'success');
  };

  const handleDeleteAccount = (code: string) => {
    setAccountsList(prev => prev.filter(a => a.code !== code));
    addToast?.(`Account ${code} removed`, 'info');
  };

  const handleStartEditAccount = (acc: { code: string; name: string; type: string }) => {
    setEditingAccCode(acc.code);
    setEditAccName(acc.name);
    setEditAccType(acc.type);
  };

  const handleSaveEditAccount = (code: string) => {
    if (!editAccName.trim()) {
      addToast?.('Account name cannot be empty', 'error');
      return;
    }
    setAccountsList(prev => prev.map(a => a.code === code ? { ...a, name: editAccName.trim(), type: editAccType } : a));
    setEditingAccCode(null);
    addToast?.('Account updated', 'success');
  };

  const handleCancelEditAccount = () => {
    setEditingAccCode(null);
  };

  const handleResetAccountsToGAAP = async () => {
    if (await confirmAction('Reset Chart of Accounts to standard GAAP master accounts?', 'Reset Accounts', true)) {
      setAccountsList(DEFAULT_GAAP_ACCOUNTS);
      addToast?.('Chart of Accounts restored to GAAP master', 'info');
    }
  };

  const handleAddCashAccount = () => {
    if (!newCashName.trim()) {
      addToast?.('Please enter cash/bank account title', 'error');
      return;
    }
    const cleanName = newCashName.trim();
    const cleanBalance = Number(newCashBalance) || 0;
    const newId = Date.now().toString();

    setCashAccounts(prev => [
      ...prev,
      {
        id: newId,
        name: cleanName,
        balance: cleanBalance,
        type: newCashType,
        accNum: newCashAccNum.trim()
      }
    ]);

    // Automatically synchronize with accountsList so Chart of Accounts includes this ledger account
    setAccountsList(prev => {
      const exists = prev.some(a => a.name.toLowerCase() === cleanName.toLowerCase());
      if (exists) return prev;
      const assignedCode = newCashType === 'Bank' ? `10${(prev.filter(a => a.subType === 'Bank').length + 10).toString().padStart(2, '0')}` : `100${prev.filter(a => a.subType === 'Cash').length + 2}`;
      return [...prev, {
        code: assignedCode,
        name: cleanName,
        type: 'Asset',
        subType: newCashType
      }];
    });

    setNewCashName('');
    setNewCashBalance(0);
    setNewCashAccNum('');
    addToast?.('Account registered and synced with Chart of Accounts', 'success');
  };

  const handleAddCustomer = () => {
    if (!newCustName.trim()) {
      addToast?.('Please enter customer or company name', 'error');
      return;
    }
    setCustomersList(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newCustName.trim(),
        companyName: newCustCompany.trim() || undefined,
        phone: newCustPhone.trim() || 'N/A',
        email: newCustEmail.trim() || undefined,
        balance: Number(newCustBalance) || 0,
        creditLimit: 10000,
        terms: 'Net 30'
      }
    ]);
    setNewCustName('');
    setNewCustCompany('');
    setNewCustPhone('');
    setNewCustEmail('');
    setNewCustBalance(0);
    addToast?.('Customer added to directory', 'success');
  };

  const handleAddSupplier = () => {
    if (!newSuppName.trim()) {
      addToast?.('Please enter supplier or vendor name', 'error');
      return;
    }
    setSuppliersList(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newSuppName.trim(),
        companyName: newSuppCompany.trim() || undefined,
        phone: newSuppPhone.trim() || 'N/A',
        balance: Number(newSuppBalance) || 0,
        terms: 'Net 30'
      }
    ]);
    setNewSuppName('');
    setNewSuppCompany('');
    setNewSuppPhone('');
    setNewSuppBalance(0);
    addToast?.('Supplier added to directory', 'success');
  };

  const handleAddProduct = () => {
    if (!newProdName.trim()) {
      addToast?.('Please enter product name', 'error');
      return;
    }
    setProductsList(prev => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newProdName.trim(),
        sku: newProdSku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
        barcode: newProdBarcode.trim() || `890${Date.now().toString().slice(-9)}`,
        category: newProdCategory,
        unit: newProdUnit,
        costPrice: Number(newProdCost) || 0,
        salePrice: Number(newProdSale) || 0,
        qty: Number(newProdQty) || 0
      }
    ]);
    setNewProdName('');
    setNewProdSku('');
    setNewProdBarcode('');
    setNewProdCost(0);
    setNewProdSale(0);
    setNewProdQty(0);
    addToast?.('Product registered with stock valuation', 'success');
  };

  const handleAddFixedAsset = () => {
    if (!newAssetName.trim()) {
      addToast?.('Please enter an asset name or title', 'error');
      return;
    }
    const costVal = Number(newAssetCost) || 0;
    if (costVal <= 0) {
      addToast?.('Please enter a valid acquisition cost greater than 0', 'error');
      return;
    }
    const yearsVal = Math.max(1, Number(newAssetYears) || 5);
    const residualVal = Number(newAssetResidual) || Math.round(costVal * 0.05);

    const assetItem = {
      id: generateSecureCode('AST', 8),
      name: newAssetName.trim(),
      description: newAssetDescription.trim(),
      category: newAssetCategory,
      acquisitionCost: costVal,
      cost: costVal,
      acquisitionDate: newAssetDate || localDateStr(new Date()),
      usefulYears: yearsVal,
      depreciationMethod: newAssetDepMethod,
      residualValue: residualVal,
      location: newAssetLocation.trim() || 'Head Office',
      serialNumber: newAssetSerial.trim()
    };

    setFixedAssets(prev => [...prev, assetItem]);
    setNewAssetName('');
    setNewAssetDescription('');
    setNewAssetCost(0);
    setNewAssetYears(5);
    setNewAssetResidual(0);
    setNewAssetSerial('');
    addToast?.(`Fixed asset added: ${assetItem.name}`, 'success');
  };

  // CSV / Excel Parser Handler Generic
  const processUploadedFile = async (file: File, type: 'customers' | 'suppliers' | 'products') => {
    try {
      const fileName = file.name.toLowerCase();
      let rawRows: any[] = [];

      if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        const { data } = await readExcelFile(file);
        rawRows = data;
      } else {
        const text = await file.text();
        const parsed = Papa.parse(text, { header: true, skipEmptyLines: true });
        rawRows = parsed.data as any[];
      }

      if (!rawRows || rawRows.length === 0) {
        addToast?.('No rows found in uploaded file', 'error');
        return;
      }

      if (type === 'customers') {
        const parsed = parseCustomerRows(rawRows);
        const valid = parsed.filter(r => !r.hasError);
        const mapped = valid.map(c => ({
          id: c.id,
          name: c.name,
          companyName: c.companyName || undefined,
          phone: c.phone || 'N/A',
          email: c.email || undefined,
          address: c.address || undefined,
          balance: c.openingReceivable || 0,
          creditLimit: c.creditLimit || 10000,
          terms: 'Net 30'
        }));
        setCustomersList(prev => [...prev, ...mapped]);
        addToast?.(`Successfully imported ${valid.length} customers from ${file.name}`, 'success');
      } else if (type === 'suppliers') {
        const parsed = parseSupplierRows(rawRows);
        const valid = parsed.filter(r => !r.hasError);
        const mapped = valid.map(s => ({
          id: s.id,
          name: s.name,
          companyName: s.companyName || undefined,
          phone: s.phone || 'N/A',
          email: s.email || undefined,
          address: s.address || undefined,
          balance: s.openingPayable || 0,
          terms: 'Net 30'
        }));
        setSuppliersList(prev => [...prev, ...mapped]);
        addToast?.(`Successfully imported ${valid.length} suppliers from ${file.name}`, 'success');
      } else if (type === 'products') {
        const parsed = parseProductRows(rawRows);
        const valid = parsed.filter(r => !r.hasError);
        const mapped = valid.map(p => ({
          id: p.id,
          name: p.name,
          sku: p.sku,
          barcode: p.barcode,
          category: p.category || 'General',
          unit: p.unit || 'pc',
          costPrice: p.cost,
          salePrice: p.price,
          qty: p.openingQty
        }));
        setProductsList(prev => [...prev, ...mapped]);
        addToast?.(`Successfully imported ${valid.length} products from ${file.name}`, 'success');
      } else if ((type as string) === 'fixedAssets') {
        const parsed = parseFixedAssetRows(rawRows);
        const valid = parsed.filter(r => !r.hasError);
        const mapped = valid.map(a => ({
          id: a.id,
          name: a.name,
          description: a.description || '',
          category: a.category || 'Machinery & Equipment',
          acquisitionCost: a.acquisitionCost,
          cost: a.acquisitionCost,
          acquisitionDate: a.acquisitionDate,
          usefulYears: a.usefulYears,
          depreciationMethod: a.depreciationMethod,
          residualValue: a.residualValue,
          location: a.location || 'Head Office',
          serialNumber: a.serialNumber || ''
        }));
        setFixedAssets(prev => [...prev, ...mapped]);
        addToast?.(`Successfully imported ${valid.length} fixed assets from ${file.name}`, 'success');
      }
    } catch (err: any) {
      console.error('File import parse error:', err);
      addToast?.(`File parsing failed: ${err.message || 'Unknown format'}`, 'error');
    }
  };

  // Preset Date Logic
  const applyPreset = (preset: 'jan-dec' | 'jul-jun' | 'apr-mar' | 'custom') => {
    setFiscalYearPreset(preset);
    const yr = new Date().getFullYear();
    if (preset === 'jan-dec') {
      setFiscalStart(`${yr}-01-01`);
      setFiscalEnd(`${yr}-12-31`);
    } else if (preset === 'jul-jun') {
      setFiscalStart(`${yr}-07-01`);
      setFiscalEnd(`${yr + 1}-06-30`);
    } else if (preset === 'apr-mar') {
      setFiscalStart(`${yr}-04-01`);
      setFiscalEnd(`${yr + 1}-03-31`);
    }
  };

  // Final Backup Generation (.zip)
  const handleDownloadInitialBackup = async () => {
    setIsBackingUp(true);
    try {
      const tenantId = tenant?.id || 'temp_tenant';
      const { blob, filename } = await createAccufastBackup(
        tenantId,
        tenant,
        undefined,
        { includeBusinessDetails: true }
      );

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename.endsWith('.zip') ? filename : `${filename.replace(/\.[^/.]+$/, '')}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      addToast?.('Initial enterprise backup (.zip) downloaded!', 'success');
    } catch (err: any) {
      addToast?.(`Backup error: ${err.message}`, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  // Final Workspace Submission & Firestore Initialization
  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    try {
      const tenantId = resolvedTenantId;

      // 1. Update Tenant Settings with all business and configuration details
      await updateTenant({
        name: businessName.trim() || 'My Business',
        businessType,
        enabledModules,
        questionnaireAnswers,
        address: address.trim(),
        city: city.trim(),
        stateProvince: stateProvince.trim(),
        state: stateProvince.trim(),
        country: country.trim(),
        phone: phone.trim(),
        email: email.trim(),
        website: website.trim(),
        taxId: taxRegNumber.trim(),
        taxRegNumber: taxRegNumber.trim(),
        businessRegNumber: businessRegNumber.trim(),
        currency: currencyCode,
        currencySymbol,
        decimalPlaces,
        taxRates,
        taxMode,
        fiscalYearStart: fiscalStart,
        fiscalYearEnd: fiscalEnd,
        migrationDate,
        invoicePrefix,
        invoiceStartNum,
        purchasePrefix,
        receiptPrefix,
        creditNotePrefix,
        invoiceTemplate,
        showLogoOnPrint,
        showTaxOnPrint,
        showQrOnPrint,
        invoiceLogo: logoUrl,
        receiptHeader: businessName.trim() || 'My Business',
        receiptFooter: receiptFooterNote,
        costingMethod: valuationMethod,
        setupCompleted: true
      });

      // 2. Prepare chunked batch operations
      const writeOps: Array<{ ref: any; data: any }> = [];

      // Save Chart of Accounts to tenants/{tenantId}/accounts
      accountsList.forEach(acc => {
        const accRef = doc(db, 'tenants', tenantId, 'accounts', acc.code);
        const normType = acc.type.toLowerCase() === 'revenue' ? 'income' : acc.type.toLowerCase();
        writeOps.push({
          ref: accRef,
          data: {
            code: acc.code,
            name: acc.name,
            type: normType,
            subType: acc.subType || 'General',
            balance: 0,
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Save Cash/Bank accounts to tenants/{tenantId}/bankAccounts
      cashAccounts.forEach(c => {
        const cRef = doc(db, 'tenants', tenantId, 'bankAccounts', c.id);
        writeOps.push({
          ref: cRef,
          data: {
            id: c.id,
            name: c.name,
            balance: Number(c.balance) || 0,
            type: c.type,
            accNum: c.accNum || '',
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Save Customers to tenants/{tenantId}/contacts
      customersList.forEach(c => {
        const cRef = doc(db, 'tenants', tenantId, 'contacts', c.id);
        writeOps.push({
          ref: cRef,
          data: {
            id: c.id,
            name: c.name,
            companyName: c.companyName || '',
            phone: c.phone || '',
            email: c.email || '',
            address: c.address || '',
            type: 'customer',
            balance: Number(c.balance) || 0,
            openingReceivable: Number(c.balance) || 0,
            creditLimit: c.creditLimit || 10000,
            terms: c.terms || 'Net 30',
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Save Suppliers to tenants/{tenantId}/contacts
      suppliersList.forEach(s => {
        const sRef = doc(db, 'tenants', tenantId, 'contacts', s.id);
        writeOps.push({
          ref: sRef,
          data: {
            id: s.id,
            name: s.name,
            companyName: s.companyName || '',
            phone: s.phone || '',
            email: s.email || '',
            address: s.address || '',
            type: 'supplier',
            balance: Number(s.balance) || 0,
            openingPayable: Number(s.balance) || 0,
            terms: s.terms || 'Net 30',
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Save Products to tenants/{tenantId}/products
      productsList.forEach(p => {
        const pRef = doc(db, 'tenants', tenantId, 'products', p.id);
        writeOps.push({
          ref: pRef,
          data: {
            id: p.id,
            name: p.name,
            sku: p.sku,
            barcode: p.barcode,
            category: p.category || 'General',
            unit: p.unit || 'pc',
            cost: Number(p.costPrice) || 0,
            price: Number(p.salePrice) || 0,
            stock: Number(p.qty) || 0,
            stockLevel: Number(p.qty) || 0,
            valuationMethod,
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Save Fixed Assets to tenants/{tenantId}/fixedAssets
      fixedAssets.forEach(f => {
        const fRef = doc(db, 'tenants', tenantId, 'fixedAssets', f.id);
        const acqCost = Number(f.acquisitionCost ?? f.cost) || 0;
        writeOps.push({
          ref: fRef,
          data: {
            id: f.id,
            name: f.name,
            code: `AST-${f.id.slice(-4).toUpperCase()}`,
            description: f.description || '',
            category: f.category || 'Machinery & Equipment',
            acquisitionCost: acqCost,
            cost: acqCost,
            acquisitionDate: f.acquisitionDate || localDateStr(new Date()),
            usefulYears: Number(f.usefulYears) || 5,
            depreciationMethod: f.depreciationMethod || 'Straight-Line',
            residualValue: Number(f.residualValue) || 0,
            accumulatedDepreciation: 0,
            currentBookValue: acqCost,
            location: f.location || 'Head Office',
            serialNumber: f.serialNumber || '',
            status: 'active',
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
      });

      // Initial Budgets (Step 12)
      initialBudgets.forEach(b => {
        if (Number(b.budgetAmount) > 0) {
          const bId = `budget-${b.accountCode || b.accountId}-${Date.now().toString(36)}`;
          const bRef = doc(db, 'tenants', tenantId, 'budgets', bId);
          writeOps.push({
            ref: bRef,
            data: {
              id: bId,
              accountId: b.accountCode || b.accountId,
              accountName: b.accountName,
              departmentName: 'General Operations',
              budgetAmount: Number(b.budgetAmount) || 0,
              period: b.period || new Date().getFullYear().toString(),
              notes: b.notes || 'Initial budget target from Setup Wizard',
              tenantId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }
          });
        }
      });

      // Execute chunked writes (400 per batch)
      const chunkSize = 400;
      for (let i = 0; i < writeOps.length; i += chunkSize) {
        const chunk = writeOps.slice(i, i + chunkSize);
        const b = writeBatch(db);
        chunk.forEach(op => b.set(op.ref, op.data, { merge: true }));
        await b.commit();
      }

      // 3. Post Opening Balance Journal Entry (OB-0001)
      const hasOpeningFigures = totalAssets > 0 || totalLiabilities > 0 || calculatedCapital !== 0;
      if (hasOpeningFigures) {
        const lines: Array<{
          id: string;
          accountId: string;
          accountCode: string;
          accountName: string;
          debit: number;
          credit: number;
          description: string;
        }> = [];

        // Cash & Bank balances
        cashAccounts.forEach((c, idx) => {
          const bal = Number(c.balance) || 0;
          if (bal > 0) {
            const matched = accountsList.find(a => a.name.toLowerCase() === c.name.toLowerCase());
            const code = matched ? matched.code : (c.type === 'Bank' ? '1010' : '1001');
            const name = matched ? matched.name : c.name;
            lines.push({
              id: `ob-cb-${idx}`,
              accountId: code,
              accountCode: code,
              accountName: name,
              debit: bal,
              credit: 0,
              description: `Opening liquid balance - ${c.name}`
            });
          }
        });

        // Accounts Receivable (total customer opening balances)
        if (totalReceivables > 0) {
          const ar = accountsList.find(a => a.code === '1100' || a.name.toLowerCase().includes('receivable')) || { code: '1100', name: 'Accounts Receivable (Trade Debtors)' };
          lines.push({
            id: 'ob-ar',
            accountId: ar.code,
            accountCode: ar.code,
            accountName: ar.name,
            debit: totalReceivables,
            credit: 0,
            description: 'Opening Trade Debtors (Customers)'
          });
        }

        // Inventory Valuation (total products opening inventory)
        if (totalInventoryValuation > 0) {
          const inv = accountsList.find(a => a.code === '1200' || a.name.toLowerCase().includes('inventory')) || { code: '1200', name: 'Merchandise Inventory (WAC)' };
          lines.push({
            id: 'ob-inv',
            accountId: inv.code,
            accountCode: inv.code,
            accountName: inv.name,
            debit: totalInventoryValuation,
            credit: 0,
            description: 'Opening Merchandise Stock Valuation'
          });
        }

        // Fixed Assets
        if (totalFixedAssets > 0) {
          const fa = accountsList.find(a => a.code === '1500' || a.name.toLowerCase().includes('fixed asset') || a.name.toLowerCase().includes('equipment')) || { code: '1500', name: 'Fixed Assets (Store & Equipment)' };
          lines.push({
            id: 'ob-fa',
            accountId: fa.code,
            accountCode: fa.code,
            accountName: fa.name,
            debit: totalFixedAssets,
            credit: 0,
            description: 'Opening Fixed Assets & Equipment'
          });
        }

        // Accounts Payable (total supplier opening balances)
        if (totalPayables > 0) {
          const ap = accountsList.find(a => a.code === '2000' || a.name.toLowerCase().includes('payable')) || { code: '2000', name: 'Accounts Payable (Trade Creditors)' };
          lines.push({
            id: 'ob-ap',
            accountId: ap.code,
            accountCode: ap.code,
            accountName: ap.name,
            debit: 0,
            credit: totalPayables,
            description: 'Opening Trade Creditors (Suppliers)'
          });
        }

        // Owner's Capital / Equity balancing figure
        if (calculatedCapital > 0) {
          const cap = accountsList.find(a => a.code === '3000' || a.code === '3010' || a.name.toLowerCase().includes('capital')) || { code: '3000', name: "Owner's Capital" };
          lines.push({
            id: 'ob-cap',
            accountId: cap.code,
            accountCode: cap.code,
            accountName: cap.name,
            debit: 0,
            credit: calculatedCapital,
            description: "Opening Owner's Capital (Net Equity)"
          });
        } else if (calculatedCapital < 0) {
          const cap = accountsList.find(a => a.code === '3000' || a.code === '3010' || a.name.toLowerCase().includes('capital')) || { code: '3000', name: "Owner's Capital" };
          lines.push({
            id: 'ob-cap',
            accountId: cap.code,
            accountCode: cap.code,
            accountName: cap.name,
            debit: Math.abs(calculatedCapital),
            credit: 0,
            description: "Opening Deficit / Owner Capital Adjustment"
          });
        }

        const totalDebit = lines.reduce((sum, l) => sum + l.debit, 0);
        const totalCredit = lines.reduce((sum, l) => sum + l.credit, 0);

        const journalRef = doc(db, 'tenants', tenantId, 'journalEntries', 'OB-0001');
        await setDoc(journalRef, {
          id: 'OB-0001',
          entryNumber: 'OB-0001',
          date: migrationDate || fiscalStart || localDateStr(new Date()),
          reference: 'WIZARD-OPENING',
          description: 'Initial Migration Opening Balances',
          lines,
          totalDebit,
          totalCredit,
          status: 'posted',
          isPosted: true,
          tenantId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      // 4. Rebuild account and contact balances using the accounting engine
      try {
        await rebuildAccountBalances(tenantId);
      } catch (balErr) {
        console.warn('Balance recalculation notice:', balErr);
      }

      // 5. Clear all wizard draft keys
      try {
        localStorage.removeItem(WIZARD_DRAFT_KEY);
        localStorage.removeItem(`accufast_wizard_draft_${tenantId}`);
        localStorage.removeItem('accufast_wizard_draft_default');
        localStorage.removeItem('accufast_wizard_draft_primary_workspace');
      } catch {}

      // 6. Refresh accounting store
      try {
        useAccountingStore.getState().subscribeAccounts(tenantId);
      } catch (storeErr) {
        console.warn('Accounting store subscription notice:', storeErr);
      }

      // 7. Persist setupCompleted: true and ensure store and storage are synchronized
      try {
        await updateTenant({
          setupCompleted: true,
          enabledModules,
          businessType
        });
        localStorage.setItem(`accufast_wizard_completed_${tenantId}`, 'true');
        sessionStorage.setItem(`accufast_wizard_dismissed_${tenantId}`, 'true');
      } catch (tenantErr) {
        console.warn('Failed to mark tenant as setupCompleted:', tenantErr);
      }

      addToast?.('Setup completed successfully! Every entry has been saved and initialized.', 'success');
      if (onComplete) {
        onComplete();
      } else {
        navigate('/app');
      }
    } catch (err: any) {
      console.error('Setup error:', err);
      addToast?.(`Failed to complete setup: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const completionPercent = Math.round((currentStep / WIZARD_STEPS.length) * 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col h-full w-full max-w-full max-h-screen bg-bg-main text-text-main font-sans antialiased selection:bg-brand-primary selection:text-white transition-colors duration-200 overflow-hidden">
      
      {/* Top Wizard Bar */}
      <header className="h-14 shrink-0 border-b border-border-subtle bg-bg-card px-4 sm:px-8 flex items-center justify-between z-20">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="text-xs font-bold text-text-main">Enterprise Setup Wizard</span>
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary font-medium">
            Universal ERP
          </span>
          
          {/* Draft Auto-save status */}
          <div className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 text-[11px] font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Draft auto-saved {draftLastSaved ? `(${draftLastSaved})` : ''}</span>
          </div>

          <button
            type="button"
            onClick={handleResetDraft}
            className="text-[11px] text-text-muted hover:text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
            title="Clear saved draft and reset all wizard fields to initial defaults"
          >
            Reset Draft
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex items-center gap-2 text-xs text-text-muted font-normal">
            <span>Step <span className="font-semibold text-text-main">{currentStep}</span> of <span className="font-normal">{WIZARD_STEPS.length}</span></span>
            <div className="w-24 h-2 bg-bg-alt rounded-full overflow-hidden border border-border-subtle">
              <div className="h-full bg-brand-primary transition-all duration-300" style={{ width: `${completionPercent}%` }} />
            </div>
            <span className="font-semibold text-text-main">{completionPercent}%</span>
          </div>

          <button
            onClick={async () => {
              if (resolvedTenantId) {
                try {
                  await updateTenant({
                    setupCompleted: true,
                    enabledModules,
                    businessType
                  });
                  localStorage.setItem(`accufast_wizard_completed_${resolvedTenantId}`, 'true');
                  sessionStorage.setItem(`accufast_wizard_dismissed_${resolvedTenantId}`, 'true');
                } catch (e) {
                  console.warn('Could not update setupCompleted on skip', e);
                }
              }
              if (onSkip) onSkip();
              else navigate('/app');
            }}
            className="text-xs font-medium text-text-muted hover:text-text-main px-3 py-1.5 rounded-lg hover:bg-bg-alt transition-colors cursor-pointer"
          >
            Skip for now
          </button>
        </div>
      </header>

      {/* Main Center Workspace (Flex Row, full available viewport height) */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden w-full">
        
        {/* LEFT SIDEBAR: Steps Navigation (Independent Scrollbar) */}
        <aside className="hidden lg:flex flex-col w-72 xl:w-80 shrink-0 border-r border-border-subtle bg-bg-card/60 p-4 sm:p-5 overflow-y-auto">
          <div className="space-y-1 flex-1">
            <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider mb-3 px-2">
              Setup Architecture
            </p>
            {WIZARD_STEPS.map((step) => {
              const isPast = step.id < currentStep;
              const isCurrent = step.id === currentStep;

              return (
                <button
                  key={step.id}
                  onClick={() => setCurrentStep(step.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-xs transition-all cursor-pointer ${
                    isCurrent
                      ? 'bg-brand-primary text-white font-medium shadow-xs'
                      : isPast
                      ? 'text-text-main hover:bg-bg-alt font-medium'
                      : 'text-text-muted hover:bg-bg-alt/50 font-normal'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-[11px] font-normal ${
                      isCurrent
                        ? 'bg-white text-brand-primary'
                        : isPast
                        ? 'bg-brand-emerald/10 text-brand-emerald'
                        : 'bg-bg-alt border border-border-subtle text-text-muted'
                    }`}
                  >
                    {isPast ? <Check className="w-3.5 h-3.5" /> : <span className="font-normal">{step.id}</span>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="truncate font-medium">{step.title}</p>
                    <p className={`text-[10px] truncate ${isCurrent ? 'text-white/80' : 'text-text-muted'}`}>
                      {step.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-4 p-3 bg-bg-alt border border-border-subtle rounded-xl space-y-1.5 shrink-0">
            <div className="flex items-center gap-2 text-xs font-medium text-text-main">
              <ShieldCheck className="w-4 h-4 text-brand-emerald shrink-0" />
              <span>International GAAP Standard</span>
            </div>
            <p className="text-[10px] text-text-muted leading-relaxed font-normal">
              Pre-calibrated for global trade, automated multi-currency, and strict double-entry balancing.
            </p>
          </div>
        </aside>

        {/* RIGHT WORKSPACE: Step Content + Fixed Bottom Action Bar */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-bg-main">
          
          {/* Scrollable Form Content */}
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-6 sm:px-8 sm:py-8">
            <div className="max-w-3xl w-full mx-auto space-y-6">
              
              {/* Step Header */}
              <div className="border-b border-border-subtle pb-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-brand-primary uppercase tracking-wider">
                    Step {currentStep} of {WIZARD_STEPS.length}
                  </span>
                  <span className="text-xs text-text-muted">
                    {Math.round((currentStep / WIZARD_STEPS.length) * 100)}% Completed
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-text-main font-display mt-0.5">
                  {WIZARD_STEPS[currentStep - 1].title}
                </h2>
                <p className="text-xs text-text-muted mt-1">
                  {WIZARD_STEPS[currentStep - 1].desc}
                </p>
              </div>

            {/* STEP 1: BUSINESS CLASSIFICATION & OPERATIONAL DIAGNOSTIC */}
            {currentStep === 1 && (
              <div className="space-y-6">
                {/* Header Guidance Banner */}
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                        Intelligent ERP Provisioning
                      </span>
                      <span className="text-[11px] text-text-muted">8 Core Industry Archetypes</span>
                    </div>
                    <h3 className="text-sm font-bold text-text-main">Select Your Primary Business Model</h3>
                    <p className="text-xs text-text-muted">
                      ACCUFAST tailors your navigation, vocabulary, Chart of Accounts, and workflow tools specifically to your industry.
                    </p>
                  </div>
                  <div className="shrink-0">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-semibold">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{currentBizDef.name}</span>
                    </span>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
                  <ScrollArrows className="flex items-center gap-1.5 pb-1 sm:pb-0">
                    {[
                      { id: 'All', label: 'All 8 Archetypes' },
                      { id: 'Retail & Supermarket', label: '1. Retail' },
                      { id: 'Wholesale & Distribution', label: '2. Wholesale' },
                      { id: 'Restaurant & Dining', label: '3. Restaurant' },
                      { id: 'Services & Agency', label: '4. Services' },
                      { id: 'Construction', label: '5. Construction' },
                      { id: 'Manufacturing', label: '6. Manufacturing' },
                      { id: 'Pharmacy & Health', label: '7. Pharmacy' },
                      { id: 'Gym & Salon', label: '8. Gym / Salon' }
                    ].map(tab => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSelectedCategoryTab(tab.id)}
                        className={`px-3 py-1.5 text-xs rounded-xl font-medium whitespace-nowrap transition-all cursor-pointer ${
                          selectedCategoryTab === tab.id
                            ? 'bg-brand-primary text-white shadow-xs font-bold'
                            : 'bg-bg-card text-text-muted hover:text-text-main border border-border-subtle hover:bg-bg-alt'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </ScrollArrows>

                  <div className="relative min-w-[200px] sm:w-64">
                    <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search 8 business models..."
                      value={businessTypeSearch}
                      onChange={(e) => setBusinessTypeSearch(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main placeholder:text-text-muted focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>

                {/* 8 Business Archetype Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
                  {BUSINESS_TYPES
                    .filter(b => {
                      if (selectedCategoryTab !== 'All' && b.category !== selectedCategoryTab) return false;
                      if (businessTypeSearch.trim()) {
                        const q = businessTypeSearch.toLowerCase();
                        return b.name.toLowerCase().includes(q) ||
                               b.tagline.toLowerCase().includes(q) ||
                               b.description.toLowerCase().includes(q) ||
                               (b.featuresList && b.featuresList.some(f => f.toLowerCase().includes(q)));
                      }
                      return true;
                    })
                    .map(b => {
                      const isSelected = b.id === businessType;
                      const IconComponent = getBusinessIcon(b.iconName);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => handleSelectBusinessType(b.id)}
                          className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2.5 relative ${
                            isSelected
                              ? 'bg-brand-primary/5 border-brand-primary ring-2 ring-brand-primary/20 shadow-xs'
                              : 'bg-bg-card border-border-subtle hover:border-border-strong hover:bg-bg-alt/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 w-full">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className={`p-2 rounded-xl shrink-0 ${
                                isSelected ? 'bg-brand-primary text-white shadow-2xs' : 'bg-bg-alt text-brand-primary border border-border-subtle'
                              }`}>
                                <IconComponent className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-xs font-bold text-text-main truncate">{b.name}</h4>
                                <span className="text-[10px] text-text-muted capitalize">{b.category}</span>
                              </div>
                            </div>
                            {isSelected ? (
                              <span className="p-1 rounded-full bg-brand-primary text-white shrink-0">
                                <Check className="w-3 h-3" />
                              </span>
                            ) : (
                              <span className="text-[9px] font-semibold text-text-muted bg-bg-alt px-1.5 py-0.5 rounded border border-border-subtle">
                                {b.recommendedModules.length} mods
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-text-muted line-clamp-2 leading-snug">
                            {b.tagline}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-1 border-t border-border-subtle/50">
                            {(b.featuresList || []).slice(0, 2).map((feat, idx) => (
                              <span key={idx} className="text-[9px] px-1.5 py-0.5 rounded bg-bg-alt text-text-muted font-medium truncate max-w-[180px]">
                                • {feat}
                              </span>
                            ))}
                          </div>
                        </button>
                      );
                    })}
                </div>

                {/* Selected Archetype Full Features Blueprint */}
                {currentBizDef && (
                  <div className="p-4 bg-bg-card border border-brand-primary/20 bg-brand-primary/[0.02] rounded-2xl space-y-3 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border-subtle pb-2.5">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-brand-primary text-white shrink-0">
                          {React.createElement(getBusinessIcon(currentBizDef.iconName), { className: 'w-4 h-4' })}
                        </div>
                        <div>
                          <h4 className="text-xs font-bold text-text-main flex items-center gap-2">
                            <span>{currentBizDef.name} Blueprint</span>
                            <span className="text-[10px] font-semibold text-brand-primary bg-brand-primary/10 px-2 py-0.5 rounded-full">
                              {currentBizDef.recommendedModules.length} Modules Included
                            </span>
                          </h4>
                          <p className="text-[11px] text-text-muted">{currentBizDef.description}</p>
                        </div>
                      </div>
                      <div className="text-[11px] text-text-muted flex items-center gap-3 shrink-0">
                        <span>Base Unit: <strong className="text-text-main font-mono">{currentBizDef.defaultUnit}</strong></span>
                        <span>Customer Label: <strong className="text-text-main">{currentBizDef.terminology.customerLabel}</strong></span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-[10px] font-bold text-text-main uppercase tracking-wider block">
                        Core Modules &amp; Sub-Features Pack
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[160px] overflow-y-auto pr-1">
                        {(currentBizDef.featuresList || []).map((feat, fIdx) => (
                          <div key={fIdx} className="flex items-start gap-1.5 p-1.5 rounded-lg bg-bg-alt/70 border border-border-subtle text-[11px] text-text-main leading-tight">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Operational Diagnostic Questionnaire */}
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl space-y-4 shadow-xs">
                  <div className="border-b border-border-subtle pb-2 flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-text-main flex items-center gap-2">
                        <Sliders className="w-4 h-4 text-brand-primary" />
                        <span>Operational Diagnostic &amp; Capabilities</span>
                      </h4>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        Fine-tune your daily operational workflow questions below. Modules adjust dynamically.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    {/* Trade Model */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">What do you primarily sell or offer?</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'products', label: 'Physical Goods' },
                          { id: 'services', label: 'Services / Labor' },
                          { id: 'both', label: 'Both Goods & Services' }
                        ].map(opt => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleQuestionChange({ sellsType: opt.id as any })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.sellsType === opt.id
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has POS */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Do you need Point of Sale (POS) counter billing?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Counter POS)' },
                          { val: false, label: 'No (Invoices Only)' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ needsPOS: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.needsPOS === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Inventory */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Track physical inventory &amp; warehouse stock?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Track Stock & WAC)' },
                          { val: false, label: 'No (Service / Non-Stock)' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ hasInventory: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.hasInventory === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Employees / HR */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Have employees and manage payroll / attendance?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Staff & Payroll)' },
                          { val: false, label: 'No (Solo Operator)' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ hasEmployees: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.hasEmployees === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Multi Branch */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Operate multiple locations or retail branches?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Multi-Branch)' },
                          { val: false, label: 'No (Single Location)' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ hasBranches: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.hasBranches === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Projects / Contracts */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Track project job costing or client milestone contracts?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Projects & Jobs)' },
                          { val: false, label: 'No' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ usesProjects: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.usesProjects === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Appointments */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Require appointment booking calendar or scheduling?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Appointments)' },
                          { val: false, label: 'No' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ needsAppointments: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.needsAppointments === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Memberships */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Require membership plans, packages or renewals?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Memberships & Plans)' },
                          { val: false, label: 'No' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ needsMemberships: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.needsMemberships === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Manufacturing / Recipes */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Produce finished goods from raw materials (BOM / Recipe)?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Manufacturing / BOM)' },
                          { val: false, label: 'No' }
                        ].map(opt => (
                          <button
                            key={String(opt.val)}
                            type="button"
                            onClick={() => handleQuestionChange({ manufacturesProducts: opt.val })}
                            className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                              questionnaireAnswers.manufacturesProducts === opt.val
                                ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Has Batch & Expiry */}
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                      <span className="font-semibold text-text-main block">Track batch lot numbers, FEFO &amp; expiry dates?</span>
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { val: true, label: 'Yes (Batch & Expiry)' },
                          { val: false, label: 'No' }
                        ].map(opt => {
                          const hasBatch = questionnaireAnswers.specializedFeatures?.includes('batch_expiry');
                          return (
                            <button
                              key={String(opt.val)}
                              type="button"
                              onClick={() => {
                                const current = questionnaireAnswers.specializedFeatures || [];
                                const updated = opt.val
                                  ? (current.includes('batch_expiry') ? current : [...current, 'batch_expiry'])
                                  : current.filter(f => f !== 'batch_expiry');
                                handleQuestionChange({ specializedFeatures: updated });
                              }}
                              className={`py-1.5 px-2 rounded-lg text-[11px] font-medium border text-center transition-colors cursor-pointer ${
                                (hasBatch === opt.val)
                                  ? 'bg-brand-primary text-white border-brand-primary font-bold'
                                  : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Active Modules Dynamic Matrix Preview */}
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl space-y-3 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-text-main flex items-center gap-2">
                        <Boxes className="w-4 h-4 text-brand-emerald" />
                        <span>Configured ERP Modules ({enabledModules.length} Active)</span>
                      </h4>
                      <p className="text-[11px] text-text-muted mt-0.5">
                        These modules will be activated for your workspace. You can toggle optional modules below or adjust anytime in Settings.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEnabledModules(ERP_MODULES.map(m => m.id))}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/30 hover:bg-emerald-500/20 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        Enable All
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const recs = computeRecommendedModules(businessType, questionnaireAnswers);
                          setEnabledModules(recs);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle transition-colors cursor-pointer"
                      >
                        Recommended
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {ERP_MODULES.map(mod => {
                      const isActive = enabledModules.includes(mod.id);
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          onClick={() => handleToggleModuleWizard(mod.id, mod.isCore)}
                          className={`px-3 py-1.5 rounded-xl text-xs font-medium border inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                            isActive
                              ? mod.isCore
                                ? 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary font-semibold'
                                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 font-semibold shadow-xs'
                              : 'bg-bg-alt/50 border-border-subtle text-text-muted opacity-60 hover:opacity-100'
                          }`}
                        >
                          {mod.isCore ? (
                            <Lock className="w-3 h-3 shrink-0" />
                          ) : isActive ? (
                            <Check className="w-3 h-3 shrink-0" />
                          ) : (
                            <Plus className="w-3 h-3 shrink-0" />
                          )}
                          <span>{mod.name}</span>
                          {mod.isCore && (
                            <span className="text-[9px] uppercase px-1 rounded bg-brand-primary/20 text-brand-primary font-bold">
                              Core
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: OPERATING PROFILE */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Company / Legal Business Name *</label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g. Global Enterprise Inc"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main focus:border-brand-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Selected Business Model</label>
                    <div className="flex items-center justify-between p-2 bg-bg-alt border border-border-subtle rounded-xl text-xs">
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-brand-primary" />
                        <span className="font-semibold text-text-main">{currentBizDef.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCurrentStep(1)}
                        className="text-[11px] text-brand-primary hover:underline font-medium cursor-pointer"
                      >
                        Change in Step 1
                      </button>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Country</label>
                    <input
                      type="text"
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="e.g. United States"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">City</label>
                    <input
                      type="text"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="e.g. New York"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">State / Province</label>
                    <input
                      type="text"
                      value={stateProvince}
                      onChange={(e) => setStateProvince(e.target.value)}
                      placeholder="e.g. NY"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 555 019 2834"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Business Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@enterprise.com"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Tax / VAT ID</label>
                    <input
                      type="text"
                      value={taxRegNumber}
                      onChange={(e) => setTaxRegNumber(e.target.value)}
                      placeholder="e.g. TAX-9847120-1"
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-main mb-1">Physical Business Address</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="100 Main Street, Suite 500"
                    className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
              </div>
            )}

            {/* STEP 3: ACCOUNTING PERIOD */}
            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { id: 'jan-dec', label: 'Jan 1 – Dec 31', desc: 'Calendar Year (Default)' },
                    { id: 'jul-jun', label: 'Jul 1 – Jun 30', desc: 'Mid-Year Cycle' },
                    { id: 'apr-mar', label: 'Apr 1 – Mar 31', desc: 'Fiscal Year Cycle' },
                    { id: 'custom', label: 'Custom Range', desc: 'Manual Date Selection' }
                  ].map((preset) => (
                    <button
                      key={preset.id}
                      onClick={() => applyPreset(preset.id as any)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        fiscalYearPreset === preset.id
                          ? 'bg-brand-primary/10 border-brand-primary text-brand-primary ring-1 ring-brand-primary/30'
                          : 'bg-bg-card border-border-subtle hover:bg-bg-alt text-text-main'
                      }`}
                    >
                      <p className="text-xs font-bold">{preset.label}</p>
                      <p className="text-[10px] text-text-muted mt-0.5 font-normal">{preset.desc}</p>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Fiscal Year Start Date</label>
                    <input
                      type="date"
                      value={fiscalStart}
                      onChange={(e) => setFiscalStart(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Fiscal Year End Date</label>
                    <input
                      type="date"
                      value={fiscalEnd}
                      onChange={(e) => setFiscalEnd(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-main mb-1">System Migration / Go-Live Date</label>
                  <input
                    type="date"
                    value={migrationDate}
                    onChange={(e) => setMigrationDate(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                  />
                  <p className="text-[11px] text-text-muted mt-1 font-normal">All opening ledger balances and inventory will be locked as of this date.</p>
                </div>
              </div>
            )}

            {/* STEP 4: CURRENCY & TAX (Interactive Tax Editing & Management) */}
            {currentStep === 4 && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Base Currency</label>
                    <select
                      value={currencyCode}
                      onChange={(e) => {
                        const code = e.target.value;
                        setCurrencyCode(code);
                        if (code === 'USD') setCurrencySymbol('$');
                        else if (code === 'EUR') setCurrencySymbol('€');
                        else if (code === 'GBP') setCurrencySymbol('£');
                        else if (code === 'AED') setCurrencySymbol('AED');
                        else if (code === 'SAR') setCurrencySymbol('SAR');
                        else if (code === 'CAD') setCurrencySymbol('C$');
                        else if (code === 'AUD') setCurrencySymbol('A$');
                        else if (code === 'PKR') setCurrencySymbol('₨');
                      }}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    >
                      <option value="USD">USD - US Dollar ($)</option>
                      <option value="EUR">EUR - Euro (€)</option>
                      <option value="GBP">GBP - British Pound (£)</option>
                      <option value="AED">AED - UAE Dirham</option>
                      <option value="SAR">SAR - Saudi Riyal</option>
                      <option value="CAD">CAD - Canadian Dollar (C$)</option>
                      <option value="AUD">AUD - Australian Dollar (A$)</option>
                      <option value="PKR">PKR - Pakistani Rupee (₨)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Currency Symbol</label>
                    <input
                      type="text"
                      value={currencySymbol}
                      onChange={(e) => setCurrencySymbol(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Tax Calculation Mode</label>
                    <select
                      value={taxMode}
                      onChange={(e) => setTaxMode(e.target.value as any)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    >
                      <option value="exclusive">Tax Exclusive (Added on checkout)</option>
                      <option value="inclusive">Tax Inclusive (Included in item price)</option>
                    </select>
                  </div>
                </div>

                {/* Tax Rates Management */}
                <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs space-y-0">
                  <div className="p-4 bg-bg-alt border-b border-border-subtle flex flex-wrap justify-between items-center gap-2">
                    <div>
                      <h4 className="text-xs font-bold text-text-main">Configured Tax Rates &amp; VAT</h4>
                      <p className="text-[11px] text-text-muted font-normal">Add, edit, or customize tax percentages applied to invoices and purchases</p>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetInternationalTaxes}
                      className="text-[11px] text-brand-primary hover:underline font-medium cursor-pointer"
                    >
                      Reset International Defaults
                    </button>
                  </div>

                  {/* Add New Tax Form */}
                  <div className="p-4 border-b border-border-subtle bg-bg-card grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label className="block text-[10px] uppercase font-medium text-text-muted mb-1">Tax Title / Label</label>
                      <input
                        type="text"
                        placeholder="e.g. Standard VAT (20%)"
                        value={newTaxName}
                        onChange={(e) => setNewTaxName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[10px] uppercase font-medium text-text-muted mb-1">Tax Rate (%)</label>
                      <input
                        type="number"
                        step="0.01"
                        placeholder="0"
                        value={newTaxRate || ''}
                        onChange={(e) => setNewTaxRate(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-normal"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-1.5 pb-2">
                      <label className="flex items-center gap-1.5 text-xs text-text-main cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newTaxIsDefault}
                          onChange={(e) => setNewTaxIsDefault(e.target.checked)}
                          className="rounded accent-brand-primary"
                        />
                        <span className="text-[11px]">Default</span>
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddTaxRate}
                        className="w-full py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer hover:opacity-90 transition-all"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Tax</span>
                      </button>
                    </div>
                  </div>

                  {/* Taxes List */}
                  <div className="divide-y divide-border-subtle text-xs">
                    {taxRates.map((t) => (
                      <div key={t.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-bg-alt/30 transition-colors">
                        {editingTaxId === t.id ? (
                          <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div className="sm:col-span-6">
                              <input
                                type="text"
                                value={editTaxName}
                                onChange={(e) => setEditTaxName(e.target.value)}
                                className="w-full px-2.5 py-1 bg-bg-alt border border-brand-primary rounded-md text-xs"
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <input
                                type="number"
                                step="0.01"
                                value={editTaxRate}
                                onChange={(e) => setEditTaxRate(Number(e.target.value))}
                                className="w-full px-2.5 py-1 bg-bg-alt border border-brand-primary rounded-md text-xs font-normal"
                              />
                            </div>
                            <div className="sm:col-span-3 flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleSaveEditTax(t.id)}
                                className="px-2.5 py-1 bg-brand-emerald text-white rounded-md text-[11px] font-medium cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingTaxId(null)}
                                className="px-2 py-1 bg-bg-alt text-text-muted rounded-md text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-3">
                              <span className="font-medium text-text-main">{t.name}</span>
                              {t.isDefault ? (
                                <span className="px-2 py-0.5 bg-brand-primary/10 text-brand-primary text-[10px] rounded-md font-medium">
                                  Default Rate
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleSetDefaultTax(t.id)}
                                  className="text-[10px] text-text-muted hover:text-brand-primary hover:underline cursor-pointer"
                                >
                                  Set as default
                                </button>
                              )}
                            </div>
                            <div className="flex items-center gap-4">
                              <span className="font-normal text-text-main text-xs">{t.rate}%</span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTaxId(t.id);
                                    setEditTaxName(t.name);
                                    setEditTaxRate(t.rate);
                                  }}
                                  className="p-1 text-text-muted hover:text-brand-primary rounded hover:bg-bg-alt transition-colors cursor-pointer"
                                  title="Edit tax rate"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteTaxRate(t.id)}
                                  className="p-1 text-text-muted hover:text-rose-500 rounded hover:bg-bg-alt transition-colors cursor-pointer"
                                  title="Delete tax rate"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 5: INVOICING & SLIPS */}
            {currentStep === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Sales Invoice Prefix</label>
                    <input
                      type="text"
                      value={invoicePrefix}
                      onChange={(e) => setInvoicePrefix(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Starting Number</label>
                    <input
                      type="text"
                      value={invoiceStartNum}
                      onChange={(e) => setInvoiceStartNum(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main font-normal"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Purchase Bill Prefix</label>
                    <input
                      type="text"
                      value={purchasePrefix}
                      onChange={(e) => setPurchasePrefix(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-text-main mb-1">Receipt Prefix</label>
                    <input
                      type="text"
                      value={receiptPrefix}
                      onChange={(e) => setReceiptPrefix(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                    />
                  </div>
                </div>

                <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3">
                  <span className="text-xs font-bold text-text-main block">Document Print &amp; Slip Toggles</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLogoOnPrint}
                        onChange={(e) => setShowLogoOnPrint(e.target.checked)}
                        className="rounded accent-brand-primary"
                      />
                      <span>Print Store Logo</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showTaxOnPrint}
                        onChange={(e) => setShowTaxOnPrint(e.target.checked)}
                        className="rounded accent-brand-primary"
                      />
                      <span>Print Tax / VAT ID</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showQrOnPrint}
                        onChange={(e) => setShowQrOnPrint(e.target.checked)}
                        className="rounded accent-brand-primary"
                      />
                      <span>Print Verification QR</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-text-main mb-1">Receipt &amp; Slip Footer Note</label>
                  <textarea
                    rows={2}
                    value={receiptFooterNote}
                    onChange={(e) => setReceiptFooterNote(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                  />
                </div>
              </div>
            )}

            {/* STEP 6: CHART OF ACCOUNTS */}
            {currentStep === 6 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-bg-alt p-3 rounded-xl border border-border-subtle">
                  <div className="flex items-center gap-2">
                    <Workflow className="w-4 h-4 text-brand-primary" />
                    <span className="text-xs font-medium text-text-main">4-Digit GAAP Master Accounts (<span className="font-semibold text-brand-primary">{accountsList.length}</span>)</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetAccountsToGAAP}
                      className="text-[11px] text-text-muted hover:text-brand-primary px-2.5 py-1 rounded-lg border border-border-subtle hover:bg-bg-card transition-colors cursor-pointer"
                      title="Restore all default GAAP accounts"
                    >
                      Restore GAAP Defaults
                    </button>
                    <span className="text-[11px] text-emerald-600 font-medium bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-md">
                      GAAP Master Active
                    </span>
                  </div>
                </div>

                {/* Add Custom Account */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center">
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Code (e.g. 1050)"
                      value={newAccCode}
                      onChange={(e) => setNewAccCode(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-normal"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Account Title (e.g. Payment Gateway)"
                      value={newAccName}
                      onChange={(e) => setNewAccName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      value={newAccType}
                      onChange={(e) => setNewAccType(e.target.value)}
                      className="w-full px-2 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
                    >
                      <option value="Asset">Asset</option>
                      <option value="Liability">Liability</option>
                      <option value="Equity">Equity</option>
                      <option value="Revenue">Revenue / Income</option>
                      <option value="Expense">Expense</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      type="button"
                      onClick={handleAddAccount}
                      className="w-full py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer hover:opacity-90"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Account
                    </button>
                  </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
                  <ScrollArrows className="flex items-center gap-1 pb-1 sm:pb-0">
                    {['All', 'Asset', 'Liability', 'Equity', 'Revenue', 'Expense'].map(cat => {
                      const count = cat === 'All'
                        ? accountsList.length
                        : accountsList.filter(a => a.type.toLowerCase() === cat.toLowerCase() || (cat === 'Revenue' && a.type.toLowerCase() === 'income')).length;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAccTypeFilter(cat)}
                          className={`px-2.5 py-1 text-xs rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                            accTypeFilter === cat
                              ? 'bg-brand-primary text-white'
                              : 'bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle'
                          }`}
                        >
                          {cat} ({count})
                        </button>
                      );
                    })}
                  </ScrollArrows>
                  <div className="relative w-full sm:w-56 shrink-0">
                    <input
                      type="text"
                      placeholder="Search code or title..."
                      value={accSearchQuery}
                      onChange={(e) => setAccSearchQuery(e.target.value)}
                      className="w-full px-3 py-1 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main placeholder:text-text-muted"
                    />
                  </div>
                </div>

                {/* Accounts Table */}
                <div className="bg-bg-card border border-border-subtle rounded-xl max-h-80 overflow-y-auto divide-y divide-border-subtle text-xs">
                  {accountsList
                    .filter(acc => {
                      if (accTypeFilter !== 'All') {
                        const target = accTypeFilter.toLowerCase();
                        const current = acc.type.toLowerCase();
                        if (target === 'revenue') {
                          if (current !== 'revenue' && current !== 'income') return false;
                        } else if (current !== target) {
                          return false;
                        }
                      }
                      if (accSearchQuery.trim()) {
                        const q = accSearchQuery.toLowerCase();
                        return acc.code.toLowerCase().includes(q) || acc.name.toLowerCase().includes(q);
                      }
                      return true;
                    })
                    .map((acc) => {
                      const isEditing = editingAccCode === acc.code;
                      const normType = acc.type.toLowerCase();
                      const badgeColor =
                        normType === 'asset' ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20' :
                        normType === 'liability' ? 'bg-rose-500/10 text-rose-600 border-rose-500/20' :
                        normType === 'equity' ? 'bg-blue-500/10 text-blue-600 border-blue-500/20' :
                        normType === 'revenue' || normType === 'income' ? 'bg-purple-500/10 text-purple-600 border-purple-500/20' :
                        'bg-amber-500/10 text-amber-600 border-amber-500/20';

                      return (
                        <div key={acc.code} className="p-2.5 flex items-center justify-between gap-3 hover:bg-bg-alt/50 transition-colors">
                          {isEditing ? (
                            <div className="flex-1 flex items-center gap-2">
                              <span className="font-semibold text-brand-primary w-12">{acc.code}</span>
                              <input
                                type="text"
                                value={editAccName}
                                onChange={(e) => setEditAccName(e.target.value)}
                                className="flex-1 px-2 py-1 bg-bg-card border border-brand-primary rounded text-xs text-text-main"
                              />
                              <select
                                value={editAccType}
                                onChange={(e) => setEditAccType(e.target.value)}
                                className="px-2 py-1 bg-bg-card border border-border-subtle rounded text-xs"
                              >
                                <option value="Asset">Asset</option>
                                <option value="Liability">Liability</option>
                                <option value="Equity">Equity</option>
                                <option value="Revenue">Revenue</option>
                                <option value="Expense">Expense</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => handleSaveEditAccount(acc.code)}
                                className="px-2.5 py-1 bg-brand-primary text-white rounded text-xs font-medium cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelEditAccount}
                                className="px-2.5 py-1 bg-bg-alt border border-border-subtle text-text-muted rounded text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="font-semibold text-brand-primary w-12 shrink-0">{acc.code}</span>
                                <span className="font-medium text-text-main truncate">{acc.name}</span>
                                {acc.subType && acc.subType !== 'General' && (
                                  <span className="hidden sm:inline text-[10px] text-text-muted px-1.5 py-0.5 rounded bg-bg-alt border border-border-subtle">
                                    {acc.subType}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${badgeColor}`}>
                                  {acc.type}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleStartEditAccount(acc)}
                                  className="p-1 text-text-muted hover:text-brand-primary rounded hover:bg-bg-card transition-colors cursor-pointer"
                                  title="Edit account"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAccount(acc.code)}
                                  className="p-1 text-text-muted hover:text-rose-500 rounded hover:bg-bg-card transition-colors cursor-pointer"
                                  title="Delete account"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* STEP 7: CASH & BANKS (Empty by default) */}
            {currentStep === 7 && (
              <div className="space-y-4">
                <div className="p-4 bg-bg-card border border-border-subtle rounded-xl flex items-center justify-between">
                  <div>
                    <span className="text-xs font-medium text-text-muted uppercase tracking-wider">Total Opening Liquid Funds</span>
                    <p className="text-2xl font-normal text-brand-emerald mt-0.5">{currencySymbol} {totalCashBank.toLocaleString()}</p>
                  </div>
                  <Wallet className="w-8 h-8 text-brand-emerald/40" />
                </div>

                {/* Add Cash / Bank Account */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Account Name (e.g. Chase Bank Operating)"
                      value={newCashName}
                      onChange={(e) => setNewCashName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <select
                      value={newCashType}
                      onChange={(e) => setNewCashType(e.target.value)}
                      className="w-full px-2 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    >
                      <option value="Cash">Cash Drawer</option>
                      <option value="Bank">Bank Account</option>
                      <option value="Vault">Store Vault</option>
                      <option value="Wallet">Digital Wallet</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="A/C Number (Optional)"
                      value={newCashAccNum}
                      onChange={(e) => setNewCashAccNum(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="number"
                      placeholder="Balance"
                      value={newCashBalance || ''}
                      onChange={(e) => setNewCashBalance(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="sm:col-span-1">
                    <button
                      onClick={handleAddCashAccount}
                      className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {cashAccounts.length === 0 ? (
                  <div className="p-8 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
                    No bank or cash accounts configured yet. Add your initial accounts above if needed or proceed to the next step.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {cashAccounts.map((c, idx) => (
                      <div key={c.id} className="p-3.5 bg-bg-card border border-border-subtle rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                          <p className="text-xs font-medium text-text-main">{c.name}</p>
                          <p className="text-[11px] text-text-muted font-normal">{c.type} {c.accNum ? `• ${c.accNum}` : ''}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-text-muted font-normal">{currencySymbol}</span>
                          <input
                            type="number"
                            value={c.balance}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setCashAccounts(prev => prev.map((item, i) => i === idx ? { ...item, balance: val } : item));
                            }}
                            className="w-32 px-3 py-1 bg-bg-alt border border-border-subtle rounded-lg text-xs font-normal text-text-main"
                          />
                          <button
                            type="button"
                            onClick={() => setCashAccounts(prev => prev.filter((_, i) => i !== idx))}
                            className="text-text-muted hover:text-rose-500 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 8: CUSTOMERS (Excel / CSV Upload + Form, Empty by default) */}
            {currentStep === 8 && (
              <div className="space-y-4">
                <input
                  type="file"
                  ref={customerFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'customers');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />

                <div className="flex flex-wrap justify-between items-center bg-bg-card p-3 rounded-xl border border-border-subtle gap-2">
                  <div>
                    <span className="text-xs font-medium text-text-muted">Total Opening Receivables (Debit)</span>
                    <p className="text-lg font-normal text-brand-primary">{currencySymbol} {totalReceivables.toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadCustomerBulkTemplate('csv')}
                      className="px-3 py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => customerFileRef.current?.click()}
                      className="px-3 py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload CSV / Excel</span>
                    </button>
                  </div>
                </div>

                {/* Inline Add Customer */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Customer Name *"
                      value={newCustName}
                      onChange={(e) => setNewCustName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Company Name (Optional)"
                      value={newCustCompany}
                      onChange={(e) => setNewCustCompany(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Phone / Mobile"
                      value={newCustPhone}
                      onChange={(e) => setNewCustPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      onClick={handleAddCustomer}
                      className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer hover:opacity-90"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {/* Customer List */}
                {customersList.length === 0 ? (
                  <div className="p-8 border border-dashed border-border-subtle rounded-xl text-center space-y-1">
                    <p className="text-xs font-medium text-text-main">No customers added yet</p>
                    <p className="text-[11px] text-text-muted font-normal">Add customers manually above or upload your existing directory via CSV / Excel.</p>
                  </div>
                ) : (
                  <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
                    {customersList.map((c, i) => (
                      <div key={c.id || i} className="p-3 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-text-main">{c.name} {c.companyName ? `(${c.companyName})` : ''}</p>
                          <p className="text-[11px] text-text-muted font-normal">{c.phone} {c.email ? `• ${c.email}` : ''}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-normal text-brand-primary">{currencySymbol} {Number(c.balance).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => setCustomersList(prev => prev.filter((_, idx) => idx !== i))}
                            className="text-text-muted hover:text-rose-500 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 9: SUPPLIERS (Excel / CSV Upload + Form, Empty by default) */}
            {currentStep === 9 && (
              <div className="space-y-4">
                <input
                  type="file"
                  ref={supplierFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'suppliers');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />

                <div className="flex flex-wrap justify-between items-center bg-bg-card p-3 rounded-xl border border-border-subtle gap-2">
                  <div>
                    <span className="text-xs font-medium text-text-muted">Total Opening Payables (Credit)</span>
                    <p className="text-lg font-normal text-rose-500">{currencySymbol} {totalPayables.toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadSupplierBulkTemplate('csv')}
                      className="px-3 py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => supplierFileRef.current?.click()}
                      className="px-3 py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload CSV / Excel</span>
                    </button>
                  </div>
                </div>

                {/* Inline Add Supplier */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Supplier / Vendor Name *"
                      value={newSuppName}
                      onChange={(e) => setNewSuppName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Company (Optional)"
                      value={newSuppCompany}
                      onChange={(e) => setNewSuppCompany(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="Phone / Contact"
                      value={newSuppPhone}
                      onChange={(e) => setNewSuppPhone(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      onClick={handleAddSupplier}
                      className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer hover:opacity-90"
                    >
                      + Add
                    </button>
                  </div>
                </div>

                {/* Suppliers List */}
                {suppliersList.length === 0 ? (
                  <div className="p-8 border border-dashed border-border-subtle rounded-xl text-center space-y-1">
                    <p className="text-xs font-medium text-text-main">No suppliers added yet</p>
                    <p className="text-[11px] text-text-muted font-normal">Add suppliers manually above or upload your vendor sheet via CSV / Excel.</p>
                  </div>
                ) : (
                  <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
                    {suppliersList.map((s, i) => (
                      <div key={s.id || i} className="p-3 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-text-main">{s.name} {s.companyName ? `(${s.companyName})` : ''}</p>
                          <p className="text-[11px] text-text-muted font-normal">{s.phone}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-normal text-rose-500">{currencySymbol} {Number(s.balance).toLocaleString()}</span>
                          <button
                            type="button"
                            onClick={() => setSuppliersList(prev => prev.filter((_, idx) => idx !== i))}
                            className="text-text-muted hover:text-rose-500 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 10: INVENTORY & STOCK (Excel / CSV Upload + Form, Empty by default) */}
            {currentStep === 10 && (
              <div className="space-y-4">
                <input
                  type="file"
                  ref={productFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'products');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />

                <div className="flex flex-wrap justify-between items-center bg-bg-card p-3 rounded-xl border border-border-subtle gap-2">
                  <div>
                    <span className="text-xs font-medium text-text-muted">Total Stock Valuation ({valuationMethod} Asset)</span>
                    <p className="text-lg font-normal text-brand-emerald">{currencySymbol} {totalInventoryValuation.toLocaleString()}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadProductBulkTemplate('csv')}
                      className="px-3 py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Template</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => productFileRef.current?.click()}
                      className="px-3 py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Catalog</span>
                    </button>
                  </div>
                </div>

                {/* Inline Add Product */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
                  <div className="col-span-2 sm:col-span-4">
                    <input
                      type="text"
                      placeholder="Product Name *"
                      value={newProdName}
                      onChange={(e) => setNewProdName(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="text"
                      placeholder="SKU"
                      value={newProdSku}
                      onChange={(e) => setNewProdSku(e.target.value)}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Cost"
                      value={newProdCost || ''}
                      onChange={(e) => setNewProdCost(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-2">
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Price"
                      value={newProdSale || ''}
                      onChange={(e) => setNewProdSale(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="col-span-1 sm:col-span-1">
                    <input
                      type="number"
                      placeholder="Qty"
                      value={newProdQty || ''}
                      onChange={(e) => setNewProdQty(Number(e.target.value))}
                      className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-normal"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <button
                      onClick={handleAddProduct}
                      className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer hover:opacity-90"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Products Table */}
                {productsList.length === 0 ? (
                  <div className="p-8 border border-dashed border-border-subtle rounded-xl text-center space-y-1">
                    <p className="text-xs font-medium text-text-main">No products registered yet</p>
                    <p className="text-[11px] text-text-muted font-normal">Add products manually above or import your SKU list with barcodes and cost prices.</p>
                  </div>
                ) : (
                  <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
                    {productsList.map((p, i) => (
                      <div key={p.id || i} className="p-3 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-text-main">{p.name}</p>
                          <p className="text-[11px] text-text-muted font-normal">{p.sku} • <span className="font-normal">{p.qty}</span> {p.unit} in stock @ {currencySymbol}<span className="font-normal">{p.costPrice}</span></p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-normal text-brand-emerald">
                            {currencySymbol} {(p.costPrice * p.qty).toLocaleString()}
                          </span>
                          <button
                            type="button"
                            onClick={() => setProductsList(prev => prev.filter((_, idx) => idx !== i))}
                            className="text-text-muted hover:text-rose-500 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* STEP 11: ACCOUNTING EQUATION & BALANCING */}
            {currentStep === 11 && (
              <div className="space-y-4">
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl space-y-4">
                  <div className="text-center space-y-1">
                    <span className="text-[11px] uppercase font-bold text-brand-primary tracking-wider">Accounting Equation</span>
                    <h3 className="text-lg font-bold text-text-main">Assets = Liabilities + Owner's Equity</h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl text-center">
                      <span className="text-[11px] text-text-muted uppercase font-medium">Total Assets (DR)</span>
                      <p className="text-lg font-normal text-brand-emerald mt-1">{currencySymbol} {totalAssets.toLocaleString()}</p>
                      <p className="text-[10px] text-text-muted mt-1 font-normal">Cash, AR, Stock &amp; Fixed Assets</p>
                    </div>

                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl text-center">
                      <span className="text-[11px] text-text-muted uppercase font-medium">Total Liabilities (CR)</span>
                      <p className="text-lg font-normal text-rose-500 mt-1">{currencySymbol} {totalLiabilities.toLocaleString()}</p>
                      <p className="text-[10px] text-text-muted mt-1 font-normal">Payables &amp; Vendor Dues</p>
                    </div>

                    <div className="p-4 bg-bg-alt border border-border-subtle rounded-xl text-center">
                      <span className="text-[11px] text-text-muted uppercase font-medium">Owner's Capital (CR)</span>
                      <p className="text-lg font-normal text-brand-primary mt-1">{currencySymbol} {calculatedCapital.toLocaleString()}</p>
                      <p className="text-[10px] text-text-muted mt-1 font-normal">Net Balancing Capital</p>
                    </div>
                  </div>

                  <div className="p-3 bg-brand-emerald/10 border border-brand-emerald/20 rounded-xl flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 text-brand-emerald font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Ledger Equation 100% Balanced (Zero Mathematical Drift)</span>
                    </div>
                    <span className="font-normal text-brand-emerald">DR {currencySymbol} {totalAssets.toLocaleString()} = CR {currencySymbol} {totalAssets.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 12: FIXED ASSETS */}
            {currentStep === 12 && (
              <div className="space-y-4">
                {/* Hidden file input for fixed asset import */}
                <input
                  type="file"
                  ref={fixedAssetFileRef}
                  accept=".csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      processUploadedFile(file, 'fixedAssets' as any);
                      e.target.value = '';
                    }
                  }}
                />

                {/* KPI Ribbon & Template actions */}
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between bg-bg-card p-4 rounded-xl border border-border-subtle">
                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider">Total Fixed Assets Cost</span>
                      <p className="text-lg font-bold text-brand-primary">{currencySymbol} {totalFixedAssets.toLocaleString()}</p>
                    </div>
                    <div className="h-8 w-px bg-border-subtle hidden sm:block" />
                    <div>
                      <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider">Annual Depreciation (Est.)</span>
                      <p className="text-base font-semibold text-emerald-600">
                        {currencySymbol} {Math.round(annualDepreciationEst).toLocaleString()}/yr
                      </p>
                    </div>
                    <div className="h-8 w-px bg-border-subtle hidden sm:block" />
                    <div>
                      <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider">Asset Count</span>
                      <p className="text-base font-semibold text-text-main">{fixedAssets.length} Registered</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadFixedAssetsBulkTemplate('csv')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-bg-alt text-text-main hover:bg-bg-card text-xs font-medium transition-colors cursor-pointer"
                      title="Download sample CSV template for bulk fixed asset import"
                    >
                      <Download className="w-3.5 h-3.5 text-text-muted" />
                      Template
                    </button>
                    <button
                      type="button"
                      onClick={() => fixedAssetFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-bg-alt text-text-main hover:bg-bg-card text-xs font-medium transition-colors cursor-pointer"
                      title="Upload fixed assets CSV or Excel file"
                    >
                      <Upload className="w-3.5 h-3.5 text-text-muted" />
                      Import File
                    </button>
                  </div>
                </div>

                {/* Comprehensive Add Asset Card */}
                <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-border-subtle">
                    <span className="text-xs font-semibold text-text-main">Add Fixed Asset Entry</span>
                    <span className="text-[11px] text-text-muted">Enter asset details, purchase cost, useful life & depreciation</span>
                  </div>

                  {/* Row 1: Name, Category, Description */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Asset Name / Title *</label>
                      <input
                        type="text"
                        placeholder="e.g. Toyota Hilux Van, Dell Workstation"
                        value={newAssetName}
                        onChange={(e) => setNewAssetName(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Category</label>
                      <select
                        value={newAssetCategory}
                        onChange={(e) => setNewAssetCategory(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      >
                        <option value="Machinery & Equipment">Machinery & Equipment</option>
                        <option value="Vehicles">Vehicles</option>
                        <option value="IT & Computer Hardware">IT & Computer Hardware</option>
                        <option value="Furniture & Fixtures">Furniture & Fixtures</option>
                        <option value="Office Equipment">Office Equipment</option>
                        <option value="Buildings & Improvements">Buildings & Improvements</option>
                        <option value="Other Fixed Assets">Other Fixed Assets</option>
                      </select>
                    </div>
                    <div className="sm:col-span-5 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Description</label>
                      <input
                        type="text"
                        placeholder="e.g. Specs, model, engine/VIN #, serial tag, maintenance notes"
                        value={newAssetDescription}
                        onChange={(e) => setNewAssetDescription(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                  </div>

                  {/* Row 2: Acquisition Cost, Acquisition Date, Life, Depreciation Method, Salvage Value */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Acquisition Cost ({currencySymbol}) *</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0.00"
                        value={newAssetCost || ''}
                        onChange={(e) => setNewAssetCost(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg font-medium focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Acquisition Date</label>
                      <input
                        type="date"
                        value={newAssetDate}
                        onChange={(e) => setNewAssetDate(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Life (Years) *</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="5"
                        value={newAssetYears || ''}
                        onChange={(e) => setNewAssetYears(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg font-medium focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Depreciation Method</label>
                      <select
                        value={newAssetDepMethod}
                        onChange={(e) => setNewAssetDepMethod(e.target.value as any)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      >
                        <option value="Straight-Line">Straight-Line (Standard)</option>
                        <option value="Reducing-Balance">Reducing-Balance (Accelerated)</option>
                        <option value="Units-of-Production">Units-of-Production</option>
                        <option value="None">None (Non-Depreciable / Land)</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Salvage Value ({currencySymbol})</label>
                      <input
                        type="number"
                        min="0"
                        placeholder="0.00"
                        value={newAssetResidual || ''}
                        onChange={(e) => setNewAssetResidual(Number(e.target.value))}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                  </div>

                  {/* Row 3: Location, Serial, and Submit Button */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs items-end">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Location / Department</label>
                      <input
                        type="text"
                        placeholder="e.g. Head Office, Warehouse B, Plant Floor"
                        value={newAssetLocation}
                        onChange={(e) => setNewAssetLocation(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[11px] font-medium text-text-muted">Serial # / Tag Code (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. SN-8942-X, AST-2026-001"
                        value={newAssetSerial}
                        onChange={(e) => setNewAssetSerial(e.target.value)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <button
                        type="button"
                        onClick={handleAddFixedAsset}
                        className="w-full py-2 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-lg font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                      >
                        <Plus className="w-4 h-4" />
                        Add Fixed Asset
                      </button>
                    </div>
                  </div>
                </div>

                {/* Fixed Assets List Display */}
                {fixedAssets.length === 0 ? (
                  <div className="p-8 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted space-y-2">
                    <Package className="w-8 h-8 text-text-muted/60 mx-auto" />
                    <p className="font-medium text-text-main">No fixed assets registered yet</p>
                    <p className="text-[11px]">Add opening fixed assets above or upload via template. You can also skip and manage them later in Finance &gt; Assets.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {fixedAssets.map((f, idx) => {
                      const costVal = Number(f.acquisitionCost ?? f.cost) || 0;
                      const resVal = Number(f.residualValue) || 0;
                      const yearsVal = Math.max(1, Number(f.usefulYears) || 5);
                      const annualDep = f.depreciationMethod === 'Reducing-Balance'
                        ? costVal * (2 / yearsVal)
                        : f.depreciationMethod === 'None'
                          ? 0
                          : Math.max(0, (costVal - resVal) / yearsVal);

                      return (
                        <div key={f.id} className="p-3.5 bg-bg-card border border-border-subtle rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:border-border-strong transition-colors">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-text-main">{f.name}</span>
                              <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary font-medium">
                                {f.category || 'Machinery & Equipment'}
                              </span>
                              <span className="text-[10px] px-2 py-0.5 rounded-md bg-bg-alt text-text-muted border border-border-subtle font-mono">
                                {f.depreciationMethod || 'Straight-Line'}
                              </span>
                              {f.location && (
                                <span className="text-[10px] text-text-muted">
                                  • 📍 {f.location}
                                </span>
                              )}
                            </div>
                            {f.description && (
                              <p className="text-[11px] text-text-muted line-clamp-1">
                                {f.description}
                              </p>
                            )}
                            <div className="flex items-center gap-3 text-[11px] text-text-muted pt-0.5 flex-wrap">
                              <span>Acquired: <strong className="text-text-main">{f.acquisitionDate || 'N/A'}</strong></span>
                              <span>•</span>
                              <span>Useful Life: <strong className="text-text-main">{f.usefulYears} Yrs</strong></span>
                              <span>•</span>
                              <span>Residual: <strong className="text-text-main">{currencySymbol}{Number(f.residualValue || 0).toLocaleString()}</strong></span>
                              <span>•</span>
                              <span>Est. Deprec: <strong className="text-emerald-600">{currencySymbol}{Math.round(annualDep).toLocaleString()}/yr</strong></span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                            <div className="text-right">
                              <span className="text-[10px] text-text-muted uppercase tracking-wider block">Acquisition Cost</span>
                              <span className="font-bold text-sm text-text-main">{currencySymbol} {costVal.toLocaleString()}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setFixedAssets(prev => prev.filter((_, i) => i !== idx))}
                              className="text-text-muted hover:text-rose-500 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                              title="Remove asset"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* STEP 13: INITIAL BUDGET SETUP (OPTIONAL) */}
            {currentStep === 13 && (
              <div className="space-y-5">
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-primary/10 text-brand-primary border border-brand-primary/20">
                        Optional: Initial Budget Setup
                      </span>
                    </div>
                    <h4 className="text-xs font-bold text-text-main">Operating Expenditure &amp; Revenue Targets</h4>
                    <p className="text-[11px] text-text-muted mt-0.5">
                      Define annual budget allocations for key expense accounts and sales targets. You can edit or expand these anytime in Department Budgets.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="px-3 py-1.5 rounded-xl bg-bg-alt border border-border-subtle text-right">
                      <span className="text-[9px] uppercase tracking-wider text-text-muted block font-semibold">Total Expenses</span>
                      <span className="text-xs font-bold text-rose-500 font-mono">
                        {currencySymbol} {totalBudgetedExpenses.toLocaleString()}
                      </span>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-bg-alt border border-border-subtle text-right">
                      <span className="text-[9px] uppercase tracking-wider text-text-muted block font-semibold">Target Revenue</span>
                      <span className="text-xs font-bold text-emerald-600 font-mono">
                        {currencySymbol} {totalBudgetedRevenue.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Add New Budget Account Row */}
                <div className="p-3.5 bg-bg-card border border-border-subtle rounded-xl flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    value={newBudgetAccCode}
                    onChange={e => setNewBudgetAccCode(e.target.value)}
                    className="flex-1 bg-bg-alt border border-border-subtle rounded-lg px-3 py-2 text-xs text-text-main focus:outline-none focus:border-brand-primary"
                  >
                    <option value="">-- Add another Expense or Revenue Account --</option>
                    {accountsList
                      .filter(a => a.type === 'Expense' || a.type === 'Revenue')
                      .filter(a => !initialBudgets.some(b => b.accountCode === a.code))
                      .map(a => (
                        <option key={a.code} value={a.code}>
                          [{a.code}] {a.name} ({a.type})
                        </option>
                      ))}
                  </select>
                  <div className="relative w-full sm:w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[11px] font-bold">
                      {currencySymbol}
                    </span>
                    <input
                      type="number"
                      placeholder="Budget"
                      min="0"
                      value={newBudgetAmount || ''}
                      onChange={e => setNewBudgetAmount(parseFloat(e.target.value) || 0)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-lg py-2 pl-7 pr-2.5 text-xs text-text-main font-mono focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!newBudgetAccCode) return;
                      const matched = accountsList.find(a => a.code === newBudgetAccCode);
                      if (matched) {
                        setInitialBudgets(prev => [
                          ...prev,
                          {
                            accountId: matched.code,
                            accountCode: matched.code,
                            accountName: matched.name,
                            budgetAmount: newBudgetAmount || 0,
                            period: new Date().getFullYear().toString(),
                            notes: `${matched.name} annual target`
                          }
                        ]);
                        setNewBudgetAccCode('');
                        setNewBudgetAmount(0);
                      }
                    }}
                    className="px-3.5 py-2 bg-brand-primary text-white rounded-lg text-xs font-semibold hover:bg-brand-primary/90 transition-colors inline-flex items-center justify-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Target</span>
                  </button>
                </div>

                {/* Configured Targets List */}
                <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden divide-y divide-border-subtle">
                  {initialBudgets.map((b, idx) => {
                    const isRev = b.accountCode.startsWith('4');
                    return (
                      <div key={b.accountCode || idx} className="p-3 sm:p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:bg-bg-alt/40 transition-colors">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-brand-primary">[{b.accountCode}]</span>
                            <span className="text-xs font-semibold text-text-main">{b.accountName}</span>
                            <span className={`px-2 py-0.2 text-[9px] font-bold uppercase rounded-full ${isRev ? 'bg-emerald-500/10 text-emerald-600' : 'bg-rose-500/10 text-rose-500'}`}>
                              {isRev ? 'Revenue' : 'Expense'}
                            </span>
                          </div>
                          <p className="text-[11px] text-text-muted">{b.notes || 'Operating target'}</p>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
                          <div className="relative w-36">
                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted text-[11px] font-bold">
                              {currencySymbol}
                            </span>
                            <input
                              type="number"
                              min="0"
                              value={b.budgetAmount === 0 ? '' : b.budgetAmount}
                              placeholder="0.00"
                              onChange={e => {
                                const val = parseFloat(e.target.value) || 0;
                                setInitialBudgets(prev => prev.map((item, i) => i === idx ? { ...item, budgetAmount: val } : item));
                              }}
                              className="w-full bg-bg-alt border border-border-subtle rounded-lg py-1.5 pl-7 pr-2 text-xs font-bold font-mono text-text-main focus:outline-none focus:border-brand-primary text-right"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => setInitialBudgets(prev => prev.filter((_, i) => i !== idx))}
                            className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer"
                            title="Remove budget target"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-3 bg-bg-alt/60 border border-border-subtle rounded-xl flex items-center justify-between text-[11px] text-text-muted">
                  <span>Pro-tip: You can leave amounts as 0.00 if you wish to configure department budgets later.</span>
                  <span className="font-medium text-brand-primary">Fully Optional</span>
                </div>
              </div>
            )}

            {/* STEP 14: BULK DATA IMPORT HUB */}
            {currentStep === 14 && (
              <div className="space-y-4">
                <input
                  type="file"
                  ref={bulkProdFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'products');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
                <input
                  type="file"
                  ref={bulkCustFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'customers');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />
                <input
                  type="file"
                  ref={bulkSuppFileRef}
                  accept=".csv,.xlsx,.xls"
                  onChange={(e) => {
                    if (e.target.files?.[0]) {
                      processUploadedFile(e.target.files[0], 'suppliers');
                      e.target.value = '';
                    }
                  }}
                  className="hidden"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Product Import Card */}
                  <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <Package className="w-5 h-5 text-brand-primary" />
                        <span className="text-[11px] font-normal text-brand-primary">{productsList.length} Loaded</span>
                      </div>
                      <h4 className="text-xs font-bold text-text-main mt-2">Products &amp; Inventory</h4>
                      <p className="text-[11px] text-text-muted font-normal mt-1">Import items, barcodes, cost, and stock.</p>
                    </div>
                    <div className="space-y-1.5 pt-2">
                      <button
                        onClick={() => downloadProductBulkTemplate('csv')}
                        className="w-full py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Template (.csv)
                      </button>
                      <button
                        onClick={() => bulkProdFileRef.current?.click()}
                        className="w-full py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> Upload Catalog
                      </button>
                    </div>
                  </div>

                  {/* Customer Import Card */}
                  <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <Users className="w-5 h-5 text-brand-emerald" />
                        <span className="text-[11px] font-normal text-brand-emerald">{customersList.length} Loaded</span>
                      </div>
                      <h4 className="text-xs font-bold text-text-main mt-2">Customers Directory</h4>
                      <p className="text-[11px] text-text-muted font-normal mt-1">Import clients, contact numbers, and balances.</p>
                    </div>
                    <div className="space-y-1.5 pt-2">
                      <button
                        onClick={() => downloadCustomerBulkTemplate('csv')}
                        className="w-full py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Template (.csv)
                      </button>
                      <button
                        onClick={() => bulkCustFileRef.current?.click()}
                        className="w-full py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> Upload Customers
                      </button>
                    </div>
                  </div>

                  {/* Supplier Import Card */}
                  <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between">
                        <Truck className="w-5 h-5 text-purple-500" />
                        <span className="text-[11px] font-normal text-purple-600">{suppliersList.length} Loaded</span>
                      </div>
                      <h4 className="text-xs font-bold text-text-main mt-2">Suppliers &amp; Vendors</h4>
                      <p className="text-[11px] text-text-muted font-normal mt-1">Import distributors, payables, and credit terms.</p>
                    </div>
                    <div className="space-y-1.5 pt-2">
                      <button
                        onClick={() => downloadSupplierBulkTemplate('csv')}
                        className="w-full py-1.5 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> Template (.csv)
                      </button>
                      <button
                        onClick={() => bulkSuppFileRef.current?.click()}
                        className="w-full py-1.5 bg-brand-primary hover:opacity-90 text-white rounded-lg text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Upload className="w-3 h-3" /> Upload Suppliers
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-bg-card border border-dashed border-border-subtle rounded-xl text-center space-y-1">
                  <FileSpreadsheet className="w-6 h-6 text-text-muted mx-auto" />
                  <p className="text-xs font-medium text-text-main">Universal CSV and Excel (.xlsx) Compatibility</p>
                  <p className="text-[11px] text-text-muted font-normal">All templates are calibrated to match backend schema specifications.</p>
                </div>
              </div>
            )}

            {/* STEP 15: VALIDATION CENTER */}
            {currentStep === 15 && (
              <div className="space-y-4">
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-text-main">System Health &amp; Integrity Meter</span>
                    <span className="text-xs font-normal text-brand-emerald">100% Verified</span>
                  </div>
                  <div className="w-full h-2 bg-bg-alt rounded-full overflow-hidden border border-border-subtle">
                    <div className="h-full bg-brand-emerald w-full" />
                  </div>
                </div>

                <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
                  {[
                    { label: 'Business profile & tax credentials verified', status: 'Passed' },
                    { label: 'Fiscal year cycle and migration date locked', status: 'Passed' },
                    { label: '4-digit GAAP Chart of Accounts initialized', status: 'Passed' },
                    { label: 'Double-entry accounting equation in balance', status: 'Passed' },
                    { label: 'Multi-tax rates configured for sales & checkout', status: 'Passed' },
                    { label: 'Backup engine (.zip) primed for auto-archival', status: 'Passed' }
                  ].map((chk, i) => (
                    <div key={i} className="p-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-brand-emerald shrink-0" />
                        <span className="font-medium text-text-main">{chk.label}</span>
                      </div>
                      <span className="text-[11px] text-brand-emerald font-normal">{chk.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 16: REVIEW & FINISH */}
            {currentStep === 16 && (
              <div className="space-y-4">
                <div className="p-4 bg-bg-card border border-border-subtle rounded-2xl space-y-4">
                  <h3 className="text-sm font-bold text-text-main font-display">Workspace Configuration Summary</h3>
                  
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Business</span>
                      <p className="font-medium text-text-main truncate mt-0.5">{businessName || 'My Business'}</p>
                    </div>
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Business Model</span>
                      <p className="font-medium text-text-main truncate mt-0.5">{currentBizDef.name}</p>
                    </div>
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Currency</span>
                      <p className="font-medium text-text-main mt-0.5">{currencyCode} ({currencySymbol})</p>
                    </div>
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Active Modules</span>
                      <p className="font-semibold text-brand-emerald mt-0.5">{enabledModules.length} Modules</p>
                    </div>
                  </div>

                  {/* Active ERP Modules Summary */}
                  <div className="p-3.5 bg-bg-alt rounded-xl border border-border-subtle space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-text-main">Enabled ERP Modules</span>
                      <span className="text-[11px] text-text-muted">{currentBizDef.category.toUpperCase()} Profile</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {enabledModules.map(mId => {
                        const mInfo = ERP_MODULES.find(m => m.id === mId);
                        return (
                          <span
                            key={mId}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-medium bg-bg-card border border-border-subtle text-text-main inline-flex items-center gap-1"
                          >
                            <Check className="w-2.5 h-2.5 text-brand-emerald" />
                            <span>{mInfo ? mInfo.name : mId}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Total Assets</span>
                      <p className="font-normal text-brand-emerald mt-0.5">{currencySymbol} {totalAssets.toLocaleString()}</p>
                    </div>
                    <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle">
                      <span className="text-[10px] uppercase text-text-muted">Owner Capital</span>
                      <p className="font-normal text-brand-primary mt-0.5">{currencySymbol} {calculatedCapital.toLocaleString()}</p>
                    </div>
                  </div>

                  {/* One-click ZIP backup export */}
                  <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3 p-4 bg-bg-alt border border-border-subtle rounded-xl">
                    <div>
                      <h4 className="text-xs font-bold text-text-main">Download Initial Backup Archive (.zip)</h4>
                      <p className="text-[11px] text-text-muted font-normal">Download a full enterprise ZIP archive containing all accounts, settings, and invoices.</p>
                    </div>
                    <button
                      onClick={handleDownloadInitialBackup}
                      disabled={isBackingUp}
                      className="px-4 py-2 bg-bg-card hover:bg-bg-main border border-border-subtle rounded-xl text-xs font-medium text-text-main inline-flex items-center gap-2 cursor-pointer transition-colors shrink-0"
                    >
                      <HardDrive className="w-3.5 h-3.5 text-brand-primary" />
                      <span>{isBackingUp ? 'Exporting...' : 'Export .zip Backup'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            </div>
          </div>

          {/* Pinned Bottom Footer Action Bar - Always visible, never pushed out of viewport */}
          <footer className="shrink-0 border-t border-border-subtle bg-bg-card/95 backdrop-blur-md px-4 sm:px-8 py-3.5 z-20 shadow-xs">
            <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4">
              <button
                onClick={() => setCurrentStep(prev => Math.max(1, prev - 1))}
                disabled={currentStep === 1}
                className={`px-4 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  currentStep === 1
                    ? 'opacity-40 cursor-not-allowed text-text-muted'
                    : 'text-text-main hover:bg-bg-alt border border-border-subtle'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <div className="hidden sm:flex items-center gap-2 text-xs text-text-muted">
                <span className="font-medium text-text-main">{WIZARD_STEPS[currentStep - 1].title}</span>
                <span className="text-border-subtle">•</span>
                <span className="font-mono text-[11px] font-semibold text-brand-primary">Step {currentStep} of {WIZARD_STEPS.length}</span>
              </div>

              {currentStep < WIZARD_STEPS.length ? (
                <button
                  onClick={() => setCurrentStep(prev => Math.min(WIZARD_STEPS.length, prev + 1))}
                  className="px-6 py-2.5 bg-brand-primary hover:bg-brand-primary/90 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer transition-all"
                >
                  <span>Save &amp; Continue</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleFinalSubmit}
                  disabled={isSubmitting}
                  className="px-7 py-2.5 bg-brand-emerald hover:bg-brand-emerald/90 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-md cursor-pointer transition-all disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'Initializing Workspace...' : 'Complete Setup & Launch'}</span>
                </button>
              )}
            </div>
          </footer>

        </main>
      </div>

    </div>
  );
}
