/**
 * Registry of every collection under tenants/{tenantId}/… that the AI can read.
 * Built from the app's own lists (tenant-management.ts, backup-engine.ts) plus every collection used in code.
 * Read-only. Collections that hold secrets, private messages or health records are excluded on purpose (see EXCLUDED).
 */
export type CollectionGroup = 'Accounting' | 'Sales' | 'Purchases' | 'Inventory' | 'People & payroll' | 'Assets & budgets' | 'Operations' | 'Industry modules' | 'Audit';

export interface CollectionInfo {
  name: string;
  title: string;
  group: CollectionGroup;
  aliases: string[];
  /** page id understood by hasPagePermission */
  perm: string;
  /** legacy / alternative collection names that hold the same kind of records */
  alsoRead?: string[];
}

const c = (name: string, title: string, group: CollectionGroup, perm: string, aliases: string[], alsoRead?: string[]): CollectionInfo => ({ name, title, group, perm, aliases, alsoRead });

export const COLLECTIONS: CollectionInfo[] = [
  // Accounting
  c('accounts', 'Chart of accounts', 'Accounting', 'accounts', ['accounts', 'account', 'chart of accounts', 'coa']),
  c('journalEntries', 'Journal entries', 'Accounting', 'journal', ['journal', 'journals', 'journal entries', 'vouchers', 'voucher']),
  c('ledgerEntries', 'Ledger entries', 'Accounting', 'ledger', ['ledger entries']),
  c('payments', 'Payments & receipts', 'Accounting', 'payments', ['payments', 'payment', 'receipts', 'receipt']),
  c('receipts', 'Receipts (legacy)', 'Accounting', 'receipts', ['receipts collection']),
  c('transfers', 'Transfers', 'Accounting', 'transfers', ['transfers', 'transfer']),
  c('incomes', 'Other incomes', 'Accounting', 'ledger', ['incomes', 'income records', 'other income']),
  c('expenses', 'Expenses', 'Accounting', 'expenses', ['expenses', 'expense']),
  c('cashTransactions', 'Cash transactions', 'Accounting', 'cash-book', ['cash transactions', 'cash book entries']),
  c('bankAccounts', 'Bank accounts', 'Accounting', 'bank-book', ['bank accounts', 'bank account']),
  // Sales
  c('sales', 'Sales invoices', 'Sales', 'invoices', ['sales', 'sale', 'sales invoices', 'sales invoice', 'invoices', 'invoice']),
  c('invoices', 'Invoices (legacy collection)', 'Sales', 'invoices', ['legacy invoices']),
  c('recurringInvoices', 'Recurring invoices', 'Sales', 'invoices', ['recurring', 'recurring invoices', 'subscriptions']),
  c('estimates', 'Estimates / quotes', 'Sales', 'invoices', ['estimates', 'estimate', 'quotes', 'quote', 'quotations']),
  c('salesReturns', 'Sales returns', 'Sales', 'invoices', ['sales returns', 'sale returns', 'credit notes']),
  c('customer_groups', 'Customer groups', 'Sales', 'contacts', ['customer groups', 'customer group']),
  c('crm_activities', 'CRM activities', 'Sales', 'contacts', ['crm', 'crm activities', 'follow ups'], ['crmActivities']),
  c('sales_reps', 'Sales reps', 'Sales', 'contacts', ['sales reps', 'sales rep', 'salespeople']),
  c('loyalty_members', 'Loyalty members', 'Sales', 'contacts', ['loyalty', 'loyalty members']),
  c('cashier_shifts', 'Cashier shifts', 'Sales', 'pos', ['shifts', 'cashier shifts', 'cashier shift']),
  c('contacts', 'Customers & suppliers', 'Sales', 'contacts', ['contacts', 'contact', 'customers', 'customer', 'suppliers', 'supplier', 'vendors', 'vendor', 'clients']),
  // Purchases
  c('purchases', 'Purchase bills', 'Purchases', 'bills', ['purchases', 'purchase', 'purchase bills', 'bills', 'bill']),
  c('bills', 'Bills (legacy collection)', 'Purchases', 'bills', ['legacy bills']),
  c('purchaseOrders', 'Purchase orders', 'Purchases', 'orders', ['purchase orders', 'purchase order', 'orders']),
  c('purchaseReturns', 'Purchase returns', 'Purchases', 'bills', ['purchase returns', 'purchase return', 'debit notes']),
  c('goods_received_notes', 'Goods received notes', 'Purchases', 'bills', ['goods received', 'grn', 'goods received notes']),
  // Inventory
  c('products', 'Products', 'Inventory', 'inventory', ['products', 'product', 'items', 'item', 'skus', 'sku']),
  c('product_variants', 'Product variants', 'Inventory', 'inventory', ['variants', 'product variants']),
  c('inventory', 'Inventory records', 'Inventory', 'inventory', ['inventory records']),
  c('stockMovements', 'Stock movements', 'Inventory', 'inventory', ['stock movements', 'stock movement', 'movements', 'movement']),
  c('stock_adjustments', 'Stock adjustments', 'Inventory', 'inventory', ['stock adjustments', 'adjustments', 'adjustment'], ['stockAdjustments']),
  c('warehouses', 'Warehouses', 'Inventory', 'inventory', ['warehouses', 'warehouse']),
  c('warehouse_transfers', 'Warehouse transfers', 'Inventory', 'inventory', ['warehouse transfers', 'stock transfers']),
  c('serial_numbers', 'Serial numbers', 'Inventory', 'inventory', ['serial numbers', 'serials']),
  c('batch_records', 'Batch records', 'Inventory', 'inventory', ['batches', 'batch records', 'lots']),
  c('categories', 'Categories', 'Inventory', 'inventory', ['categories', 'category']),
  c('units', 'Units of measure', 'Inventory', 'inventory', ['units', 'unit of measure']),
  // People & payroll
  c('employees', 'Employees', 'People & payroll', 'payroll', ['employees', 'employee', 'staff']),
  c('attendance', 'Attendance', 'People & payroll', 'payroll', ['attendance']),
  c('payroll_runs', 'Payroll runs', 'People & payroll', 'payroll', ['payroll', 'payroll runs', 'salary runs'], ['payrollRuns', 'payroll']),
  c('timesheets', 'Timesheets', 'People & payroll', 'payroll', ['timesheets', 'timesheet']),
  c('departments', 'Departments', 'People & payroll', 'payroll', ['departments', 'department']),
  c('branches', 'Branches', 'Operations', 'settings', ['branches', 'branch']),
  // Assets & budgets
  c('fixedAssets', 'Fixed assets', 'Assets & budgets', 'assets', ['assets', 'asset', 'fixed assets', 'fixed asset'], ['assets']),
  c('budgets', 'Budgets', 'Assets & budgets', 'budgets', ['budgets', 'budget']),
  // Operations / industry
  c('documents', 'Documents', 'Operations', 'settings', ['documents', 'document', 'files']),
  c('approvals', 'Approvals', 'Operations', 'approvals', ['approvals', 'approval']),
  c('dispatch_orders', 'Dispatch orders', 'Operations', 'orders', ['dispatch', 'dispatch orders']),
  c('projects', 'Projects', 'Industry modules', 'crm', ['projects', 'project']),
  c('contractors', 'Contractors', 'Industry modules', 'crm', ['contractors', 'contractor']),
  c('members', 'Members', 'Industry modules', 'crm', ['members', 'member']),
  c('boms', 'Bills of materials', 'Industry modules', 'inventory', ['bom', 'boms', 'bills of materials']),
  c('production_orders', 'Production orders', 'Industry modules', 'inventory', ['production orders', 'production']),
  c('restaurant_tables', 'Restaurant tables', 'Industry modules', 'pos', ['restaurant tables', 'tables']),
  c('restaurant_orders', 'Restaurant orders', 'Industry modules', 'pos', ['restaurant orders']),
  c('realestate_units', 'Real-estate units', 'Industry modules', 'crm', ['real estate units', 'realestate units', 'units for rent']),
  c('gift_cards', 'Gift cards', 'Industry modules', 'pos', ['gift cards', 'gift card', 'gift vouchers']),
  c('controlled_medicine_register', 'Controlled medicine register', 'Industry modules', 'inventory', ['controlled medicine', 'controlled medicines', 'controlled drugs register']),
  c('medicine_substitutes', 'Medicine substitutes', 'Industry modules', 'inventory', ['medicine substitutes', 'substitutes', 'generic names']),
  c('restaurant_riders', 'Delivery riders', 'Industry modules', 'pos', ['riders', 'delivery riders']),
  c('restaurant_delivery_areas', 'Delivery areas', 'Industry modules', 'pos', ['delivery areas', 'delivery charges']),
  c('exercise_library', 'Exercise library', 'Industry modules', 'crm', ['exercise library', 'exercises']),
  c('workout_plans', 'Workout plans', 'Industry modules', 'crm', ['workout plans', 'workouts']),
  c('service_packages', 'Service packages', 'Industry modules', 'crm', ['service packages', 'packages']),
  c('package_balances', 'Package balances', 'Industry modules', 'crm', ['package balances', 'package sessions']),
  c('work_centers', 'Work centers', 'Industry modules', 'inventory', ['work centers', 'work centres', 'machines']),
  c('routings', 'Routings', 'Industry modules', 'inventory', ['routings', 'routing']),
  c('boqs', 'Bills of quantities', 'Industry modules', 'expenses', ['boq', 'boqs', 'bill of quantities']),
  c('site_reports', 'Daily site reports', 'Industry modules', 'expenses', ['site reports', 'daily site reports']),
  c('ipc_certificates', 'Payment certificates (IPC)', 'Industry modules', 'expenses', ['ipc', 'payment certificates']),
  c('variation_orders', 'Variation orders', 'Industry modules', 'expenses', ['variation orders', 'variations']),
  // Audit
  c('auditLogs', 'Audit logs', 'Audit', 'settings', ['audit', 'audit logs', 'audit log', 'logs']),
  c('activityLogs', 'Activity logs', 'Audit', 'settings', ['activity logs', 'activity log']),
];

/** Deliberately NOT readable by the AI, with the reason shown to the user. */
export const EXCLUDED: Record<string, string> = {
  api_keys: 'secret keys', webhooks: 'secret endpoints/keys', users: 'credentials and roles (root collection)', inviteCodes: 'invite secrets',
  chatChannels: 'private messages', chatMessages: 'private messages', presence: 'ephemeral online status', notifications: 'ephemeral notifications',
  patients: 'personal health records', doctors: 'personal health records', prescriptions: 'personal health records', appointments: 'personal health records',
  uniqueness: 'system bookkeeping', counters: 'system bookkeeping', system_logs: 'system bookkeeping', settings: 'configuration, not accounting data',
  numberSequences: 'configuration', posSettings: 'configuration', invoiceTemplates: 'configuration', dashboardSettings: 'configuration', customFields: 'configuration',
  reports: 'generated report cache', reportsCache: 'generated report cache',
};

/** old collection names that exist only in the cleanup lists; unreadable ones are reported as "not in use", not "blocked" */
export const LEGACY = new Set(['invoices', 'bills', 'cashTransactions', 'activityLogs', 'ledgerEntries', 'inventory', 'receipts']);

export const COLLECTION_MAP = new Map(COLLECTIONS.map(x => [x.name, x]));
export const ALL_COLLECTION_NAMES = COLLECTIONS.map(x => x.name);
/** the collections most tools need; everything else is loaded on demand */
export const STANDARD_COLLECTIONS = ['accounts', 'journalEntries', 'sales', 'purchases', 'expenses', 'contacts', 'products', 'payments', 'budgets', 'employees', 'payroll_runs', 'fixedAssets', 'salesReturns', 'purchaseReturns'];

/** Longest alias wins, so "purchase returns" beats "purchase". */
export function resolveCollection(text: string): CollectionInfo | null {
  const t = ' ' + text.toLowerCase().replace(/[^a-z0-9_\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  let best: CollectionInfo | null = null, len = 0;
  for (const col of COLLECTIONS) for (const a of [...col.aliases, col.name.toLowerCase(), col.title.toLowerCase()]) {
    if (t.includes(' ' + a + ' ') && a.length > len) { best = col; len = a.length; }
  }
  return best;
}

export function excludedMention(text: string): { name: string; reason: string } | null {
  const t = text.toLowerCase();
  for (const [name, reason] of Object.entries(EXCLUDED)) if (new RegExp(`\\b${name.toLowerCase().replace(/_/g, '[ _]?')}\\b`).test(t)) return { name, reason };
  return null;
}

/** Field names that must never be shown, whatever the collection. */
export const SENSITIVE_KEY = /pass(word)?|secret|token|api[_-]?key|private[_-]?key|hash|salt|otp|pin$|cvv|card[_-]?number|iban$/i;
