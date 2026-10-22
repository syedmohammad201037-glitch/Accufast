import React, { useState, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  FileSpreadsheet,
  Download,
  Upload,
  CheckCircle2,
  AlertTriangle,
  X,
  RefreshCw,
  FileCheck2,
  Layers,
  Users,
  Truck,
  Package,
  BookOpen,
  ArrowRight,
  Sparkles
} from 'lucide-react';
import Papa from 'papaparse';
import { readExcelFile } from '../lib/excel-service';
import { db } from '../lib/firebase';
import { doc, collection, writeBatch, serverTimestamp } from 'firebase/firestore';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import {
  downloadProductBulkTemplate,
  downloadCustomerBulkTemplate,
  downloadSupplierBulkTemplate,
  downloadAccountBulkTemplate,
  downloadServiceBulkTemplate,
  downloadRawMaterialsBulkTemplate,
  downloadFixedAssetsBulkTemplate,
  parseProductRows,
  parseCustomerRows,
  parseSupplierRows,
  parseAccountRows,
  parseFixedAssetRows,
  parseCleanNumber
} from '../lib/bulk-import-utils';

import { localDateStr } from '../lib/utils';
export type ImportTargetType = 'products' | 'services' | 'raw_materials' | 'customers' | 'suppliers' | 'accounts' | 'fixed_assets';

interface UniversalDataImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTarget?: ImportTargetType;
  onSuccess?: () => void;
}

const IMPORT_TARGETS: {
  id: ImportTargetType;
  title: string;
  desc: string;
  icon: any;
  downloadFn: (fmt: 'csv' | 'excel') => void;
}[] = [
  {
    id: 'products',
    title: 'Products & Finished Goods',
    desc: 'Retail SKUs, barcodes, pricing, stock levels & WAC valuation',
    icon: Package,
    downloadFn: downloadProductBulkTemplate
  },
  {
    id: 'raw_materials',
    title: 'Raw Materials & Ingredients',
    desc: 'Manufacturing materials, restaurant ingredients & workshop spares',
    icon: Layers,
    downloadFn: downloadRawMaterialsBulkTemplate
  },
  {
    id: 'services',
    title: 'Services & Rate Cards',
    desc: 'Consulting packages, hourly rates, retainers & service items',
    icon: Sparkles,
    downloadFn: downloadServiceBulkTemplate
  },
  {
    id: 'customers',
    title: 'Customers & Clients',
    desc: 'Customer contacts, company names, credit limits & opening receivables',
    icon: Users,
    downloadFn: downloadCustomerBulkTemplate
  },
  {
    id: 'suppliers',
    title: 'Suppliers & Vendors',
    desc: 'Vendors, trade suppliers, terms & opening payables',
    icon: Truck,
    downloadFn: downloadSupplierBulkTemplate
  },
  {
    id: 'accounts',
    title: 'Chart of Accounts (COA)',
    desc: '4-digit GAAP hierarchy, asset/liability classification & opening balances',
    icon: BookOpen,
    downloadFn: downloadAccountBulkTemplate
  },
  {
    id: 'fixed_assets',
    title: 'Fixed Assets & Equipment',
    desc: 'Machinery, vehicles, computers & straight-line depreciation attributes',
    icon: Layers,
    downloadFn: downloadFixedAssetsBulkTemplate
  }
];

export default function UniversalDataImporterModal({
  isOpen,
  onClose,
  defaultTarget = 'products',
  onSuccess
}: UniversalDataImporterModalProps) {
  const { tenant } = useAuthStore();
  const { addToast } = useUIStore();

  const [selectedTarget, setSelectedTarget] = useState<ImportTargetType>(defaultTarget);
  const [fileData, setFileData] = useState<any[]>([]);
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const [importStats, setImportStats] = useState<{ total: number; valid: number; errors: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const currentTargetMeta = IMPORT_TARGETS.find(t => t.id === selectedTarget) || IMPORT_TARGETS[0];

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

    if (isExcel) {
      readExcelFile(file)
        .then(({ data }) => processRawData(data))
        .catch((err: any) => addToast?.(`Failed to read Excel file: ${err.message}`, 'error'));
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          processRawData(results.data);
        },
        error: (err) => {
          addToast?.(`CSV Parse Error: ${err.message}`, 'error');
        }
      });
    }
  };

  const processRawData = (data: any[]) => {
    setFileData(data);
    let parsed: any[] = [];

    if (selectedTarget === 'products' || selectedTarget === 'services' || selectedTarget === 'raw_materials') {
      parsed = parseProductRows(data);
    } else if (selectedTarget === 'customers') {
      parsed = parseCustomerRows(data);
    } else if (selectedTarget === 'suppliers') {
      parsed = parseSupplierRows(data);
    } else if (selectedTarget === 'accounts') {
      parsed = parseAccountRows(data);
    } else if (selectedTarget === 'fixed_assets') {
      parsed = parseFixedAssetRows(data);
    }

    setParsedRows(parsed);
    const validCount = parsed.filter(p => !p.hasError).length;
    const errorCount = parsed.length - validCount;
    setImportStats({ total: parsed.length, valid: validCount, errors: errorCount });

    if (validCount > 0) {
      addToast?.(`Parsed ${validCount} valid rows ready for import.`, 'success');
    } else {
      addToast?.('No valid rows found. Please check template column headers.', 'error');
    }
  };

  const handleCommitImport = async () => {
    if (!tenant?.id) {
      addToast?.('Tenant session missing', 'error');
      return;
    }

    const validRows = parsedRows.filter(r => !r.hasError);
    if (validRows.length === 0) {
      addToast?.('No valid records to import', 'error');
      return;
    }

    setIsProcessing(true);
    setImportProgress(10);

    try {
      const batch = writeBatch(db);
      const tenantId = tenant.id;

      if (selectedTarget === 'products' || selectedTarget === 'services' || selectedTarget === 'raw_materials') {
        validRows.forEach((p, idx) => {
          const pRef = doc(db, 'tenants', tenantId, 'products', p.id || `prod_${Date.now()}_${idx}`);
          batch.set(pRef, {
            id: p.id,
            name: p.name,
            sku: p.sku || `SKU-${idx + 1}`,
            barcode: p.barcode || '',
            category: p.category || (selectedTarget === 'services' ? 'Services' : selectedTarget === 'raw_materials' ? 'Raw Materials' : 'General'),
            unit: p.unit || 'pc',
            cost: Number(p.cost) || 0,
            price: Number(p.price) || 0,
            stockLevel: Number(p.openingQty) || 0,
            minStockLevel: Number(p.minStock) || 5,
            taxRate: Number(p.tax) || 0,
            valuationMethod: 'WAC',
            itemType: selectedTarget === 'services' ? 'service' : selectedTarget === 'raw_materials' ? 'raw_material' : 'product',
            tenantId,
            createdAt: serverTimestamp()
          }, { merge: true });
        });
      } else if (selectedTarget === 'customers') {
        validRows.forEach((c, idx) => {
          const cRef = doc(db, 'tenants', tenantId, 'contacts', c.id || `cust_${Date.now()}_${idx}`);
          batch.set(cRef, {
            id: c.id,
            name: c.name,
            companyName: c.companyName || '',
            phone: c.phone || '',
            email: c.email || '',
            address: c.address || '',
            type: 'customer',
            balance: Number(c.openingReceivable) || 0,
            openingReceivable: Number(c.openingReceivable) || 0,
            creditLimit: Number(c.creditLimit) || 10000,
            tenantId,
            createdAt: serverTimestamp()
          }, { merge: true });
        });
      } else if (selectedTarget === 'suppliers') {
        validRows.forEach((s, idx) => {
          const sRef = doc(db, 'tenants', tenantId, 'contacts', s.id || `supp_${Date.now()}_${idx}`);
          batch.set(sRef, {
            id: s.id,
            name: s.name,
            companyName: s.companyName || '',
            phone: s.phone || '',
            email: s.email || '',
            address: s.address || '',
            type: 'supplier',
            balance: Number(s.openingPayable) || 0,
            openingPayable: Number(s.openingPayable) || 0,
            tenantId,
            createdAt: serverTimestamp()
          }, { merge: true });
        });
      } else if (selectedTarget === 'accounts') {
        validRows.forEach((acc) => {
          const accRef = doc(db, 'tenants', tenantId, 'accounts', acc.code);
          batch.set(accRef, {
            code: acc.code,
            name: acc.name,
            type: acc.type,
            subType: acc.subType,
            balance: Number(acc.openingBalance) || 0,
            tenantId,
            createdAt: serverTimestamp()
          }, { merge: true });
        });
      } else if (selectedTarget === 'fixed_assets') {
        validRows.forEach((f, idx) => {
          const fRef = doc(db, 'tenants', tenantId, 'fixedAssets', f.id || `asset_${Date.now()}_${idx}`);
          const acqCost = Number(f.acquisitionCost ?? f.cost) || 0;
          batch.set(fRef, {
            id: f.id,
            name: f.name,
            code: f.code || `AST-${idx + 1}`,
            description: f.description || '',
            category: f.category || 'Machinery & Equipment',
            acquisitionCost: acqCost,
            cost: acqCost,
            acquisitionDate: f.acquisitionDate || localDateStr(new Date()),
            usefulYears: Number(f.usefulYears) || 5,
            depreciationMethod: f.depreciationMethod || 'Straight-Line',
            residualValue: Number(f.residualValue) || 0,
            location: f.location || 'Head Office',
            serialNumber: f.serialNumber || '',
            status: 'active',
            tenantId,
            createdAt: serverTimestamp()
          }, { merge: true });
        });
      }

      setImportProgress(60);
      await batch.commit();
      setImportProgress(100);

      addToast?.(`Successfully imported ${validRows.length} ${currentTargetMeta.title} into your database!`, 'success');
      if (onSuccess) onSuccess();
      setTimeout(() => {
        onClose();
      }, 600);
    } catch (err: any) {
      console.error('Import commit error:', err);
      addToast?.(`Import failed: ${err.message}`, 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setFileData([]);
    setParsedRows([]);
    setFileName('');
    setImportStats(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Modal Header */}
        <div className="p-6 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-text-main font-display">Universal Data Importer & Templates</h2>
              <p className="text-xs text-text-muted">Bulk upload catalogs, ledgers, accounts & contacts with template validation</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-text-muted hover:text-text-main hover:bg-bg-alt rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Target Entity Selector */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-text-muted mb-2">
              Select Data Category to Import
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {IMPORT_TARGETS.map((target) => {
                const Icon = target.icon;
                const isSelected = selectedTarget === target.id;
                return (
                  <button
                    key={target.id}
                    onClick={() => {
                      setSelectedTarget(target.id);
                      handleReset();
                    }}
                    className={`p-3 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                      isSelected
                        ? 'bg-brand-primary/10 border-brand-primary text-brand-primary font-bold shadow-xs'
                        : 'bg-bg-alt/50 border-border-subtle text-text-muted hover:border-border-subtle/80 hover:text-text-main'
                    }`}
                  >
                    <Icon className={`w-5 h-5 ${isSelected ? 'text-brand-primary' : 'text-text-muted'}`} />
                    <div>
                      <div className="text-xs font-semibold">{target.title}</div>
                      <div className="text-[10px] text-text-muted line-clamp-1">{target.desc}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Template Download & Instructions Box */}
          <div className="p-4 rounded-2xl bg-bg-alt/60 border border-border-subtle flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-500" />
                <span className="text-xs font-bold text-text-main">
                  Official {currentTargetMeta.title} Spreadsheet Template
                </span>
              </div>
              <p className="text-[11px] text-text-muted">
                Pre-formatted headers for easy data migration from Excel, QuickBooks, Tally, Zoho or Odoo.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => currentTargetMeta.downloadFn('excel')}
                className="px-3 py-2 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 border border-emerald-500/20 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download .XLSX
              </button>
              <button
                type="button"
                onClick={() => currentTargetMeta.downloadFn('csv')}
                className="px-3 py-2 bg-bg-card hover:bg-bg-alt text-text-main border border-border-subtle rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download .CSV
              </button>
            </div>
          </div>

          {/* File Upload Dropzone */}
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-border-subtle hover:border-brand-primary/50 bg-bg-alt/20 hover:bg-bg-alt/40 p-8 rounded-3xl text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-3 group"
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".csv, .xlsx, .xls"
              className="hidden"
            />
            <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center group-hover:scale-110 transition-transform">
              <Upload className="w-6 h-6" />
            </div>
            <div>
              <p className="text-sm font-bold text-text-main">
                {fileName ? fileName : `Click or Drag & Drop ${currentTargetMeta.title} File`}
              </p>
              <p className="text-xs text-text-muted mt-1">Supports Microsoft Excel (.xlsx, .xls) and CSV files</p>
            </div>
          </div>

          {/* Verification / Stats Bar */}
          {importStats && (
            <div className="p-4 rounded-2xl bg-bg-alt/80 border border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-4 text-xs">
                <span className="text-text-muted">Total Rows: <strong className="text-text-main">{importStats.total}</strong></span>
                <span className="text-emerald-600 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {importStats.valid} Ready to Import
                </span>
                {importStats.errors > 0 && (
                  <span className="text-rose-600 font-semibold flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" /> {importStats.errors} Invalid Rows
                  </span>
                )}
              </div>
              <button
                onClick={handleReset}
                className="text-xs text-text-muted hover:text-rose-500 transition-colors"
              >
                Clear File
              </button>
            </div>
          )}

          {/* Parsed Rows Preview Table */}
          {parsedRows.length > 0 && (
            <div className="border border-border-subtle rounded-2xl overflow-hidden">
              <div className="bg-bg-alt px-4 py-2 text-xs font-bold text-text-muted uppercase tracking-wider border-b border-border-subtle flex items-center justify-between">
                <span>File Preview (First 5 Rows)</span>
                <span>{parsedRows.length} Total Records</span>
              </div>
              <div className="max-h-48 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-bg-card text-text-muted border-b border-border-subtle">
                    <tr>
                      <th className="p-2.5">Status</th>
                      <th className="p-2.5">Name / Code</th>
                      <th className="p-2.5">Details</th>
                      <th className="p-2.5 text-right">Value / Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {parsedRows.slice(0, 5).map((row, idx) => (
                      <tr key={idx} className={row.hasError ? 'bg-rose-500/5 text-rose-600' : 'hover:bg-bg-alt/30'}>
                        <td className="p-2.5 font-mono text-[10px]">
                          {row.hasError ? (
                            <span className="text-rose-500 flex items-center gap-1">
                              <AlertTriangle className="w-3 h-3" /> Error
                            </span>
                          ) : (
                            <span className="text-emerald-500 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" /> Valid
                            </span>
                          )}
                        </td>
                        <td className="p-2.5 font-medium">{row.name || row.code || 'N/A'}</td>
                        <td className="p-2.5 text-text-muted text-[11px]">{row.category || row.type || row.companyName || row.email || '-'}</td>
                        <td className="p-2.5 text-right font-mono font-bold">
                          {row.price ?? row.openingReceivable ?? row.openingPayable ?? row.openingBalance ?? row.cost ?? 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Actions Footer */}
        <div className="p-6 border-t border-border-subtle bg-bg-alt/40 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-border-subtle bg-bg-card hover:bg-bg-alt text-xs font-semibold text-text-main transition-colors"
          >
            Cancel
          </button>
          
          <button
            type="button"
            onClick={handleCommitImport}
            disabled={parsedRows.length === 0 || isProcessing || (importStats?.valid === 0)}
            className="px-6 py-2.5 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md hover:shadow-lg transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Importing to Database ({importProgress}%)...</span>
              </>
            ) : (
              <>
                <span>Confirm & Import Data</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
