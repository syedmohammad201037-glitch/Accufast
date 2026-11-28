import React from 'react';
import { Wallet, Trash2, Download, Upload, CheckCircle2 } from 'lucide-react';
import {
  downloadProductBulkTemplate,
  downloadCustomerBulkTemplate,
  downloadSupplierBulkTemplate,
} from '../../lib/bulk-import-utils';

interface WizardStepsDataProps {
  currentStep: number;
  currencySymbol: string;
  totalCashBank: number;
  cashAccounts: Array<{ id: string; name: string; balance: number; type: string; accNum?: string }>;
  setCashAccounts: React.Dispatch<
    React.SetStateAction<Array<{ id: string; name: string; balance: number; type: string; accNum?: string }>>
  >;
  newCashName: string;
  setNewCashName: (v: string) => void;
  newCashType: string;
  setNewCashType: (v: string) => void;
  newCashAccNum: string;
  setNewCashAccNum: (v: string) => void;
  newCashBalance: number;
  setNewCashBalance: (v: number) => void;
  handleAddCashAccount: () => void;

  customerFileRef: React.RefObject<HTMLInputElement | null>;
  totalReceivables: number;
  customersList: Array<{
    id: string;
    name: string;
    companyName?: string;
    phone: string;
    email?: string;
    address?: string;
    balance: number;
  }>;
  setCustomersList: React.Dispatch<React.SetStateAction<any[]>>;
  newCustName: string;
  setNewCustName: (v: string) => void;
  newCustCompany: string;
  setNewCustCompany: (v: string) => void;
  newCustPhone: string;
  setNewCustPhone: (v: string) => void;
  handleAddCustomer: () => void;

  supplierFileRef: React.RefObject<HTMLInputElement | null>;
  totalPayables: number;
  suppliersList: Array<{
    id: string;
    name: string;
    companyName?: string;
    phone: string;
    balance: number;
  }>;
  setSuppliersList: React.Dispatch<React.SetStateAction<any[]>>;
  newSuppName: string;
  setNewSuppName: (v: string) => void;
  newSuppCompany: string;
  setNewSuppCompany: (v: string) => void;
  newSuppPhone: string;
  setNewSuppPhone: (v: string) => void;
  handleAddSupplier: () => void;

  productFileRef: React.RefObject<HTMLInputElement | null>;
  valuationMethod: 'WAC' | 'FIFO';
  totalInventoryValuation: number;
  productsList: Array<{
    id: string;
    name: string;
    sku: string;
    unit: string;
    costPrice: number;
    salePrice: number;
    qty: number;
  }>;
  setProductsList: React.Dispatch<React.SetStateAction<any[]>>;
  newProdName: string;
  setNewProdName: (v: string) => void;
  newProdSku: string;
  setNewProdSku: (v: string) => void;
  newProdCost: number;
  setNewProdCost: (v: number) => void;
  newProdSale: number;
  setNewProdSale: (v: number) => void;
  newProdQty: number;
  setNewProdQty: (v: number) => void;
  handleAddProduct: () => void;

  totalAssets: number;
  totalLiabilities: number;
  calculatedCapital: number;
  processUploadedFile: (file: File, type: 'customers' | 'suppliers' | 'products') => void;
}

export default function WizardStepsData(props: WizardStepsDataProps) {
  const { currentStep, currencySymbol } = props;

  if (currentStep === 7) {
    return (
      <div className="space-y-4">
        <div className="px-4 py-3 bg-bg-card border border-border-subtle rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[11px] font-medium text-text-muted">Total Cash & Bank Balance</span>
            <p className="text-lg font-semibold text-emerald-600 mt-0.5 font-mono">
              {currencySymbol} {props.totalCashBank.toLocaleString()}
            </p>
          </div>
          <Wallet className="w-6 h-6 text-emerald-600/60" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
          <div className="sm:col-span-4">
            <input
              type="text"
              placeholder="Account Name *"
              value={props.newCashName}
              onChange={(e) => props.setNewCashName(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <select
              value={props.newCashType}
              onChange={(e) => props.setNewCashType(e.target.value)}
              className="w-full px-2 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            >
              <option value="Cash">Cash</option>
              <option value="Bank">Bank</option>
              <option value="Vault">Vault</option>
              <option value="Wallet">Wallet</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              placeholder="Account Number"
              value={props.newCashAccNum}
              onChange={(e) => props.setNewCashAccNum(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <input
              type="number"
              placeholder="Balance"
              value={props.newCashBalance || ''}
              onChange={(e) => props.setNewCashBalance(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-1">
            <button
              type="button"
              onClick={props.handleAddCashAccount}
              className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer"
            >
              + Add
            </button>
          </div>
        </div>

        {props.cashAccounts.length === 0 ? (
          <div className="p-6 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
            No cash or bank accounts added yet.
          </div>
        ) : (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle">
            {props.cashAccounts.map((c, idx) => (
              <div key={c.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-medium text-text-main">{c.name}</p>
                  <p className="text-[11px] text-text-muted">
                    {c.type} {c.accNum ? `• ${c.accNum}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-text-muted">{currencySymbol}</span>
                  <input
                    type="number"
                    value={c.balance}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      props.setCashAccounts((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, balance: val } : item))
                      );
                    }}
                    className="w-28 px-2.5 py-1 bg-bg-alt border border-border-subtle rounded-lg text-xs text-text-main font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => props.setCashAccounts((prev) => prev.filter((_, i) => i !== idx))}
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

  if (currentStep === 8) {
    return (
      <div className="space-y-4">
        <input
          type="file"
          ref={props.customerFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'customers');
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="flex flex-wrap justify-between items-center bg-bg-card p-3.5 rounded-xl border border-border-subtle gap-2">
          <div>
            <span className="text-[11px] font-medium text-text-muted">Opening Receivables</span>
            <p className="text-base font-semibold text-brand-primary font-mono">
              {currencySymbol} {props.totalReceivables.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadCustomerBulkTemplate('csv')}
              className="px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => props.customerFileRef.current?.click()}
              className="px-3 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
          <div className="sm:col-span-4">
            <input
              type="text"
              placeholder="Customer Name *"
              value={props.newCustName}
              onChange={(e) => props.setNewCustName(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              placeholder="Company"
              value={props.newCustCompany}
              onChange={(e) => props.setNewCustCompany(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              placeholder="Phone"
              value={props.newCustPhone}
              onChange={(e) => props.setNewCustPhone(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={props.handleAddCustomer}
              className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer"
            >
              + Add
            </button>
          </div>
        </div>

        {props.customersList.length === 0 ? (
          <div className="p-6 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
            No customers added yet.
          </div>
        ) : (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
            {props.customersList.map((c, i) => (
              <div key={c.id || i} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-text-main truncate">
                    {c.name} {c.companyName ? `(${c.companyName})` : ''}
                  </p>
                  <p className="text-[11px] text-text-muted">{c.phone}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-brand-primary">
                    {currencySymbol} {Number(c.balance).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.setCustomersList((prev) => prev.filter((_, idx) => idx !== i))}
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

  if (currentStep === 9) {
    return (
      <div className="space-y-4">
        <input
          type="file"
          ref={props.supplierFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'suppliers');
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="flex flex-wrap justify-between items-center bg-bg-card p-3.5 rounded-xl border border-border-subtle gap-2">
          <div>
            <span className="text-[11px] font-medium text-text-muted">Opening Payables</span>
            <p className="text-base font-semibold text-rose-500 font-mono">
              {currencySymbol} {props.totalPayables.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadSupplierBulkTemplate('csv')}
              className="px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => props.supplierFileRef.current?.click()}
              className="px-3 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
          <div className="sm:col-span-4">
            <input
              type="text"
              placeholder="Supplier Name *"
              value={props.newSuppName}
              onChange={(e) => props.setNewSuppName(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              placeholder="Company"
              value={props.newSuppCompany}
              onChange={(e) => props.setNewSuppCompany(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-3">
            <input
              type="text"
              placeholder="Phone"
              value={props.newSuppPhone}
              onChange={(e) => props.setNewSuppPhone(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              onClick={props.handleAddSupplier}
              className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer"
            >
              + Add
            </button>
          </div>
        </div>

        {props.suppliersList.length === 0 ? (
          <div className="p-6 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
            No suppliers added yet.
          </div>
        ) : (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
            {props.suppliersList.map((s, i) => (
              <div key={s.id || i} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-text-main truncate">
                    {s.name} {s.companyName ? `(${s.companyName})` : ''}
                  </p>
                  <p className="text-[11px] text-text-muted">{s.phone}</p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-rose-500">
                    {currencySymbol} {Number(s.balance).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.setSuppliersList((prev) => prev.filter((_, idx) => idx !== i))}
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

  if (currentStep === 10) {
    return (
      <div className="space-y-4">
        <input
          type="file"
          ref={props.productFileRef}
          accept=".csv,.xlsx,.xls"
          onChange={(e) => {
            if (e.target.files?.[0]) {
              props.processUploadedFile(e.target.files[0], 'products');
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="flex flex-wrap justify-between items-center bg-bg-card p-3.5 rounded-xl border border-border-subtle gap-2">
          <div>
            <span className="text-[11px] font-medium text-text-muted">
              Stock Value ({props.valuationMethod})
            </span>
            <p className="text-base font-semibold text-emerald-600 font-mono">
              {currencySymbol} {props.totalInventoryValuation.toLocaleString()}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => downloadProductBulkTemplate('csv')}
              className="px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-medium text-text-main flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Template</span>
            </button>
            <button
              type="button"
              onClick={() => props.productFileRef.current?.click()}
              className="px-3 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 p-3 bg-bg-card border border-border-subtle rounded-xl items-center text-xs">
          <div className="col-span-2 sm:col-span-4">
            <input
              type="text"
              placeholder="Product Name *"
              value={props.newProdName}
              onChange={(e) => props.setNewProdName(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <input
              type="text"
              placeholder="SKU"
              value={props.newProdSku}
              onChange={(e) => props.setNewProdSku(e.target.value)}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <input
              type="number"
              step="0.01"
              placeholder="Cost"
              value={props.newProdCost || ''}
              onChange={(e) => props.setNewProdCost(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="col-span-1 sm:col-span-2">
            <input
              type="number"
              step="0.01"
              placeholder="Price"
              value={props.newProdSale || ''}
              onChange={(e) => props.setNewProdSale(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="col-span-1 sm:col-span-1">
            <input
              type="number"
              placeholder="Qty"
              value={props.newProdQty || ''}
              onChange={(e) => props.setNewProdQty(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg"
            />
          </div>
          <div className="col-span-2 sm:col-span-1">
            <button
              type="button"
              onClick={props.handleAddProduct}
              className="w-full py-1.5 bg-brand-primary text-white rounded-lg font-medium cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {props.productsList.length === 0 ? (
          <div className="p-6 border border-dashed border-border-subtle rounded-xl text-center text-xs text-text-muted">
            No products added yet.
          </div>
        ) : (
          <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs max-h-60 overflow-y-auto">
            {props.productsList.map((p, i) => (
              <div key={p.id || i} className="px-4 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-text-main truncate">{p.name}</p>
                  <p className="text-[11px] text-text-muted">
                    {p.sku} • {p.qty} {p.unit} @ {currencySymbol}
                    {p.costPrice}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono text-emerald-600">
                    {currencySymbol} {(p.costPrice * p.qty).toLocaleString()}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.setProductsList((prev) => prev.filter((_, idx) => idx !== i))}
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

  // Step 11: Accounting Equation
  return (
    <div className="space-y-4">
      <div className="bg-bg-card border border-border-subtle rounded-xl divide-y divide-border-subtle text-xs">
        <div className="px-4 py-3 bg-bg-alt/60 flex items-center justify-between">
          <span className="font-semibold text-text-main">Assets = Liabilities + Capital</span>
          <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5" /> Balanced
          </span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <div>
            <p className="font-medium text-text-main">Total Assets</p>
            <p className="text-[11px] text-text-muted">Cash, Bank, Receivables, Stock & Fixed Assets</p>
          </div>
          <span className="text-sm font-semibold text-emerald-600 font-mono">
            {currencySymbol} {props.totalAssets.toLocaleString()}
          </span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <div>
            <p className="font-medium text-text-main">Total Liabilities</p>
            <p className="text-[11px] text-text-muted">Supplier Payables</p>
          </div>
          <span className="text-sm font-semibold text-rose-500 font-mono">
            {currencySymbol} {props.totalLiabilities.toLocaleString()}
          </span>
        </div>
        <div className="px-4 py-3 flex items-center justify-between">
          <div>
            <p className="font-medium text-text-main">Owner Capital</p>
            <p className="text-[11px] text-text-muted">Opening Equity</p>
          </div>
          <span className="text-sm font-semibold text-brand-primary font-mono">
            {currencySymbol} {props.calculatedCapital.toLocaleString()}
          </span>
        </div>
      </div>
    </div>
  );
}
