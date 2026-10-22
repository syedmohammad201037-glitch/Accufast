// Runtime-safe account type constants.
// Kept as an object + type alias so Vite always exposes AccountType at runtime.
export const AccountType = {
  ASSET: 'asset',
  LIABILITY: 'liability',
  EQUITY: 'equity',
  INCOME: 'income',
  EXPENSE: 'expense',
} as const;

export type AccountType = typeof AccountType[keyof typeof AccountType];

export interface Account {
  id: string;
  name: string;
  code: string;
  type: AccountType;
  parentId?: string;
  balance: number;
  isSystem?: boolean;
  isDeleted?: boolean;
  assetClass?: 'current' | 'other';
  openingBalance?: number;
}

export interface JournalLine {
  accountId: string;
  debit: number;
  credit: number;
  description?: string;
  accountName?: string;
  accountCode?: string;
  memo?: string;
}

export interface JournalEntry {
  id: string;
  entryNumber?: string;
  date: any; // Firestore Timestamp
  description: string;
  reference?: string;
  branchId?: string;
  lines: JournalLine[];
  status: 'draft' | 'posted' | 'voided';
  approvalStatus?: 'pending' | 'approved' | 'rejected';
  approverId?: string;
  isVoided?: boolean;
  isDeleted?: boolean;
  createdAt: any;
  updatedAt?: any;
  reconciledLines?: Record<string, boolean>; // key is accountId, value is true if reconciled
}

export interface CostLayer {
  purchaseId: string;
  quantity: number;
  remainingQuantity: number;
  unitCost: number;
  date: any;
}

export interface Product {
  id: string;
  name: string;
  sku: string;
  barcode?: string;
  category: string;
  price: number;
  cost: number; // Current valuation (WAC or Last Purchase)
  stockLevel: number;
  openingQty?: number;
  minStock?: number;
  minStockLevel?: number; // Aliased for easier access in some modules
  taxRate: number; // Percentage, e.g. 15 for 15%
  valuationMethod: 'WAC' | 'FIFO';
  brand?: string;
  costLayers?: CostLayer[];
  isDeleted?: boolean;

  // Measurement & Multi-Unit Packaging (e.g. kg/ltr/g/ml, or tablet/strip/box)
  unit?: string; // Base unit e.g. 'kg', 'g', 'ltr', 'ml', 'm', 'pc', 'tablet', 'strip', 'box', 'packet'
  allowDecimals?: boolean; // True for loose measuring items
  secondaryUnit?: string; // e.g. 'strip', 'packet', 'kg'
  secondaryConversionFactor?: number; // e.g. 1 strip = 12 tablets -> factor 12
  secondaryPrice?: number; // Price per secondary unit
  tertiaryUnit?: string; // e.g. 'box', 'carton'
  tertiaryConversionFactor?: number; // e.g. 1 box = 120 tablets -> factor 120
  tertiaryPrice?: number; // Price per tertiary unit
}

export interface StockMovement {
  id: string;
  productId: string;
  type: 'purchase' | 'sale' | 'adjustment' | 'return' | 'void' | 'initial' | 'transfer_in' | 'transfer_out' | 'production';
  quantity: number; // Positive for increase, negative for decrease (in base units)
  previousStock: number;
  newStock: number;
  unitCost: number;
  totalValue: number;
  referenceId: string; // SaleId, PurchaseId, or AdjustmentId
  journalEntryId?: string;
  date: any;
  reason?: string;
  userId: string;
  unit?: string; // Unit description
  warehouseId?: string;
}

export interface SaleItem {
  productId: string;
  name: string;
  quantity: number;
  price: number;
  subtotal: number;
  cost?: number;
  unit?: string; // e.g. 'tablet', 'strip', 'box', 'kg', 'g'
  unitMultiplier?: number; // Factor relative to base stock unit (e.g. 1, 12, 0.001)
  baseQuantity?: number; // quantity * unitMultiplier
  returnedQuantity?: number;
}

export interface Sale {
  id: string;
  date: any;
  invoiceNumber: string;
  customerId?: string;
  customerName?: string;
  branchId: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  totalPaid?: number;
  paidAmount?: number;
  amountPaid?: number;
  amountDue?: number;
  paymentMethod: string;
  paymentStatus: 'paid' | 'partial' | 'partially_paid' | 'unpaid';
  /** who made this invoice (user id, display name) */
  cashierId?: string;
  cashierName?: string;
  items: SaleItem[];
  journalEntryId?: string;
  isVoided?: boolean;
  isDeleted?: boolean;
  deleted?: boolean;
  createdAt?: any;
  dueDate?: any;
  notes?: string;
  returnReason?: string;
  cogsAmount?: number;
  excludeFromAccounting?: boolean;
  // Multi-currency details
  currency?: string;
  exchangeRate?: number;
  foreignTotalAmount?: number;
  foreignSubtotal?: number;
  foreignTax?: number;
  foreignTotalPaid?: number;
  foreignAmountDue?: number;
}

export interface Tenant {
  id: string;
  name: string;
  planId: 'small' | 'medium' | 'huge';
  currency: string;
  createdAt: any;
  inviteCode?: string;
  ownerId?: string;
  members?: string[];
  roles?: Record<string, 'owner' | 'admin' | 'accountant' | 'cashier'>;
  posCashAccountId?: string;
  posCashAccountIds?: string[];
  posBankAccountId?: string;
  posBankAccountIds?: string[];
  posSalesAccountId?: string;
  posSalesAccountIds?: string[];
  posSalesTaxAccountId?: string;
  posInventoryAccountId?: string;
  posCogsAccountId?: string;
  posExpenseAccountIds?: string[];
  lockedUntil?: any; // Timestamp
  financialYearEnd?: string; // e.g. "12-31"
  fiscalYearStartMonth?: number; // 1-12 (1 = Jan, 7 = July, etc.)
  accountingMethod?: 'accrual' | 'cash';
  fiscalYearFormat?: string; // e.g. "FY_YYYY" | "FY_YYYY_YY" | "CY_YYYY"
  taxPeriodFrequency?: 'monthly' | 'quarterly' | 'semi-annual' | 'annual';
  businessDetails?: string;
  invoiceLogoText?: string;
  invoiceLogo?: string;
  invoiceTitle?: string;
  invoiceSubtitle?: string;
  invoiceFooterText?: string;
  invoiceSigLabel?: string;
  invoiceColor?: string;
  currencySymbol?: string;
  ownerName?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  stateProvince?: string;
  country?: string;
  website?: string;
  taxRegNumber?: string;
  businessRegNumber?: string;
  decimalPlaces?: number;
  financialYearStart?: string;
  accountingStartDate?: string;
  defaultTaxPercent?: number;
  taxRates?: { id: string; name: string; rate: number; isDefault?: boolean }[];
  taxMode?: 'exclusive' | 'inclusive' | 'none';
  fiscalYearStart?: string;
  fiscalYearEnd?: string;
  migrationDate?: string;
  invoicePrefix?: string;
  invoiceStartNum?: string;
  purchasePrefix?: string;
  receiptPrefix?: string;
  creditNotePrefix?: string;
  invoiceTemplate?: string;
  showLogoOnPrint?: boolean;
  showTaxOnPrint?: boolean;
  showQrOnPrint?: boolean;
  costingMethod?: 'FIFO' | 'WAC';
  businessType?: string;
  industry?: string;
  enabledModules?: string[];
  questionnaireAnswers?: any;
  customTerminology?: Record<string, string>;
  taxId?: string;
  logoUrl?: string;
  receiptHeader?: string;
  receiptFooter?: string;
  autoPrintReceipt?: boolean;
  setupCompleted?: boolean;
  chatSettings?: ChatLimitations;
}

export interface ChatLimitations {
  allowDirectMessages?: boolean; // If false, cashiers/staff can only use store channels
  allowCrossStoreChat?: boolean; // Whether staff from branch A can DM staff from branch B
  cashierCanOnlyMessageManagers?: boolean; // Restrict cashiers to only manager/admin DMs
  announcementsReadOnlyForStaff?: boolean; // Only owners/admins can post in general announcements
  rateLimitSeconds?: number; // Cooldown between messages (e.g. 2-5 seconds)
  maxMessageLength?: number; // Max characters per message (e.g. 1000)
  enableSoundNotifications?: boolean;
}

export interface ChatMessageReference {
  type: 'sale' | 'product' | 'account' | 'contact' | 'estimate' | 'bill';
  id: string;
  title: string;
  subtitle?: string;
  amount?: number;
}

export interface ChatMessage {
  id: string;
  tenantId: string;
  conversationId: string; // channel id (e.g. 'general', 'store_wh1') or dm id (e.g. 'dm_uidA_uidB')
  senderId: string;
  senderName: string;
  senderRole: 'owner' | 'admin' | 'accountant' | 'cashier' | 'superadmin';
  senderAvatar?: string;
  branchId?: string;
  branchName?: string;
  content: string;
  type?: 'text' | 'announcement' | 'stock_alert' | 'invoice_ref' | 'product_ref' | 'system';
  referenceData?: ChatMessageReference;
  replyTo?: {
    id: string;
    senderName: string;
    content: string;
  };
  reactions?: Record<string, string[]>; // emoji -> array of user IDs
  colorTheme?: string;
  isPinned?: boolean;
  isDeleted?: boolean;
  readBy?: string[]; // user IDs who saw this message
  createdAt: any; // Firestore Timestamp
}

export interface ChatChannel {
  id: string;
  tenantId: string;
  type: 'channel' | 'direct';
  name: string;
  description?: string;
  branchId?: string; // specific store / warehouse branch
  branchName?: string;
  participantIds: string[]; // user IDs included in this chat
  participantDetails?: Record<string, {
    name: string;
    role: string;
    email?: string;
    branchId?: string;
  }>;
  isReadOnly?: boolean;
  isDefault?: boolean;
  allowedRoles?: ('owner' | 'admin' | 'accountant' | 'cashier' | 'superadmin')[];
  lastMessage?: {
    content: string;
    senderName: string;
    senderId: string;
    createdAt: any;
  };
  unreadCounts?: Record<string, number>; // key = userId, value = unread count
  createdAt: any;
  updatedAt?: any;
}

export interface AppUser {
  uid: string;
  name: string;
  email: string;
  role: 'owner' | 'admin' | 'accountant' | 'cashier' | 'superadmin';
  tenantId: string;
  branchId?: string;
  allowedPages?: string[]; // e.g. ['dashboard', 'sales', 'pos']
  approved?: boolean;
  status?: 'pending' | 'approved' | 'rejected';
  isGlobalAdmin?: boolean;
}

export interface SystemNotification {
  id: string;
  type: 'sale' | 'inventory_low' | 'ledger_update' | 'system' | 'navigation';
  title: string;
  message: string;
  timestamp: any;
  userId?: string;
  readBy?: string[];
}

export interface UserPresence {
  uid: string;
  name: string;
  lastSeen: any;
  status: 'online' | 'away' | 'offline';
  currentPath?: string;
  forcedPath?: string;
}

export interface Contact {
  id: string;
  type: 'customer' | 'supplier' | 'other';
  name: string;
  companyName?: string;
  email?: string;
  phone?: string;
  address?: string;
  balance: number;
  openingReceivable?: number;
  openingPayable?: number;
  creditLimit?: number;
  notes?: string;
  createdAt: any;
  isDeleted?: boolean;
}

export interface Purchase {
  id: string;
  date: any;
  billNumber: string;
  supplierId: string;
  supplierName?: string;
  totalAmount: number;
  totalPaid?: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  items: {
    productId: string;
    name: string;
    quantity: number;
    cost: number;
    subtotal: number;
    unit?: string;
    unitMultiplier?: number;
    baseQuantity?: number;
    returnedQuantity?: number;
  }[];
  journalEntryId?: string;
  isVoided?: boolean;
  isDeleted?: boolean;
  notes?: string;

  // Multi-currency details
  currency?: string;
  exchangeRate?: number;
  subtotal?: number;
  tax?: number;
  taxAmount?: number;
  amountPaid?: number;
  amountDue?: number;
  foreignTotalAmount?: number;
  foreignSubtotal?: number;
  foreignTax?: number;
  foreignTotalPaid?: number;
  foreignAmountDue?: number;
  paymentMethod?: string;
}

export interface Expense {
  id: string;
  date: any;
  createdAt?: any;
  description: string;
  amount: number;
  accountId: string; // The expense account
  paymentAccountId: string; // Cash or Bank
  journalEntryId?: string;
  isVoided?: boolean;
  isDeleted?: boolean;
}

export interface BankReconciliation {
  id: string;
  accountId: string;
  statementDate: any;
  statementBalance: number;
  ledgerBalance: number;
  status: 'draft' | 'completed';
  reconciledEntries: string[]; // JournalEntry IDs
  createdAt: any;
}

export interface Estimate {
  id: string;
  estimateNumber: string;
  customerId?: string;
  customerName?: string;
  date: any;
  expirationDate?: any;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  items: SaleItem[];
  status: 'draft' | 'sent' | 'accepted' | 'declined' | 'invoiced';
  notes?: string;
  isDeleted?: boolean;
  convertedInvoiceId?: string;
  createdAt: any;
}

export interface RecurringInvoice {
  id: string;
  templateName: string;
  frequency: 'weekly' | 'monthly' | 'yearly';
  lastGeneratedDate?: any;
  nextDueDate: any;
  customerId?: string;
  customerName?: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  paymentMethod: string;
  items: SaleItem[];
  notes?: string;
  isActive: boolean;
  isDeleted?: boolean;
  createdAt: any;
}

export interface Department {
  id: string;
  name: string;
  code: string;
  description?: string;
  manager?: string;
  budgetLimit?: number;
  createdAt: any;
  isDeleted?: boolean;
}

export interface Budget {
  id: string;
  accountId: string;
  accountName?: string;
  departmentId?: string;
  departmentName?: string;
  period: string; // e.g. "2026-07" or "2026"
  budgetAmount: number;
  notes?: string;
  createdAt: any;
  updatedAt?: any;
}

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  email?: string;
  phone?: string;
  designation: string;
  department: string;
  branchId?: string;
  joiningDate: any;
  basicSalary: number;
  allowances?: number;
  deductions?: number;
  bankAccountNumber?: string;
  bankName?: string;
  status: 'active' | 'on_leave' | 'terminated';
  cnicOrNationalId?: string;
  emergencyContact?: string;
  isDeleted?: boolean;
  createdAt?: any;
}

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName?: string;
  date: string; // YYYY-MM-DD
  status: 'present' | 'absent' | 'leave' | 'half_day' | 'late';
  checkIn?: string;
  checkOut?: string;
  overtimeHours?: number;
  notes?: string;
}

export interface PayrollRun {
  id: string;
  payrollNumber: string;
  month: string; // e.g. "2026-08"
  processingDate: any;
  totalGross: number;
  totalAllowances: number;
  totalDeductions: number;
  totalTaxWithheld: number;
  totalNetPayable: number;
  status: 'draft' | 'approved' | 'paid' | 'voided';
  journalEntryId?: string;
  paymentAccountId?: string;
  items: {
    employeeId: string;
    employeeName: string;
    designation: string;
    basicSalary: number;
    allowances: number;
    deductions: number;
    netPay: number;
    daysWorked: number;
    status: 'pending' | 'paid';
  }[];
  notes?: string;
  createdAt?: any;
}

export interface CRMActivity {
  id: string;
  customerId: string;
  customerName?: string;
  type: 'call' | 'meeting' | 'email' | 'note' | 'deal' | 'followup';
  title: string;
  description: string;
  date: any;
  dueDate?: any;
  status: 'pending' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high';
  assignedTo?: string;
  createdAt: any;
}

export interface CustomerGroup {
  id: string;
  name: string;
  code: string;
  discountPercentage: number;
  creditLimit: number;
  paymentTermsDays: number;
  description?: string;
  color?: string;
}

export interface ApprovalRequest {
  id: string;
  requestNumber: string;
  module: 'purchase' | 'expense' | 'discount' | 'stock_adjustment' | 'payroll' | 'journal';
  referenceId: string;
  referenceNumber: string;
  requestedBy: string;
  requestedByName: string;
  amount?: number;
  title: string;
  description: string;
  status: 'pending' | 'approved' | 'rejected';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  approvedBy?: string;
  approvedByName?: string;
  approvedAt?: any;
  rejectionReason?: string;
  createdAt: any;
  payload?: any;
}

export interface DocumentItem {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  fileUrl: string;
  category: 'invoice' | 'bill' | 'receipt' | 'contract' | 'tax' | 'identity' | 'general';
  linkedEntityType?: 'customer' | 'supplier' | 'product' | 'sale' | 'purchase' | 'journal' | 'asset';
  linkedEntityId?: string;
  linkedEntityName?: string;
  tags?: string[];
  notes?: string;
  uploadedBy: string;
  createdAt: any;
}

export interface Branch {
  id: string;
  code: string;
  name: string;
  address: string;
  city: string;
  phone?: string;
  email?: string;
  managerName?: string;
  isHeadOffice?: boolean;
  isActive: boolean;
  warehouseId?: string;
  createdAt: any;
}

export interface StockAdjustment {
  id: string;
  adjustmentNumber: string;
  date: any;
  warehouseId: string;
  warehouseName?: string;
  reason: 'damage' | 'theft' | 'audit_discrepancy' | 'expired' | 'revaluation' | 'other';
  status: 'draft' | 'approved' | 'posted';
  items: {
    productId: string;
    productName: string;
    sku: string;
    systemQuantity: number;
    countedQuantity: number;
    difference: number;
    unitCost: number;
    totalCostImpact: number;
  }[];
  totalImpactAmount: number;
  journalEntryId?: string;
  notes?: string;
  createdAt: any;
}

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  secretKey?: string;
  secretHash?: string;
  maskedKey?: string;
  scopes?: string[];
  permissions?: string[];
  expiresAt?: any;
  lastUsedAt?: any;
  isActive?: boolean;
  status?: string;
  createdBy?: string;
  createdAt: any;
}

export interface WebhookConfig {
  id: string;
  url: string;
  name: string;
  events: string[];
  secretKey: string;
  isActive: boolean;
  lastTriggeredAt?: any;
  lastStatus?: number;
  createdAt: any;
}

export interface ReturnItem {
  productId: string;
  name: string;
  sku?: string;
  barcode?: string;
  quantity: number;
  unitPrice: number;
  costPrice?: number;
  subtotal: number;
  taxRate?: number;
  taxAmount?: number;
  reason?: 'damaged' | 'defective' | 'wrong_item' | 'customer_changed_mind' | 'expired' | 'over_shipment' | 'other';
  condition?: 'good_restock' | 'damaged_scrap';
}

export interface SalesReturn {
  id: string;
  returnNumber: string;
  date: any;
  originalInvoiceId?: string;
  originalInvoiceNumber?: string;
  customerId?: string;
  customerName?: string;
  branchId?: string;
  items: ReturnItem[];
  subtotal: number;
  taxAmount: number;
  totalRefundAmount: number;
  refundMethod: 'cash' | 'bank' | 'store_credit' | 'customer_balance';
  refundStatus: 'completed' | 'pending' | 'draft';
  restockInventory: boolean;
  journalEntryId?: string;
  notes?: string;
  isDeleted?: boolean;
  createdAt: any;
  updatedAt?: any;
}

export interface PurchaseReturn {
  id: string;
  returnNumber: string;
  debitNoteNumber?: string;
  date: any;
  originalBillId?: string;
  originalBillNumber?: string;
  supplierId?: string;
  supplierName?: string;
  branchId?: string;
  items: ReturnItem[];
  subtotal: number;
  taxAmount: number;
  totalRefundAmount: number;
  refundMethod: 'cash' | 'bank' | 'vendor_credit' | 'deduct_payable' | 'payable_deduction';
  status: 'completed' | 'pending' | 'draft';
  refundStatus?: string;
  deductInventory?: boolean;
  journalEntryId?: string;
  notes?: string;
  isDeleted?: boolean;
  createdAt: any;
  updatedAt?: any;
}

export type DepreciationMethod = 'Straight-Line' | 'Reducing-Balance' | 'Units-of-Production' | 'None';

export interface FixedAsset {
  id: string;
  name: string;
  code?: string;
  description: string;
  category: string; // e.g., 'Vehicles', 'Machinery & Equipment', 'IT & Computer Hardware', 'Furniture & Fixtures', 'Buildings & Improvements'
  acquisitionCost: number;
  acquisitionDate: string; // YYYY-MM-DD
  usefulYears: number; // Useful life in years
  depreciationMethod: DepreciationMethod;
  residualValue?: number; // Salvage / scrap value at end of useful life
  accumulatedDepreciation?: number;
  currentBookValue?: number;
  serialNumber?: string;
  location?: string;
  status?: 'active' | 'disposed' | 'under_maintenance' | 'fully_depreciated';
  linkedAccountId?: string; // e.g. 1500 Fixed Asset account
  depreciationAccountId?: string; // e.g. 5150 Depreciation Expense account
  accumulatedAccountId?: string; // e.g. 1510 Accumulated Depreciation contra-account
  journalEntryId?: string;
  disposalDate?: string;
  disposalProceeds?: number;
  disposalGainLoss?: number;
  disposalJournalEntryId?: string;
  lastDepreciationDate?: string;
  tenantId?: string;
  isDeleted?: boolean;
  createdAt?: any;
  updatedAt?: any;
}
