import type { PeriodSpec, TenantSnapshot } from './types';
import { toDate } from '../lib/utils';
import { classifyAccount, expenseBucket, computeDashboardAnalytics, toMs } from '../lib/dashboard-analytics';
import { isLiquidPaymentAccount, deduplicateAccounts } from '../lib/account-utils';
import { inPeriod } from './period';
import { findDrift, type Drift } from '../lib/ledger-rebuild';

export const num = (v: any): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Quantity in the product's BASE unit (cost and stock are per base unit; invoices may be in strips/cartons). */
export const baseQty = (it: any) => (it.baseQuantity !== undefined && it.baseQuantity !== null ? num(it.baseQuantity) : num(it.quantity) * (num(it.unitMultiplier) || 1));
export const liveDoc = (d: any) => d && !d.isVoided && !d.isDeleted && !d.deleted;
export const saleTotal = (s: any) => num(s.totalAmount ?? s.total);
export const salePaid = (s: any) => num(s.paidAmount ?? s.totalPaid ?? s.amountPaid);
export const saleDue = (s: any) => {
  if (s.paymentStatus === 'paid') return 0;
  const due = s.amountDue !== undefined && s.amountDue !== null ? num(s.amountDue) : saleTotal(s) - salePaid(s);
  return Math.max(0, due);
};
export const purchaseDue = (p: any) => {
  if (p.paymentStatus === 'paid') return 0;
  const due = p.amountDue !== undefined && p.amountDue !== null ? num(p.amountDue) : num(p.totalAmount) - num(p.totalPaid ?? p.amountPaid);
  return Math.max(0, due);
};

/** Posted, non-voided journal entries — identical to the Dashboard and General Ledger pages. */
export function liveEntries(snap: TenantSnapshot) {
  return snap.journalEntries.filter(e => liveDoc(e) && e.status === 'posted');
}

export function accountIndex(snap: TenantSnapshot) {
  const byId = new Map<string, any>();
  deduplicateAccounts(snap.accounts as any).forEach((a: any) => { byId.set(a.id, a); if (a.code) byId.set(String(a.code), a); });
  return byId;
}

export interface PnL {
  basis: 'ledger' | 'documents' | 'balances';
  revenue: number; cogs: number; grossProfit: number; opex: number; netProfit: number;
  income: { name: string; value: number }[];
  cogsLines: { name: string; value: number }[];
  expenseLines: { name: string; value: number }[];
  entryCount: number;
}

/** Runs the app's own Dashboard engine over an explicit period, so numbers match the Dashboard exactly. */
export function dashboardFor(snap: TenantSnapshot, p: PeriodSpec, topLimit = 7, now = new Date()) {
  let start = p.start.getTime();
  if (p.allTime) { // don't build hundreds of empty monthly buckets: start at the first real activity
    const ts = [...snap.journalEntries.map(e => e.date), ...snap.sales.map(s => s.date ?? s.createdAt), ...snap.purchases.map(x => x.date), ...snap.expenses.map(x => x.date ?? x.createdAt)].map(toMs).filter(Number.isFinite);
    if (ts.length) start = Math.min(...ts);
  }
  const end = p.end.getTime() + 1;
  return computeDashboardAnalytics({
    accounts: snap.accounts, entries: snap.journalEntries, sales: snap.sales, purchases: snap.purchases, expenses: snap.expenses,
    products: snap.products, contacts: snap.contacts, timeframe: 'custom', range: { start, end }, topLimit, now: now.getTime(),
  } as any);
}

/** Period P&L. Totals come from the Dashboard engine; per-account lines come from the same ledger rules. */
export function computePnL(snap: TenantSnapshot, p: PeriodSpec): PnL {
  const dash = dashboardFor(snap, p);
  const t = dash.kpi.totals;
  const revenue = r2(t.revenue), cogs = r2(t.cogs), opex = r2(t.expenses - t.cogs);
  const idx = accountIndex(snap);
  const inc = new Map<string, number>(), cg = new Map<string, number>(), ex = new Map<string, number>();
  let entryCount = 0;
  if (dash.usingLedger) {
    for (const e of liveEntries(snap)) {
      const ms = toMs(e.date);
      if (!(ms >= p.start.getTime() && ms < p.end.getTime() + 1)) continue;
      entryCount++;
      for (const l of e.lines || []) {
        const a = idx.get(l.accountId) || idx.get((l as any).accountCode);
        if (!a) continue;
        const kind = classifyAccount(a); const name = a.name || String(a.code);
        if (kind === 'income') inc.set(name, (inc.get(name) || 0) + num(l.credit) - num(l.debit));
        else if (kind === 'cogs') cg.set(name, (cg.get(name) || 0) + num(l.debit) - num(l.credit));
        else if (kind === 'expense') ex.set(name, (ex.get(name) || 0) + num(l.debit) - num(l.credit));
      }
    }
  }
  const toRows = (m: Map<string, number>) => [...m.entries()].map(([name, value]) => ({ name, value: r2(value) })).filter(x => Math.abs(x.value) > 0.004).sort((a, b) => b.value - a.value);
  let income = toRows(inc), cogsLines = toRows(cg), expenseLines = toRows(ex);
  if (!dash.usingLedger) {
    income = revenue ? [{ name: 'Sales (from invoices)', value: revenue }] : [];
    cogsLines = cogs ? [{ name: 'Cost of goods sold (from item costs)', value: cogs }] : [];
    expenseLines = opex ? [{ name: 'Expenses (from expense records)', value: opex }] : [];
  }
  return { basis: dash.usingLedger ? 'ledger' : 'documents', revenue, cogs, grossProfit: r2(revenue - cogs), opex, netProfit: r2(revenue - cogs - opex), income, cogsLines, expenseLines, entryCount };
}

/** All-time P&L exactly as the Reports → Profit & Loss page computes it (account balances, its own COGS rule). */
export function computePnLBalances(snap: TenantSnapshot): PnL {
  const isCogsAccount = (a: any) =>
    a.code === '5500' || a.code === '5000' || a.code === '5100' ||
    (a.code && (String(a.code).startsWith('50') || String(a.code).startsWith('51'))) ||
    (a.name && /cost of goods|cogs|cost of sales|purchase|kharidari|merchandise/i.test(a.name));
  const incomeAcc = snap.accounts.filter(a => a.type === 'income');
  const expenseAcc = snap.accounts.filter(a => a.type === 'expense');
  const cogsAcc = expenseAcc.filter(isCogsAccount), opexAcc = expenseAcc.filter(a => !isCogsAccount(a));
  const sum = (arr: any[]) => arr.reduce((s, a) => s + num(a.balance), 0);
  let revenue = sum(incomeAcc), cogs = sum(cogsAcc), opex = sum(opexAcc), basis: PnL['basis'] = 'balances';
  const prodCost = new Map<string, number>(); snap.products.forEach(pr => { prodCost.set(pr.id, num(pr.cost)); prodCost.set(pr.name, num(pr.cost)); });
  if (revenue === 0 && snap.sales.length > 0) {
    basis = 'documents';
    snap.sales.filter(liveDoc).forEach(s => {
      revenue += num(s.totalAmount || s.total);
      const itemCost = (s.items || []).reduce((t: number, it: any) => t + (num(it.cost) || prodCost.get(it.productId) || prodCost.get(it.name) || 0) * (num(it.quantity) || 1), 0);
      cogs += num(s.cogsAmount) || itemCost;
    });
  }
  if (opex === 0 && snap.expenses.length > 0) { snap.expenses.filter(liveDoc).forEach(e => { opex += num(e.amount); }); }
  const rows = (arr: any[]) => arr.map(a => ({ name: a.name, value: r2(num(a.balance)) })).filter(x => Math.abs(x.value) > 0.004).sort((a, b) => b.value - a.value);
  return { basis, revenue: r2(revenue), cogs: r2(cogs), grossProfit: r2(revenue - cogs), opex: r2(opex), netProfit: r2(revenue - cogs - opex), income: rows(incomeAcc), cogsLines: rows(cogsAcc), expenseLines: rows(opexAcc), entryCount: 0 };
}

/** Month buckets between start and end (inclusive) as [start,end,label] */
export function monthBuckets(p: PeriodSpec, maxBuckets = 12) {
  const out: { start: Date; end: Date; label: string }[] = [];
  let y = p.start.getFullYear(), m = p.start.getMonth();
  while (new Date(y, m, 1) <= p.end) {
    const s = new Date(y, m, 1), e = new Date(y, m + 1, 0, 23, 59, 59, 999);
    out.push({ start: s < p.start ? p.start : s, end: e > p.end ? p.end : e, label: s.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }) });
    m++; if (m > 11) { m = 0; y++; }
  }
  return out.slice(-maxBuckets);
}

export function dayBuckets(p: PeriodSpec) {
  const out: { start: Date; end: Date; label: string }[] = [];
  for (let d = new Date(p.start.getFullYear(), p.start.getMonth(), p.start.getDate()); d <= p.end; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
    out.push({ start: d, end: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999), label: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) });
  }
  return out;
}

export function trendBuckets(p: PeriodSpec) {
  const days = Math.round((p.end.getTime() - p.start.getTime()) / 86400000) + 1;
  return days <= 45 ? dayBuckets(p) : monthBuckets(p);
}

export const isContra = (a: any) => /accumulated depreciation|drawings|treasury/i.test(a?.name || '');
export const isCurrentAsset = (a: any) => a.type === 'asset' && a.assetClass !== 'other';

export function signedBalance(a: any): number {
  const b = num(a.balance);
  return isContra(a) ? -Math.abs(b) : b;
}

export { classifyAccount, expenseBucket, isLiquidPaymentAccount, deduplicateAccounts, toMs };

/**
 * Same definition the Receivables / Payables pages use:
 * customers: type 'customer' (or untyped with balance >= 0); balance > 0 = they owe us.
 * suppliers: type 'supplier' (or untyped with balance < 0); |balance| = we owe them.
 */
export function partyBalances(snap: TenantSnapshot) {
  const live = snap.contacts.filter(c => !c.isDeleted);
  const customers = live.filter(c => c.type === 'customer' || (!c.type && num(c.balance) >= 0))
    .map(c => ({ id: c.id, name: c.name || 'Unnamed', balance: r2(Math.max(0, num(c.balance))) })).filter(c => c.balance > 0.004);
  const suppliers = live.filter(c => c.type === 'supplier' || (!c.type && num(c.balance) < 0))
    .map(c => ({ id: c.id, name: c.name || 'Unnamed', balance: r2(Math.abs(num(c.balance))) })).filter(c => c.balance > 0.004);
  const sumOf = (a: { balance: number }[]) => r2(a.reduce((s, x) => s + x.balance, 0));
  const arAccounts = snap.accounts.filter(a => a.type === 'asset' && /receivable/i.test(a.name || ''));
  const apAccounts = snap.accounts.filter(a => a.type === 'liability' && /payable/i.test(a.name || ''));
  return {
    customers, suppliers, recvTotal: sumOf(customers), payTotal: sumOf(suppliers),
    arControl: arAccounts.length ? r2(arAccounts.reduce((s, a) => s + num(a.balance), 0)) : null,
    apControl: apAccounts.length ? r2(apAccounts.reduce((s, a) => s + num(a.balance), 0)) : null,
  };
}

const driftCache = new WeakMap<TenantSnapshot, Drift | null>();
/** Stored balances vs balances recomputed from the books (null if a needed collection could not be read). */
export function driftOf(snap: TenantSnapshot): Drift | null {
  if (driftCache.has(snap)) return driftCache.get(snap)!;
  const need = ['accounts', 'journalEntries', 'contacts', 'sales', 'purchases', 'payments'];
  let out: Drift | null = null;
  if (!snap.unavailable.some(u => need.includes(u)) && snap.accounts.length) {
    const cogsAcc = snap.accounts.find(a => !String(a.name || '').toLowerCase().includes('rent') && (a.code === '5500' || /cost of goods|cogs/i.test(a.name || '')));
    out = findDrift({ accounts: snap.accounts, entries: snap.journalEntries, contacts: snap.contacts, sales: snap.sales, purchases: snap.purchases, payments: snap.payments, cogsAcc });
  }
  driftCache.set(snap, out);
  return out;
}
