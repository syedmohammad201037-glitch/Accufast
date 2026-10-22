export type ChartType = 'bar' | 'line' | 'area' | 'donut' | 'hbar' | 'waterfall';

export interface ChartSpec {
  type: ChartType;
  title: string;
  data: Record<string, any>[];
  series?: { key: string; name?: string }[];
  xKey?: string;
  /** what the numbers are; default is money. Use 'count' for record counts, 'days', 'percent'. */
  unit?: 'money' | 'count' | 'days' | 'percent' | 'number';
}

export type ColType = 'text' | 'money' | 'number' | 'percent' | 'date';

export interface Fact {
  label: string;
  /** Raw numeric value (used for verification) */
  value?: number;
  /** Human text exactly as shown to the user */
  text: string;
  tone?: 'good' | 'bad' | 'neutral';
}

export interface PeriodSpec {
  start: Date;
  end: Date;
  label: string;
  /** true when the user did not say anything and we assumed a default */
  assumed?: boolean;
  allTime?: boolean;
}

export interface ToolResult {
  ok: boolean;
  tool: string;
  title: string;
  /** Deterministic summary written from real numbers only */
  summary: string;
  facts: Fact[];
  table?: { columns: { key: string; label: string; type?: ColType }[]; rows: Record<string, any>[] };
  chart?: ChartSpec;
  sources: { collection: string; count: number }[];
  period?: PeriodSpec;
  warnings: string[];
  /** App page where the user can verify the numbers */
  link?: { label: string; path: string };
  /** Every number that may legitimately appear in generated text */
  numbers: number[];
  /** Name of the single product/customer/supplier this answer was about (lets follow-ups like "and his sales?" work) */
  entity?: string;
  /** show the details table already expanded (used when the user asked for the full list) */
  openTable?: boolean;
}

export interface ToolContext {
  data: TenantSnapshot;
  currency: string;
  fmt: (n: number) => string;
  period: PeriodSpec;
  limit: number;
  entity?: string;
  horizon?: { unit: 'month' | 'week'; n: number };
  /** permission check for the current user (defaults to allow in tests) */
  canUse?: (perm: string) => boolean;
  now: Date;
}

export interface ToolDef {
  name: string;
  title: string;
  description: string;
  /** app permission category (see hasPagePermission) */
  perm: string;
  keywords: string[];
  examples: string[];
  usesPeriod?: boolean;
  usesEntity?: boolean;
  /** forecasting tool: only considered when the question is about the future */
  predictive?: boolean;
  /** collections this tool needs beyond the standard set ('all' = every readable collection) */
  needs?: string[] | 'all';
  /** collections to load depending on the question (e.g. the one the user names) */
  needsFor?: (text: string) => string[];
  /** extra routing boost when this pattern appears */
  boost?: RegExp;
  run: (ctx: ToolContext) => ToolResult;
}

export interface TenantSnapshot {
  tenantId: string;
  loadedAt: number;
  accounts: any[];
  journalEntries: any[];
  sales: any[];
  purchases: any[];
  expenses: any[];
  contacts: any[];
  products: any[];
  payments: any[];
  budgets: any[];
  employees: any[];
  payroll: any[];
  fixedAssets: any[];
  salesReturns: any[];
  purchaseReturns: any[];
  stockMovements: any[];
  warehouses: any[];
  branches: any[];
  departments: any[];
  attendance: any[];
  auditLogs: any[];
  estimates: any[];
  recurringInvoices: any[];
  purchaseOrders: any[];
  /** every other readable collection, keyed by name (loaded on demand) */
  extra: Record<string, any[]>;
  /** collections that were asked for and loaded successfully (even if empty) */
  loaded: string[];
  /** collections that could not be read for the current user */
  /** collections that could not be read (permissions/offline) */
  unavailable: string[];
}
