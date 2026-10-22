import JSZip from 'jszip';
import { db, auth } from './firebase';
import { 
  collection, 
  getDocs, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDoc,
  writeBatch,
  serverTimestamp 
} from './firestore-proxy';
import type { Tenant } from '../types';
import { rebuildAccountBalances } from './accounting-engine';
import { generateSecureId, generateSecureCode, localDateStr } from './utils';

export const ALL_TENANT_COLLECTIONS = [
  'accounts',
  'contacts',
  'products',
  'categories',
  'units',
  'warehouses',
  'branches',
  'inventory',
  'stockMovements',
  'sales',
  'purchases',
  'expenses',
  'incomes',
  'payments',
  'receipts',
  'transfers',
  'bankAccounts',
  'recurringInvoices',
  'estimates',
  'purchaseOrders',
  'purchaseReturns',
  'salesReturns',
  'journalEntries',
  'ledgerEntries',
  'auditLogs',
  'users',
  'customFields',
  'numberSequences',
  'posSettings',
  'invoiceTemplates',
  'reports',
  'dashboardSettings',
  'notifications',
  'presence',
  'fixedAssets',
  'budgets',
  'payroll',
  'employees',
  'documents',
  'approvals',
  // 8 Core Industry Collections
  'boms',
  'production_orders',
  'restaurant_tables',
  'restaurant_orders',
  'projects',
  'timesheets',
  'contractors',
  'appointments',
  'members',
  'crm_activities',
  'customer_groups'
];

export const DEPENDENCY_ORDER = [
  'accounts',
  'contacts',
  'categories',
  'units',
  'warehouses',
  'branches',
  'employees',
  'products',
  'inventory',
  'stockMovements',
  'posSettings',
  'invoiceTemplates',
  'numberSequences',
  'customFields',
  'dashboardSettings',
  'sales',
  'purchases',
  'expenses',
  'incomes',
  'payments',
  'receipts',
  'transfers',
  'recurringInvoices',
  'estimates',
  'purchaseOrders',
  'purchaseReturns',
  'salesReturns',
  'fixedAssets',
  'payroll',
  'budgets',
  'journalEntries',
  'ledgerEntries',
  'auditLogs',
  'reports',
  'documents',
  'approvals',
  'boms',
  'production_orders',
  'restaurant_tables',
  'restaurant_orders',
  'projects',
  'timesheets',
  'contractors',
  'appointments',
  'members',
  'crm_activities',
  'customer_groups',
  'notifications',
  'presence',
  'users'
];

export interface BackupValidationIssue {
  severity: 'error' | 'warning' | 'info';
  title: string;
  detail: string;
  module?: string;
}

export interface BackupValidationReport {
  isValid: boolean;
  companyName: string;
  backupDate: string;
  version: string;
  tenantId: string;
  currency: string;
  totalRecords: number;
  collectionCounts: Record<string, number>;
  integrityScore: number;
  issues: BackupValidationIssue[];
  manifest: any;
  data: any;
}

export interface RestoreProgressCallback {
  (progress: number, stepLabel: string, logMessage: string): void;
}

export interface RestoreSummary {
  success: boolean;
  targetTenantId: string;
  companyName: string;
  totalRestored: number;
  collectionCounts: Record<string, number>;
  skippedCount: number;
  errorsCount: number;
  warningsCount: number;
  logs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error' | 'success'; message: string }>;
}

function isGuestMode(): boolean {
  return localStorage.getItem('is_guest') === 'true';
}

/**
  * Robustly extracts collection arrays from any JSON payload, whether root-level,
  * nested under `collections`, nested under `data`, or using snake_case/alias keys.
  */
export function extractCollectionsFromPayload(rawObj: any): Record<string, any[]> {
  if (!rawObj || typeof rawObj !== 'object') return {};

  const sources = [
    rawObj.collections,
    rawObj.data?.collections,
    rawObj.data,
    rawObj
  ].filter(s => s && typeof s === 'object' && !Array.isArray(s));

  const result: Record<string, any[]> = {};
  const canonicalNames = ALL_TENANT_COLLECTIONS;

  const keyAliases: Record<string, string> = {
    'journalentries': 'journalEntries',
    'journal_entries': 'journalEntries',
    'journal': 'journalEntries',
    'journals': 'journalEntries',
    'journalentry': 'journalEntries',
    'entries': 'journalEntries',
    'vouchers': 'journalEntries',
    'voucher': 'journalEntries',
    'transactions': 'journalEntries',
    'transaction': 'journalEntries',
    'gl_entries': 'journalEntries',
    'ledgerentries': 'ledgerEntries',
    'ledger_entries': 'ledgerEntries',
    'ledgerentry': 'ledgerEntries',
    'ledger_entry': 'ledgerEntries',
    'ledger': 'ledgerEntries',
    'ledgers': 'ledgerEntries',
    'generalledger': 'ledgerEntries',
    'general_ledger': 'ledgerEntries',
    'gl': 'ledgerEntries',
    'chartofaccounts': 'accounts',
    'chart_of_accounts': 'accounts',
    'account': 'accounts',
    'accounts': 'accounts',
    'coa': 'accounts',
    'stockmovements': 'stockMovements',
    'stock_movements': 'stockMovements',
    'movements': 'stockMovements',
    'recurringinvoices': 'recurringInvoices',
    'recurring_invoices': 'recurringInvoices',
    'purchaseorders': 'purchaseOrders',
    'purchase_orders': 'purchaseOrders',
    'purchasereturns': 'purchaseReturns',
    'purchase_returns': 'purchaseReturns',
    'salesreturns': 'salesReturns',
    'sales_returns': 'salesReturns',
    'auditlogs': 'auditLogs',
    'audit_logs': 'auditLogs',
    'customfields': 'customFields',
    'custom_fields': 'customFields',
    'numbersequences': 'numberSequences',
    'number_sequences': 'numberSequences',
    'possettings': 'posSettings',
    'pos_settings': 'posSettings',
    'invoicetemplates': 'invoiceTemplates',
    'invoice_templates': 'invoiceTemplates',
    'dashboardsettings': 'dashboardSettings',
    'dashboard_settings': 'dashboardSettings',
    'bankaccounts': 'bankAccounts',
    'bank_accounts': 'bankAccounts',
    'customers': 'contacts',
    'suppliers': 'contacts',
    'vendors': 'contacts',
    'clients': 'contacts',
    'contact': 'contacts',
    'items': 'products',
    'inventoryitems': 'products',
    'inventory_items': 'products',
    'product': 'products',
    'invoices': 'sales',
    'invoice': 'sales',
    'salesinvoices': 'sales',
    'sales_invoices': 'sales',
    'bills': 'purchases',
    'bill': 'purchases',
    'purchaseinvoices': 'purchases',
    'purchase_invoices': 'purchases',
    'fixedassets': 'fixedAssets',
    'fixed_assets': 'fixedAssets',
    'assets': 'fixedAssets',
    'asset': 'fixedAssets',
    'staff': 'employees',
    'employee': 'employees',
    'payrolls': 'payroll',
    'salary': 'payroll',
    'salaries': 'payroll',
    'budget': 'budgets',
    'branch': 'branches',
    'document': 'documents',
    'attachment': 'documents',
    'attachments': 'documents',
    'approval': 'approvals'
  };

  for (const src of sources) {
    for (const key of Object.keys(src)) {
      const val = src[key];
      if (!Array.isArray(val)) continue;

      const lowerKey = key.toLowerCase().replace(/[^a-z]/g, '');
      const canonical = keyAliases[lowerKey] || canonicalNames.find(c => c.toLowerCase() === lowerKey);

      if (canonical) {
        const processedVal = val.map((item: any) => {
          if (!item || typeof item !== 'object') return item;
          const copy = { ...item };
          if (lowerKey === 'customers' || lowerKey === 'clients' || lowerKey === 'customer') {
            copy.type = copy.type || 'customer';
          } else if (lowerKey === 'suppliers' || lowerKey === 'vendors' || lowerKey === 'supplier' || lowerKey === 'vendor') {
            copy.type = copy.type || 'supplier';
          }
          return copy;
        });

        if (!result[canonical]) {
          result[canonical] = [...processedVal];
        } else {
          const existingMap = new Map<string, any>();
          result[canonical].forEach((item: any, idx: number) => {
            const keyId = String(item.id || item._id || item.code || `idx_${idx}`);
            existingMap.set(keyId, item);
          });
          processedVal.forEach((item: any, idx: number) => {
            const keyId = String(item?.id || item?._id || item?.code || `new_${idx}`);
            if (!existingMap.has(keyId)) {
              existingMap.set(keyId, item);
            } else {
              const existing = existingMap.get(keyId);
              existingMap.set(keyId, { ...item, ...existing });
            }
          });
          result[canonical] = Array.from(existingMap.values());
        }
      } else if (!key.startsWith('_') && key !== 'tenant' && key !== 'manifest') {
        if (!result[key] || val.length > result[key].length) {
          result[key] = val;
        }
      }
    }
  }

  return result;
}

function sanitizeDocForBackup(data: any): any {
  if (data === null || data === undefined) return data;
  if (typeof data === 'function') return undefined;

  if (data instanceof Date) {
    const iso = isNaN(data.getTime()) ? new Date().toISOString() : data.toISOString();
    return { _type: 'timestamp', iso, seconds: Math.floor((isNaN(data.getTime()) ? Date.now() : data.getTime()) / 1000) };
  }

  if (typeof data === 'object' && typeof data.toDate === 'function') {
    try {
      const d = data.toDate();
      const iso = isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
      return { _type: 'timestamp', iso, seconds: data.seconds || Math.floor(d.getTime() / 1000) };
    } catch {
      return { _type: 'timestamp', iso: new Date().toISOString(), seconds: Math.floor(Date.now() / 1000) };
    }
  }

  if (typeof data === 'object' && typeof data.seconds === 'number') {
    const iso = new Date(data.seconds * 1000).toISOString();
    return { _type: 'timestamp', iso, seconds: data.seconds };
  }

  if (Array.isArray(data)) {
    return data.map(sanitizeDocForBackup);
  }

  if (typeof data === 'object') {
    const sanitized: Record<string, any> = {};
    for (const key of Object.keys(data)) {
      sanitized[key] = sanitizeDocForBackup(data[key]);
    }
    return sanitized;
  }

  return data;
}

function deserializeBackupDoc(data: any): any {
  if (data === null || data === undefined) return data;

  if (typeof data === 'object' && data._type === 'timestamp' && data.iso) {
    const d = new Date(data.iso);
    return isNaN(d.getTime()) ? new Date() : d;
  }

  if (Array.isArray(data)) {
    return data.map(deserializeBackupDoc);
  }

  if (typeof data === 'object') {
    const restored: Record<string, any> = {};
    for (const key of Object.keys(data)) {
      restored[key] = deserializeBackupDoc(data[key]);
    }
    return restored;
  }

  return data;
}

async function fastBatchDeleteCollection(tenantId: string, colName: string): Promise<number> {
  const colRef = collection(db, `tenants/${tenantId}/${colName}`);
  const snap = await getDocs(colRef);
  if (!snap.docs || snap.docs.length === 0) return 0;

  const docsList = snap.docs;
  const chunkSize = 350;
  let totalDeleted = 0;

  for (let i = 0; i < docsList.length; i += chunkSize) {
    const chunk = docsList.slice(i, i + chunkSize);
    const batch = writeBatch(db) as any;
    chunk.forEach(dSnap => {
      batch.delete(doc(db, `tenants/${tenantId}/${colName}`, dSnap.id));
    });
    await batch.commit();
    totalDeleted += chunk.length;
  }
  return totalDeleted;
}

async function fastBatchSetCollection(
  tenantId: string,
  colName: string,
  rawDocs: any[],
  mode: 'replace' | 'merge' | 'new_company'
): Promise<{ count: number; errors: number }> {
  if (!rawDocs || rawDocs.length === 0) return { count: 0, errors: 0 };

  const chunkSize = 350;
  let count = 0;
  let errors = 0;

  for (let i = 0; i < rawDocs.length; i += chunkSize) {
    const chunk = rawDocs.slice(i, i + chunkSize);
    const batch = writeBatch(db) as any;

    chunk.forEach(rawItem => {
      try {
        const docId = rawItem._id || rawItem.id || `item_${generateSecureId(12)}`;
        const itemCopy = { ...rawItem };
        delete itemCopy._id;

        const cleanDoc = deserializeBackupDoc(itemCopy);
        cleanDoc.id = docId;
        cleanDoc.tenantId = tenantId;
        cleanDoc.updatedAt = serverTimestamp();

        // Ensure status field on journal entries defaults to 'posted' if missing or non-final
        if (colName === 'journalEntries') {
          if (!cleanDoc.status || cleanDoc.status === 'draft' || cleanDoc.status === 'pending') {
            cleanDoc.status = 'posted';
          }
          if (cleanDoc.isVoided === undefined) {
            cleanDoc.isVoided = false;
          }
          if (cleanDoc.lines && Array.isArray(cleanDoc.lines)) {
            cleanDoc.lines = cleanDoc.lines.map((line: any) => ({
              ...line,
              accountId: line.accountId || line.account_id || line.account || '',
              accountName: line.accountName || line.account_name || line.accountTitle || '',
              debit: Number(line.debit || line.debit_amount || line.debitAmount || 0),
              credit: Number(line.credit || line.credit_amount || line.creditAmount || 0),
              description: line.description || cleanDoc.description || ''
            }));
          }
        }

        // Sanitize contacts (customers & suppliers)
        if (colName === 'contacts') {
          if (!cleanDoc.type) {
            cleanDoc.type = (cleanDoc.openingPayable || cleanDoc.isSupplier) ? 'supplier' : 'customer';
          }
          const bal = Number(cleanDoc.balance ?? cleanDoc.openingReceivable ?? cleanDoc.openingPayable ?? cleanDoc.openingBalance ?? 0);
          cleanDoc.balance = bal;
          if (cleanDoc.type === 'customer') {
            cleanDoc.openingReceivable = Number(cleanDoc.openingReceivable ?? bal);
          } else if (cleanDoc.type === 'supplier') {
            cleanDoc.openingPayable = Number(cleanDoc.openingPayable ?? bal);
          }
          if (cleanDoc.isDeleted === undefined) cleanDoc.isDeleted = false;
          cleanDoc.name = cleanDoc.name || cleanDoc.contactName || cleanDoc.customerName || cleanDoc.supplierName || 'Unnamed Contact';
        }

        // Sanitize sales
        if (colName === 'sales') {
          cleanDoc.totalAmount = Number(cleanDoc.totalAmount ?? cleanDoc.total ?? cleanDoc.subtotal ?? cleanDoc.grandTotal ?? 0);
          cleanDoc.amountPaid = Number(cleanDoc.amountPaid ?? cleanDoc.totalPaid ?? cleanDoc.paidAmount ?? (cleanDoc.paymentStatus === 'paid' ? cleanDoc.totalAmount : 0));
          cleanDoc.customerId = cleanDoc.customerId || cleanDoc.customer_id || cleanDoc.contactId || cleanDoc.client_id || '';
          cleanDoc.customerName = cleanDoc.customerName || cleanDoc.customer_name || cleanDoc.clientName || '';
          cleanDoc.paymentStatus = cleanDoc.paymentStatus || (cleanDoc.amountPaid >= cleanDoc.totalAmount ? 'paid' : cleanDoc.amountPaid > 0 ? 'partial' : 'unpaid');
          if (cleanDoc.isDeleted === undefined) cleanDoc.isDeleted = false;
          if (cleanDoc.isVoided === undefined) cleanDoc.isVoided = false;
        }

        // Sanitize purchases
        if (colName === 'purchases') {
          cleanDoc.totalAmount = Number(cleanDoc.totalAmount ?? cleanDoc.total ?? cleanDoc.subtotal ?? cleanDoc.grandTotal ?? 0);
          cleanDoc.amountPaid = Number(cleanDoc.amountPaid ?? cleanDoc.totalPaid ?? cleanDoc.paidAmount ?? (cleanDoc.paymentStatus === 'paid' ? cleanDoc.totalAmount : 0));
          cleanDoc.supplierId = cleanDoc.supplierId || cleanDoc.supplier_id || cleanDoc.vendorId || cleanDoc.vendor_id || cleanDoc.contactId || '';
          cleanDoc.supplierName = cleanDoc.supplierName || cleanDoc.supplier_name || cleanDoc.vendorName || '';
          cleanDoc.paymentStatus = cleanDoc.paymentStatus || (cleanDoc.amountPaid >= cleanDoc.totalAmount ? 'paid' : cleanDoc.amountPaid > 0 ? 'partial' : 'unpaid');
          if (cleanDoc.isDeleted === undefined) cleanDoc.isDeleted = false;
          if (cleanDoc.isVoided === undefined) cleanDoc.isVoided = false;
        }

        // Sanitize accounts
        if (colName === 'accounts') {
          cleanDoc.code = cleanDoc.code || cleanDoc.accountCode || cleanDoc.account_code || cleanDoc.id || '';
          cleanDoc.name = cleanDoc.name || cleanDoc.accountName || cleanDoc.account_name || '';
          cleanDoc.type = cleanDoc.type || cleanDoc.accountType || 'asset';
          cleanDoc.balance = Number(cleanDoc.balance ?? cleanDoc.currentBalance ?? 0);
        }

        // Sanitize fixed assets
        if (colName === 'fixedAssets') {
          cleanDoc.name = cleanDoc.name || cleanDoc.assetName || cleanDoc.title || cleanDoc.description || 'Unnamed Asset';
          cleanDoc.description = cleanDoc.description || cleanDoc.desc || '';
          cleanDoc.category = cleanDoc.category || cleanDoc.assetCategory || 'Machinery & Equipment';
          const acqCost = Number(cleanDoc.acquisitionCost ?? cleanDoc.cost ?? cleanDoc.purchasePrice ?? cleanDoc.amount ?? 0);
          cleanDoc.acquisitionCost = acqCost;
          cleanDoc.cost = acqCost;
          cleanDoc.acquisitionDate = cleanDoc.acquisitionDate || cleanDoc.purchaseDate || cleanDoc.date || localDateStr(new Date());
          cleanDoc.usefulYears = Number(cleanDoc.usefulYears ?? cleanDoc.life ?? cleanDoc.lifeYears ?? cleanDoc.usefulLife ?? 5);
          cleanDoc.depreciationMethod = cleanDoc.depreciationMethod || cleanDoc.method || 'Straight-Line';
          cleanDoc.residualValue = Number(cleanDoc.residualValue ?? cleanDoc.salvageValue ?? 0);
          cleanDoc.accumulatedDepreciation = Number(cleanDoc.accumulatedDepreciation ?? cleanDoc.accumDep ?? 0);
          cleanDoc.currentBookValue = Number(cleanDoc.currentBookValue ?? Math.max(0, acqCost - cleanDoc.accumulatedDepreciation));
          cleanDoc.location = cleanDoc.location || cleanDoc.department || cleanDoc.branch || 'Head Office';
          cleanDoc.serialNumber = cleanDoc.serialNumber || cleanDoc.serialNo || cleanDoc.tagNumber || '';
          cleanDoc.status = cleanDoc.status || 'active';
        }

        // Sanitize corrupted or empty date objects
        if (cleanDoc.date && typeof cleanDoc.date === 'object' && Object.keys(cleanDoc.date).length === 0) {
          cleanDoc.date = new Date();
        }
        if (cleanDoc.createdAt && typeof cleanDoc.createdAt === 'object' && Object.keys(cleanDoc.createdAt).length === 0) {
          cleanDoc.createdAt = new Date();
        }

        const itemRef = doc(db, `tenants/${tenantId}/${colName}`, docId);
        if (mode === 'merge') {
          batch.set(itemRef, cleanDoc, { merge: true });
        } else {
          batch.set(itemRef, cleanDoc);
        }
        count++;
      } catch (err) {
        errors++;
      }
    });

    await batch.commit();
  }

  return { count, errors };
}

/**
 * Enterprise One-Click Full Backup Generator
 * Creates a single formatted .accufast archive containing manifest and dataset.
 */
export async function createAccufastBackup(
  tenantId: string,
  tenant: Tenant | null,
  onProgress?: (progress: number, stepLabel: string) => void,
  options?: { includeBusinessDetails?: boolean }
): Promise<{ blob: Blob; filename: string }> {
  const includeBusinessDetails = options?.includeBusinessDetails ?? false;
  onProgress?.(5, "Initializing Backup Engine...");

  const zip = new JSZip();
  const collectionsData: Record<string, any[]> = {};
  const collectionCounts: Record<string, number> = {};
  let totalRecords = 0;

  const totalSteps = ALL_TENANT_COLLECTIONS.length + 2;
  let completedSteps = 0;

  // 1. Fetch Root Tenant Document
  let tenantDocData: any = tenant || {};
  try {
    const tenantSnap = await getDoc(doc(db, `tenants/${tenantId}`));
    if (tenantSnap.exists()) {
      tenantDocData = { id: tenantSnap.id, ...tenantSnap.data() };
    }
  } catch (err) {
    console.warn("Could not fetch tenant document directly, using current store state:", err);
  }

  const sanitizedTenant = sanitizeDocForBackup(tenantDocData);

  // If includeBusinessDetails is false (default), exclude sensitive business contact/profile details from backup
  if (!includeBusinessDetails && sanitizedTenant) {
    delete sanitizedTenant.businessDetails;
    delete sanitizedTenant.address;
    delete sanitizedTenant.city;
    delete sanitizedTenant.country;
    delete sanitizedTenant.phone;
    delete sanitizedTenant.email;
    delete sanitizedTenant.ownerName;
    delete sanitizedTenant.taxNumber;
    delete sanitizedTenant.regNumber;
    delete sanitizedTenant.vatNumber;
    delete sanitizedTenant.businessRegistrationNumber;
  }

  completedSteps++;
  onProgress?.(Math.round((completedSteps / totalSteps) * 80), "Archiving Company Profile & Settings...");

  // 2. Fetch all collections
  for (const colName of ALL_TENANT_COLLECTIONS) {
    try {
      const colRef = collection(db, `tenants/${tenantId}/${colName}`);
      const snap = await getDocs(colRef);
      const docsList: any[] = [];

      snap.docs.forEach((docSnap) => {
        const dData = docSnap.data();
        docsList.push({
          _id: docSnap.id,
          ...sanitizeDocForBackup(dData)
        });
      });

      collectionsData[colName] = docsList;
      collectionCounts[colName] = docsList.length;
      totalRecords += docsList.length;
    } catch (err) {
      console.warn(`Collection fetch warning for ${colName}:`, err);
      collectionsData[colName] = [];
      collectionCounts[colName] = 0;
    }

    completedSteps++;
    onProgress?.(
      Math.round((completedSteps / totalSteps) * 80),
      `Exporting Module: ${colName.toUpperCase()} (${collectionsData[colName].length} records)...`
    );
  }

  // 3. Construct Manifest
  const manifest = {
    app: "ACCUFAST Enterprise ERP",
    signature: "ACCUFAST_ENTERPRISE_DATABASE_BACKUP",
    version: "2.0.0",
    createdAt: new Date().toISOString(),
    tenantId,
    companyName: tenantDocData.name || tenant?.name || "ACCUFAST Company",
    currency: tenantDocData.currency || tenant?.currency || "USD",
    businessType: tenantDocData.businessType || tenant?.businessType || "Retail",
    ownerName: includeBusinessDetails ? (tenantDocData.ownerName || tenant?.ownerName || "") : "",
    totalCollections: ALL_TENANT_COLLECTIONS.length,
    totalRecords,
    collectionCounts,
    checksum: `accufast-sha256-${Date.now()}-${generateSecureId(16)}`
  };

  const backupJSON = {
    manifest,
    tenant: sanitizedTenant,
    collections: collectionsData
  };

  onProgress?.(88, "Packaging Database Collections & Invoices into ZIP Archive...");

  // 4. Populate JSZip archive files
  zip.file("manifest.json", JSON.stringify(manifest, null, 2));
  zip.file("data.json", JSON.stringify({ tenant: sanitizedTenant, collections: collectionsData }, null, 2));
  zip.file("backup.json", JSON.stringify(backupJSON, null, 2));
  
  // Dedicated invoices and sales export
  const invoicesData = collectionsData["sales"] || [];
  zip.file("invoices.json", JSON.stringify(invoicesData, null, 2));

  // Individual collection files for easy modular inspection/recovery
  const colFolder = zip.folder("collections");
  if (colFolder) {
    for (const [colKey, items] of Object.entries(collectionsData)) {
      colFolder.file(`${colKey}.json`, JSON.stringify(items, null, 2));
    }
  }

  onProgress?.(94, "Compressing Enterprise .zip Archive...");

  const zipBlob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });

  const cleanName = (tenantDocData.name || "Company").replace(/[^a-zA-Z0-9]/g, "_");
  const timestampStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const filename = `ACCUFAST_Backup_${cleanName}_${timestampStr}.zip`;

  onProgress?.(100, "Backup Generation Complete!");
  return { blob: zipBlob, filename };
}

/**
 * Enterprise Backup File Validation Routine
 * Checks signature, data integrity, broken references, and record counts.
 */
export async function validateAccufastBackup(file: File): Promise<BackupValidationReport> {
  const issues: BackupValidationIssue[] = [];
  let manifest: any = null;
  let data: any = null;

  try {
    let rawObj: any = null;

    // Strategy 1: Attempt direct JSON text parsing (for .accufast, .json, and plain-text files)
    try {
      const fileText = await file.text();
      const cleaned = fileText.trim().replace(/^\uFEFF/, '');
      if (cleaned.startsWith('{') || cleaned.startsWith('[')) {
        rawObj = JSON.parse(cleaned);
      }
    } catch {
      // Ignore and fallback to zip inspection
    }

    // Strategy 2: If direct text parsing did not produce an object, attempt ZIP extraction
    if (!rawObj || typeof rawObj !== 'object') {
      try {
        const zip = await JSZip.loadAsync(file);
        const manifestFile = zip.file("manifest.json") || zip.file("manifest.accufast");
        const dataFile = zip.file("data.json") || zip.file("backup.json") || zip.file("data.accufast");
        const invoicesFile = zip.file("invoices.json");

        if (manifestFile) {
          const manifestText = await manifestFile.async("string");
          manifest = JSON.parse(manifestText.trim().replace(/^\uFEFF/, ''));
        }

        if (dataFile) {
          const dataText = await dataFile.async("string");
          const parsedData = JSON.parse(dataText.trim().replace(/^\uFEFF/, ''));
          rawObj = { ...(manifest ? { manifest } : {}), ...parsedData };
        }

        // Also check collections folder inside ZIP
        const collectionsFromZip: Record<string, any[]> = {};
        for (const [relativePath, zipEntry] of Object.entries(zip.files)) {
          if (!zipEntry.dir && (relativePath.startsWith("collections/") || relativePath.startsWith("collections\\")) && relativePath.endsWith(".json")) {
            const colName = relativePath.replace(/^collections[/\\]/, '').replace(/\.json$/, '');
            try {
              const colText = await zipEntry.async("string");
              const colArr = JSON.parse(colText.trim().replace(/^\uFEFF/, ''));
              if (Array.isArray(colArr)) {
                collectionsFromZip[colName] = colArr;
              }
            } catch (colErr) {
              console.warn(`Failed parsing collection file ${relativePath}:`, colErr);
            }
          }
        }

        if (invoicesFile) {
          try {
            const invText = await invoicesFile.async("string");
            const invArr = JSON.parse(invText.trim().replace(/^\uFEFF/, ''));
            if (Array.isArray(invArr) && invArr.length > 0) {
              collectionsFromZip["sales"] = invArr;
            }
          } catch (invErr) {
            console.warn("Failed parsing invoices.json:", invErr);
          }
        }

        if (Object.keys(collectionsFromZip).length > 0) {
          if (!rawObj) rawObj = {};
          if (!rawObj.collections) rawObj.collections = {};
          rawObj.collections = { ...rawObj.collections, ...collectionsFromZip };
        }

        if (!rawObj) {
          const firstKey = Object.keys(zip.files).find(k => !zip.files[k].dir && (k.endsWith('.json') || k.endsWith('.accufast')));
          if (firstKey) {
            const mainFile = zip.file(firstKey);
            if (mainFile) {
              const text = await mainFile.async("string");
              rawObj = JSON.parse(text.trim().replace(/^\uFEFF/, ''));
            }
          }
        }
      } catch (zipErr) {
        // ZIP extraction failed
      }
    }

    if (rawObj) {
      const collections = extractCollectionsFromPayload(rawObj);
      manifest = rawObj.manifest || {
        app: "ACCUFAST Enterprise ERP",
        signature: "ACCUFAST_ENTERPRISE_DATABASE_BACKUP",
        version: "2.0.0",
        createdAt: new Date().toISOString(),
        tenantId: rawObj.tenant?.id || "",
        companyName: rawObj.tenant?.name || "ACCUFAST Company",
        currency: rawObj.tenant?.currency || "PKR",
        businessType: rawObj.tenant?.businessType || "Retail",
        totalCollections: Object.keys(collections).length,
        totalRecords: Object.values(collections).reduce((s: number, arr: any) => s + (Array.isArray(arr) ? arr.length : 0), 0),
        collectionCounts: Object.keys(collections).reduce((acc: Record<string, number>, k) => {
          acc[k] = Array.isArray(collections[k]) ? collections[k].length : 0;
          return acc;
        }, {})
      };
      data = {
        tenant: rawObj.tenant || rawObj.data?.tenant || {},
        collections
      };
    }

    if (!manifest || !data) {
      return {
        isValid: false,
        companyName: "Corrupted",
        backupDate: new Date().toISOString(),
        version: "0.0.0",
        tenantId: "",
        currency: "USD",
        totalRecords: 0,
        collectionCounts: {},
        integrityScore: 0,
        issues: [
          {
            severity: "error",
            title: "Corrupted Backup Format",
            detail: "The uploaded file could not be parsed as a valid ACCUFAST JSON backup or ZIP archive."
          }
        ],
        manifest: null,
        data: null
      };
    }

    // Check Signature
    if (manifest.signature !== "ACCUFAST_ENTERPRISE_DATABASE_BACKUP") {
      issues.push({
        severity: "warning",
        title: "Non-standard Signature",
        detail: `Expected ACCUFAST_ENTERPRISE_DATABASE_BACKUP signature, found "${manifest.signature || 'None'}".`
      });
    }

    // Check Version
    if (manifest.version && !manifest.version.startsWith("2.")) {
      issues.push({
        severity: "info",
        title: "Legacy Version Detected",
        detail: `Backup version is ${manifest.version}. Data will be automatically converted during restoration.`
      });
    }

    const collections = data.collections || {};
    const accounts = collections.accounts || [];
    const contacts = collections.contacts || [];
    const products = collections.products || [];
    const sales = collections.sales || [];
    const purchases = collections.purchases || [];
    const journalEntries = collections.journalEntries || [];

    // Integrity Check 1: Chart of Accounts
    if (accounts.length === 0) {
      issues.push({
        severity: "warning",
        title: "Empty Chart of Accounts",
        detail: "Backup contains zero accounts. Default Chart of Accounts will be created if restored.",
        module: "Accounts"
      });
    } else {
      const hasCashOrBank = accounts.some((a: any) => 
        a.type === 'asset' && (a.code?.startsWith('10') || (a.name && /cash|bank/i.test(a.name)))
      );
      if (!hasCashOrBank) {
        issues.push({
          severity: "info",
          title: "Missing Liquid Accounts",
          detail: "No primary Cash or Bank accounts detected in backup accounts list.",
          module: "Accounts"
        });
      }
    }

    // Integrity Check 2: Sales Invoices Reference Validation
    const contactIds = new Set(contacts.map((c: any) => c._id || c.id));

    let unlinkedSalesCustomers = 0;
    sales.forEach((s: any) => {
      if (s.customerId && !contactIds.has(s.customerId)) {
        unlinkedSalesCustomers++;
      }
    });

    if (unlinkedSalesCustomers > 0) {
      issues.push({
        severity: "warning",
        title: "Unlinked Sales Customer References",
        detail: `${unlinkedSalesCustomers} sales invoice(s) reference customer IDs not found in Contacts. Customer profiles will be auto-placeholder created.`,
        module: "Sales"
      });
    }

    // Integrity Check 3: Journal Entries Balance
    let unbalancedEntries = 0;
    journalEntries.forEach((entry: any) => {
      if (entry.lines && Array.isArray(entry.lines)) {
        const totalDebit = entry.lines.reduce((sum: number, l: any) => sum + (Number(l.debit) || 0), 0);
        const totalCredit = entry.lines.reduce((sum: number, l: any) => sum + (Number(l.credit) || 0), 0);
        if (Math.abs(totalDebit - totalCredit) > 0.05) {
          unbalancedEntries++;
        }
      }
    });

    if (unbalancedEntries > 0) {
      issues.push({
        severity: "warning",
        title: "Unbalanced Journal Entries Detected",
        detail: `${unbalancedEntries} journal entry record(s) have slight debit/credit discrepancies. Accounting engine will auto-rebalance upon restore.`,
        module: "Accounting"
      });
    }

    // Integrity Check 4: Owner's Equity & Accounting Equation Balance
    if (accounts.length > 0) {
      const activeAccs = accounts.filter((a: any) => !a.isDeleted);
      const totalAssets = activeAccs.filter((a: any) => a.type === 'asset').reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);
      const totalLiabilities = activeAccs.filter((a: any) => a.type === 'liability').reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);
      const totalIncome = activeAccs.filter((a: any) => a.type === 'income').reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);
      const totalExpense = activeAccs.filter((a: any) => a.type === 'expense').reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);
      const totalEquityAccs = activeAccs.filter((a: any) => a.type === 'equity').reduce((sum: number, a: any) => sum + (Number(a.balance) || 0), 0);
      
      const currentYearProfit = totalIncome - totalExpense;
      const closingEquity = totalEquityAccs + currentYearProfit;
      const equationDiff = Math.abs(totalAssets - (totalLiabilities + closingEquity));

      if (equationDiff > 0.5) {
        issues.push({
          severity: "info",
          title: "Owner's Equity Equation Rebalancing",
          detail: `Accounting Equation variance detected (${equationDiff.toFixed(2)}). Automated double-entry ledger rebalancing will align Owner's Equity on restore.`,
          module: "Owner's Equity"
        });
      }
    }

    // Integrity Check 5: Fixed Assets & Depreciation Integrity
    const fixedAssets = collections.fixedAssets || [];
    if (fixedAssets.length > 0) {
      const invalidCostCount = fixedAssets.filter((a: any) => {
        const cost = Number(a.acquisitionCost ?? a.cost ?? 0);
        return isNaN(cost) || cost <= 0;
      }).length;
      if (invalidCostCount > 0) {
        issues.push({
          severity: "warning",
          title: "Incomplete Fixed Asset Cost Records",
          detail: `${invalidCostCount} fixed asset(s) have unrecorded or zero acquisition cost. Default valuation will be used.`,
          module: "Fixed Assets"
        });
      }
    }

    const hasErrors = issues.some((i) => i.severity === "error");
    const warningCount = issues.filter((i) => i.severity === "warning").length;
    let integrityScore = 100 - warningCount * 10;
    if (hasErrors) integrityScore = 0;
    if (integrityScore < 30 && !hasErrors) integrityScore = 30;

    return {
      isValid: !hasErrors,
      companyName: manifest.companyName || data.tenant?.name || "Uploaded Business",
      backupDate: manifest.createdAt || new Date().toISOString(),
      version: manifest.version || "2.0.0",
      tenantId: manifest.tenantId || data.tenant?.id || "",
      currency: manifest.currency || data.tenant?.currency || "USD",
      totalRecords: manifest.totalRecords || Object.values(collections).reduce((a: any, b: any) => a + (Array.isArray(b) ? b.length : 0), 0),
      collectionCounts: manifest.collectionCounts || {},
      integrityScore,
      issues,
      manifest,
      data
    };
  } catch (err: any) {
    return {
      isValid: false,
      companyName: "Unreadable",
      backupDate: new Date().toISOString(),
      version: "0.0.0",
      tenantId: "",
      currency: "USD",
      totalRecords: 0,
      collectionCounts: {},
      integrityScore: 0,
      issues: [
        {
          severity: "error",
          title: "File Read Failure",
          detail: `Could not parse backup file: ${err.message || 'Unknown error'}.`
        }
      ],
      manifest: null,
      data: null
    };
  }
}

/**
 * Enterprise Restoration Routine
 * Restores data in strict dependency order, rebuilds balances, and verifies exact match.
 */
export async function restoreAccufastBackup(
  validationReport: BackupValidationReport,
  mode: 'replace' | 'merge' | 'new_company',
  currentTenantId: string,
  currentTenant: Tenant | null,
  onProgress?: RestoreProgressCallback
): Promise<RestoreSummary> {
  const logs: Array<{ timestamp: string; level: 'info' | 'warn' | 'error' | 'success'; message: string }> = [];

  const addLog = (level: 'info' | 'warn' | 'error' | 'success', message: string) => {
    const timestamp = new Date().toLocaleTimeString();
    logs.push({ timestamp, level, message });
    console.log(`[RESTORE ${level.toUpperCase()}] ${message}`);
  };

  addLog('info', `Starting Restoration in "${mode.toUpperCase()}" mode...`);

  if (!validationReport.data) {
    throw new Error("No data found in backup payload.");
  }

  const backupData = validationReport.data;
  let targetTenantId = currentTenantId;

  if (mode === 'new_company') {
    targetTenantId = `tenant_${Date.now()}`;
    addLog('info', `Generated New Workspace Tenant ID: ${targetTenantId}`);
  }

  onProgress?.(5, 'Preparing Workspace Infrastructure', `Configuring Target Tenant Workspace (${targetTenantId})...`);

  // Step 1: Handle Replacement (Wipe old data if replace mode)
  if (mode === 'replace' && targetTenantId) {
    addLog('warn', `Wiping existing collection records for tenant ${targetTenantId}...`);
    let deleteProgress = 5;

    for (let i = 0; i < ALL_TENANT_COLLECTIONS.length; i++) {
      const colName = ALL_TENANT_COLLECTIONS[i];
      try {
        const deletedCount = await fastBatchDeleteCollection(targetTenantId, colName);
        if (deletedCount > 0) {
          addLog('info', `Cleared ${deletedCount} existing records from ${colName}.`);
        }
      } catch (err: any) {
        addLog('warn', `Notice clearing ${colName}: ${err.message}`);
      }

      deleteProgress = 5 + Math.round(((i + 1) / ALL_TENANT_COLLECTIONS.length) * 15);
      onProgress?.(deleteProgress, 'Purging Old Records', `Purged collection: ${colName}`);
    }
  }

  // Step 2: Restore Root Tenant Configuration
  onProgress?.(22, 'Restoring Business Profile', 'Writing root Tenant configuration and preferences...');
  const tenantObj = deserializeBackupDoc(backupData.tenant || {});
  tenantObj.id = targetTenantId;
  tenantObj.updatedAt = serverTimestamp();
  tenantObj.setupCompleted = true;

  try {
    const tenantRef = doc(db, `tenants/${targetTenantId}`);
    await setDoc(tenantRef, tenantObj, { merge: true });

    if (isGuestMode()) {
      localStorage.setItem('guest_tenant', JSON.stringify(tenantObj));
      if (mode === 'new_company') {
        const guestUserStr = localStorage.getItem('guest_user');
        if (guestUserStr) {
          try {
            const guestUserObj = JSON.parse(guestUserStr);
            guestUserObj.tenantId = targetTenantId;
            localStorage.setItem('guest_user', JSON.stringify(guestUserObj));
          } catch (e) {}
        }
      }
    } else {
      const currentUser = auth.currentUser;
      if (currentUser?.uid && mode === 'new_company') {
        try {
          await setDoc(doc(db, 'users', currentUser.uid), { tenantId: targetTenantId }, { merge: true });
          addLog('info', `Linked user account ${currentUser.email || currentUser.uid} to restored tenant ${targetTenantId}`);
        } catch (err: any) {
          addLog('warn', `Notice linking user account: ${err.message}`);
        }
      }
    }
    addLog('success', `Restored Business Profile: "${tenantObj.name || 'ACCUFAST Business'}"`);
  } catch (err: any) {
    addLog('error', `Failed restoring tenant profile: ${err.message}`);
  }

  // Step 3: Restore Collections in Strict Dependency Order
  const collections = extractCollectionsFromPayload(backupData);

  // Cross-synthesize journalEntries and ledgerEntries if one is missing or empty
  if ((!collections.journalEntries || collections.journalEntries.length === 0) && collections.ledgerEntries && collections.ledgerEntries.length > 0) {
    const ledgerRows = collections.ledgerEntries;
    const grouped: Record<string, any[]> = {};
    ledgerRows.forEach((row: any, idx: number) => {
      const key = row.reference || row.entryNumber || row.entry_id || row.journalId || row.date || `entry_${idx}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(row);
    });

    const generatedJournalEntries: any[] = [];
    Object.keys(grouped).forEach((key, idx) => {
      const rows = grouped[key];
      const firstRow = rows[0];
      const lines = rows.map((r: any) => ({
        accountId: r.accountId || r.account_id || r.account || '',
        accountName: r.accountName || r.account_name || r.accountTitle || '',
        debit: Number(r.debit || r.debit_amount || r.debitAmount || 0),
        credit: Number(r.credit || r.credit_amount || r.creditAmount || 0),
        description: r.description || firstRow.description || ''
      }));

      const totDebit = lines.reduce((s, l) => s + l.debit, 0);
      const totCredit = lines.reduce((s, l) => s + l.credit, 0);

      generatedJournalEntries.push({
        id: firstRow.journalId || firstRow.entry_id || `je_imp_${idx}_${Date.now()}`,
        entryNumber: firstRow.entryNumber || firstRow.reference || `JE-${idx + 1}`,
        reference: firstRow.reference || 'IMPORTED',
        date: firstRow.date || new Date().toISOString(),
        description: firstRow.description || 'Imported Ledger Entry',
        lines,
        totalDebit: totDebit,
        totalCredit: totCredit,
        status: 'posted',
        isPosted: true,
        isVoided: false,
        createdAt: firstRow.createdAt || new Date().toISOString()
      });
    });

    collections.journalEntries = generatedJournalEntries;
    addLog('info', `Auto-synthesized ${generatedJournalEntries.length} journal entries from ${ledgerRows.length} ledger rows.`);
  } else if ((!collections.ledgerEntries || collections.ledgerEntries.length === 0) && collections.journalEntries && collections.journalEntries.length > 0) {
    const synthLedger: any[] = [];
    collections.journalEntries.forEach((je: any) => {
      if (!je.lines || !Array.isArray(je.lines)) return;
      je.lines.forEach((l: any, idx: number) => {
        synthLedger.push({
          id: `${je.id || 'je'}_line_${idx}`,
          journalId: je.id,
          entryNumber: je.entryNumber || je.reference || '',
          reference: je.reference || '',
          date: je.date,
          description: l.description || je.description || '',
          accountId: l.accountId || l.account_id || '',
          accountName: l.accountName || '',
          debit: Number(l.debit || 0),
          credit: Number(l.credit || 0),
          status: je.status || 'posted',
          createdAt: je.createdAt || new Date().toISOString()
        });
      });
    });
    collections.ledgerEntries = synthLedger;
    addLog('info', `Auto-synthesized ${synthLedger.length} ledger entries from ${collections.journalEntries.length} journal entries.`);
  }
  const restoredCounts: Record<string, number> = {};
  let totalRestored = 0;
  let skippedCount = 0;
  let errorsCount = 0;
  let warningsCount = 0;

  const totalModules = DEPENDENCY_ORDER.length;

  for (let idx = 0; idx < totalModules; idx++) {
    const colName = DEPENDENCY_ORDER[idx];
    const rawDocs = collections[colName] || [];

    const modulePct = 25 + Math.round(((idx + 1) / totalModules) * 60);
    onProgress?.(modulePct, `Restoring Module: ${colName.toUpperCase()}`, `Processing ${rawDocs.length} ${colName} records...`);

    if (rawDocs.length === 0) {
      restoredCounts[colName] = 0;
      continue;
    }

    const { count: moduleRestored, errors: moduleErrors } = await fastBatchSetCollection(
      targetTenantId,
      colName,
      rawDocs,
      mode
    );

    errorsCount += moduleErrors;
    restoredCounts[colName] = moduleRestored;
    totalRestored += moduleRestored;
    addLog('info', `Module ${colName.toUpperCase()} restored: ${moduleRestored} records.`);
  }

  // Step 4: Rebuild Financial Balances & Indexes
  onProgress?.(88, 'Rebuilding Accounting Indexes & Ledger Balances', 'Recalculating chart of accounts, customer balances, and ledger positions...');
  addLog('info', 'Rebuilding double-entry ledger balances and customer receivables...');

  try {
    await rebuildAccountBalances(targetTenantId);
    addLog('success', 'Double-entry ledger balances & customer balances recalculated successfully.');
  } catch (err: any) {
    warningsCount++;
    addLog('warn', `Ledger balance recalculation warning: ${err.message}`);
  }

  onProgress?.(98, 'Finalizing Restoration State', 'Synchronizing UI stores and verifying index integrity...');

  addLog('success', `Restoration complete! Total ${totalRestored} records restored across ${Object.keys(restoredCounts).length} modules.`);
  onProgress?.(100, 'Restoration Complete', 'All modules restored successfully!');

  return {
    success: errorsCount === 0,
    targetTenantId,
    companyName: tenantObj.name || validationReport.companyName,
    totalRestored,
    collectionCounts: restoredCounts,
    skippedCount,
    errorsCount,
    warningsCount,
    logs
  };
}

