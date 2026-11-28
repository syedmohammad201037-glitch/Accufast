import React from 'react';
import {
  Check,
  CheckCircle2,
  Search,
  Boxes,
  Lock,
  Plus,
  Store,
  Edit2,
  Trash2,
  Workflow,
} from 'lucide-react';
import {
  BUSINESS_TYPES,
  ERP_MODULES,
  BusinessQuestionnaireAnswers,
  computeRecommendedModules,
} from '../../lib/business-modules';
import ScrollArrows from '../ScrollArrows';
import { getBusinessIcon } from './wizardConstants';

interface WizardStepsEarlyProps {
  currentStep: number;
  setCurrentStep: (step: number) => void;
  businessType: string;
  handleSelectBusinessType: (t: string) => void;
  businessTypeSearch: string;
  setBusinessTypeSearch: (v: string) => void;
  selectedCategoryTab: string;
  setSelectedCategoryTab: (v: string) => void;
  currentBizDef: any;
  questionnaireAnswers: BusinessQuestionnaireAnswers;
  handleQuestionChange: (u: Partial<BusinessQuestionnaireAnswers>) => void;
  enabledModules: string[];
  setEnabledModules: React.Dispatch<React.SetStateAction<string[]>>;
  handleToggleModuleWizard: (id: string, isCore?: boolean) => void;
  businessName: string;
  setBusinessName: (v: string) => void;
  country: string;
  setCountry: (v: string) => void;
  city: string;
  setCity: (v: string) => void;
  stateProvince: string;
  setStateProvince: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  taxRegNumber: string;
  setTaxRegNumber: (v: string) => void;
  address: string;
  setAddress: (v: string) => void;
  fiscalYearPreset: string;
  applyPreset: (p: 'jan-dec' | 'jul-jun' | 'apr-mar' | 'custom') => void;
  fiscalStart: string;
  setFiscalStart: (v: string) => void;
  fiscalEnd: string;
  setFiscalEnd: (v: string) => void;
  migrationDate: string;
  setMigrationDate: (v: string) => void;
  currencyCode: string;
  setCurrencyCode: (v: string) => void;
  currencySymbol: string;
  setCurrencySymbol: (v: string) => void;
  taxMode: 'exclusive' | 'inclusive';
  setTaxMode: (v: 'exclusive' | 'inclusive') => void;
  taxRates: Array<{ id: string; name: string; rate: number; isDefault: boolean }>;
  newTaxName: string;
  setNewTaxName: (v: string) => void;
  newTaxRate: number;
  setNewTaxRate: (v: number) => void;
  newTaxIsDefault: boolean;
  setNewTaxIsDefault: (v: boolean) => void;
  handleAddTaxRate: () => void;
  handleResetInternationalTaxes: () => void;
  editingTaxId: string | null;
  setEditingTaxId: (v: string | null) => void;
  editTaxName: string;
  setEditTaxName: (v: string) => void;
  editTaxRate: number;
  setEditTaxRate: (v: number) => void;
  handleSaveEditTax: (id: string) => void;
  handleSetDefaultTax: (id: string) => void;
  handleDeleteTaxRate: (id: string) => void;
  invoicePrefix: string;
  setInvoicePrefix: (v: string) => void;
  invoiceStartNum: string;
  setInvoiceStartNum: (v: string) => void;
  purchasePrefix: string;
  setPurchasePrefix: (v: string) => void;
  receiptPrefix: string;
  setReceiptPrefix: (v: string) => void;
  showLogoOnPrint: boolean;
  setShowLogoOnPrint: (v: boolean) => void;
  showTaxOnPrint: boolean;
  setShowTaxOnPrint: (v: boolean) => void;
  showQrOnPrint: boolean;
  setShowQrOnPrint: (v: boolean) => void;
  receiptFooterNote: string;
  setReceiptFooterNote: (v: string) => void;
  accountsList: Array<{ code: string; name: string; type: string; subType?: string }>;
  handleResetAccountsToGAAP: () => void;
  newAccCode: string;
  setNewAccCode: (v: string) => void;
  newAccName: string;
  setNewAccName: (v: string) => void;
  newAccType: string;
  setNewAccType: (v: string) => void;
  handleAddAccount: () => void;
  accTypeFilter: string;
  setAccTypeFilter: (v: string) => void;
  accSearchQuery: string;
  setAccSearchQuery: (v: string) => void;
  editingAccCode: string | null;
  editAccName: string;
  setEditAccName: (v: string) => void;
  editAccType: string;
  setEditAccType: (v: string) => void;
  handleStartEditAccount: (acc: { code: string; name: string; type: string }) => void;
  handleSaveEditAccount: (code: string) => void;
  handleCancelEditAccount: () => void;
  handleDeleteAccount: (code: string) => void;
}

export default function WizardStepsEarly(props: WizardStepsEarlyProps) {
  const { currentStep } = props;

  if (currentStep === 1) {
    const filteredBiz = BUSINESS_TYPES.filter((b) => {
      if (props.selectedCategoryTab !== 'All' && b.category !== props.selectedCategoryTab) return false;
      if (props.businessTypeSearch.trim()) {
        const q = props.businessTypeSearch.toLowerCase();
        return (
          b.name.toLowerCase().includes(q) ||
          b.tagline.toLowerCase().includes(q) ||
          b.description.toLowerCase().includes(q)
        );
      }
      return true;
    });

    const toggleRows = [
      {
        label: 'Counter POS Billing',
        active: props.questionnaireAnswers.needsPOS,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ needsPOS: val }),
      },
      {
        label: 'Track Stock & Inventory',
        active: props.questionnaireAnswers.hasInventory,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ hasInventory: val }),
      },
      {
        label: 'Staff & Payroll',
        active: props.questionnaireAnswers.hasEmployees,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ hasEmployees: val }),
      },
      {
        label: 'Multiple Branches',
        active: props.questionnaireAnswers.hasBranches,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ hasBranches: val }),
      },
      {
        label: 'Projects & Jobs',
        active: props.questionnaireAnswers.usesProjects,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ usesProjects: val }),
      },
      {
        label: 'Appointments',
        active: props.questionnaireAnswers.needsAppointments,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ needsAppointments: val }),
      },
      {
        label: 'Memberships & Plans',
        active: props.questionnaireAnswers.needsMemberships,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ needsMemberships: val }),
      },
      {
        label: 'Manufacturing / BOM',
        active: props.questionnaireAnswers.manufacturesProducts,
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => props.handleQuestionChange({ manufacturesProducts: val }),
      },
      {
        label: 'Batch & Expiry Tracking',
        active: Boolean(props.questionnaireAnswers.specializedFeatures?.includes('batch_expiry')),
        yes: 'Yes',
        no: 'No',
        onChange: (val: boolean) => {
          const cur = props.questionnaireAnswers.specializedFeatures || [];
          const updated = val
            ? cur.includes('batch_expiry')
              ? cur
              : [...cur, 'batch_expiry']
            : cur.filter((f) => f !== 'batch_expiry');
          props.handleQuestionChange({ specializedFeatures: updated });
        },
      },
    ];

    return (
      <div className="space-y-4">
        {/* Filter & Search */}
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center justify-between">
          <ScrollArrows className="flex items-center gap-1.5 pb-1 sm:pb-0">
            {[
              { id: 'All', label: 'All Models' },
              { id: 'Retail & Supermarket', label: 'Retail' },
              { id: 'Wholesale & Distribution', label: 'Wholesale' },
              { id: 'Restaurant & Dining', label: 'Restaurant' },
              { id: 'Services & Agency', label: 'Services' },
              { id: 'Construction', label: 'Construction' },
              { id: 'Manufacturing', label: 'Manufacturing' },
              { id: 'Pharmacy & Health', label: 'Pharmacy' },
              { id: 'Gym & Salon', label: 'Gym / Salon' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => props.setSelectedCategoryTab(tab.id)}
                className={`px-3 py-1.5 text-xs rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  props.selectedCategoryTab === tab.id
                    ? 'bg-brand-primary text-white font-semibold'
                    : 'bg-bg-card text-text-muted hover:text-text-main border border-border-subtle hover:bg-bg-alt'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </ScrollArrows>

          <div className="relative sm:w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search business type..."
              value={props.businessTypeSearch}
              onChange={(e) => props.setBusinessTypeSearch(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main placeholder:text-text-muted focus:outline-none focus:border-brand-primary"
            />
          </div>
        </div>

        {/* Business Type List */}
        <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle max-h-72 overflow-y-auto">
          {filteredBiz.map((b) => {
            const isSelected = b.id === props.businessType;
            const IconComponent = getBusinessIcon(b.iconName);
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => props.handleSelectBusinessType(b.id)}
                className={`w-full px-3.5 py-3 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                  isSelected ? 'bg-brand-primary/5' : 'hover:bg-bg-alt/60'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`p-2 rounded-lg shrink-0 ${
                      isSelected ? 'bg-brand-primary text-white' : 'bg-bg-alt text-brand-primary border border-border-subtle'
                    }`}
                  >
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-text-main truncate">{b.name}</span>
                      <span className="hidden sm:inline text-[10px] px-1.5 py-0.5 rounded bg-bg-alt text-text-muted border border-border-subtle">
                        {b.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted truncate">{b.tagline}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] text-text-muted hidden sm:inline">
                    {b.recommendedModules.length} modules
                  </span>
                  {isSelected ? (
                    <span className="p-1 rounded-full bg-brand-primary text-white">
                      <Check className="w-3 h-3" />
                    </span>
                  ) : (
                    <span className="w-5 h-5 rounded-full border border-border-subtle" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Business Features List */}
        <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle">
          <div className="px-4 py-2.5 bg-bg-alt/60 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text-main">What Do You Sell?</span>
            <div className="flex items-center gap-1">
              {[
                { id: 'products', label: 'Goods' },
                { id: 'services', label: 'Services' },
                { id: 'both', label: 'Both' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => props.handleQuestionChange({ sellsType: opt.id as any })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    props.questionnaireAnswers.sellsType === opt.id
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {toggleRows.map((row) => (
            <div key={row.label} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
              <span className="font-medium text-text-main">{row.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => row.onChange(true)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    row.active
                      ? 'bg-brand-primary text-white border-brand-primary'
                      : 'bg-bg-alt border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  {row.yes}
                </button>
                <button
                  type="button"
                  onClick={() => row.onChange(false)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    !row.active
                      ? 'bg-bg-card border-border-strong text-text-main font-semibold'
                      : 'bg-bg-alt border-border-subtle text-text-muted hover:text-text-main'
                  }`}
                >
                  {row.no}
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Active Modules List */}
        <div className="p-4 bg-bg-card border border-border-subtle rounded-xl space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-text-main flex items-center gap-2">
              <Boxes className="w-4 h-4 text-brand-primary" />
              <span>Active Modules ({props.enabledModules.length})</span>
            </h4>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => props.setEnabledModules(ERP_MODULES.map((m) => m.id))}
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 cursor-pointer"
              >
                Enable All
              </button>
              <button
                type="button"
                onClick={() =>
                  props.setEnabledModules(computeRecommendedModules(props.businessType, props.questionnaireAnswers))
                }
                className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle cursor-pointer"
              >
                Recommended
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ERP_MODULES.map((mod) => {
              const isActive = props.enabledModules.includes(mod.id);
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => props.handleToggleModuleWizard(mod.id, mod.isCore)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    isActive
                      ? 'bg-brand-primary/10 border-brand-primary/30 text-brand-primary font-semibold'
                      : 'bg-bg-alt border-border-subtle text-text-muted opacity-70 hover:opacity-100'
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
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (currentStep === 2) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Business Name *</label>
            <input
              type="text"
              value={props.businessName}
              onChange={(e) => props.setBusinessName(e.target.value)}
              placeholder="e.g. Acme Trading Co."
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Business Type</label>
            <div className="flex items-center justify-between px-3 py-2 bg-bg-alt border border-border-subtle rounded-lg text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Store className="w-4 h-4 text-brand-primary shrink-0" />
                <span className="font-medium text-text-main truncate">{props.currentBizDef.name}</span>
              </div>
              <button
                type="button"
                onClick={() => props.setCurrentStep(1)}
                className="text-[11px] text-brand-primary hover:underline font-medium cursor-pointer shrink-0"
              >
                Change
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Country</label>
            <input
              type="text"
              value={props.country}
              onChange={(e) => props.setCountry(e.target.value)}
              placeholder="Country"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">City</label>
            <input
              type="text"
              value={props.city}
              onChange={(e) => props.setCity(e.target.value)}
              placeholder="City"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">State / Province</label>
            <input
              type="text"
              value={props.stateProvince}
              onChange={(e) => props.setStateProvince(e.target.value)}
              placeholder="State"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Phone</label>
            <input
              type="text"
              value={props.phone}
              onChange={(e) => props.setPhone(e.target.value)}
              placeholder="+1 555 019 2834"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Email</label>
            <input
              type="email"
              value={props.email}
              onChange={(e) => props.setEmail(e.target.value)}
              placeholder="admin@company.com"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Tax / VAT ID</label>
            <input
              type="text"
              value={props.taxRegNumber}
              onChange={(e) => props.setTaxRegNumber(e.target.value)}
              placeholder="Tax ID"
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-text-main mb-1">Address</label>
          <input
            type="text"
            value={props.address}
            onChange={(e) => props.setAddress(e.target.value)}
            placeholder="Street address"
            className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
          />
        </div>
      </div>
    );
  }

  if (currentStep === 3) {
    return (
      <div className="space-y-4">
        <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle">
          {[
            { id: 'jan-dec', label: 'Jan 1 – Dec 31', desc: 'Calendar Year' },
            { id: 'jul-jun', label: 'Jul 1 – Jun 30', desc: 'Mid-Year Cycle' },
            { id: 'apr-mar', label: 'Apr 1 – Mar 31', desc: 'Fiscal Year Cycle' },
            { id: 'custom', label: 'Custom Range', desc: 'Manual Dates' },
          ].map((preset) => {
            const active = props.fiscalYearPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => props.applyPreset(preset.id as any)}
                className={`w-full px-4 py-3 flex items-center justify-between text-left transition-colors cursor-pointer ${
                  active ? 'bg-brand-primary/5' : 'hover:bg-bg-alt/60'
                }`}
              >
                <div>
                  <p className={`text-xs font-semibold ${active ? 'text-brand-primary' : 'text-text-main'}`}>
                    {preset.label}
                  </p>
                  <p className="text-[11px] text-text-muted">{preset.desc}</p>
                </div>
                {active && (
                  <span className="p-1 rounded-full bg-brand-primary text-white">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Year Start</label>
            <input
              type="date"
              value={props.fiscalStart}
              onChange={(e) => props.setFiscalStart(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Year End</label>
            <input
              type="date"
              value={props.fiscalEnd}
              onChange={(e) => props.setFiscalEnd(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Opening Balance Date</label>
            <input
              type="date"
              value={props.migrationDate}
              onChange={(e) => props.setMigrationDate(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
        </div>
      </div>
    );
  }

  if (currentStep === 4) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Currency</label>
            <select
              value={props.currencyCode}
              onChange={(e) => {
                const code = e.target.value;
                props.setCurrencyCode(code);
                if (code === 'USD') props.setCurrencySymbol('$');
                else if (code === 'EUR') props.setCurrencySymbol('€');
                else if (code === 'GBP') props.setCurrencySymbol('£');
                else if (code === 'AED') props.setCurrencySymbol('AED');
                else if (code === 'SAR') props.setCurrencySymbol('SAR');
                else if (code === 'CAD') props.setCurrencySymbol('C$');
                else if (code === 'AUD') props.setCurrencySymbol('A$');
                else if (code === 'PKR') props.setCurrencySymbol('₨');
              }}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            >
              <option value="USD">USD - US Dollar ($)</option>
              <option value="EUR">EUR - Euro (€)</option>
              <option value="GBP">GBP - British Pound (£)</option>
              <option value="AED">AED - UAE Dirham</option>
              <option value="SAR">SAR - Saudi Riyal</option>
              <option value="CAD">CAD - Canadian Dollar</option>
              <option value="AUD">AUD - Australian Dollar</option>
              <option value="PKR">PKR - Pakistani Rupee (₨)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Symbol</label>
            <input
              type="text"
              value={props.currencySymbol}
              onChange={(e) => props.setCurrencySymbol(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Tax Mode</label>
            <select
              value={props.taxMode}
              onChange={(e) => props.setTaxMode(e.target.value as any)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            >
              <option value="exclusive">Tax Exclusive</option>
              <option value="inclusive">Tax Inclusive</option>
            </select>
          </div>
        </div>

        <div className="bg-bg-card border border-border-subtle rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-bg-alt border-b border-border-subtle flex flex-wrap justify-between items-center gap-2">
            <span className="text-xs font-semibold text-text-main">Tax Rates</span>
            <button
              type="button"
              onClick={props.handleResetInternationalTaxes}
              className="text-[11px] text-brand-primary hover:underline font-medium cursor-pointer"
            >
              Reset Defaults
            </button>
          </div>

          <div className="p-3 border-b border-border-subtle grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-medium text-text-muted mb-1">Tax Name</label>
              <input
                type="text"
                placeholder="e.g. Standard VAT"
                value={props.newTaxName}
                onChange={(e) => props.setNewTaxName(e.target.value)}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-[10px] font-medium text-text-muted mb-1">Rate (%)</label>
              <input
                type="number"
                step="0.01"
                placeholder="0"
                value={props.newTaxRate || ''}
                onChange={(e) => props.setNewTaxRate(Number(e.target.value))}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
              />
            </div>
            <div className="sm:col-span-2 pb-1.5">
              <label className="flex items-center gap-1.5 text-xs text-text-main cursor-pointer">
                <input
                  type="checkbox"
                  checked={props.newTaxIsDefault}
                  onChange={(e) => props.setNewTaxIsDefault(e.target.checked)}
                  className="rounded accent-brand-primary"
                />
                <span className="text-[11px]">Default</span>
              </label>
            </div>
            <div className="sm:col-span-2">
              <button
                type="button"
                onClick={props.handleAddTaxRate}
                className="w-full py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-border-subtle text-xs">
            {props.taxRates.map((t) => (
              <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                {props.editingTaxId === t.id ? (
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <div className="sm:col-span-6">
                      <input
                        type="text"
                        value={props.editTaxName}
                        onChange={(e) => props.setEditTaxName(e.target.value)}
                        className="w-full px-2.5 py-1 bg-bg-alt border border-brand-primary rounded text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        step="0.01"
                        value={props.editTaxRate}
                        onChange={(e) => props.setEditTaxRate(Number(e.target.value))}
                        className="w-full px-2.5 py-1 bg-bg-alt border border-brand-primary rounded text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => props.handleSaveEditTax(t.id)}
                        className="px-2.5 py-1 bg-emerald-600 text-white rounded text-[11px] font-medium cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => props.setEditingTaxId(null)}
                        className="px-2 py-1 bg-bg-alt text-text-muted rounded text-[11px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium text-text-main truncate">{t.name}</span>
                      {t.isDefault ? (
                        <span className="px-2 py-0.5 bg-brand-primary/10 text-brand-primary text-[10px] rounded font-medium shrink-0">
                          Default
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => props.handleSetDefaultTax(t.id)}
                          className="text-[10px] text-text-muted hover:text-brand-primary cursor-pointer shrink-0"
                        >
                          Set default
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-medium text-text-main">{t.rate}%</span>
                      <button
                        type="button"
                        onClick={() => {
                          props.setEditingTaxId(t.id);
                          props.setEditTaxName(t.name);
                          props.setEditTaxRate(t.rate);
                        }}
                        className="p-1 text-text-muted hover:text-brand-primary cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.handleDeleteTaxRate(t.id)}
                        className="p-1 text-text-muted hover:text-rose-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (currentStep === 5) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Invoice Prefix</label>
            <input
              type="text"
              value={props.invoicePrefix}
              onChange={(e) => props.setInvoicePrefix(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Start Number</label>
            <input
              type="text"
              value={props.invoiceStartNum}
              onChange={(e) => props.setInvoiceStartNum(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Bill Prefix</label>
            <input
              type="text"
              value={props.purchasePrefix}
              onChange={(e) => props.setPurchasePrefix(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-text-main mb-1">Receipt Prefix</label>
            <input
              type="text"
              value={props.receiptPrefix}
              onChange={(e) => props.setReceiptPrefix(e.target.value)}
              className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
            />
          </div>
        </div>

        <div className="p-3.5 bg-bg-card border border-border-subtle rounded-xl space-y-2.5">
          <span className="text-xs font-semibold text-text-main block">Print Options</span>
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={props.showLogoOnPrint}
                onChange={(e) => props.setShowLogoOnPrint(e.target.checked)}
                className="rounded accent-brand-primary"
              />
              <span>Show Logo</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={props.showTaxOnPrint}
                onChange={(e) => props.setShowTaxOnPrint(e.target.checked)}
                className="rounded accent-brand-primary"
              />
              <span>Show Tax ID</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={props.showQrOnPrint}
                onChange={(e) => props.setShowQrOnPrint(e.target.checked)}
                className="rounded accent-brand-primary"
              />
              <span>Show QR Code</span>
            </label>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-text-main mb-1">Receipt Footer</label>
          <textarea
            rows={2}
            value={props.receiptFooterNote}
            onChange={(e) => props.setReceiptFooterNote(e.target.value)}
            className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
          />
        </div>
      </div>
    );
  }

  // Step 6: Chart of Accounts
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-card px-3.5 py-2.5 rounded-xl border border-border-subtle">
        <div className="flex items-center gap-2">
          <Workflow className="w-4 h-4 text-brand-primary" />
          <span className="text-xs font-semibold text-text-main">
            Accounts ({props.accountsList.length})
          </span>
        </div>
        <button
          type="button"
          onClick={props.handleResetAccountsToGAAP}
          className="text-[11px] text-text-muted hover:text-brand-primary px-2.5 py-1 rounded-lg border border-border-subtle hover:bg-bg-alt cursor-pointer"
        >
          Reset Defaults
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center">
        <div className="sm:col-span-3">
          <input
            type="text"
            placeholder="Code"
            value={props.newAccCode}
            onChange={(e) => props.setNewAccCode(e.target.value)}
            className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
          />
        </div>
        <div className="sm:col-span-4">
          <input
            type="text"
            placeholder="Account Name"
            value={props.newAccName}
            onChange={(e) => props.setNewAccName(e.target.value)}
            className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={props.newAccType}
            onChange={(e) => props.setNewAccType(e.target.value)}
            className="w-full px-2 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs"
          >
            <option value="Asset">Asset</option>
            <option value="Liability">Liability</option>
            <option value="Equity">Equity</option>
            <option value="Revenue">Revenue</option>
            <option value="Expense">Expense</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <button
            type="button"
            onClick={props.handleAddAccount}
            className="w-full py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center justify-between">
        <ScrollArrows className="flex items-center gap-1 pb-1 sm:pb-0">
          {['All', 'Asset', 'Liability', 'Equity', 'Revenue', 'Expense'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => props.setAccTypeFilter(cat)}
              className={`px-2.5 py-1 text-xs rounded-lg font-medium whitespace-nowrap cursor-pointer ${
                props.accTypeFilter === cat
                  ? 'bg-brand-primary text-white'
                  : 'bg-bg-card text-text-muted border border-border-subtle'
              }`}
            >
              {cat}
            </button>
          ))}
        </ScrollArrows>
        <input
          type="text"
          placeholder="Search accounts..."
          value={props.accSearchQuery}
          onChange={(e) => props.setAccSearchQuery(e.target.value)}
          className="w-full sm:w-48 px-3 py-1.5 bg-bg-card border border-border-subtle rounded-lg text-xs text-text-main"
        />
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-xl max-h-72 overflow-y-auto divide-y divide-border-subtle text-xs">
        {props.accountsList
          .filter((acc) => {
            if (props.accTypeFilter !== 'All') {
              const target = props.accTypeFilter.toLowerCase();
              const current = acc.type.toLowerCase();
              if (target === 'revenue') {
                if (current !== 'revenue' && current !== 'income') return false;
              } else if (current !== target) {
                return false;
              }
            }
            if (props.accSearchQuery.trim()) {
              const q = props.accSearchQuery.toLowerCase();
              return acc.code.toLowerCase().includes(q) || acc.name.toLowerCase().includes(q);
            }
            return true;
          })
          .map((acc) => {
            const isEditing = props.editingAccCode === acc.code;
            return (
              <div key={acc.code} className="px-3 py-2 flex items-center justify-between gap-2">
                {isEditing ? (
                  <div className="flex-1 flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-brand-primary">{acc.code}</span>
                    <input
                      type="text"
                      value={props.editAccName}
                      onChange={(e) => props.setEditAccName(e.target.value)}
                      className="flex-1 min-w-[120px] px-2 py-1 bg-bg-card border border-brand-primary rounded text-xs"
                    />
                    <select
                      value={props.editAccType}
                      onChange={(e) => props.setEditAccType(e.target.value)}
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
                      onClick={() => props.handleSaveEditAccount(acc.code)}
                      className="px-2.5 py-1 bg-brand-primary text-white rounded text-xs cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={props.handleCancelEditAccount}
                      className="px-2 py-1 bg-bg-alt border border-border-subtle rounded text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono font-semibold text-brand-primary w-11 shrink-0">{acc.code}</span>
                      <span className="font-medium text-text-main truncate">{acc.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="px-2 py-0.5 rounded bg-bg-alt border border-border-subtle text-[11px] text-text-muted">
                        {acc.type}
                      </span>
                      <button
                        type="button"
                        onClick={() => props.handleStartEditAccount(acc)}
                        className="p-1 text-text-muted hover:text-brand-primary cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => props.handleDeleteAccount(acc.code)}
                        className="p-1 text-text-muted hover:text-rose-500 cursor-pointer"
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
  );
}
