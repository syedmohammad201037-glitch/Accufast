import React from 'react';
import {
  Download,
  Upload,
  Plus,
  Package,
  Trash2,
  Users,
  Truck,
  CheckCircle2,
  Check,
  HardDrive,
} from 'lucide-react';
import { ERP_MODULES } from '../../lib/business-modules';
import {
  downloadProductBulkTemplate,
  downloadCustomerBulkTemplate,
  downloadSupplierBulkTemplate,
  downloadFixedAssetsBulkTemplate,
} from '../../lib/bulk-import-utils';

interface WizardStepsFinalProps {
  currentStep: number;
  currencyCode: string;
  currencySymbol: string;
  businessName: string;
  currentBizDef: any;
  enabledModules: string[];
  accountsList: Array<{ code: string; name: string; type: string }>;

  fixedAssetFileRef: React.RefObject<HTMLInputElement | null>;
  totalFixedAssets: number;
  annualDepreciationEst: number;
  fixedAssets: any[];
  setFixedAssets: React.Dispatch<React.SetStateAction<any[]>>;
  newAssetName: string;
  setNewAssetName: (v: string) => void;
  newAssetDescription: string;
  setNewAssetDescription: (v: string) => void;
  newAssetCategory: string;
  setNewAssetCategory: (v: string) => void;
  newAssetCost: number;
  setNewAssetCost: (v: number) => void;
  newAssetDate: string;
  setNewAssetDate: (v: string) => void;
  newAssetYears: number;
  setNewAssetYears: (v: number) => void;
  newAssetDepMethod: 'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None';
  setNewAssetDepMethod: (v: any) => void;
  newAssetResidual: number;
  setNewAssetResidual: (v: number) => void;
  newAssetLocation: string;
  setNewAssetLocation: (v: string) => void;
  newAssetSerial: string;
  setNewAssetSerial: (v: string) => void;
  handleAddFixedAsset: () => void;

  initialBudgets: Array<{
    accountId: string;
    accountCode: string;
    accountName: string;
    budgetAmount: number;
    period: string;
    notes?: string;
  }>;
  setInitialBudgets: React.Dispatch<React.SetStateAction<any[]>>;
  newBudgetAccCode: string;
  setNewBudgetAccCode: (v: string) => void;
  newBudgetAmount: number;
  setNewBudgetAmount: (v: number) => void;
  totalBudgetedExpenses: number;
  totalBudgetedRevenue: number;

  bulkProdFileRef: React.RefObject<HTMLInputElement | null>;
  bulkCustFileRef: React.RefObject<HTMLInputElement | null>;
  bulkSuppFileRef: React.RefObject<HTMLInputElement | null>;
  productsList: any[];
  customersList: any[];
  suppliersList: any[];
  processUploadedFile: (file: File, type: 'customers' | 'suppliers' | 'products') => void;

  totalAssets: number;
  calculatedCapital: number;
  isBackingUp: boolean;
  handleDownloadInitialBackup: () => void;
}

export default function WizardStepsFinal(props: WizardStepsFinalProps) {
  const { currentStep, currencySymbol } = props;

  if (currentStep === 12) {
    return (
      <div className="space-y-4">
        <input
          type="file"
          ref={props.fixedAssetFileRef}
          accept=".csv,.xlsx,.xls"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              props.processUploadedFile(file, 'fixedAssets' as any);
              e.target.value = '';
            }
          }}
        />

        <div className="flex flex-wrap gap-3 items-center justify-between bg-bg-card p-3.5 rounded-xl border border-border-subtle">
          <div className="flex flex-wrap items-center gap-5 text-xs">
            <div>
              <span className="text-[11px] text-text-muted block">Total Cost</span>
              <span className="font-semibold text-brand-primary font-mono">
                {currencySymbol} {props.totalFixedAssets.toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-text-muted block">Yearly Depreciation</span>
              <span className="font-semibold text-emerald-600 font-mono">
                {currencySymbol} {Math.round(props.annualDepreciationEst).toLocaleString()}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-text-muted block">Count</span>
              <span className="font-semibold text-text-main">{props.fixedAssets.length}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadFixedAssetsBulkTemplate('csv')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border-subtle bg-bg-alt text-xs font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Template
            </button>
            <button
              type="button"
              onClick={() => props.fixedAssetFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-brand-primary text-white text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" /> Import
            </button>
          </div>
        </div>

        <div className="p-3.5 bg-bg-card border border-border-subtle rounded-xl space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="sm:col-span-4">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Asset Name *</label>
              <input
                type="text"
                placeholder="e.g. Delivery Van"
                value={props.newAssetName}
                onChange={(e) => props.setNewAssetName(e.target.value)}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              />
            </div>
            <div className="sm:col-span-4">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Category</label>
              <select
                value={props.newAssetCategory}
                onChange={(e) => props.setNewAssetCategory(e.target.value)}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              >
                <option value="Machinery & Equipment">Machinery & Equipment</option>
                <option value="Vehicles">Vehicles</option>
                <option value="IT & Computer Hardware">IT & Computer Hardware</option>
                <option value="Furniture & Fixtures">Furniture & Fixtures</option>
                <option value="Office Equipment">Office Equipment</option>
                <option value="Buildings & Improvements">Buildings & Improvements</option>
                <option value="Other Fixed Assets">Other</option>
              </select>
            </div>
            <div className="sm:col-span-4">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Notes</label>
              <input
                type="text"
                placeholder="Serial or model"
                value={props.newAssetDescription}
                onChange={(e) => props.setNewAssetDescription(e.target.value)}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-3">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Cost ({currencySymbol}) *</label>
              <input
                type="number"
                min="0"
                placeholder="0.00"
                value={props.newAssetCost || ''}
                onChange={(e) => props.setNewAssetCost(Number(e.target.value))}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Purchase Date</label>
              <input
                type="date"
                value={props.newAssetDate}
                onChange={(e) => props.setNewAssetDate(e.target.value)}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Life (Yrs)</label>
              <input
                type="number"
                min="1"
                value={props.newAssetYears || ''}
                onChange={(e) => props.setNewAssetYears(Number(e.target.value))}
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-[11px] font-medium text-text-muted block mb-1">Method</label>
              <select
                value={props.newAssetDepMethod}
                onChange={(e) => props.setNewAssetDepMethod(e.target.value as any)}
                className="w-full px-2 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
              >
                <option value="Straight-Line">Straight-Line</option>
                <option value="Reducing-Balance">Reducing</option>
                <option value="None">None</option>
              </select>
            </div>
            <div className="col-span-2 sm:col-span-2">
              <button
                type="button"
                onClick={props.handleAddFixedAsset}
                className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            </div>
          </div>
        </div>

        {props.fixedAssets.length === 0 ? (
          <div className="p-6 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
            <Package className="w-6 h-6 mx-auto mb-1 opacity-50" />
            <p>No fixed assets added yet.</p>
          </div>
        ) : (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
            {props.fixedAssets.map((f, idx) => (
              <div key={f.id} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-text-main truncate">{f.name}</p>
                  <p className="text-[11px] text-text-muted">
                    {f.category} • {f.usefulYears} yrs • {f.depreciationMethod}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-semibold text-text-main">
                    {currencySymbol} {Number(f.acquisitionCost ?? f.cost ?? 0).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.setFixedAssets((prev) => prev.filter((_, i) => i !== idx))}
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
    );
  }

  if (currentStep === 13) {
    return (
      <div className="space-y-4">
        <div className="px-4 py-3 bg-bg-card border border-border-subtle rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-text-main">Annual Budget Targets (Optional)</span>
          <div className="flex items-center gap-4">
            <span className="text-text-muted">
              Expenses:{' '}
              <strong className="text-rose-500 font-mono">
                {currencySymbol} {props.totalBudgetedExpenses.toLocaleString()}
              </strong>
            </span>
            <span className="text-text-muted">
              Revenue:{' '}
              <strong className="text-emerald-600 font-mono">
                {currencySymbol} {props.totalBudgetedRevenue.toLocaleString()}
              </strong>
            </span>
          </div>
        </div>

        <div className="p-3 bg-bg-card border border-border-subtle rounded-xl flex flex-col sm:flex-row gap-2">
          <select
            value={props.newBudgetAccCode}
            onChange={(e) => props.setNewBudgetAccCode(e.target.value)}
            className="flex-1 bg-bg-alt border border-border-subtle rounded-lg px-3 py-1.5 text-xs text-text-main"
          >
            <option value="">Select Expense or Revenue account...</option>
            {props.accountsList
              .filter((a) => a.type === 'Expense' || a.type === 'Revenue')
              .filter((a) => !props.initialBudgets.some((b) => b.accountCode === a.code))
              .map((a) => (
                <option key={a.code} value={a.code}>
                  [{a.code}] {a.name}
                </option>
              ))}
          </select>
          <input
            type="number"
            placeholder="Target amount"
            min="0"
            value={props.newBudgetAmount || ''}
            onChange={(e) => props.setNewBudgetAmount(parseFloat(e.target.value) || 0)}
            className="w-full sm:w-36 bg-bg-alt border border-border-subtle rounded-lg px-3 py-1.5 text-xs font-mono"
          />
          <button
            type="button"
            onClick={() => {
              if (!props.newBudgetAccCode) return;
              const matched = props.accountsList.find((a) => a.code === props.newBudgetAccCode);
              if (matched) {
                props.setInitialBudgets((prev) => [
                  ...prev,
                  {
                    accountId: matched.code,
                    accountCode: matched.code,
                    accountName: matched.name,
                    budgetAmount: props.newBudgetAmount || 0,
                    period: new Date().getFullYear().toString(),
                    notes: `${matched.name} target`,
                  },
                ]);
                props.setNewBudgetAccCode('');
                props.setNewBudgetAmount(0);
              }
            }}
            className="px-3.5 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium cursor-pointer shrink-0"
          >
            + Add
          </button>
        </div>

        {props.initialBudgets.length > 0 && (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
            {props.initialBudgets.map((b, idx) => (
              <div key={b.accountCode || idx} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-brand-primary mr-2">{b.accountCode}</span>
                  <span className="font-medium text-text-main">{b.accountName}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="0"
                    value={b.budgetAmount === 0 ? '' : b.budgetAmount}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      props.setInitialBudgets((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, budgetAmount: val } : item))
                      );
                    }}
                    className="w-28 bg-bg-alt border border-border-subtle rounded-lg px-2.5 py-1 text-xs font-mono text-right"
                  />
                  <button
                    type="button"
                    onClick={() => props.setInitialBudgets((prev) => prev.filter((_, i) => i !== idx))}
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
    );
  }

  if (currentStep === 14) {
    const importRows = [
      {
        title: 'Products & Stock',
        desc: 'Items, barcodes, costs, and quantities',
        count: props.productsList.length,
        icon: Package,
        onTemplate: () => downloadProductBulkTemplate('csv'),
        onUpload: () => props.bulkProdFileRef.current?.click(),
      },
      {
        title: 'Customers',
        desc: 'Customer names, phones, and balances',
        count: props.customersList.length,
        icon: Users,
        onTemplate: () => downloadCustomerBulkTemplate('csv'),
        onUpload: () => props.bulkCustFileRef.current?.click(),
      },
      {
        title: 'Suppliers',
        desc: 'Vendor names, phones, and payables',
        count: props.suppliersList.length,
        icon: Truck,
        onTemplate: () => downloadSupplierBulkTemplate('csv'),
        onUpload: () => props.bulkSuppFileRef.current?.click(),
      },
    ];

    return (
      <div className="space-y-4">
        <input
          type="file"
          ref={props.bulkProdFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'products');
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <input
          type="file"
          ref={props.bulkCustFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'customers');
              e.target.value = '';
            }
          }}
          className="hidden"
        />
        <input
          type="file"
          ref={props.bulkSuppFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'suppliers');
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle">
          {importRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.title}
                className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-bg-alt text-brand-primary shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-text-main">{row.title}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-bg-alt border border-border-subtle text-text-muted">
                        {row.count} loaded
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted">{row.desc}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={row.onTemplate}
                    className="px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Template
                  </button>
                  <button
                    type="button"
                    onClick={row.onUpload}
                    className="px-3 py-1.5 bg-brand-primary text-white rounded-lg font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Upload
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (currentStep === 15) {
    return (
      <div className="space-y-4">
        <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
          {[
            'Business profile and currency set',
            'Fiscal year and opening date set',
            'Chart of Accounts ready',
            'Opening balances in balance',
            'Tax rates configured',
          ].map((label, i) => (
            <div key={i} className="px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span className="font-medium text-text-main">{label}</span>
              </div>
              <span className="text-[11px] text-emerald-600 font-medium">Ready</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Step 16: Review & Finish
  return (
    <div className="space-y-4">
      <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-text-muted">Business Name</span>
          <span className="font-semibold text-text-main">{props.businessName || 'My Business'}</span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-text-muted">Business Type</span>
          <span className="font-semibold text-text-main">{props.currentBizDef.name}</span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-text-muted">Currency</span>
          <span className="font-semibold text-text-main">
            {props.currencyCode} ({currencySymbol})
          </span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-text-muted">Total Assets</span>
          <span className="font-mono font-semibold text-emerald-600">
            {currencySymbol} {props.totalAssets.toLocaleString()}
          </span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <span className="text-text-muted">Owner Capital</span>
          <span className="font-mono font-semibold text-brand-primary">
            {currencySymbol} {props.calculatedCapital.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="p-3.5 bg-bg-card border border-border-subtle rounded-xl space-y-2">
        <span className="text-xs font-semibold text-text-main block">
          Active Modules ({props.enabledModules.length})
        </span>
        <div className="flex flex-wrap gap-1.5">
          {props.enabledModules.map((mId) => {
            const mInfo = ERP_MODULES.find((m) => m.id === mId);
            return (
              <span
                key={mId}
                className="px-2 py-0.5 rounded-md text-[11px] bg-bg-alt border border-border-subtle text-text-main inline-flex items-center gap-1"
              >
                <Check className="w-3 h-3 text-emerald-600" />
                <span>{mInfo ? mInfo.name : mId}</span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="p-3.5 bg-bg-card border border-border-subtle rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <span className="text-xs font-medium text-text-main">Download Initial Backup (.zip)</span>
        <button
          type="button"
          onClick={props.handleDownloadInitialBackup}
          disabled={props.isBackingUp}
          className="px-3.5 py-2 bg-bg-alt hover:bg-bg-card border border-border-subtle rounded-lg text-xs font-medium text-text-main inline-flex items-center gap-2 cursor-pointer shrink-0"
        >
          <HardDrive className="w-3.5 h-3.5 text-brand-primary" />
          <span>{props.isBackingUp ? 'Exporting...' : 'Export Backup'}</span>
        </button>
      </div>
    </div>
  );
}
