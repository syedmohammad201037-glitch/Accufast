import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
} from 'lucide-react';
import Papa from 'papaparse';
import { readExcelFile } from '../lib/excel-service';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore, confirmAction } from '../store/useUIStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { db } from '../lib/firebase';
import { doc, setDoc, collection, writeBatch, serverTimestamp, getDocs } from 'firebase/firestore';
import { rebuildAccountBalances } from '../lib/accounting-engine';
import { createAccufastBackup } from '../lib/backup-engine';
import { generateSecureCode, localDateStr } from '../lib/utils';
import {
  BUSINESS_TYPES,
  BusinessQuestionnaireAnswers,
  computeRecommendedModules,
  getTenantBusinessType,
} from '../lib/business-modules';
import {
  parseProductRows,
  parseCustomerRows,
  parseSupplierRows,
  parseFixedAssetRows,
} from '../lib/bulk-import-utils';
import { DEFAULT_GAAP_ACCOUNTS, WIZARD_STEPS } from './wizard/wizardConstants';
import WizardStepsEarly from './wizard/WizardStepsEarly';
import WizardStepsData from './wizard/WizardStepsData';
import WizardStepsFinal from './wizard/WizardStepsFinal';

export { DEFAULT_GAAP_ACCOUNTS };

interface SetupWizardProps {
  onComplete?: () => void;
  onSkip?: () => void;
}

export default function SetupWizard({ onComplete, onSkip }: SetupWizardProps) {
  const navigate = useNavigate();
  const { tenant, updateTenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [currentStep, setCurrentStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  const customerFileRef = useRef<HTMLInputElement>(null);
  const supplierFileRef = useRef<HTMLInputElement>(null);
  const productFileRef = useRef<HTMLInputElement>(null);
  const bulkProdFileRef = useRef<HTMLInputElement>(null);
  const bulkCustFileRef = useRef<HTMLInputElement>(null);
  const bulkSuppFileRef = useRef<HTMLInputElement>(null);
  const fixedAssetFileRef = useRef<HTMLInputElement>(null);

  const initialBizDef = useMemo(() => getTenantBusinessType(tenant), [tenant]);

  const [businessType, setBusinessType] = useState<string>(() => initialBizDef?.id || 'retail');
  const [businessTypeSearch, setBusinessTypeSearch] = useState('');
  const [selectedCategoryTab, setSelectedCategoryTab] = useState('All');

  const [questionnaireAnswers, setQuestionnaireAnswers] = useState<BusinessQuestionnaireAnswers>(
    () => tenant?.questionnaireAnswers || initialBizDef.defaultQuestions
  );

  const [enabledModules, setEnabledModules] = useState<string[]>(() => {
    if (tenant?.enabledModules && tenant.enabledModules.length > 0) {
      return tenant.enabledModules;
    }
    return computeRecommendedModules(tenant?.businessType || 'supermarket', initialBizDef.defaultQuestions);
  });

  const handleSelectBusinessType = (newType: string) => {
    setBusinessType(newType);
    const target = BUSINESS_TYPES.find((b) => b.id === newType);
    if (target) {
      setQuestionnaireAnswers(target.defaultQuestions);
      setEnabledModules(computeRecommendedModules(newType, target.defaultQuestions));
    }
  };

  const handleQuestionChange = (updates: Partial<BusinessQuestionnaireAnswers>) => {
    const updated = { ...questionnaireAnswers, ...updates };
    setQuestionnaireAnswers(updated);
    setEnabledModules(computeRecommendedModules(businessType, updated));
  };

  const handleToggleModuleWizard = (moduleId: string, isCore?: boolean) => {
    if (isCore) return;
    setEnabledModules((prev) =>
      prev.includes(moduleId) ? prev.filter((m) => m !== moduleId) : [...prev, moduleId]
    );
  };

  const currentBizDef = useMemo(
    () => BUSINESS_TYPES.find((b) => b.id === businessType) || BUSINESS_TYPES[0],
    [businessType]
  );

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

  const currentYear = new Date().getFullYear();
  const [fiscalYearPreset, setFiscalYearPreset] = useState<'jan-dec' | 'jul-jun' | 'apr-mar' | 'custom'>('jan-dec');
  const [fiscalStart, setFiscalStart] = useState(`${currentYear}-01-01`);
  const [fiscalEnd, setFiscalEnd] = useState(`${currentYear}-12-31`);
  const [migrationDate, setMigrationDate] = useState(`${currentYear}-01-01`);

  const [currencyCode, setCurrencyCode] = useState(tenant?.currency || 'USD');
  const [currencySymbol, setCurrencySymbol] = useState(tenant?.currencySymbol || '$');
  const [decimalPlaces, setDecimalPlaces] = useState(tenant?.decimalPlaces ?? 2);
  const [taxMode, setTaxMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [taxRates, setTaxRates] = useState([
    { id: '1', name: 'Standard Sales Tax / VAT', rate: 20, isDefault: true },
    { id: '2', name: 'Reduced VAT Rate', rate: 5, isDefault: false },
    { id: '3', name: 'Zero-Rated / Tax Free', rate: 0, isDefault: false },
    { id: '4', name: 'Exempt', rate: 0, isDefault: false },
  ]);

  const [newTaxName, setNewTaxName] = useState('');
  const [newTaxRate, setNewTaxRate] = useState<number>(0);
  const [newTaxIsDefault, setNewTaxIsDefault] = useState(false);
  const [editingTaxId, setEditingTaxId] = useState<string | null>(null);
  const [editTaxName, setEditTaxName] = useState('');
  const [editTaxRate, setEditTaxRate] = useState<number>(0);

  const [invoicePrefix, setInvoicePrefix] = useState(tenant?.invoicePrefix || 'INV-');
  const [invoiceStartNum, setInvoiceStartNum] = useState(tenant?.invoiceStartNum || '000001');
  const [purchasePrefix, setPurchasePrefix] = useState(tenant?.purchasePrefix || 'PUR-');
  const [receiptPrefix, setReceiptPrefix] = useState(tenant?.receiptPrefix || 'REC-');
  const [creditNotePrefix, setCreditNotePrefix] = useState(tenant?.creditNotePrefix || 'CN-');
  const [invoiceTemplate, setInvoiceTemplate] = useState<'modern' | 'classic' | 'compact' | 'thermal'>(
    (tenant?.invoiceTemplate as any) || 'modern'
  );
  const [showLogoOnPrint, setShowLogoOnPrint] = useState(tenant?.showLogoOnPrint ?? true);
  const [showTaxOnPrint, setShowTaxOnPrint] = useState(tenant?.showTaxOnPrint ?? true);
  const [showQrOnPrint, setShowQrOnPrint] = useState(tenant?.showQrOnPrint ?? true);
  const [receiptFooterNote, setReceiptFooterNote] = useState(
    tenant?.receiptFooter || 'Thank you for your business.'
  );

  const [accountsList, setAccountsList] = useState<
    Array<{ code: string; name: string; type: string; subType?: string }>
  >(DEFAULT_GAAP_ACCOUNTS);
  const [newAccCode, setNewAccCode] = useState('');
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState('Asset');
  const [accSearchQuery, setAccSearchQuery] = useState('');
  const [accTypeFilter, setAccTypeFilter] = useState('All');
  const [editingAccCode, setEditingAccCode] = useState<string | null>(null);
  const [editAccName, setEditAccName] = useState('');
  const [editAccType, setEditAccType] = useState('Asset');

  const [cashAccounts, setCashAccounts] = useState<
    Array<{ id: string; name: string; balance: number; type: string; accNum?: string }>
  >([]);
  const [newCashName, setNewCashName] = useState('');
  const [newCashType, setNewCashType] = useState('Cash');
  const [newCashBalance, setNewCashBalance] = useState<number>(0);
  const [newCashAccNum, setNewCashAccNum] = useState('');

  const [customersList, setCustomersList] = useState<any[]>([]);
  const [newCustName, setNewCustName] = useState('');
  const [newCustCompany, setNewCustCompany] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [newCustEmail, setNewCustEmail] = useState('');
  const [newCustBalance, setNewCustBalance] = useState<number>(0);

  const [suppliersList, setSuppliersList] = useState<any[]>([]);
  const [newSuppName, setNewSuppName] = useState('');
  const [newSuppCompany, setNewSuppCompany] = useState('');
  const [newSuppPhone, setNewSuppPhone] = useState('');
  const [newSuppBalance, setNewSuppBalance] = useState<number>(0);

  const [valuationMethod, setValuationMethod] = useState<'WAC' | 'FIFO'>('WAC');
  const [productsList, setProductsList] = useState<any[]>([]);
  const [newProdName, setNewProdName] = useState('');
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdBarcode, setNewProdBarcode] = useState('');
  const [newProdCategory, setNewProdCategory] = useState('General');
  const [newProdUnit, setNewProdUnit] = useState('pc');
  const [newProdCost, setNewProdCost] = useState<number>(0);
  const [newProdSale, setNewProdSale] = useState<number>(0);
  const [newProdQty, setNewProdQty] = useState<number>(0);

  const [fixedAssets, setFixedAssets] = useState<any[]>([]);
  const [newAssetName, setNewAssetName] = useState('');
  const [newAssetDescription, setNewAssetDescription] = useState('');
  const [newAssetCategory, setNewAssetCategory] = useState('Machinery & Equipment');
  const [newAssetCost, setNewAssetCost] = useState<number>(0);
  const [newAssetDate, setNewAssetDate] = useState(localDateStr(new Date()));
  const [newAssetYears, setNewAssetYears] = useState<number>(5);
  const [newAssetDepMethod, setNewAssetDepMethod] = useState<
    'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None'
  >('Straight-Line');
  const [newAssetResidual, setNewAssetResidual] = useState<number>(0);
  const [newAssetLocation, setNewAssetLocation] = useState('Head Office');
  const [newAssetSerial, setNewAssetSerial] = useState('');

  const [initialBudgets, setInitialBudgets] = useState<any[]>([]);
  const [newBudgetAccCode, setNewBudgetAccCode] = useState('');
  const [newBudgetAmount, setNewBudgetAmount] = useState<number>(0);

  const totalBudgetedExpenses = useMemo(
    () =>
      initialBudgets
        .filter((b) => b.accountCode.startsWith('5') || b.accountCode.startsWith('6'))
        .reduce((sum, b) => sum + (Number(b.budgetAmount) || 0), 0),
    [initialBudgets]
  );

  const totalBudgetedRevenue = useMemo(
    () =>
      initialBudgets
        .filter((b) => b.accountCode.startsWith('4'))
        .reduce((sum, b) => sum + (Number(b.budgetAmount) || 0), 0),
    [initialBudgets]
  );

  const totalCashBank = useMemo(
    () => cashAccounts.reduce((acc, c) => acc + (Number(c.balance) || 0), 0),
    [cashAccounts]
  );
  const totalReceivables = useMemo(
    () => customersList.reduce((acc, c) => acc + (Number(c.balance) || 0), 0),
    [customersList]
  );
  const totalPayables = useMemo(
    () => suppliersList.reduce((acc, s) => acc + (Number(s.balance) || 0), 0),
    [suppliersList]
  );
  const totalInventoryValuation = useMemo(
    () => productsList.reduce((acc, p) => acc + (Number(p.costPrice) || 0) * (Number(p.qty) || 0), 0),
    [productsList]
  );
  const totalFixedAssets = useMemo(
    () => fixedAssets.reduce((acc, f) => acc + (Number(f.acquisitionCost ?? f.cost) || 0), 0),
    [fixedAssets]
  );

  const annualDepreciationEst = useMemo(
    () =>
      fixedAssets.reduce((sum, f) => {
        const costVal = Number(f.acquisitionCost ?? f.cost) || 0;
        const resVal = Number(f.residualValue) || 0;
        const years = Math.max(1, Number(f.usefulYears) || 5);
        if (f.depreciationMethod === 'Reducing-Balance') return sum + costVal * (2 / years);
        if (f.depreciationMethod === 'None') return sum;
        return sum + Math.max(0, (costVal - resVal) / years);
      }, 0),
    [fixedAssets]
  );

  const totalAssets = useMemo(
    () => totalCashBank + totalReceivables + totalInventoryValuation + totalFixedAssets,
    [totalCashBank, totalReceivables, totalInventoryValuation, totalFixedAssets]
  );
  const totalLiabilities = useMemo(() => totalPayables, [totalPayables]);
  const calculatedCapital = useMemo(() => totalAssets - totalLiabilities, [totalAssets, totalLiabilities]);

  const resolvedTenantId =
    tenant?.id || user?.tenantId || (user?.uid ? `tenant_${user.uid}` : 'primary_workspace');
  const WIZARD_DRAFT_KEY = `accufast_wizard_draft_${resolvedTenantId}`;
  const [draftLastSaved, setDraftLastSaved] = useState<string | null>(null);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const loadDraftAndState = async () => {
      try {
        let savedRaw = localStorage.getItem(WIZARD_DRAFT_KEY);
        if (!savedRaw) {
          savedRaw =
            localStorage.getItem('accufast_wizard_draft_default') ||
            localStorage.getItem('accufast_wizard_draft_primary_workspace') ||
            (tenant?.id ? localStorage.getItem(`accufast_wizard_draft_${tenant.id}`) : null);
        }
        if (savedRaw) {
          const d = JSON.parse(savedRaw);
          if (d && typeof d === 'object') {
            if (typeof d.currentStep === 'number' && d.currentStep >= 1 && d.currentStep <= 16)
              setCurrentStep(d.currentStep);
            if (d.businessType !== undefined) setBusinessType(d.businessType);
            if (d.questionnaireAnswers !== undefined) setQuestionnaireAnswers(d.questionnaireAnswers);
            if (Array.isArray(d.enabledModules) && d.enabledModules.length > 0)
              setEnabledModules(d.enabledModules);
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
          }
        } else {
          try {
            const accSnap = await getDocs(collection(db, 'tenants', resolvedTenantId, 'accounts'));
            if (!accSnap.empty && isMounted) {
              const remoteAccounts = accSnap.docs.map((docSnap) => ({
                code: docSnap.data().code || docSnap.id,
                name: docSnap.data().name || '',
                type:
                  (docSnap.data().type || 'Asset').charAt(0).toUpperCase() +
                  (docSnap.data().type || 'asset').slice(1),
                subType: docSnap.data().subType || 'General',
              }));
              if (remoteAccounts.length > 0) setAccountsList(remoteAccounts);
            }
          } catch {}
        }
      } catch {} finally {
        if (isMounted) setIsDraftLoaded(true);
      }
    };
    loadDraftAndState();
    return () => {
      isMounted = false;
    };
  }, [resolvedTenantId]);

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
          savedTimestamp: Date.now(),
        };
        localStorage.setItem(WIZARD_DRAFT_KEY, JSON.stringify(draftPayload));
        setDraftLastSaved(draftPayload.savedAt);
      } catch {}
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
    initialBudgets,
  ]);

  const handleResetDraft = async () => {
    if (await confirmAction('Reset wizard progress to defaults?', 'Reset Wizard', true)) {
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
      addToast?.('Draft cleared.', 'info');
    }
  };

  const handleAddTaxRate = () => {
    if (!newTaxName.trim()) {
      addToast?.('Enter a tax name', 'error');
      return;
    }
    const newTax = {
      id: Date.now().toString(),
      name: newTaxName.trim(),
      rate: Number(newTaxRate) || 0,
      isDefault: newTaxIsDefault || taxRates.length === 0,
    };
    if (newTax.isDefault) {
      setTaxRates((prev) => prev.map((t) => ({ ...t, isDefault: false })).concat(newTax));
    } else {
      setTaxRates((prev) => [...prev, newTax]);
    }
    setNewTaxName('');
    setNewTaxRate(0);
    setNewTaxIsDefault(false);
    addToast?.('Tax rate added', 'success');
  };

  const handleSaveEditTax = (id: string) => {
    if (!editTaxName.trim()) {
      addToast?.('Tax name required', 'error');
      return;
    }
    setTaxRates((prev) =>
      prev.map((t) => (t.id === id ? { ...t, name: editTaxName.trim(), rate: Number(editTaxRate) || 0 } : t))
    );
    setEditingTaxId(null);
    addToast?.('Tax rate updated', 'success');
  };

  const handleDeleteTaxRate = (id: string) => {
    if (taxRates.length <= 1) {
      addToast?.('At least one tax rate is required', 'error');
      return;
    }
    setTaxRates((prev) => {
      const filtered = prev.filter((t) => t.id !== id);
      if (filtered.length > 0 && !filtered.some((t) => t.isDefault)) filtered[0].isDefault = true;
      return filtered;
    });
  };

  const handleSetDefaultTax = (id: string) => {
    setTaxRates((prev) => prev.map((t) => ({ ...t, isDefault: t.id === id })));
  };

  const handleResetInternationalTaxes = () => {
    setTaxRates([
      { id: '1', name: 'Standard Sales Tax / VAT', rate: 20, isDefault: true },
      { id: '2', name: 'Reduced VAT Rate', rate: 5, isDefault: false },
      { id: '3', name: 'Zero-Rated / Tax Free', rate: 0, isDefault: false },
      { id: '4', name: 'Exempt', rate: 0, isDefault: false },
    ]);
    addToast?.('Tax rates reset', 'success');
  };

  const handleAddAccount = () => {
    if (!newAccCode || !newAccName) {
      addToast?.('Enter account code and name', 'error');
      return;
    }
    if (accountsList.some((a) => a.code === newAccCode)) {
      addToast?.(`Account ${newAccCode} already exists`, 'error');
      return;
    }
    setAccountsList((prev) => [
      ...prev,
      { code: newAccCode.trim(), name: newAccName.trim(), type: newAccType, subType: 'Custom' },
    ]);
    setNewAccCode('');
    setNewAccName('');
    addToast?.('Account added', 'success');
  };

  const handleDeleteAccount = (code: string) => {
    setAccountsList((prev) => prev.filter((a) => a.code !== code));
  };

  const handleStartEditAccount = (acc: { code: string; name: string; type: string }) => {
    setEditingAccCode(acc.code);
    setEditAccName(acc.name);
    setEditAccType(acc.type);
  };

  const handleSaveEditAccount = (code: string) => {
    if (!editAccName.trim()) return;
    setAccountsList((prev) =>
      prev.map((a) => (a.code === code ? { ...a, name: editAccName.trim(), type: editAccType } : a))
    );
    setEditingAccCode(null);
  };

  const handleCancelEditAccount = () => setEditingAccCode(null);

  const handleResetAccountsToGAAP = async () => {
    if (await confirmAction('Reset Chart of Accounts to defaults?', 'Reset Accounts', true)) {
      setAccountsList(DEFAULT_GAAP_ACCOUNTS);
      addToast?.('Accounts reset', 'info');
    }
  };

  const handleAddCashAccount = () => {
    if (!newCashName.trim()) {
      addToast?.('Enter account name', 'error');
      return;
    }
    const cleanName = newCashName.trim();
    const cleanBalance = Number(newCashBalance) || 0;
    const newId = Date.now().toString();

    setCashAccounts((prev) => [
      ...prev,
      { id: newId, name: cleanName, balance: cleanBalance, type: newCashType, accNum: newCashAccNum.trim() },
    ]);

    setAccountsList((prev) => {
      if (prev.some((a) => a.name.toLowerCase() === cleanName.toLowerCase())) return prev;
      const assignedCode =
        newCashType === 'Bank'
          ? `10${(prev.filter((a) => a.subType === 'Bank').length + 10).toString().padStart(2, '0')}`
          : `100${prev.filter((a) => a.subType === 'Cash').length + 2}`;
      return [...prev, { code: assignedCode, name: cleanName, type: 'Asset', subType: newCashType }];
    });

    setNewCashName('');
    setNewCashBalance(0);
    setNewCashAccNum('');
    addToast?.('Account added', 'success');
  };

  const handleAddCustomer = () => {
    if (!newCustName.trim()) {
      addToast?.('Enter customer name', 'error');
      return;
    }
    setCustomersList((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newCustName.trim(),
        companyName: newCustCompany.trim() || undefined,
        phone: newCustPhone.trim() || 'N/A',
        email: newCustEmail.trim() || undefined,
        balance: Number(newCustBalance) || 0,
        creditLimit: 10000,
        terms: 'Net 30',
      },
    ]);
    setNewCustName('');
    setNewCustCompany('');
    setNewCustPhone('');
    setNewCustEmail('');
    setNewCustBalance(0);
    addToast?.('Customer added', 'success');
  };

  const handleAddSupplier = () => {
    if (!newSuppName.trim()) {
      addToast?.('Enter supplier name', 'error');
      return;
    }
    setSuppliersList((prev) => [
      ...prev,
      {
        id: Date.now().toString(),
        name: newSuppName.trim(),
        companyName: newSuppCompany.trim() || undefined,
        phone: newSuppPhone.trim() || 'N/A',
        balance: Number(newSuppBalance) || 0,
        terms: 'Net 30',
      },
    ]);
    setNewSuppName('');
    setNewSuppCompany('');
    setNewSuppPhone('');
    setNewSuppBalance(0);
    addToast?.('Supplier added', 'success');
  };

  const handleAddProduct = () => {
    if (!newProdName.trim()) {
      addToast?.('Enter product name', 'error');
      return;
    }
    setProductsList((prev) => [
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
        qty: Number(newProdQty) || 0,
      },
    ]);
    setNewProdName('');
    setNewProdSku('');
    setNewProdBarcode('');
    setNewProdCost(0);
    setNewProdSale(0);
    setNewProdQty(0);
    addToast?.('Product added', 'success');
  };

  const handleAddFixedAsset = () => {
    if (!newAssetName.trim()) {
      addToast?.('Enter asset name', 'error');
      return;
    }
    const costVal = Number(newAssetCost) || 0;
    if (costVal <= 0) {
      addToast?.('Enter cost greater than 0', 'error');
      return;
    }
    const yearsVal = Math.max(1, Number(newAssetYears) || 5);
    const residualVal = Number(newAssetResidual) || Math.round(costVal * 0.05);

    setFixedAssets((prev) => [
      ...prev,
      {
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
        serialNumber: newAssetSerial.trim(),
      },
    ]);
    setNewAssetName('');
    setNewAssetDescription('');
    setNewAssetCost(0);
    setNewAssetYears(5);
    setNewAssetResidual(0);
    setNewAssetSerial('');
    addToast?.('Fixed asset added', 'success');
  };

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
        addToast?.('No rows found in file', 'error');
        return;
      }

      if (type === 'customers') {
        const valid = parseCustomerRows(rawRows).filter((r) => !r.hasError);
        setCustomersList((prev) => [
          ...prev,
          ...valid.map((c) => ({
            id: c.id,
            name: c.name,
            companyName: c.companyName || undefined,
            phone: c.phone || 'N/A',
            email: c.email || undefined,
            address: c.address || undefined,
            balance: c.openingReceivable || 0,
            creditLimit: c.creditLimit || 10000,
            terms: 'Net 30',
          })),
        ]);
        addToast?.(`Imported ${valid.length} customers`, 'success');
      } else if (type === 'suppliers') {
        const valid = parseSupplierRows(rawRows).filter((r) => !r.hasError);
        setSuppliersList((prev) => [
          ...prev,
          ...valid.map((s) => ({
            id: s.id,
            name: s.name,
            companyName: s.companyName || undefined,
            phone: s.phone || 'N/A',
            email: s.email || undefined,
            address: s.address || undefined,
            balance: s.openingPayable || 0,
            terms: 'Net 30',
          })),
        ]);
        addToast?.(`Imported ${valid.length} suppliers`, 'success');
      } else if (type === 'products') {
        const valid = parseProductRows(rawRows).filter((r) => !r.hasError);
        setProductsList((prev) => [
          ...prev,
          ...valid.map((p) => ({
            id: p.id,
            name: p.name,
            sku: p.sku,
            barcode: p.barcode,
            category: p.category || 'General',
            unit: p.unit || 'pc',
            costPrice: p.cost,
            salePrice: p.price,
            qty: p.openingQty,
          })),
        ]);
        addToast?.(`Imported ${valid.length} products`, 'success');
      } else if ((type as string) === 'fixedAssets') {
        const valid = parseFixedAssetRows(rawRows).filter((r) => !r.hasError);
        setFixedAssets((prev) => [
          ...prev,
          ...valid.map((a) => ({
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
            serialNumber: a.serialNumber || '',
          })),
        ]);
        addToast?.(`Imported ${valid.length} fixed assets`, 'success');
      }
    } catch (err: any) {
      addToast?.(`Import failed: ${err.message || 'Invalid format'}`, 'error');
    }
  };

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

  const handleDownloadInitialBackup = async () => {
    setIsBackingUp(true);
    try {
      const tenantId = tenant?.id || 'temp_tenant';
      const { blob, filename } = await createAccufastBackup(tenantId, tenant, undefined, {
        includeBusinessDetails: true,
      });
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename.endsWith('.zip') ? filename : `${filename.replace(/\.[^/.]+$/, '')}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);
      addToast?.('Backup downloaded.', 'success');
    } catch (err: any) {
      addToast?.(`Backup error: ${err.message}`, 'error');
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    try {
      const tenantId = resolvedTenantId;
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
        setupCompleted: true,
      });

      const writeOps: Array<{ ref: any; data: any }> = [];

      accountsList.forEach((acc) => {
        const normType = acc.type.toLowerCase() === 'revenue' ? 'income' : acc.type.toLowerCase();
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'accounts', acc.code),
          data: {
            code: acc.code,
            name: acc.name,
            type: normType,
            subType: acc.subType || 'General',
            balance: 0,
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      });

      cashAccounts.forEach((c) => {
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'bankAccounts', c.id),
          data: {
            id: c.id,
            name: c.name,
            balance: Number(c.balance) || 0,
            type: c.type,
            accNum: c.accNum || '',
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      });

      customersList.forEach((c) => {
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'contacts', c.id),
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
            updatedAt: serverTimestamp(),
          },
        });
      });

      suppliersList.forEach((s) => {
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'contacts', s.id),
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
            updatedAt: serverTimestamp(),
          },
        });
      });

      productsList.forEach((p) => {
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'products', p.id),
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
            updatedAt: serverTimestamp(),
          },
        });
      });

      fixedAssets.forEach((f) => {
        const acqCost = Number(f.acquisitionCost ?? f.cost) || 0;
        writeOps.push({
          ref: doc(db, 'tenants', tenantId, 'fixedAssets', f.id),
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
            updatedAt: serverTimestamp(),
          },
        });
      });

      initialBudgets.forEach((b) => {
        if (Number(b.budgetAmount) > 0) {
          const bId = `budget-${b.accountCode || b.accountId}-${Date.now().toString(36)}`;
          writeOps.push({
            ref: doc(db, 'tenants', tenantId, 'budgets', bId),
            data: {
              id: bId,
              accountId: b.accountCode || b.accountId,
              accountName: b.accountName,
              departmentName: 'General Operations',
              budgetAmount: Number(b.budgetAmount) || 0,
              period: b.period || new Date().getFullYear().toString(),
              notes: b.notes || 'Initial budget target',
              tenantId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
          });
        }
      });

      const chunkSize = 400;
      for (let i = 0; i < writeOps.length; i += chunkSize) {
        const b = writeBatch(db);
        writeOps.slice(i, i + chunkSize).forEach((op) => b.set(op.ref, op.data, { merge: true }));
        await b.commit();
      }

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

        cashAccounts.forEach((c, idx) => {
          const bal = Number(c.balance) || 0;
          if (bal > 0) {
            const matched = accountsList.find((a) => a.name.toLowerCase() === c.name.toLowerCase());
            const code = matched ? matched.code : c.type === 'Bank' ? '1010' : '1001';
            lines.push({
              id: `ob-cb-${idx}`,
              accountId: code,
              accountCode: code,
              accountName: matched ? matched.name : c.name,
              debit: bal,
              credit: 0,
              description: `Opening balance - ${c.name}`,
            });
          }
        });

        if (totalReceivables > 0) {
          const ar = accountsList.find((a) => a.code === '1100') || {
            code: '1100',
            name: 'Accounts Receivable',
          };
          lines.push({
            id: 'ob-ar',
            accountId: ar.code,
            accountCode: ar.code,
            accountName: ar.name,
            debit: totalReceivables,
            credit: 0,
            description: 'Opening Receivables',
          });
        }

        if (totalInventoryValuation > 0) {
          const inv = accountsList.find((a) => a.code === '1200') || { code: '1200', name: 'Inventory' };
          lines.push({
            id: 'ob-inv',
            accountId: inv.code,
            accountCode: inv.code,
            accountName: inv.name,
            debit: totalInventoryValuation,
            credit: 0,
            description: 'Opening Stock',
          });
        }

        if (totalFixedAssets > 0) {
          const fa = accountsList.find((a) => a.code === '1500') || { code: '1500', name: 'Fixed Assets' };
          lines.push({
            id: 'ob-fa',
            accountId: fa.code,
            accountCode: fa.code,
            accountName: fa.name,
            debit: totalFixedAssets,
            credit: 0,
            description: 'Opening Fixed Assets',
          });
        }

        if (totalPayables > 0) {
          const ap = accountsList.find((a) => a.code === '2000') || {
            code: '2000',
            name: 'Accounts Payable',
          };
          lines.push({
            id: 'ob-ap',
            accountId: ap.code,
            accountCode: ap.code,
            accountName: ap.name,
            debit: 0,
            credit: totalPayables,
            description: 'Opening Payables',
          });
        }

        const cap = accountsList.find((a) => a.code === '3000' || a.code === '3010') || {
          code: '3000',
          name: "Owner's Capital",
        };
        if (calculatedCapital > 0) {
          lines.push({
            id: 'ob-cap',
            accountId: cap.code,
            accountCode: cap.code,
            accountName: cap.name,
            debit: 0,
            credit: calculatedCapital,
            description: 'Opening Capital',
          });
        } else if (calculatedCapital < 0) {
          lines.push({
            id: 'ob-cap',
            accountId: cap.code,
            accountCode: cap.code,
            accountName: cap.name,
            debit: Math.abs(calculatedCapital),
            credit: 0,
            description: 'Opening Capital Adjustment',
          });
        }

        const totalDebit = lines.reduce((sum, l) => sum + l.debit, 0);
        const totalCredit = lines.reduce((sum, l) => sum + l.credit, 0);

        await setDoc(
          doc(db, 'tenants', tenantId, 'journalEntries', 'OB-0001'),
          {
            id: 'OB-0001',
            entryNumber: 'OB-0001',
            date: migrationDate || fiscalStart || localDateStr(new Date()),
            reference: 'WIZARD-OPENING',
            description: 'Opening Balances',
            lines,
            totalDebit,
            totalCredit,
            status: 'posted',
            isPosted: true,
            tenantId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      }

      try {
        await rebuildAccountBalances(tenantId);
      } catch {}

      try {
        localStorage.removeItem(WIZARD_DRAFT_KEY);
        localStorage.removeItem(`accufast_wizard_draft_${tenantId}`);
        localStorage.removeItem('accufast_wizard_draft_default');
        localStorage.removeItem('accufast_wizard_draft_primary_workspace');
      } catch {}

      try {
        useAccountingStore.getState().subscribeAccounts(tenantId);
      } catch {}

      try {
        await updateTenant({ setupCompleted: true, enabledModules, businessType });
        localStorage.setItem(`accufast_wizard_completed_${tenantId}`, 'true');
        sessionStorage.setItem(`accufast_wizard_dismissed_${tenantId}`, 'true');
      } catch {}

      addToast?.('Setup complete.', 'success');
      if (onComplete) onComplete();
      else navigate('/app');
    } catch (err: any) {
      addToast?.(`Setup failed: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const completionPercent = Math.round((currentStep / WIZARD_STEPS.length) * 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col h-full w-full max-w-full max-h-screen bg-bg-main text-text-main font-sans antialiased overflow-hidden">
      {/* Top Header */}
      <header className="h-14 shrink-0 border-b border-border-subtle bg-bg-card px-4 sm:px-6 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <span className="text-sm font-semibold text-text-main truncate">Setup Wizard</span>
          {draftLastSaved && (
            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-[11px] font-medium">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              Saved {draftLastSaved}
            </span>
          )}
          <button
            type="button"
            onClick={handleResetDraft}
            className="text-xs text-text-muted hover:text-rose-500 px-2 py-1 rounded-lg hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
          >
            Reset
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-text-muted">
            <span className="font-medium">
              <strong className="text-text-main">{currentStep}</strong>/{WIZARD_STEPS.length}
            </span>
            <div className="hidden sm:block w-20 h-1.5 bg-bg-alt rounded-full overflow-hidden border border-border-subtle">
              <div className="h-full bg-brand-primary transition-all duration-300" style={{ width: `${completionPercent}%` }} />
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              if (resolvedTenantId) {
                try {
                  await updateTenant({ setupCompleted: true, enabledModules, businessType });
                  localStorage.setItem(`accufast_wizard_completed_${resolvedTenantId}`, 'true');
                  sessionStorage.setItem(`accufast_wizard_dismissed_${resolvedTenantId}`, 'true');
                } catch {}
              }
              if (onSkip) onSkip();
              else navigate('/app');
            }}
            className="text-xs font-medium text-text-muted hover:text-text-main px-2.5 py-1.5 rounded-lg hover:bg-bg-alt cursor-pointer"
          >
            Skip
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Step Bar */}
      <div className="lg:hidden shrink-0 border-b border-border-subtle bg-bg-card px-4 py-2 flex items-center gap-2 overflow-x-auto">
        <select
          value={currentStep}
          onChange={(e) => setCurrentStep(Number(e.target.value))}
          className="w-full bg-bg-alt border border-border-subtle rounded-lg px-3 py-1.5 text-xs font-medium text-text-main"
          aria-label="Select setup step"
        >
          {WIZARD_STEPS.map((s) => (
            <option key={s.id} value={s.id}>
              Step {s.id}: {s.title}
            </option>
          ))}
        </select>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 flex flex-row overflow-hidden w-full">
        {/* Clean White Left Sidebar */}
        <aside className="hidden lg:flex flex-col w-64 xl:w-72 shrink-0 border-r border-border-subtle bg-bg-card p-4 overflow-y-auto">
          <p className="text-[11px] font-semibold text-text-muted uppercase tracking-wider mb-2.5 px-2">
            Setup Steps
          </p>
          <div className="space-y-1 flex-1">
            {WIZARD_STEPS.map((step) => {
              const isPast = step.id < currentStep;
              const isCurrent = step.id === currentStep;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setCurrentStep(step.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs transition-colors cursor-pointer ${
                    isCurrent
                      ? 'bg-brand-primary text-white font-medium shadow-2xs'
                      : isPast
                        ? 'text-text-main hover:bg-bg-alt font-medium'
                        : 'text-text-muted hover:bg-bg-alt/60'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-lg shrink-0 flex items-center justify-center text-[11px] ${
                      isCurrent
                        ? 'bg-white text-brand-primary font-semibold'
                        : isPast
                          ? 'bg-emerald-500/10 text-emerald-600'
                          : 'bg-bg-alt border border-border-subtle text-text-muted'
                    }`}
                  >
                    {isPast ? <Check className="w-3.5 h-3.5" /> : step.id}
                  </div>
                  <span className="truncate">{step.title}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Workspace */}
        <main className="flex-1 min-w-0 flex flex-col overflow-hidden bg-bg-main">
          <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
            <div className="max-w-3xl w-full mx-auto space-y-5">
              <div className="border-b border-border-subtle pb-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-brand-primary">
                    Step {currentStep} of {WIZARD_STEPS.length}
                  </span>
                  <span className="text-text-muted">{completionPercent}%</span>
                </div>
                <h2 className="text-lg sm:text-xl font-semibold text-text-main mt-0.5">
                  {WIZARD_STEPS[currentStep - 1].title}
                </h2>
                <p className="text-xs text-text-muted mt-0.5">{WIZARD_STEPS[currentStep - 1].desc}</p>
              </div>

              {currentStep <= 6 && (
                <WizardStepsEarly
                  currentStep={currentStep}
                  setCurrentStep={setCurrentStep}
                  businessType={businessType}
                  handleSelectBusinessType={handleSelectBusinessType}
                  businessTypeSearch={businessTypeSearch}
                  setBusinessTypeSearch={setBusinessTypeSearch}
                  selectedCategoryTab={selectedCategoryTab}
                  setSelectedCategoryTab={setSelectedCategoryTab}
                  currentBizDef={currentBizDef}
                  questionnaireAnswers={questionnaireAnswers}
                  handleQuestionChange={handleQuestionChange}
                  enabledModules={enabledModules}
                  setEnabledModules={setEnabledModules}
                  handleToggleModuleWizard={handleToggleModuleWizard}
                  businessName={businessName}
                  setBusinessName={setBusinessName}
                  country={country}
                  setCountry={setCountry}
                  city={city}
                  setCity={setCity}
                  stateProvince={stateProvince}
                  setStateProvince={setStateProvince}
                  phone={phone}
                  setPhone={setPhone}
                  email={email}
                  setEmail={setEmail}
                  taxRegNumber={taxRegNumber}
                  setTaxRegNumber={setTaxRegNumber}
                  address={address}
                  setAddress={setAddress}
                  fiscalYearPreset={fiscalYearPreset}
                  applyPreset={applyPreset}
                  fiscalStart={fiscalStart}
                  setFiscalStart={setFiscalStart}
                  fiscalEnd={fiscalEnd}
                  setFiscalEnd={setFiscalEnd}
                  migrationDate={migrationDate}
                  setMigrationDate={setMigrationDate}
                  currencyCode={currencyCode}
                  setCurrencyCode={setCurrencyCode}
                  currencySymbol={currencySymbol}
                  setCurrencySymbol={setCurrencySymbol}
                  taxMode={taxMode}
                  setTaxMode={setTaxMode}
                  taxRates={taxRates}
                  newTaxName={newTaxName}
                  setNewTaxName={setNewTaxName}
                  newTaxRate={newTaxRate}
                  setNewTaxRate={setNewTaxRate}
                  newTaxIsDefault={newTaxIsDefault}
                  setNewTaxIsDefault={setNewTaxIsDefault}
                  handleAddTaxRate={handleAddTaxRate}
                  handleResetInternationalTaxes={handleResetInternationalTaxes}
                  editingTaxId={editingTaxId}
                  setEditingTaxId={setEditingTaxId}
                  editTaxName={editTaxName}
                  setEditTaxName={setEditTaxName}
                  editTaxRate={editTaxRate}
                  setEditTaxRate={setEditTaxRate}
                  handleSaveEditTax={handleSaveEditTax}
                  handleSetDefaultTax={handleSetDefaultTax}
                  handleDeleteTaxRate={handleDeleteTaxRate}
                  invoicePrefix={invoicePrefix}
                  setInvoicePrefix={setInvoicePrefix}
                  invoiceStartNum={invoiceStartNum}
                  setInvoiceStartNum={setInvoiceStartNum}
                  purchasePrefix={purchasePrefix}
                  setPurchasePrefix={setPurchasePrefix}
                  receiptPrefix={receiptPrefix}
                  setReceiptPrefix={setReceiptPrefix}
                  showLogoOnPrint={showLogoOnPrint}
                  setShowLogoOnPrint={setShowLogoOnPrint}
                  showTaxOnPrint={showTaxOnPrint}
                  setShowTaxOnPrint={setShowTaxOnPrint}
                  showQrOnPrint={showQrOnPrint}
                  setShowQrOnPrint={setShowQrOnPrint}
                  receiptFooterNote={receiptFooterNote}
                  setReceiptFooterNote={setReceiptFooterNote}
                  accountsList={accountsList}
                  handleResetAccountsToGAAP={handleResetAccountsToGAAP}
                  newAccCode={newAccCode}
                  setNewAccCode={setNewAccCode}
                  newAccName={newAccName}
                  setNewAccName={setNewAccName}
                  newAccType={newAccType}
                  setNewAccType={setNewAccType}
                  handleAddAccount={handleAddAccount}
                  accTypeFilter={accTypeFilter}
                  setAccTypeFilter={setAccTypeFilter}
                  accSearchQuery={accSearchQuery}
                  setAccSearchQuery={setAccSearchQuery}
                  editingAccCode={editingAccCode}
                  editAccName={editAccName}
                  setEditAccName={setEditAccName}
                  editAccType={editAccType}
                  setEditAccType={setEditAccType}
                  handleStartEditAccount={handleStartEditAccount}
                  handleSaveEditAccount={handleSaveEditAccount}
                  handleCancelEditAccount={handleCancelEditAccount}
                  handleDeleteAccount={handleDeleteAccount}
                />
              )}

              {currentStep >= 7 && currentStep <= 11 && (
                <WizardStepsData
                  currentStep={currentStep}
                  currencySymbol={currencySymbol}
                  totalCashBank={totalCashBank}
                  cashAccounts={cashAccounts}
                  setCashAccounts={setCashAccounts}
                  newCashName={newCashName}
                  setNewCashName={setNewCashName}
                  newCashType={newCashType}
                  setNewCashType={setNewCashType}
                  newCashAccNum={newCashAccNum}
                  setNewCashAccNum={setNewCashAccNum}
                  newCashBalance={newCashBalance}
                  setNewCashBalance={setNewCashBalance}
                  handleAddCashAccount={handleAddCashAccount}
                  customerFileRef={customerFileRef}
                  totalReceivables={totalReceivables}
                  customersList={customersList}
                  setCustomersList={setCustomersList}
                  newCustName={newCustName}
                  setNewCustName={setNewCustName}
                  newCustCompany={newCustCompany}
                  setNewCustCompany={setNewCustCompany}
                  newCustPhone={newCustPhone}
                  setNewCustPhone={setNewCustPhone}
                  handleAddCustomer={handleAddCustomer}
                  supplierFileRef={supplierFileRef}
                  totalPayables={totalPayables}
                  suppliersList={suppliersList}
                  setSuppliersList={setSuppliersList}
                  newSuppName={newSuppName}
                  setNewSuppName={setNewSuppName}
                  newSuppCompany={newSuppCompany}
                  setNewSuppCompany={setNewSuppCompany}
                  newSuppPhone={newSuppPhone}
                  setNewSuppPhone={setNewSuppPhone}
                  handleAddSupplier={handleAddSupplier}
                  productFileRef={productFileRef}
                  valuationMethod={valuationMethod}
                  totalInventoryValuation={totalInventoryValuation}
                  productsList={productsList}
                  setProductsList={setProductsList}
                  newProdName={newProdName}
                  setNewProdName={setNewProdName}
                  newProdSku={newProdSku}
                  setNewProdSku={setNewProdSku}
                  newProdCost={newProdCost}
                  setNewProdCost={setNewProdCost}
                  newProdSale={newProdSale}
                  setNewProdSale={setNewProdSale}
                  newProdQty={newProdQty}
                  setNewProdQty={setNewProdQty}
                  handleAddProduct={handleAddProduct}
                  totalAssets={totalAssets}
                  totalLiabilities={totalLiabilities}
                  calculatedCapital={calculatedCapital}
                  processUploadedFile={processUploadedFile}
                />
              )}

              {currentStep >= 12 && (
                <WizardStepsFinal
                  currentStep={currentStep}
                  currencyCode={currencyCode}
                  currencySymbol={currencySymbol}
                  businessName={businessName}
                  currentBizDef={currentBizDef}
                  enabledModules={enabledModules}
                  accountsList={accountsList}
                  fixedAssetFileRef={fixedAssetFileRef}
                  totalFixedAssets={totalFixedAssets}
                  annualDepreciationEst={annualDepreciationEst}
                  fixedAssets={fixedAssets}
                  setFixedAssets={setFixedAssets}
                  newAssetName={newAssetName}
                  setNewAssetName={setNewAssetName}
                  newAssetDescription={newAssetDescription}
                  setNewAssetDescription={setNewAssetDescription}
                  newAssetCategory={newAssetCategory}
                  setNewAssetCategory={setNewAssetCategory}
                  newAssetCost={newAssetCost}
                  setNewAssetCost={setNewAssetCost}
                  newAssetDate={newAssetDate}
                  setNewAssetDate={setNewAssetDate}
                  newAssetYears={newAssetYears}
                  setNewAssetYears={setNewAssetYears}
                  newAssetDepMethod={newAssetDepMethod}
                  setNewAssetDepMethod={setNewAssetDepMethod}
                  newAssetResidual={newAssetResidual}
                  setNewAssetResidual={setNewAssetResidual}
                  newAssetLocation={newAssetLocation}
                  setNewAssetLocation={setNewAssetLocation}
                  newAssetSerial={newAssetSerial}
                  setNewAssetSerial={setNewAssetSerial}
                  handleAddFixedAsset={handleAddFixedAsset}
                  initialBudgets={initialBudgets}
                  setInitialBudgets={setInitialBudgets}
                  newBudgetAccCode={newBudgetAccCode}
                  setNewBudgetAccCode={setNewBudgetAccCode}
                  newBudgetAmount={newBudgetAmount}
                  setNewBudgetAmount={setNewBudgetAmount}
                  totalBudgetedExpenses={totalBudgetedExpenses}
                  totalBudgetedRevenue={totalBudgetedRevenue}
                  bulkProdFileRef={bulkProdFileRef}
                  bulkCustFileRef={bulkCustFileRef}
                  bulkSuppFileRef={bulkSuppFileRef}
                  productsList={productsList}
                  customersList={customersList}
                  suppliersList={suppliersList}
                  processUploadedFile={processUploadedFile}
                  totalAssets={totalAssets}
                  calculatedCapital={calculatedCapital}
                  isBackingUp={isBackingUp}
                  handleDownloadInitialBackup={handleDownloadInitialBackup}
                />
              )}
            </div>
          </div>

          {/* Bottom Bar */}
          <footer className="shrink-0 border-t border-border-subtle bg-bg-card px-4 sm:px-6 py-3 z-20">
            <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCurrentStep((prev) => Math.max(1, prev - 1))}
                disabled={currentStep === 1}
                className={`px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  currentStep === 1
                    ? 'opacity-40 cursor-not-allowed text-text-muted'
                    : 'text-text-main hover:bg-bg-alt border border-border-subtle'
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <span className="hidden sm:inline text-xs text-text-muted">
                {WIZARD_STEPS[currentStep - 1].title}
              </span>

              {currentStep < WIZARD_STEPS.length ? (
                <button
                  type="button"
                  onClick={() => setCurrentStep((prev) => Math.min(WIZARD_STEPS.length, prev + 1))}
                  className="px-5 py-2 bg-brand-primary hover:opacity-90 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-emerald-600 hover:opacity-90 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? 'Saving...' : 'Finish Setup'}</span>
                </button>
              )}
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
