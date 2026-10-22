import React, { useMemo, useRef, useState } from 'react';
import { Lock, RotateCcw, Save } from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import {
  BUSINESS_TYPES,
  ERP_MODULES,
  computeRecommendedModules,
} from '../../lib/business-modules';
import { cn } from '../../lib/utils';

const CATEGORY_ORDER = ['Core', 'Commerce & Sales', 'Operations', 'Industry Specific', 'Finance & HR', 'Governance'];

const TERM_FIELDS: { key: string; label: string; placeholder: string }[] = [
  { key: 'customerLabel', label: 'Customer (singular)', placeholder: 'Customer' },
  { key: 'customersLabel', label: 'Customers (plural)', placeholder: 'Customers' },
  { key: 'itemLabel', label: 'Product (singular)', placeholder: 'Product' },
  { key: 'itemsLabel', label: 'Products (plural)', placeholder: 'Products' },
  { key: 'supplierLabel', label: 'Supplier (singular)', placeholder: 'Supplier' },
  { key: 'suppliersLabel', label: 'Suppliers (plural)', placeholder: 'Suppliers' },
  { key: 'salesLabel', label: 'Sales / POS', placeholder: 'POS Sales' },
  { key: 'purchaseLabel', label: 'Purchases', placeholder: 'Purchases' },
  { key: 'inventoryLabel', label: 'Inventory', placeholder: 'Inventory' },
];

type Terms = Record<string, string>;

function Switch({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: () => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
        checked ? 'bg-brand-primary' : 'bg-border-subtle',
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
      )}
    >
      <span
        className={cn(
          'inline-block h-4 w-4 rounded-full bg-white shadow-xs transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  );
}

export default function ERPModulesSettings() {
  const { tenant, updateTenant } = useAuthStore();
  const { addToast } = useUIStore();

  const [businessType, setBusinessType] = useState<string>(tenant?.businessType || 'supermarket');
  const [enabledModules, setEnabledModules] = useState<string[]>(() => {
    if (tenant?.enabledModules && tenant.enabledModules.length > 0) return tenant.enabledModules;
    const biz = BUSINESS_TYPES.find(b => b.id === (tenant?.businessType || 'supermarket'));
    return biz ? biz.recommendedModules : [
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings', 'pos', 'inventory',
    ];
  });
  const [terms, setTerms] = useState<Terms>({
    customerLabel: tenant?.customTerminology?.customer || '',
    customersLabel: tenant?.customTerminology?.customers || '',
    itemLabel: tenant?.customTerminology?.product || '',
    itemsLabel: tenant?.customTerminology?.products || '',
    supplierLabel: tenant?.customTerminology?.supplier || '',
    suppliersLabel: tenant?.customTerminology?.suppliers || '',
    salesLabel: tenant?.customTerminology?.pos || '',
    purchaseLabel: tenant?.customTerminology?.purchase || '',
    inventoryLabel: tenant?.customTerminology?.inventory || '',
  });
  const [isSaving, setIsSaving] = useState(false);

  const snapshot = (type: string, mods: string[], t: Terms) =>
    JSON.stringify({ type, mods: [...mods].sort(), t });
  const baseline = useRef(snapshot(businessType, enabledModules, terms));
  const dirty = snapshot(businessType, enabledModules, terms) !== baseline.current;

  const activeBiz = BUSINESS_TYPES.find(b => b.id === businessType) || BUSINESS_TYPES[0];

  const businessGroups = useMemo(() => {
    const groups = new Map<string, typeof BUSINESS_TYPES>();
    BUSINESS_TYPES.forEach(b => {
      const list = groups.get(b.category) || [];
      list.push(b);
      groups.set(b.category, list);
    });
    return [...groups.entries()];
  }, []);

  const termsFromDefinition = (def: (typeof BUSINESS_TYPES)[number]): Terms => ({
    customerLabel: def.terminology.customerLabel,
    customersLabel: def.terminology.customersLabel,
    itemLabel: def.terminology.itemLabel,
    itemsLabel: def.terminology.itemsLabel,
    supplierLabel: def.terminology.supplierLabel,
    suppliersLabel: def.terminology.suppliersLabel,
    salesLabel: def.terminology.salesLabel,
    purchaseLabel: def.terminology.purchaseLabel,
    inventoryLabel: def.terminology.inventoryLabel,
  });

  const handleBusinessTypeChange = (newType: string) => {
    setBusinessType(newType);
    const def = BUSINESS_TYPES.find(b => b.id === newType);
    if (!def) return;
    setEnabledModules(computeRecommendedModules(newType, def.defaultQuestions));
    setTerms(termsFromDefinition(def));
  };

  const toggleModule = (id: string, isCore?: boolean) => {
    if (isCore) return;
    setEnabledModules(prev => (prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    if (!tenant?.id) return;
    setIsSaving(true);
    try {
      await updateTenant({
        businessType,
        enabledModules,
        customTerminology: {
          customer: terms.customerLabel.trim() || undefined,
          customers: terms.customersLabel.trim() || undefined,
          product: terms.itemLabel.trim() || undefined,
          products: terms.itemsLabel.trim() || undefined,
          supplier: terms.supplierLabel.trim() || undefined,
          suppliers: terms.suppliersLabel.trim() || undefined,
          pos: terms.salesLabel.trim() || undefined,
          purchase: terms.purchaseLabel.trim() || undefined,
          inventory: terms.inventoryLabel.trim() || undefined,
        },
      });
      baseline.current = snapshot(businessType, enabledModules, terms);
      addToast?.('Business configuration saved', 'success');
    } catch (err: any) {
      console.error(err);
      addToast?.(`Failed to save: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const activeCount = ERP_MODULES.filter(m => m.isCore || enabledModules.includes(m.id)).length;

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-semibold text-text-main font-display">Business &amp; Modules</h2>
          <p className="text-xs text-text-muted mt-0.5">Choose your business type and switch on only what you use.</p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || !dirty}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5 shrink-0" />
          {isSaving ? 'Saving…' : 'Save'}
        </button>
      </div>

      {/* Business type */}
      <section className="bg-bg-card border border-border-subtle rounded-2xl p-4 sm:p-5 space-y-3">
        <label htmlFor="biz-type" className="block text-xs font-medium text-text-muted">Business type</label>
        <select
          id="biz-type"
          value={businessType}
          onChange={e => handleBusinessTypeChange(e.target.value)}
          className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-bg-alt text-sm text-text-main cursor-pointer"
        >
          {businessGroups.map(([category, list]) => (
            <optgroup key={category} label={category}>
              {list.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </optgroup>
          ))}
        </select>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-text-muted min-w-0 flex-1">{activeBiz.tagline}</p>
          <button
            type="button"
            onClick={() => setEnabledModules([...activeBiz.recommendedModules])}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-primary hover:underline cursor-pointer shrink-0"
          >
            <RotateCcw className="w-3 h-3 shrink-0" />
            Use recommended modules
          </button>
        </div>
      </section>

      {/* Modules */}
      <section className="bg-bg-card border border-border-subtle rounded-2xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
          <h3 className="text-sm font-semibold text-text-main">
            Modules <span className="font-normal text-text-muted">· {activeCount} of {ERP_MODULES.length} on</span>
          </h3>
          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => setEnabledModules(ERP_MODULES.map(m => m.id))}
              className="text-brand-primary hover:underline cursor-pointer"
            >
              Turn all on
            </button>
            <button
              type="button"
              onClick={() => setEnabledModules(ERP_MODULES.filter(m => m.isCore).map(m => m.id))}
              className="text-text-muted hover:text-text-main hover:underline cursor-pointer"
            >
              Core only
            </button>
          </div>
        </div>

        {CATEGORY_ORDER.map(category => {
          const list = ERP_MODULES.filter(m => m.category === category);
          if (!list.length) return null;
          return (
            <div key={category} className="pt-4">
              <h4 className="text-[11px] font-medium uppercase tracking-wider text-text-muted mb-1">{category}</h4>
              <ul className="divide-y divide-border-subtle">
                {list.map(mod => {
                  const on = !!mod.isCore || enabledModules.includes(mod.id);
                  return (
                    <li key={mod.id} className="flex items-center justify-between gap-3 py-2.5 min-w-0">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-sm text-text-main">
                          <span className="truncate">{mod.name}</span>
                          {mod.isCore && <Lock className="w-3 h-3 text-text-muted shrink-0" aria-label="Always on" />}
                        </div>
                        <p className="text-xs text-text-muted truncate">{mod.description}</p>
                      </div>
                      <Switch
                        checked={on}
                        disabled={!!mod.isCore}
                        onChange={() => toggleModule(mod.id, mod.isCore)}
                        label={`${mod.name} module`}
                      />
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      {/* Labels (collapsed by default) */}
      <details className="group bg-bg-card border border-border-subtle rounded-2xl p-4 sm:p-5">
        <summary className="flex items-center justify-between gap-2 cursor-pointer list-none text-sm font-semibold text-text-main">
          <span>Custom labels <span className="font-normal text-text-muted">· optional</span></span>
          <span className="text-xs font-normal text-text-muted group-open:hidden">Show</span>
          <span className="text-xs font-normal text-text-muted hidden group-open:inline">Hide</span>
        </summary>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {TERM_FIELDS.map(f => (
            <label key={f.key} className="block min-w-0">
              <span className="block text-xs text-text-muted mb-1">{f.label}</span>
              <input
                type="text"
                value={terms[f.key]}
                placeholder={f.placeholder}
                onChange={e => setTerms({ ...terms, [f.key]: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-border-subtle bg-bg-alt text-sm text-text-main"
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setTerms(termsFromDefinition(activeBiz))}
          className="mt-3 inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-text-main hover:underline cursor-pointer"
        >
          <RotateCcw className="w-3 h-3 shrink-0" /> Reset to business-type defaults
        </button>
      </details>

      {/* Unsaved-changes bar */}
      {dirty && (
        <div className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-6 sm:inset-x-auto z-30 flex items-center justify-between gap-3 bg-text-main text-bg-main rounded-2xl px-4 py-2.5 shadow-lg">
          <span className="text-xs">Unsaved changes</span>
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="px-3 py-1.5 rounded-lg bg-bg-main text-text-main text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
          >
            {isSaving ? 'Saving…' : 'Save'}
          </button>
        </div>
      )}
    </div>
  );
}
