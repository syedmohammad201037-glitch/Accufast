import type { Tenant } from '../types';
import { isModuleActive } from './business-modules';

export type CanonicalModuleId =
  // Universal Core Foundation (Cannot be disabled)
  | 'dashboard'
  | 'accounting'
  | 'sales'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'expenses'
  | 'payments'
  | 'reports'
  | 'settings'
  // Toggleable Operational & Industry Modules
  | 'pos'
  | 'inventory'
  | 'warehouses'
  | 'branches'
  | 'variants'
  | 'serial_imei'
  | 'batch_expiry'
  | 'manufacturing'
  | 'projects'
  | 'appointments'
  | 'restaurant'
  | 'memberships'
  | 'gift_cards'
  | 'pharmacy_compliance'
  | 'restaurant_delivery'
  | 'gym_programs'
  | 'mfg_planning'
  | 'site_management'
  | 'properties'
  | 'crm'
  | 'payroll'
  | 'budgets'
  | 'assets'
  | 'recurring_invoices'
  | 'approvals'
  | 'documents'
  | 'chat';

export interface RouteModuleMapping {
  routePath: string;        // Route relative to /app, e.g. "pos" or "sales/invoices"
  moduleId: CanonicalModuleId;
  pageId: string;
  isCore?: boolean;
}

/**
 * Single canonical registry of all ERP application routes mapped to their
 * controlling module entitlement and page permission identifiers.
 */
export const CANONICAL_ROUTE_REGISTRY: RouteModuleMapping[] = [
  // Dashboard
  { routePath: '', moduleId: 'dashboard', pageId: 'dashboard', isCore: true },

  // Sales & Receivables
  { routePath: 'pos', moduleId: 'pos', pageId: 'pos' },
  { routePath: 'invoices', moduleId: 'sales', pageId: 'invoices', isCore: true },
  { routePath: 'sales/invoices', moduleId: 'sales', pageId: 'invoices', isCore: true },
  { routePath: 'sales/estimates', moduleId: 'sales', pageId: 'estimates', isCore: true },
  { routePath: 'sales/recurring', moduleId: 'recurring_invoices', pageId: 'recurring' },
  { routePath: 'sales/returns', moduleId: 'sales', pageId: 'invoices', isCore: true },
  { routePath: 'contacts/customers', moduleId: 'customers', pageId: 'customers', isCore: true },

  // Purchases & Payables
  { routePath: 'purchases/bills', moduleId: 'purchases', pageId: 'bills', isCore: true },
  { routePath: 'purchases/orders', moduleId: 'purchases', pageId: 'orders', isCore: true },
  { routePath: 'purchases/returns', moduleId: 'purchases', pageId: 'bills', isCore: true },
  { routePath: 'contacts/suppliers', moduleId: 'suppliers', pageId: 'suppliers', isCore: true },

  // Inventory & Stock
  { routePath: 'inventory', moduleId: 'inventory', pageId: 'inventory' },
  { routePath: 'inventory/variants', moduleId: 'variants', pageId: 'inventory' },
  { routePath: 'inventory/serials', moduleId: 'serial_imei', pageId: 'inventory' },
  { routePath: 'inventory/batches', moduleId: 'batch_expiry', pageId: 'inventory' },
  { routePath: 'inventory/warehouses', moduleId: 'warehouses', pageId: 'inventory' },
  { routePath: 'inventory/branches', moduleId: 'branches', pageId: 'branches' },
  { routePath: 'inventory/adjustments', moduleId: 'inventory', pageId: 'adjustments' },
  { routePath: 'barcode-scanner', moduleId: 'inventory', pageId: 'inventory' },

  // Industry Specific Modules
  { routePath: 'manufacturing/bom', moduleId: 'manufacturing', pageId: 'manufacturing' },
  { routePath: 'services/projects', moduleId: 'projects', pageId: 'projects' },
  { routePath: 'services/timesheets', moduleId: 'projects', pageId: 'projects' },
  { routePath: 'services/contractors', moduleId: 'projects', pageId: 'projects' },
  { routePath: 'restaurant/hub', moduleId: 'restaurant', pageId: 'restaurant' },
  { routePath: 'bookings/appointments', moduleId: 'appointments', pageId: 'appointments' },
  { routePath: 'realestate/units', moduleId: 'properties', pageId: 'properties' },
  { routePath: 'memberships', moduleId: 'memberships', pageId: 'memberships' },
  { routePath: 'retail/gift-cards', moduleId: 'gift_cards', pageId: 'retail/gift-cards' },
  { routePath: 'pharmacy/compliance', moduleId: 'pharmacy_compliance', pageId: 'pharmacy/compliance' },
  { routePath: 'restaurant/delivery', moduleId: 'restaurant_delivery', pageId: 'restaurant/delivery' },
  { routePath: 'gym/programs', moduleId: 'gym_programs', pageId: 'gym/programs' },
  { routePath: 'manufacturing/planning', moduleId: 'mfg_planning', pageId: 'manufacturing/planning' },
  { routePath: 'construction/site', moduleId: 'site_management', pageId: 'construction/site' },

  // CRM
  { routePath: 'contacts/crm', moduleId: 'crm', pageId: 'crm' },

  // Finance & HR
  { routePath: 'finance/accounts', moduleId: 'accounting', pageId: 'accounts', isCore: true },
  { routePath: 'finance/assets', moduleId: 'assets', pageId: 'assets' },
  { routePath: 'finance/expenses', moduleId: 'expenses', pageId: 'expenses', isCore: true },
  { routePath: 'finance/budgets', moduleId: 'budgets', pageId: 'budgets' },
  { routePath: 'hr/payroll', moduleId: 'payroll', pageId: 'payroll' },
  { routePath: 'finance/journal', moduleId: 'accounting', pageId: 'journal', isCore: true },
  { routePath: 'finance/transfers', moduleId: 'payments', pageId: 'transfers', isCore: true },

  // Accounting Ledger
  { routePath: 'accounting/day-book', moduleId: 'accounting', pageId: 'day-book', isCore: true },
  { routePath: 'accounting/ledger', moduleId: 'accounting', pageId: 'ledger', isCore: true },
  { routePath: 'accounting/cash-book', moduleId: 'accounting', pageId: 'cash-book', isCore: true },
  { routePath: 'accounting/bank-book', moduleId: 'accounting', pageId: 'bank-book', isCore: true },
  { routePath: 'accounting/receipts', moduleId: 'payments', pageId: 'receipts', isCore: true },
  { routePath: 'accounting/payments', moduleId: 'payments', pageId: 'payments', isCore: true },
  { routePath: 'accounting/receiving-paying', moduleId: 'accounting', pageId: 'receiving-paying', isCore: true },
  { routePath: 'accounting/receivables', moduleId: 'accounting', pageId: 'receivables', isCore: true },
  { routePath: 'accounting/payables', moduleId: 'accounting', pageId: 'payables', isCore: true },
  { routePath: 'accounting/equity', moduleId: 'accounting', pageId: 'journal', isCore: true },

  // Governance & Documents
  { routePath: 'governance/approvals', moduleId: 'approvals', pageId: 'approvals' },
  { routePath: 'documents', moduleId: 'documents', pageId: 'documents' },
  { routePath: 'chat', moduleId: 'chat', pageId: 'chat' },

  // Reports
  { routePath: 'accounting/reports', moduleId: 'reports', pageId: 'reports', isCore: true },
  { routePath: 'accounting/report-builder', moduleId: 'reports', pageId: 'report-builder', isCore: true },
  { routePath: 'accounting/analytics', moduleId: 'reports', pageId: 'reports', isCore: true },

  // Settings
  { routePath: 'settings', moduleId: 'settings', pageId: 'settings', isCore: true }
];

/**
 * Finds the controlling module configuration for any given app path
 */
export function getRouteModuleMapping(subPath: string): RouteModuleMapping | undefined {
  const normalized = subPath.replace(/^\/app\/?/, '').replace(/\/$/, '');
  return CANONICAL_ROUTE_REGISTRY.find(r => r.routePath === normalized);
}

/**
 * Validates whether the active tenant has entitlement for a given module
 */
export function isRouteEntitled(tenant: Tenant | null, moduleId: CanonicalModuleId): boolean {
  if (!tenant) return true; // Tenant pending setup or global context
  return isModuleActive(tenant, moduleId);
}
