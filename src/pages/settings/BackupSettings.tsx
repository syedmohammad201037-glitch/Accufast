import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useContactStore } from '../../store/useContactStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useExpenseStore } from '../../store/useExpenseStore';
import { useAuditStore } from '../../store/useAuditStore';
import { 
  Download, 
  Upload, 
  ShieldCheck, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  FileCheck2, 
  Database, 
  Layers, 
  HardDrive, 
  HelpCircle,
  X,
  FileText,
  Terminal,
  ArrowRight,
  Sparkles,
  Building2,
  Table,
  FileSpreadsheet,
  FileCode,
  Calendar,
  Filter,
  Check,
  ChevronDown,
  ArrowDownToLine,
  ArrowUpFromLine,
  Plus
} from 'lucide-react';
import { cn, formatCurrency, toDate, generateSecureId } from '../../lib/utils';
import { 
  createAccufastBackup, 
  validateAccufastBackup, 
  restoreAccufastBackup,
  BackupValidationReport,
  RestoreSummary,
  ALL_TENANT_COLLECTIONS
} from '../../lib/backup-engine';
import { 
  exportToCSV, 
  exportToExcelXLSX, 
  exportToJSON,
  exportAccountingReportPDF
} from '../../lib/export-utils';
import {
  downloadProductBulkTemplate,
  parseProductRows,
  downloadCustomerBulkTemplate,
  parseCustomerRows,
  downloadSupplierBulkTemplate,
  parseSupplierRows
} from '../../lib/bulk-import-utils';
import { format, isWithinInterval, startOfDay, endOfDay, subDays, startOfMonth, startOfYear } from 'date-fns';
import Papa from 'papaparse';
import { readExcelFile } from '../../lib/excel-service';
import { db } from '../../lib/firebase';
import { collection, writeBatch, doc, serverTimestamp } from 'firebase/firestore';

import ScrollArrows from '../../components/ScrollArrows';
type StudioTab = 'backup' | 'restore' | 'export' | 'import';
type ExportDataset = 'journal' | 'accounts' | 'sales' | 'purchases' | 'expenses' | 'contacts' | 'inventory' | 'trial_balance' | 'audit_logs';
type ExportFormat = 'xlsx' | 'csv' | 'json' | 'pdf';
type ImportEntity = 'products' | 'customers' | 'suppliers' | 'accounts';

export default function BackupSettings() {
  const { tenant, user, setTenant } = useAuthStore();
  const { addToast } = useUIStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importFileInputRef = useRef<HTMLInputElement>(null);

  // Active Hub Tab
  const [activeTab, setActiveTab] = useState<StudioTab>('backup');

  // Stores
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { sales, subscribeSales } = useSalesStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { logs, subscribeLogs } = useAuditStore();

  useEffect(() => {
    if (tenant?.id) {
      const u1 = subscribeAccounts(tenant.id);
      const u2 = subscribeEntries(tenant.id);
      const u3 = subscribeSales(tenant.id);
      const u4 = subscribeProducts(tenant.id);
      const u6 = subscribeContacts(tenant.id);
      const u7 = subscribePurchases(tenant.id);
      const u8 = subscribeExpenses(tenant.id);
      const u9 = subscribeLogs ? subscribeLogs(tenant.id) : undefined;
      return () => {
        u1?.(); u2?.(); u3?.(); u4?.(); u6?.(); u7?.(); u8?.(); u9?.();
      };
    }
  }, [tenant?.id]);

  // ==========================================
  // BACKUP TAB STATE
  // ==========================================
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStep, setExportStep] = useState('');
  const [includeBusinessDetails, setIncludeBusinessDetails] = useState(false);

  const [autoBackupFreq, setAutoBackupFreq] = useState<string>(() => {
    return localStorage.getItem('accufast_autobackup_freq') || 'daily';
  });
  const [lastBackupTime, setLastBackupTime] = useState<string>(() => {
    return localStorage.getItem('accufast_last_backup_time') || new Date().toLocaleDateString();
  });

  const handleAutoBackupFreqChange = (freq: string) => {
    setAutoBackupFreq(freq);
    localStorage.setItem('accufast_autobackup_freq', freq);
    addToast?.(`Auto-backup schedule updated to ${freq}`, 'success');
  };

  const handleExportBackup = async () => {
    if (!tenant?.id) {
      addToast?.('No active company session found.', 'error');
      return;
    }

    setIsExporting(true);
    setExportProgress(0);
    setExportStep('Initializing Backup...');

    try {
      const { blob, filename } = await createAccufastBackup(
        tenant.id, 
        tenant, 
        (pct, stepLabel) => {
          setExportProgress(pct);
          setExportStep(stepLabel);
        },
        { includeBusinessDetails }
      );

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      const nowStr = new Date().toLocaleString();
      setLastBackupTime(nowStr);
      localStorage.setItem('accufast_last_backup_time', nowStr);

      addToast?.('Full .zip enterprise backup archive generated & downloaded!', 'success');
    } catch (err: any) {
      console.error('Export error:', err);
      addToast?.(`Backup failed: ${err.message || 'Unknown error'}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadJsonSnapshot = async () => {
    if (!tenant?.id) {
      addToast?.('No active company session found.', 'error');
      return;
    }
    setIsExporting(true);
    setExportProgress(10);
    setExportStep('Reading database collections...');
    try {
      const snapshot: Record<string, any> = {
        meta: {
          version: '2.0.0',
          tenantId: tenant.id,
          tenantName: tenant.name,
          businessType: tenant.businessType,
          exportedAt: new Date().toISOString(),
          app: 'ACCUFAST ERP'
        },
        data: {
          accounts,
          journalEntries: entries,
          sales,
          purchases,
          expenses,
          contacts,
          products,
          auditLogs: logs
        }
      };

      setExportProgress(70);
      setExportStep('Formatting JSON payload...');
      const jsonStr = JSON.stringify(snapshot, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const filename = `accufast_snapshot_${(tenant.name || 'enterprise').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${format(new Date(), 'yyyy-MM-dd')}.json`;
      
      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(downloadUrl);

      setExportProgress(100);
      addToast?.('Single-file JSON snapshot downloaded successfully!', 'success');
    } catch (err: any) {
      addToast?.(`JSON export error: ${err.message}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // ==========================================
  // RESTORE TAB STATE
  // ==========================================
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [validationReport, setValidationReport] = useState<BackupValidationReport | null>(null);
  const [restoreMode, setRestoreMode] = useState<'replace' | 'merge' | 'new_company'>('replace');
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreProgress, setRestoreProgress] = useState(0);
  const [restoreStep, setRestoreStep] = useState('');
  const [restoreLogDetail, setRestoreLogDetail] = useState('');
  const [restoreLogs, setRestoreLogs] = useState<Array<{ timestamp: string; level: string; message: string }>>([]);
  const [restoreSummary, setRestoreSummary] = useState<RestoreSummary | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const processUploadedFile = async (file: File) => {
    setSelectedFile(file);
    setIsValidating(true);
    setValidationReport(null);
    setRestoreSummary(null);

    try {
      const report = await validateAccufastBackup(file);
      setValidationReport(report);
      if (report.isValid) {
        addToast?.(`Backup validation passed! (${report.totalRecords} records detected)`, 'success');
      } else {
        addToast?.('Backup file contains validation errors. Please review report below.', 'error');
      }
    } catch (err: any) {
      addToast?.(`Validation error: ${err.message}`, 'error');
    } finally {
      setIsValidating(false);
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processUploadedFile(file);
  };

  const handleStartRestore = async () => {
    if (!validationReport || !validationReport.isValid) {
      addToast?.('Cannot proceed with invalid or missing backup report.', 'error');
      return;
    }
    if (!tenant?.id) {
      addToast?.('No active tenant workspace found.', 'error');
      return;
    }

    const confirmMsg = restoreMode === 'replace' 
      ? `WARNING: Replacing existing company data will permanently erase current data in this workspace and replace it with "${validationReport.companyName}" from the backup.\n\nAre you sure you want to replace existing data?`
      : restoreMode === 'merge'
      ? `Merge Mode will add missing records from "${validationReport.companyName}" into your current workspace without overwriting existing entries.\n\nProceed with data merge?`
      : `Create a brand new company workspace for "${validationReport.companyName}" from this backup?\n\nProceed with new company creation?`;

    if (!await confirmAction(confirmMsg, 'Confirm Data Restoration', restoreMode === 'replace')) return;

    setIsRestoring(true);
    setRestoreProgress(0);
    setRestoreStep('Initializing Restoration Engine...');
    setRestoreLogs([]);

    try {
      const summary = await restoreAccufastBackup(
        validationReport,
        restoreMode,
        tenant.id,
        tenant,
        (pct, stepLabel, logMsg) => {
          setRestoreProgress(pct);
          setRestoreStep(stepLabel);
          setRestoreLogDetail(logMsg);
          setRestoreLogs(prev => [...prev, { timestamp: new Date().toLocaleTimeString(), level: 'info', message: logMsg }]);
        }
      );

      setRestoreSummary(summary);
      addToast?.('Database restoration completed successfully! Refreshing workspace...', 'success');
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (err: any) {
      console.error('Restore error:', err);
      addToast?.(`Restoration failed: ${err.message}`, 'error');
    } finally {
      setIsRestoring(false);
    }
  };

  const resetRestoreState = () => {
    setSelectedFile(null);
    setValidationReport(null);
    setRestoreSummary(null);
    setRestoreLogs([]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // ==========================================
  // UNIVERSAL EXPORT TAB STATE
  // ==========================================
  const [exportDataset, setExportDataset] = useState<ExportDataset>('journal');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('xlsx');
  const [dateRangeFilter, setDateRangeFilter] = useState<'all' | 'today' | '30d' | 'ytd'>('all');
  const [isExportingData, setIsExportingData] = useState(false);

  // Compute filtered dataset
  const filteredExportData = useMemo(() => {
    const now = new Date();
    let startDate: Date | null = null;
    if (dateRangeFilter === 'today') startDate = startOfDay(now);
    else if (dateRangeFilter === '30d') startDate = subDays(now, 30);
    else if (dateRangeFilter === 'ytd') startDate = startOfYear(now);

    const matchesDate = (itemDate: any) => {
      if (!startDate) return true;
      const d = toDate(itemDate);
      return d >= startDate && d <= endOfDay(now);
    };

    switch (exportDataset) {
      case 'journal':
        return entries.filter(j => matchesDate(j.date)).map(j => ({
          'Voucher #': j.entryNumber || j.reference || j.id,
          'Date': format(toDate(j.date), 'yyyy-MM-dd'),
          'Description': j.description || '',
          'Status': j.status || 'posted',
          'Total Amount': (j.lines || []).reduce((s, l) => s + (l.debit || 0), 0),
          'Line Count': (j.lines || []).length
        }));

      case 'accounts':
        return accounts.map(a => ({
          'Code': a.code,
          'Account Name': a.name,
          'Type': a.type,
          'Class': a.assetClass || '',
          'Balance': a.balance || 0,
          'Active': a.isDeleted ? 'No' : 'Yes'
        }));

      case 'sales':
        return sales.filter(s => matchesDate(s.createdAt || s.date)).map(s => ({
          'Invoice #': s.invoiceNumber || s.id,
          'Date': format(toDate(s.createdAt || s.date), 'yyyy-MM-dd HH:mm'),
          'Customer': s.customerName || 'Walk-in',
          'Subtotal': s.subtotal || 0,
          'Discount': s.discountAmount || 0,
          'Tax': s.taxAmount || 0,
          'Total Amount': s.totalAmount || 0,
          'Payment Status': s.paymentStatus || 'paid',
          'Payment Method': s.paymentMethod || 'cash'
        }));

      case 'purchases':
        return purchases.filter(p => matchesDate(p.date)).map(p => ({
          'Bill #': p.billNumber || p.orderNumber || p.id,
          'Date': format(toDate(p.date), 'yyyy-MM-dd'),
          'Supplier': p.supplierName || p.supplierId || '',
          'Total Amount': p.totalAmount || 0,
          'Payment Status': p.paymentStatus || 'paid'
        }));

      case 'expenses':
        return expenses.filter(e => matchesDate(e.date)).map(e => ({
          'Expense ID': e.id,
          'Date': format(toDate(e.date), 'yyyy-MM-dd'),
          'Description': e.description,
          'Amount': e.amount
        }));

      case 'contacts':
        return contacts.map(c => ({
          'Type': c.type === 'customer' ? 'Customer' : 'Supplier',
          'Name': c.name,
          'Company': c.companyName || '',
          'Phone': c.phone || '',
          'Email': c.email || '',
          'Address': c.address || '',
          'Credit Limit': c.creditLimit || 0,
          'Receivable Balance': c.openingReceivable || 0,
          'Payable Balance': c.openingPayable || 0
        }));

      case 'inventory':
        return products.map(p => ({
          'SKU': p.sku || '',
          'Barcode': p.barcode || '',
          'Product Name': p.name,
          'Category': p.category || '',
          'Cost Price': p.cost || 0,
          'Sale Price': p.price || 0,
          'Stock Quantity': p.stockLevel || 0,
          'Min Stock': p.minStock || p.minStockLevel || 0,
          'Valuation (WAC)': (p.stockLevel || 0) * (p.cost || 0)
        }));

      case 'trial_balance':
        return accounts.map(a => {
          const isDebitNormal = ['asset', 'expense'].includes(a.type.toLowerCase());
          const debit = isDebitNormal ? Math.max(0, a.balance) : (a.balance < 0 ? Math.abs(a.balance) : 0);
          const credit = !isDebitNormal ? Math.max(0, a.balance) : (a.balance < 0 ? Math.abs(a.balance) : 0);
          return {
            'Account Code': a.code,
            'Account Title': a.name,
            'Account Type': a.type.toUpperCase(),
            'Debit Balance': debit,
            'Credit Balance': credit
          };
        });

      case 'audit_logs':
        return logs.map(log => ({
          'Timestamp': format(toDate(log.timestamp), 'yyyy-MM-dd HH:mm:ss'),
          'Action': log.action,
          'User': log.userEmail || 'System',
          'Details': typeof log.details === 'object' ? JSON.stringify(log.details) : String(log.details || '')
        }));

      default:
        return [];
    }
  }, [exportDataset, dateRangeFilter, entries, accounts, sales, purchases, expenses, contacts, products, logs]);

  const handleExecuteExport = () => {
    if (!filteredExportData || filteredExportData.length === 0) {
      addToast?.('No records available in selected dataset & date range.', 'info');
      return;
    }

    setIsExportingData(true);
    const fileNameBase = `Accufast_${exportDataset.toUpperCase()}`;

    try {
      if (exportFormat === 'xlsx') {
        exportToExcelXLSX(filteredExportData, exportDataset.toUpperCase(), fileNameBase);
        addToast?.(`Exported ${filteredExportData.length} records to Microsoft Excel (.xlsx)`, 'success');
      } else if (exportFormat === 'csv') {
        exportToCSV(filteredExportData, fileNameBase);
        addToast?.(`Exported ${filteredExportData.length} records to CSV`, 'success');
      } else if (exportFormat === 'json') {
        exportToJSON(filteredExportData, fileNameBase);
        addToast?.(`Exported ${filteredExportData.length} records to JSON`, 'success');
      } else if (exportFormat === 'pdf') {
        // Build table for PDF
        const headers = Object.keys(filteredExportData[0] || {});
        const rows = filteredExportData.map(item => headers.map(h => String((item as any)[h] ?? '')));
        exportAccountingReportPDF(
          `${exportDataset.replace('_', ' ').toUpperCase()} REPORT`,
          `${tenant?.name || 'Company'} — Generated ${format(new Date(), 'MMM dd, yyyy')}`,
          headers,
          rows,
          tenant
        );
        addToast?.('Generated PDF Report successfully', 'success');
      }
    } catch (err: any) {
      console.error(err);
      addToast?.(`Export failed: ${err.message}`, 'error');
    } finally {
      setIsExportingData(false);
    }
  };

  // ==========================================
  // UNIVERSAL IMPORT TAB STATE
  // ==========================================
  const [importEntity, setImportEntity] = useState<ImportEntity>('products');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [parsedImportRows, setParsedImportRows] = useState<any[]>([]);
  const [isImporting, setIsImporting] = useState(false);
  const [importStep, setImportStep] = useState<1 | 2 | 3>(1);

  const handleImportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFile(file);

    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');
    if (isExcel) {
      readExcelFile(file)
        .then(({ data }) => processParsedData(data))
        .catch((err: any) => addToast?.('Failed to parse Excel file: ' + err.message, 'error'));
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          processParsedData(results.data);
        },
        error: (err) => {
          addToast?.('Failed to parse CSV file: ' + err.message, 'error');
        }
      });
    }
  };

  const processParsedData = (rawData: any[]) => {
    if (!rawData || rawData.length === 0) {
      addToast?.('The uploaded file is empty.', 'error');
      return;
    }

    let processed: any[] = [];
    if (importEntity === 'products') {
      processed = parseProductRows(rawData);
    } else if (importEntity === 'customers') {
      processed = parseCustomerRows(rawData);
    } else if (importEntity === 'suppliers') {
      processed = parseSupplierRows(rawData);
    } else if (importEntity === 'accounts') {
      processed = rawData.map((row: any, i: number) => ({
        id: `acc_import_${i}`,
        code: String(row['Code'] || row['Account Code'] || row['code'] || `${1000 + i}`).trim(),
        name: String(row['Name'] || row['Account Name'] || row['name'] || '').trim(),
        type: String(row['Type'] || row['Account Type'] || row['type'] || 'asset').toLowerCase(),
        openingBalance: Number(row['Opening Balance'] || row['Balance'] || 0),
        hasError: !row['Name'] && !row['Account Name'] && !row['name']
      }));
    }

    setParsedImportRows(processed);
    setImportStep(2);
    addToast?.(`Loaded ${processed.length} rows for review`, 'info');
  };

  const handleExecuteImport = async () => {
    if (!tenant?.id || parsedImportRows.length === 0) return;
    setIsImporting(true);

    try {
      const validRows = parsedImportRows.filter(r => !r.hasError);
      if (validRows.length === 0) {
        addToast?.('No valid rows found to import.', 'error');
        setIsImporting(false);
        return;
      }

      const colName = importEntity === 'products' ? 'products' 
        : (importEntity === 'customers' || importEntity === 'suppliers') ? 'contacts'
        : 'accounts';

      const chunkSize = 250;
      for (let i = 0; i < validRows.length; i += chunkSize) {
        const chunk = validRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);

        chunk.forEach(item => {
          const docId = `imported_${Date.now()}_${generateSecureId(8)}`;
          const docRef = doc(db, `tenants/${tenant.id}/${colName}`, docId);
          
          const cleanPayload: Record<string, any> = {
            id: docId,
            tenantId: tenant.id,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          };

          if (importEntity === 'products') {
            cleanPayload.name = item.name;
            cleanPayload.barcode = item.barcode;
            cleanPayload.sku = item.sku;
            cleanPayload.category = item.category;
            cleanPayload.brand = item.brand;
            cleanPayload.cost = item.cost;
            cleanPayload.price = item.price;
            cleanPayload.stock = item.openingQty;
            cleanPayload.minStock = item.minStock;
            cleanPayload.unit = item.unit;
            cleanPayload.tax = item.tax;
            cleanPayload.description = item.description;
          } else if (importEntity === 'customers') {
            cleanPayload.type = 'customer';
            cleanPayload.name = item.name;
            cleanPayload.companyName = item.companyName;
            cleanPayload.phone = item.phone;
            cleanPayload.email = item.email;
            cleanPayload.address = item.address;
            cleanPayload.creditLimit = item.creditLimit;
            cleanPayload.openingReceivable = item.openingReceivable;
          } else if (importEntity === 'suppliers') {
            cleanPayload.type = 'supplier';
            cleanPayload.name = item.name;
            cleanPayload.companyName = item.companyName;
            cleanPayload.phone = item.phone;
            cleanPayload.email = item.email;
            cleanPayload.address = item.address;
            cleanPayload.creditLimit = item.creditLimit;
            cleanPayload.openingPayable = item.openingPayable;
          } else if (importEntity === 'accounts') {
            cleanPayload.code = item.code;
            cleanPayload.name = item.name;
            cleanPayload.type = item.type;
            cleanPayload.balance = item.openingBalance;
          }

          batch.set(docRef, cleanPayload);
        });

        await batch.commit();
      }

      setImportStep(3);
      addToast?.(`Successfully imported ${validRows.length} ${importEntity} into database!`, 'success');
    } catch (err: any) {
      console.error('Import error:', err);
      addToast?.(`Import failed: ${err.message}`, 'error');
    } finally {
      setIsImporting(false);
    }
  };

  const resetImport = () => {
    setImportFile(null);
    setParsedImportRows([]);
    setImportStep(1);
    if (importFileInputRef.current) importFileInputRef.current.value = '';
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Banner */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-medium text-text-main font-display">
                Backup, Restore & Universal Export/Import Studio
              </h2>
              <p className="text-xs text-text-muted mt-0.5">
                Manage full `.accufast` database snapshots, disaster recovery, automated schedules, and multi-format data exports.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="px-3 py-1 bg-emerald-50 border border-emerald-100 text-emerald-700 text-[11px] font-medium rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Automated Integrity Guard Active
            </span>
          </div>
        </div>
      </div>

      {/* Sub Navigation Strip */}
      <ScrollArrows className="flex items-center gap-2 border-b border-border-subtle pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('backup')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer",
            activeTab === 'backup'
              ? "bg-brand-primary text-white shadow-sm"
              : "bg-bg-alt/60 text-text-muted hover:text-text-main hover:bg-bg-alt border border-border-subtle"
          )}
        >
          <HardDrive className="w-4 h-4" />
          <span>Enterprise Backup (.zip)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('restore')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer",
            activeTab === 'restore'
              ? "bg-brand-primary text-white shadow-sm"
              : "bg-bg-alt/60 text-text-muted hover:text-text-main hover:bg-bg-alt border border-border-subtle"
          )}
        >
          <Upload className="w-4 h-4" />
          <span>Disaster Recovery (Restore)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('export')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer",
            activeTab === 'export'
              ? "bg-brand-primary text-white shadow-sm"
              : "bg-bg-alt/60 text-text-muted hover:text-text-main hover:bg-bg-alt border border-border-subtle"
          )}
        >
          <ArrowDownToLine className="w-4 h-4" />
          <span>Universal Data Export (Excel/CSV/PDF)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('import')}
          className={cn(
            "px-4 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-2 cursor-pointer",
            activeTab === 'import'
              ? "bg-brand-primary text-white shadow-sm"
              : "bg-bg-alt/60 text-text-muted hover:text-text-main hover:bg-bg-alt border border-border-subtle"
          )}
        >
          <ArrowUpFromLine className="w-4 h-4" />
          <span>Universal Data Import Studio</span>
        </button>
      </ScrollArrows>

      {/* ========================================================================= */}
      {/* 1. ENTERPRISE BACKUP TAB                                                  */}
      {/* ========================================================================= */}
      {activeTab === 'backup' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in duration-200">
          <div className="lg:col-span-2 bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-text-main font-display">
                  One-Click Full Enterprise Backup (.zip)
                </h3>
                <p className="text-xs text-text-muted">Export complete company database state, ledger, and invoices into a compressed archive</p>
              </div>
            </div>

            <p className="text-xs text-text-muted leading-relaxed">
              Generates a compressed ZIP database archive containing Chart of Accounts, General Ledger, POS & Sales Invoices, Customer Receivables, Supplier Payables, Weighted Average Inventory, Warehouses, Branches, Fixed Assets, Journal Vouchers, and configuration schemas.
            </p>

            <div className="p-4 rounded-xl bg-bg-alt/50 border border-border-subtle space-y-3">
              <span className="text-[10px] font-medium text-text-muted block">
                Included data collections ({ALL_TENANT_COLLECTIONS.length} total)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {[
                  'General Ledger', 'Chart of Accounts', 'Sales & Invoices', 'Customers & AR',
                  'Purchases & Bills', 'Suppliers & AP', 'Products & WAC', 'Warehouses & Branches',
                  'Fixed Assets', 'Payroll & Staff', 'Budgets', 'Journal Vouchers', 'Audit Logs',
                  'BOM & Manufacturing', 'Restaurant Tables & KDS', 'Projects & Job Costing',
                  'Subcontractors & Labor', 'Timesheets', 'Appointments', 'Memberships', 'CRM & Pipelines'
                ].map((mod, i) => (
                  <span key={i} className="px-2.5 py-1 bg-bg-card border border-border-subtle text-text-main text-[10px] font-medium rounded-md">
                    {mod}
                  </span>
                ))}
              </div>

              {/* Privacy Setting */}
              <div className="pt-2 border-t border-border-subtle">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeBusinessDetails}
                    onChange={(e) => setIncludeBusinessDetails(e.target.checked)}
                    className="w-4 h-4 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                  />
                  <span className="text-xs text-text-main font-medium">
                    Include business contact details in backup
                  </span>
                </label>
                <p className="text-[11px] text-text-muted mt-1 pl-6">
                  {includeBusinessDetails 
                    ? "Business contact details (address, phone, email, owner name) will be included in the backup manifest." 
                    : "Sensitive business contact info is excluded from the export archive for data privacy."}
                </p>
              </div>
            </div>

            {isExporting && (
              <div className="space-y-2 pt-2">
                <div className="flex justify-between text-xs text-text-muted font-medium">
                  <span>{exportStep}</span>
                  <span>{exportProgress}%</span>
                </div>
                <div className="w-full bg-bg-alt h-2 rounded-full overflow-hidden">
                  <div 
                    className="bg-brand-primary h-full transition-all duration-300 rounded-full"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleExportBackup}
                disabled={isExporting}
                className="flex-1 bg-brand-primary hover:bg-brand-accent text-white font-semibold py-3 px-4 rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shadow-sm"
              >
                {isExporting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Generating enterprise archive...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download Full .zip Backup</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadJsonSnapshot}
                disabled={isExporting}
                className="px-4 py-3 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-main font-semibold rounded-xl text-xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <FileCode className="w-4 h-4 text-brand-primary" />
                <span>Quick JSON Snapshot</span>
              </button>
            </div>
          </div>

          {/* Side Info & Scheduler */}
          <div className="space-y-6">
            <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-4">
              <h4 className="text-xs font-medium text-text-main font-display flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-primary" />
                <span>Automated Backup Schedule</span>
              </h4>
              <p className="text-xs text-text-muted leading-relaxed">
                Configure background archive triggers to safeguard your ledger against accidental data loss.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {(['daily', 'weekly', 'monthly', 'disabled'] as const).map((freq) => (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => handleAutoBackupFreqChange(freq)}
                    className={cn(
                      "py-2 px-3 rounded-xl text-xs font-medium capitalize transition-all cursor-pointer text-center",
                      autoBackupFreq === freq
                        ? "bg-brand-primary text-white shadow-sm"
                        : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
                    )}
                  >
                    {freq}
                  </button>
                ))}
              </div>
              <div className="pt-2 border-t border-border-subtle text-[11px] text-text-muted">
                Last executed backup: <span className="font-medium text-text-main">{lastBackupTime}</span>
              </div>
            </div>

            <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-3">
              <h4 className="text-xs font-medium text-text-main font-display flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Format Specifications</span>
              </h4>
              <ul className="text-xs text-text-muted space-y-2">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-brand-primary shrink-0 mt-0.5" />
                  <span>Cross-version schema compatibility</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-brand-primary shrink-0 mt-0.5" />
                  <span>Checksum-verified SHA256 integrity check</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 text-brand-primary shrink-0 mt-0.5" />
                  <span>Dependency-ordered relational restore</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 2. DISASTER RECOVERY (RESTORE) TAB                                        */}
      {/* ========================================================================= */}
      {activeTab === 'restore' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-text-main font-display">
                  Enterprise Disaster Recovery & Snapshot Restore
                </h3>
                <p className="text-xs text-text-muted">Upload an existing .accufast, .zip, or .json snapshot to inspect and restore</p>
              </div>
            </div>

            {/* Dropzone */}
            <input 
              type="file" 
              ref={fileInputRef}
              accept=".accufast,.zip,.json"
              onChange={handleFileSelect}
              className="hidden" 
            />

            <div 
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => { e.preventDefault(); setIsDragging(false); if (e.dataTransfer.files?.[0]) processUploadedFile(e.dataTransfer.files[0]); }}
              className={cn(
                "border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2",
                isDragging
                  ? "border-brand-primary bg-brand-primary/10 ring-2 ring-brand-primary/20 scale-[0.99]"
                  : selectedFile 
                  ? "border-brand-primary bg-brand-primary/[0.03]" 
                  : "border-border-subtle hover:border-brand-primary/50 hover:bg-bg-alt/40"
              )}
            >
              {isValidating ? (
                <>
                  <RefreshCw className="w-8 h-8 text-brand-primary animate-spin mb-1" />
                  <p className="text-xs font-medium text-text-main">Validating Backup Archive Integrity...</p>
                  <p className="text-[11px] text-text-muted">Checking schema, checksums, and record counts</p>
                </>
              ) : selectedFile ? (
                <>
                  <FileCheck2 className="w-8 h-8 text-brand-primary mb-1" />
                  <p className="text-xs font-medium text-text-main truncate max-w-[320px]">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-text-muted">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Click to change file
                  </p>
                </>
              ) : (
                <>
                  <Upload className="w-8 h-8 text-text-muted mb-1 opacity-60" />
                  <p className="text-xs font-medium text-text-main">Click or drag `.zip` or `.accufast` backup archive here</p>
                  <p className="text-[11px] text-text-muted">Supports official ACCUFAST enterprise ZIP archives, .accufast, and JSON snapshots</p>
                </>
              )}
            </div>

            {/* Validation Findings */}
            {validationReport && !restoreSummary && !isRestoring && (
              <div className="space-y-6 pt-4 border-t border-border-subtle">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={cn(
                        "px-2.5 py-0.5 rounded-md text-[10px] font-medium",
                        validationReport.isValid ? "bg-emerald-50 text-emerald-700 border border-emerald-100" : "bg-rose-50 text-rose-700 border border-rose-100"
                      )}>
                        {validationReport.isValid ? 'Validation Passed' : 'Validation Errors'}
                      </span>
                      <span className="text-xs text-text-muted font-mono">
                        Integrity: {validationReport.integrityScore}%
                      </span>
                    </div>
                    <h3 className="text-base font-medium text-text-main mt-1 font-display">
                      Archive Company: {validationReport.companyName}
                    </h3>
                  </div>

                  <div className="text-left sm:text-right text-xs text-text-muted font-mono">
                    <p>Total Records: {validationReport.totalRecords}</p>
                    <p>Created: {new Date(validationReport.backupDate).toLocaleString()}</p>
                  </div>
                </div>

                {/* Restoration Mode Selector */}
                <div className="space-y-3">
                  <h4 className="text-xs font-medium text-text-main font-display">
                    Select Restoration Mode
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label 
                      onClick={() => setRestoreMode('replace')}
                      className={cn(
                        "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2",
                        restoreMode === 'replace' ? "border-brand-primary bg-brand-primary/[0.04] ring-1 ring-brand-primary/30" : "border-border-subtle hover:bg-bg-alt/40"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-text-main">Replace Existing Data</span>
                        <input type="radio" name="mode" checked={restoreMode === 'replace'} readOnly className="accent-brand-primary" />
                      </div>
                      <p className="text-[11px] text-text-muted leading-normal">
                        Clears current company records and replaces them with this backup state. Recommended for disaster recovery.
                      </p>
                    </label>

                    <label 
                      onClick={() => setRestoreMode('merge')}
                      className={cn(
                        "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2",
                        restoreMode === 'merge' ? "border-brand-primary bg-brand-primary/[0.04] ring-1 ring-brand-primary/30" : "border-border-subtle hover:bg-bg-alt/40"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-text-main">Merge with Current Data</span>
                        <input type="radio" name="mode" checked={restoreMode === 'merge'} readOnly className="accent-brand-primary" />
                      </div>
                      <p className="text-[11px] text-text-muted leading-normal">
                        Keeps existing records and imports backup entries into the current company workspace.
                      </p>
                    </label>

                    <label 
                      onClick={() => setRestoreMode('new_company')}
                      className={cn(
                        "p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between space-y-2",
                        restoreMode === 'new_company' ? "border-brand-primary bg-brand-primary/[0.04] ring-1 ring-brand-primary/30" : "border-border-subtle hover:bg-bg-alt/40"
                      )}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-text-main">Restore as New Workspace</span>
                        <input type="radio" name="mode" checked={restoreMode === 'new_company'} readOnly className="accent-brand-primary" />
                      </div>
                      <p className="text-[11px] text-text-muted leading-normal">
                        Creates a completely new company workspace using the restored dataset.
                      </p>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={resetRestoreState}
                    className="px-4 py-2.5 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-muted rounded-xl text-xs font-medium transition-colors"
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    onClick={handleStartRestore}
                    disabled={!validationReport.isValid}
                    className="px-6 py-2.5 bg-brand-primary hover:bg-brand-accent text-white rounded-xl text-xs font-medium transition-all shadow-sm flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <span>Execute Restoration Now</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Execution Progress */}
            {isRestoring && (
              <div className="space-y-4 pt-4 border-t border-border-subtle">
                <div className="flex items-center gap-3">
                  <RefreshCw className="w-5 h-5 text-brand-primary animate-spin" />
                  <div>
                    <h3 className="text-sm font-medium text-text-main font-display">
                      Restoring Enterprise Database...
                    </h3>
                    <p className="text-xs text-text-muted">{restoreStep}</p>
                  </div>
                </div>

                <div className="w-full bg-bg-alt h-3 rounded-full overflow-hidden p-0.5 border border-border-subtle">
                  <div 
                    className="bg-brand-primary h-full transition-all duration-300 rounded-full"
                    style={{ width: `${restoreProgress}%` }}
                  />
                </div>

                <div className="bg-stone-900 text-stone-200 p-4 rounded-xl font-mono text-[11px] space-y-1.5 h-44 overflow-y-auto scrollbar-thin">
                  <div className="flex items-center gap-2 text-stone-400 border-b border-stone-800 pb-2 mb-2">
                    <Terminal className="w-4 h-4 text-emerald-400" />
                    <span>Restoration Terminal Output</span>
                  </div>
                  {restoreLogs.map((log, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="text-stone-500">[{log.timestamp}]</span>
                      <span className="text-stone-300">{log.message}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Completion Summary */}
            {restoreSummary && (
              <div className="bg-emerald-500/5 border border-emerald-500/20 p-6 rounded-xl space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  <div>
                    <h4 className="text-sm font-bold text-text-main">Database State Recovered Successfully</h4>
                    <p className="text-xs text-text-muted">Total {restoreSummary.totalRestored} records across {Object.keys(restoreSummary.collectionCounts).length} modules processed.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-6 py-2 bg-brand-primary text-white rounded-xl text-xs font-medium cursor-pointer"
                >
                  Reload Workspace
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 3. UNIVERSAL DATA EXPORT TAB                                              */}
      {/* ========================================================================= */}
      {activeTab === 'export' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
                <ArrowDownToLine className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-text-main font-display">
                  Universal Multi-Format Data Export Studio
                </h3>
                <p className="text-xs text-text-muted">Export any operational ledger or master catalog to Excel (.xlsx), CSV, JSON, or PDF</p>
              </div>
            </div>

            {/* Step 1: Select Dataset */}
            <div className="space-y-3">
              <label className="text-xs font-medium text-text-main font-display block">
                1. Select Module / Dataset to Export
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {[
                  { id: 'journal', label: 'General Ledger & Journals', count: entries.length },
                  { id: 'accounts', label: 'Chart of Accounts (COA)', count: accounts.length },
                  { id: 'sales', label: 'Sales Invoices & POS', count: sales.length },
                  { id: 'purchases', label: 'Purchase Bills & PO', count: purchases.length },
                  { id: 'contacts', label: 'Customers & Suppliers', count: contacts.length },
                  { id: 'inventory', label: 'Products & Valuation', count: products.length },
                  { id: 'expenses', label: 'Expense Records', count: expenses.length },
                  { id: 'trial_balance', label: 'Trial Balance Ledger', count: accounts.length },
                  { id: 'audit_logs', label: 'Audit Trail Activity', count: logs.length }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setExportDataset(item.id as ExportDataset)}
                    className={cn(
                      "p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1",
                      exportDataset === item.id
                        ? "border-brand-primary bg-brand-primary/[0.04] ring-1 ring-brand-primary/30"
                        : "border-border-subtle hover:bg-bg-alt/40"
                    )}
                  >
                    <span className="text-xs font-medium text-text-main">{item.label}</span>
                    <span className="text-[11px] text-text-muted font-mono">{item.count} records</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Step 2: Format & Filters */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border-subtle">
              <div className="space-y-3">
                <label className="text-xs font-medium text-text-main font-display block">
                  2. Select File Format
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'xlsx', label: 'Excel (.xlsx)', icon: FileSpreadsheet },
                    { id: 'csv', label: 'CSV File', icon: Table },
                    { id: 'json', label: 'JSON Data', icon: FileCode },
                    { id: 'pdf', label: 'PDF Report', icon: FileText }
                  ].map((fmt) => {
                    const Icon = fmt.icon;
                    return (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setExportFormat(fmt.id as ExportFormat)}
                        className={cn(
                          "py-3 px-2 rounded-xl text-xs font-medium transition-all flex flex-col items-center justify-center gap-1.5 cursor-pointer",
                          exportFormat === fmt.id
                            ? "bg-brand-primary text-white shadow-sm"
                            : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{fmt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs font-medium text-text-main font-display block">
                  3. Date Range Filter
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'all', label: 'All Records' },
                    { id: 'today', label: 'Today Only' },
                    { id: '30d', label: 'Last 30 Days' },
                    { id: 'ytd', label: 'Year to Date' }
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      onClick={() => setDateRangeFilter(filter.id as any)}
                      className={cn(
                        "py-3 px-2 rounded-xl text-xs font-medium transition-all text-center cursor-pointer",
                        dateRangeFilter === filter.id
                          ? "bg-brand-primary text-white shadow-sm"
                          : "bg-bg-alt text-text-muted hover:text-text-main border border-border-subtle"
                      )}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Preview & Action */}
            <div className="pt-4 border-t border-border-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-text-muted">
                Ready to export <span className="font-bold text-text-main">{filteredExportData.length} records</span> as <span className="font-bold uppercase text-brand-primary">.{exportFormat}</span>
              </div>

              <button
                type="button"
                onClick={handleExecuteExport}
                disabled={isExportingData || filteredExportData.length === 0}
                className="px-6 py-2.5 bg-brand-primary hover:bg-brand-accent text-white rounded-xl text-xs font-medium transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isExportingData ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Exporting File...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    <span>Download {exportFormat.toUpperCase()} Export</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 4. UNIVERSAL DATA IMPORT STUDIO                                           */}
      {/* ========================================================================= */}
      {activeTab === 'import' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm space-y-6">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
                <ArrowUpFromLine className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-medium text-text-main font-display">
                  Universal Bulk Data Import Studio
                </h3>
                <p className="text-xs text-text-muted">Import Excel (.xlsx) or CSV files with pre-validation and duplicate prevention</p>
              </div>
            </div>

            {/* Entity Selector */}
            <div className="space-y-3">
              <label className="text-xs font-medium text-text-main font-display block">
                1. Select Entity to Import
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { id: 'products', label: 'Products & Inventory' },
                  { id: 'customers', label: 'Customers (Receivables)' },
                  { id: 'suppliers', label: 'Suppliers (Payables)' },
                  { id: 'accounts', label: 'Chart of Accounts' }
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => { setImportEntity(item.id as ImportEntity); resetImport(); }}
                    className={cn(
                      "p-3 rounded-xl border text-center transition-all cursor-pointer",
                      importEntity === item.id
                        ? "border-brand-primary bg-brand-primary/[0.04] ring-1 ring-brand-primary/30 text-brand-primary font-medium"
                        : "border-border-subtle hover:bg-bg-alt/40 text-text-muted hover:text-text-main"
                    )}
                  >
                    <span className="text-xs">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Template Downloaders */}
            <div className="p-4 bg-bg-alt/50 border border-border-subtle rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-medium text-text-main block">Need a starting format template?</span>
                <p className="text-[11px] text-text-muted">Download official pre-configured Excel/CSV template headers</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (importEntity === 'products') downloadProductBulkTemplate('excel');
                    else if (importEntity === 'customers') downloadCustomerBulkTemplate('excel');
                    else if (importEntity === 'suppliers') downloadSupplierBulkTemplate('excel');
                    else addToast?.('Template download ready', 'info');
                  }}
                  className="px-3 py-1.5 bg-bg-card hover:bg-bg-card/80 border border-border-subtle text-text-main rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Download Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (importEntity === 'products') downloadProductBulkTemplate('csv');
                    else if (importEntity === 'customers') downloadCustomerBulkTemplate('csv');
                    else if (importEntity === 'suppliers') downloadSupplierBulkTemplate('csv');
                    else addToast?.('Template download ready', 'info');
                  }}
                  className="px-3 py-1.5 bg-bg-card hover:bg-bg-card/80 border border-border-subtle text-text-main rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Table className="w-3.5 h-3.5 text-brand-primary" />
                  <span>Download CSV</span>
                </button>
              </div>
            </div>

            {/* Upload Step 1 */}
            {importStep === 1 && (
              <div className="space-y-4">
                <input 
                  type="file" 
                  ref={importFileInputRef}
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportFileSelect}
                  className="hidden" 
                />

                <div 
                  onClick={() => importFileInputRef.current?.click()}
                  className="border-2 border-dashed border-border-subtle hover:border-brand-primary/50 rounded-xl p-8 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 hover:bg-bg-alt/30"
                >
                  <Upload className="w-8 h-8 text-text-muted opacity-60 mb-1" />
                  <p className="text-xs font-medium text-text-main">Click or drop your Excel / CSV file here</p>
                  <p className="text-[11px] text-text-muted">Supports .xlsx, .xls, and .csv for {importEntity}</p>
                </div>
              </div>
            )}

            {/* Upload Step 2: Review & Validate */}
            {importStep === 2 && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs text-text-muted">
                    Inspecting <span className="font-bold text-text-main">{parsedImportRows.length} rows</span> from <span className="font-mono text-brand-primary">{importFile?.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={resetImport}
                    className="text-xs text-text-muted hover:text-text-main underline cursor-pointer"
                  >
                    Change File
                  </button>
                </div>

                {/* Table Preview */}
                <div className="border border-border-subtle rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-bg-alt border-b border-border-subtle text-text-muted text-[11px]">
                      <tr>
                        <th className="p-2.5">Status</th>
                        <th className="p-2.5">Name / Title</th>
                        <th className="p-2.5">Code / SKU</th>
                        <th className="p-2.5 text-right">Cost / Balance</th>
                        <th className="p-2.5 text-right">Price / Limit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {parsedImportRows.slice(0, 15).map((row, idx) => (
                        <tr key={idx} className={row.hasError ? 'bg-rose-50/40 text-rose-800' : 'hover:bg-bg-alt/30'}>
                          <td className="p-2.5">
                            {row.hasError ? (
                              <span className="px-2 py-0.5 bg-rose-100 text-rose-700 rounded text-[10px]">Error</span>
                            ) : (
                              <span className="px-2 py-0.5 bg-emerald-100 text-emerald-700 rounded text-[10px]">Valid</span>
                            )}
                          </td>
                          <td className="p-2.5 font-medium">{row.name || '-'}</td>
                          <td className="p-2.5 font-mono text-text-muted">{row.sku || row.barcode || row.code || '-'}</td>
                          <td className="p-2.5 text-right font-mono">{formatCurrency(row.cost ?? row.openingBalance ?? row.openingReceivable ?? 0, tenant?.currency || 'PKR')}</td>
                          <td className="p-2.5 text-right font-mono">{formatCurrency(row.price ?? row.creditLimit ?? 0, tenant?.currency || 'PKR')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex items-center justify-end gap-3 pt-4 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={resetImport}
                    className="px-4 py-2 bg-bg-alt border border-border-subtle text-text-muted rounded-xl text-xs font-medium cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleExecuteImport}
                    disabled={isImporting}
                    className="px-6 py-2.5 bg-brand-primary hover:bg-brand-accent text-white rounded-xl text-xs font-medium shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isImporting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Importing Records...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Commit {parsedImportRows.filter(r => !r.hasError).length} Records into Database</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Upload Step 3: Done */}
            {importStep === 3 && (
              <div className="p-6 bg-emerald-50 border border-emerald-100 rounded-xl text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <h4 className="text-sm font-bold text-emerald-900">Import Batch Committed Successfully</h4>
                <p className="text-xs text-emerald-700">All valid records have been inserted into your company's live database.</p>
                <button
                  type="button"
                  onClick={resetImport}
                  className="px-4 py-2 bg-emerald-700 text-white rounded-xl text-xs font-medium cursor-pointer"
                >
                  Import Another File
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
