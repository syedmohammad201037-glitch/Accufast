/**
 * Dashboard analytics engine.
 *
 * One pure function turns the live store snapshots (accounts, journal entries,
 * sales, purchases, expenses, products, contacts) into every dataset the
 * dashboard charts need, so all charts share the same rules:
 *
 *  - Posted, non-voided, non-deleted journal entries are the source of truth for
 *    revenue / COGS / expenses / cash movement. If the ledger has nothing in the
 *    selected period we fall back to the sales / purchase / expense documents.
 *  - Cash flow is the net movement of cash+bank accounts per journal entry, so
 *    internal transfers (cash -> bank) never inflate inflow or outflow.
 *  - Nothing is invented: products without a cost or price are skipped instead of
 *    being given a made-up value.
 */
import type { Account, JournalEntry, Product, Contact, Sale, Purchase } from '../types';
import { AccountType } from '../types';
import { deduplicateAccounts, isLiquidPaymentAccount } from './account-utils';
import { parseLocalDate } from './date-utils';

export type TimeFrame = '7d' | 'month' | '30d' | '90d' | 'ytd' | 'all' | 'custom';

export interface AnalyticsInput {
  accounts: Account[];
  entries: JournalEntry[];
  sales: Sale[];
  purchases: Purchase[];
  /** The expense store keeps its own slimmer Expense shape, so accept any compatible row. */
  expenses: any[];
  products: Product[];
  contacts: Contact[];
  timeframe: TimeFrame;
  now?: number;
  /** Used with timeframe 'custom': [start, end) in epoch ms (end exclusive). */
  range?: { start: number; end: number };
  /** How many rows the top-N lists keep (default 7/8). */
  topLimit?: number;
}

export interface PeriodRow {
  name: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  expenses: number;
  profit: number;
  salesDocs: number;
  purchasesDocs: number;
  cashIn: number;
  cashOut: number;
  grossMargin: number | null;
  netMargin: number | null;
}

export interface NamedValue { name: string; value: number }

export interface KpiTrend {
  /** Totals over exactly the selected timeframe, i.e. the sum of `period` rows, so cards always match the charts. */
  totals: { revenue: number; cogs: number; grossProfit: number; expenses: number; profit: number; cashIn: number; cashOut: number };
  /** Same-length window immediately before the selected one (null for "all time"). */
  previous: { revenue: number; expenses: number; profit: number; cashNet: number } | null;
  /** Fine-grained (daily / few-day) series for sparklines. */
  revenue: { v: number }[];
  expenses: { v: number }[];
  profit: { v: number }[];
  /** Net cash movement per point (cumulative balance is built by the caller from today's balance). */
  cashNet: number[];
  rangeStart: number;
  rangeEnd: number;
}

export interface DashboardAnalytics {
  usingLedger: boolean;
  kpi: KpiTrend;
  period: PeriodRow[];
  receivablesVsPayables: { name: string; receivables: number; payables: number }[];
  receivablesAging: NamedValue[];
  revenueByCategory: NamedValue[];
  topProducts: NamedValue[];
  grossProfitByProduct: NamedValue[];
  customerContribution: NamedValue[];
  expenseBreakdown: NamedValue[];
  inventoryByCategory: NamedValue[];
  stockQtyVsValue: { name: string; x: number; y: number }[];
  costVsPrice: { name: string; x: number; y: number }[];
}

const DAY = 86_400_000;
const r2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
const num = (v: any) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/** Date-ish value (Date, Firestore Timestamp, {seconds}, ISO string, ms) -> epoch ms or NaN. */
export function toMs(d: any): number {
  if (d === null || d === undefined || d === '') return NaN;
  if (d instanceof Date) return d.getTime();
  if (typeof d.toDate === 'function') return d.toDate().getTime();
  if (typeof d === 'object' && typeof d.seconds === 'number') return d.seconds * 1000;
  return parseLocalDate(d).getTime();
}

const startOfDay = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** Calendar-day arithmetic (DST-safe: a day is 23h or 25h on clock-change days). Always midnight aligned. */
const addDays = (t: number, k: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + k, 0, 0, 0, 0).getTime(); };
const startOfMonth = (y: number, m: number) => new Date(y, m, 1, 0, 0, 0, 0).getTime();

interface Bucket { start: number; end: number; label: string }

export function makeBuckets(timeframe: TimeFrame, now: number, earliest: number, range?: { start: number; end: number }): Bucket[] {
  const out: Bucket[] = [];
  const dayEnd = addDays(startOfDay(now), 1); // next local midnight

  // Fixed month names: browsers differ ('Sep' vs 'Sept'), and labels must stay short and identical everywhere.
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const dm = (t: number) => { const x = new Date(t); return `${x.getDate()} ${MON[x.getMonth()]}`; };

  // 'custom': an explicit [start, end) window — daily buckets up to 45 days, otherwise calendar months clipped to the window.
  if (timeframe === 'custom' && range) {
    const MONc = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const days = Math.ceil((range.end - range.start) / DAY);
    let cursor = startOfDay(range.start);
    if (days <= 45) {
      while (cursor < range.end) { const next = addDays(cursor, 1); out.push({ start: cursor, end: next, label: dm(cursor) }); cursor = next; }
    } else {
      cursor = range.start;
      while (cursor < range.end) {
        const c = new Date(cursor); const next = Math.min(startOfMonth(c.getFullYear(), c.getMonth() + 1), range.end);
        out.push({ start: cursor, end: next, label: `${MONc[c.getMonth()]} ${String(c.getFullYear()).slice(2)}` }); cursor = next;
      }
    }
    if (out.length) return out;
  }

  // 'month' (This Month): Calendar month starting strictly from day 1 (e.g. 1 Oct, 2 Oct, 3 Oct... up to today)
  if (timeframe === 'month') {
    const nowD = new Date(now);
    const y = nowD.getFullYear();
    const m = nowD.getMonth();
    const currentDay = nowD.getDate();
    for (let day = 1; day <= currentDay; day++) {
      const start = new Date(y, m, day, 0, 0, 0, 0).getTime();
      const end = new Date(y, m, day + 1, 0, 0, 0, 0).getTime();
      out.push({
        start,
        end,
        label: dm(start),
      });
    }
    return out;
  }

  // 7d / 30d: one bucket per real calendar day, so a sale made on 3 Oct always sits under "3 Oct".
  if (timeframe === '7d' || timeframe === '30d') {
    const n = timeframe === '7d' ? 7 : 30;
    for (let i = 0; i < n; i++) {
      const start = addDays(dayEnd, i - n);
      const end = addDays(dayEnd, i - n + 1);
      out.push({
        start,
        end,
        label: timeframe === '7d'
          ? new Date(start).toLocaleDateString('en-US', { weekday: 'short' })
          : dm(start),
      });
    }
    return out;
  }

  // 90d: calendar weeks (Mon-Sun). The first week starts exactly 90 days back, the last ends today.
  // Each label shows the full date range it covers, so nothing is hidden under a misleading single date.
  if (timeframe === '90d') {
    const rangeStart = addDays(dayEnd, -90);
    let cursor = rangeStart;
    while (cursor < dayEnd) {
      const d = new Date(cursor);
      const daysToNextMonday = ((8 - d.getDay()) % 7) || 7; // getDay(): Sun=0, Mon=1
      const nextMonday = addDays(cursor, daysToNextMonday);
      const end = Math.min(nextMonday, dayEnd);
      const lastDay = addDays(end, -1);
      out.push({ start: cursor, end, label: lastDay === cursor ? dm(cursor) : `${dm(cursor)}–${dm(lastDay)}` });
      cursor = end;
    }
    return out;
  }

  const nowD = new Date(now);
  let months: number;
  if (timeframe === 'ytd') {
    months = nowD.getMonth() + 1;
  } else {
    const e = Number.isFinite(earliest) ? new Date(earliest) : nowD;
    months = (nowD.getFullYear() - e.getFullYear()) * 12 + (nowD.getMonth() - e.getMonth()) + 1;
    months = Math.min(24, Math.max(3, months));
  }
  const withYear = timeframe === 'all' && months > 6;
  for (let i = months - 1; i >= 0; i--) {
    const y = nowD.getFullYear(), m = nowD.getMonth() - i;
    const start = startOfMonth(y, m);
    const end = startOfMonth(y, m + 1);
    out.push({
      start,
      end,
      label: new Date(start).toLocaleDateString('en-US', withYear ? { month: 'short', year: '2-digit' } : { month: 'short' }),
    });
  }
  // "All time": anything older than the first month is folded into the first bucket so chart totals never drop data.
  if (timeframe === 'all' && out.length && Number.isFinite(earliest) && earliest < out[0].start) {
    out[0] = { ...out[0], start: earliest, label: `≤ ${out[0].label}` };
  }
  return out;
}

type Kind = 'income' | 'cogs' | 'expense' | 'liquid' | 'other';

export function classifyAccount(a: Account): Kind {
  const code = String(a.code || '');
  const name = String(a.name || '').toLowerCase();
  if (a.type === AccountType.INCOME || code.startsWith('4')) return 'income';
  if (a.type === AccountType.EXPENSE || code.startsWith('5')) {
    const isCogs = code === '5500' || code === '5000' || 
      name.includes('cost of goods') || name.includes('cogs') || name.includes('cost of sales') ||
      name.includes('purchase') || name.includes('kharidari') || name.includes('merchandise');
    return isCogs ? 'cogs' : 'expense';
  }
  if (isLiquidPaymentAccount(a)) return 'liquid';
  return 'other';
}

export function expenseBucket(accountName: string, isCogs = false): string {
  const n = (accountName || '').toLowerCase();
  if (isCogs || /cost of goods|cogs|cost of sales|purchases?|inventory purchase|merchandise|kharidari/.test(n)) return 'Cost of Goods Sold (COGS)';
  if (/rent|lease/.test(n)) return 'Rent';
  if (/salar|wage|payroll|staff|employee/.test(n)) return 'Salaries';
  if (/utilit|electric|power|\bgas\b|water|internet|phone|telephone/.test(n)) return 'Utilities';
  return 'Other';
}
const EXPENSE_ORDER = ['Cost of Goods Sold (COGS)', 'Rent', 'Salaries', 'Utilities', 'Other'];

const live = (d: any) => d && !d.isVoided && !d.isDeleted && !d.deleted;
const saleTotal = (s: any) => num(s.totalAmount ?? s.total);
const salePaid = (s: any) => num(s.paidAmount ?? s.totalPaid ?? s.amountPaid);
const saleDue = (s: any) => {
  if (s.paymentStatus === 'paid') return 0;
  const due = s.amountDue !== undefined && s.amountDue !== null ? num(s.amountDue) : saleTotal(s) - salePaid(s);
  return Math.max(0, due);
};
const purchaseDue = (p: any) => {
  if (p.paymentStatus === 'paid') return 0;
  const due = p.amountDue !== undefined && p.amountDue !== null ? num(p.amountDue) : num(p.totalAmount) - num(p.totalPaid ?? p.amountPaid);
  return Math.max(0, due);
};

/** Net line amount / base quantity after returns, for one sale item. */
function itemFigures(item: any, prod?: Product) {
  const qty = num(item.quantity);
  const returned = Math.min(qty, num(item.returnedQuantity));
  const keep = qty > 0 ? (qty - returned) / qty : 1;
  const gross = Number.isFinite(Number(item.subtotal)) && Number(item.subtotal) > 0 ? Number(item.subtotal) : num(item.price) * qty;
  const baseQty = (item.baseQuantity !== undefined && item.baseQuantity !== null ? num(item.baseQuantity) : qty * (num(item.unitMultiplier) || 1)) * keep;
  const unitCost = item.cost !== undefined && item.cost !== null ? num(item.cost) : num(prod?.cost);
  return { revenue: gross * keep, cost: unitCost * baseQty };
}

const AGING_LABELS = ['Current', '1–30 days', '31–60 days', '61–90 days', '90+ days'];
const agingIndex = (daysPastDue: number) => (daysPastDue <= 0 ? 0 : daysPastDue <= 30 ? 1 : daysPastDue <= 60 ? 2 : daysPastDue <= 90 ? 3 : 4);

function topN(map: Map<string, number>, n: number): NamedValue[] {
  return [...map.entries()]
    .map(([name, value]) => ({ name, value: r2(value) }))
    .filter(x => x.value > 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, n);
}

export function computeDashboardAnalytics(input: AnalyticsInput): DashboardAnalytics {
  const now = input.now ?? Date.now();
  const accounts = deduplicateAccounts(input.accounts || []);
  const entries = (input.entries || []).filter(e => e && e.status === 'posted' && live(e));
  const sales = (input.sales || []).filter(live);
  const purchases = (input.purchases || []).filter(live);
  const expenseDocs: any[] = (input.expenses || []).filter(live);
  const products = (input.products || []).filter(p => p && !p.isDeleted);
  const contacts = (input.contacts || []).filter(c => c && !c.isDeleted);

  const accByKey = new Map<string, Account>();
  accounts.forEach(a => { accByKey.set(a.id, a); if (a.code) accByKey.set(a.code, a); });
  const prodById = new Map<string, Product>();
  const prodByName = new Map<string, Product>();
  products.forEach(p => { prodById.set(p.id, p); if (p.name) prodByName.set(p.name, p); });

  // ── time buckets ─────────────────────────────────────────────
  let earliest = Infinity;
  const consider = (d: any) => { const t = toMs(d); if (Number.isFinite(t) && t < earliest) earliest = t; };
  entries.forEach(e => consider(e.date));
  sales.forEach(s => consider(s.date ?? s.createdAt));
  purchases.forEach(p => consider(p.date));
  expenseDocs.forEach(e => consider(e.date ?? e.createdAt));
  const buckets = makeBuckets(input.timeframe, now, earliest, input.range);
  const rangeStart = buckets[0].start;
  const rangeEnd = buckets[buckets.length - 1].end;
  const idxOf = (t: number) => {
    if (!(t >= rangeStart && t < rangeEnd)) return -1;
    for (let i = 0; i < buckets.length; i++) if (t >= buckets[i].start && t < buckets[i].end) return i;
    return -1;
  };
  const zeros = () => buckets.map(() => 0);

  // ── ledger pass ──────────────────────────────────────────────
  const L = { revenue: zeros(), cogs: zeros(), opex: zeros(), cashIn: zeros(), cashOut: zeros() };
  const ledgerExpenseByBucket = new Map<string, number>();
  entries.forEach(entry => {
    const i = idxOf(toMs(entry.date));
    if (i < 0) return;
    let liquidNet = 0;
    (entry.lines || []).forEach(line => {
      const acc = accByKey.get(line.accountId) || accByKey.get((line as any).accountCode);
      if (!acc) return;
      const debit = num(line.debit), credit = num(line.credit);
      switch (classifyAccount(acc)) {
        case 'income': L.revenue[i] += credit - debit; break;
        case 'cogs':
          L.cogs[i] += debit - credit;
          ledgerExpenseByBucket.set('Cost of Goods Sold (COGS)', (ledgerExpenseByBucket.get('Cost of Goods Sold (COGS)') || 0) + debit - credit);
          break;
        case 'expense': {
          L.opex[i] += debit - credit;
          const b = expenseBucket(acc.name);
          ledgerExpenseByBucket.set(b, (ledgerExpenseByBucket.get(b) || 0) + debit - credit);
          break;
        }
        case 'liquid': liquidNet += debit - credit; break;
      }
    });
    if (liquidNet > 0) L.cashIn[i] += liquidNet; else if (liquidNet < 0) L.cashOut[i] += -liquidNet;
  });
  const hasLedgerPL = buckets.some((_, i) => L.revenue[i] !== 0 || L.cogs[i] !== 0 || L.opex[i] !== 0);
  const hasLedgerCash = buckets.some((_, i) => L.cashIn[i] !== 0 || L.cashOut[i] !== 0);

  // ── document pass (sales / purchases / expenses) ─────────────
  const D = { sales: zeros(), purchases: zeros(), expenses: zeros(), cogs: zeros(), paidIn: zeros(), paidOut: zeros() };
  const productRevenue = new Map<string, number>();
  const productProfit = new Map<string, number>();
  const categoryRevenue = new Map<string, number>();
  const customerRevenue = new Map<string, number>();
  const contactName = new Map<string, string>();
  contacts.forEach(c => contactName.set(c.id, c.name));

  sales.forEach(s => {
    const i = idxOf(toMs(s.date ?? s.createdAt));
    if (i < 0) return;
    D.sales[i] += saleTotal(s);
    D.paidIn[i] += Math.min(salePaid(s), saleTotal(s) || salePaid(s));
    let saleCost = 0;
    (s.items || []).forEach((item: any) => {
      const prod = prodById.get(item.productId) || prodByName.get(item.name);
      const f = itemFigures(item, prod);
      saleCost += f.cost;
      const pname = item.name || prod?.name || 'Product';
      productRevenue.set(pname, (productRevenue.get(pname) || 0) + f.revenue);
      productProfit.set(pname, (productProfit.get(pname) || 0) + (f.revenue - f.cost));
      const cat = prod?.category || 'General';
      categoryRevenue.set(cat, (categoryRevenue.get(cat) || 0) + f.revenue);
    });
    D.cogs[i] += saleCost;
    const cname = s.customerName || (s.customerId ? contactName.get(s.customerId) : '') || 'Walk-in Customer';
    customerRevenue.set(cname, (customerRevenue.get(cname) || 0) + saleTotal(s));
  });
  purchases.forEach(p => {
    const i = idxOf(toMs(p.date));
    if (i < 0) return;
    D.purchases[i] += num(p.totalAmount);
    D.paidOut[i] += Math.min(num(p.totalPaid ?? p.amountPaid), num(p.totalAmount) || num(p.totalPaid ?? p.amountPaid));
  });
  const docExpenseBucket = new Map<string, number>();
  expenseDocs.forEach(e => {
    const i = idxOf(toMs(e.date ?? e.createdAt));
    if (i < 0) return;
    D.expenses[i] += num(e.amount);
    D.paidOut[i] += num(e.amount);
    const b = expenseBucket(accByKey.get(e.accountId)?.name || e.description || '');
    docExpenseBucket.set(b, (docExpenseBucket.get(b) || 0) + num(e.amount));
  });

  // ── per-period rows ──────────────────────────────────────────
  const period: PeriodRow[] = buckets.map((b, i) => {
    const revenue = hasLedgerPL ? L.revenue[i] : D.sales[i];
    const cogs = hasLedgerPL ? L.cogs[i] : D.cogs[i];
    const opex = hasLedgerPL ? L.opex[i] : D.expenses[i];
    const expenses = cogs + opex;
    const grossProfit = revenue - cogs;
    const profit = revenue - expenses;
    return {
      name: b.label,
      revenue: r2(revenue),
      cogs: r2(cogs),
      grossProfit: r2(grossProfit),
      expenses: r2(expenses),
      profit: r2(profit),
      salesDocs: r2(D.sales[i]),
      purchasesDocs: r2(D.purchases[i]),
      cashIn: r2(hasLedgerCash ? L.cashIn[i] : D.paidIn[i]),
      cashOut: r2(hasLedgerCash ? L.cashOut[i] : D.paidOut[i]),
      grossMargin: revenue > 0 ? r2(((revenue - cogs) / revenue) * 100) : null,
      netMargin: revenue > 0 ? r2((profit / revenue) * 100) : null,
    };
  });

  // ── expense breakdown ────────────────────────────────────────
  const breakdownSrc = new Map<string, number>(hasLedgerPL ? ledgerExpenseByBucket : docExpenseBucket);
  if (!hasLedgerPL) {
    const totalCogs = D.cogs.reduce((s, v) => s + v, 0);
    if (totalCogs > 0) breakdownSrc.set('Cost of Goods Sold (COGS)', (breakdownSrc.get('Cost of Goods Sold (COGS)') || 0) + totalCogs);
  }
  const expenseBreakdown = EXPENSE_ORDER
    .map(name => ({ name, value: r2(breakdownSrc.get(name) || 0) }))
    .filter(x => x.value > 0);

  // ── receivables / payables / aging (position as of today) ────
  const arAcc = accounts.find(a => String(a.type).toLowerCase() === 'asset' && (a.code === '1100' || (a.name || '').toLowerCase().includes('receivable')));
  const apAcc = accounts.find(a => String(a.type).toLowerCase() === 'liability' && (a.code === '2000' || (/payable/i.test(a.name || '') && !/tax|loan/i.test(a.name || ''))));
  const unpaidSales = sales.filter(s => saleDue(s) > 0);
  const docReceivables = unpaidSales.reduce((sum, s) => sum + saleDue(s), 0);
  const docPayables = purchases.reduce((sum, p) => sum + purchaseDue(p), 0);
  const receivables = arAcc && num(arAcc.balance) !== 0 ? num(arAcc.balance) : docReceivables;
  const payables = apAcc && num(apAcc.balance) !== 0 ? num(apAcc.balance) : docPayables;

  const aging = [0, 0, 0, 0, 0];
  if (unpaidSales.length) {
    unpaidSales.forEach(s => {
      const dueAt = toMs(s.dueDate ?? s.date ?? s.createdAt);
      const past = Number.isFinite(dueAt) ? Math.floor((now - dueAt) / DAY) : 0;
      aging[agingIndex(past)] += saleDue(s);
    });
  } else {
    contacts.filter(c => c.type === 'customer' || !c.type).forEach(c => {
      const bal = num(c.balance ?? c.openingReceivable);
      if (bal <= 0) return;
      const since = toMs(c.createdAt);
      aging[agingIndex(Number.isFinite(since) ? Math.floor((now - since) / DAY) : 0)] += bal;
    });
  }

  // ── inventory ────────────────────────────────────────────────
  const qtyOf = (p: Product) => num(p.stockLevel ?? p.openingQty);
  const invByCat = new Map<string, number>();
  products.forEach(p => {
    const v = qtyOf(p) * num(p.cost);
    if (v > 0) invByCat.set(p.category || 'General', (invByCat.get(p.category || 'General') || 0) + v);
  });
  const stockQtyVsValue = products
    .map(p => ({ name: p.name || 'Product', x: qtyOf(p), y: r2(qtyOf(p) * num(p.cost)) }))
    .filter(p => p.x > 0 && p.y > 0)
    .sort((a, b) => b.y - a.y)
    .slice(0, 80);
  const costVsPrice = products
    .filter(p => num(p.cost) > 0 && num(p.price) > 0)
    .map(p => ({ name: p.name || 'Product', x: num(p.cost), y: num(p.price) }))
    .slice(0, 80);

  // ── KPI trend: totals that match the charts + fine-grained sparkline series ──
  const periodTotals = period.reduce((acc, p) => ({
    revenue: acc.revenue + p.revenue,
    cogs: acc.cogs + p.cogs,
    grossProfit: acc.grossProfit + p.grossProfit,
    expenses: acc.expenses + p.expenses,
    profit: acc.profit + p.profit,
    cashIn: acc.cashIn + p.cashIn,
    cashOut: acc.cashOut + p.cashOut,
  }), { revenue: 0, cogs: 0, grossProfit: 0, expenses: 0, profit: 0, cashIn: 0, cashOut: 0 });

  const spanDays = Math.max(1, Math.round((rangeEnd - rangeStart) / DAY));
  const stepDays = spanDays <= 31 ? 1 : Math.ceil(spanDays / 30);
  const points = Math.max(2, Math.ceil(spanDays / stepDays));
  const hasPrev = input.timeframe !== 'all';
  const fineStart = hasPrev ? rangeStart - points * stepDays * DAY : rangeStart;
  const fineCount = hasPrev ? points * 2 : points;
  const fine = Array.from({ length: fineCount }, (_, i) => ({ start: fineStart + i * stepDays * DAY, end: fineStart + (i + 1) * stepDays * DAY }));
  const fineIdx = (t: number) => {
    if (!(t >= fine[0].start && t < fine[fine.length - 1].end)) return -1;
    return Math.min(fine.length - 1, Math.floor((t - fine[0].start) / (stepDays * DAY)));
  };
  const F = { rev: fine.map(() => 0), exp: fine.map(() => 0), cin: fine.map(() => 0), cout: fine.map(() => 0) };
  if (hasLedgerPL || hasLedgerCash) {
    entries.forEach(entry => {
      const i = fineIdx(toMs(entry.date));
      if (i < 0) return;
      let liquidNet = 0;
      (entry.lines || []).forEach(line => {
        const acc = accByKey.get(line.accountId) || accByKey.get((line as any).accountCode);
        if (!acc) return;
        const debit = num(line.debit), credit = num(line.credit);
        const kind = classifyAccount(acc);
        if (kind === 'income') F.rev[i] += credit - debit;
        else if (kind === 'cogs' || kind === 'expense') F.exp[i] += debit - credit;
        else if (kind === 'liquid') liquidNet += debit - credit;
      });
      if (liquidNet > 0) F.cin[i] += liquidNet; else if (liquidNet < 0) F.cout[i] += -liquidNet;
    });
  }
  if (!hasLedgerPL) { F.rev.fill(0); F.exp.fill(0); }
  if (!hasLedgerCash) { F.cin.fill(0); F.cout.fill(0); }
  if (!hasLedgerPL || !hasLedgerCash) {
    sales.forEach(s => {
      const i = fineIdx(toMs(s.date ?? s.createdAt));
      if (i < 0) return;
      if (!hasLedgerPL) {
        F.rev[i] += saleTotal(s);
        let saleCost = 0;
        (s.items || []).forEach((item: any) => {
          const prod = prodById.get(item.productId) || prodByName.get(item.name);
          saleCost += itemFigures(item, prod).cost;
        });
        F.exp[i] += saleCost;
      }
      if (!hasLedgerCash) F.cin[i] += Math.min(salePaid(s), saleTotal(s) || salePaid(s));
    });
    purchases.forEach(p => {
      const i = fineIdx(toMs(p.date));
      if (i < 0) return;
      if (!hasLedgerCash) F.cout[i] += Math.min(num(p.totalPaid ?? p.amountPaid), num(p.totalAmount) || num(p.totalPaid ?? p.amountPaid));
    });
    expenseDocs.forEach(e => {
      const i = fineIdx(toMs(e.date ?? e.createdAt));
      if (i < 0) return;
      if (!hasLedgerPL) F.exp[i] += num(e.amount);
      if (!hasLedgerCash) F.cout[i] += num(e.amount);
    });
  }
  const cur = hasPrev ? points : 0; // index where the selected window starts inside `fine`
  const slice = (a: number[], from: number, to: number) => a.slice(from, to);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const curRev = slice(F.rev, cur, fineCount), curExp = slice(F.exp, cur, fineCount);
  const kpi: KpiTrend = {
    totals: {
      revenue: r2(periodTotals.revenue),
      cogs: r2(periodTotals.cogs),
      grossProfit: r2(periodTotals.grossProfit),
      expenses: r2(periodTotals.expenses),
      profit: r2(periodTotals.profit),
      cashIn: r2(periodTotals.cashIn),
      cashOut: r2(periodTotals.cashOut),
    },
    previous: hasPrev ? {
      revenue: r2(sum(slice(F.rev, 0, points))),
      expenses: r2(sum(slice(F.exp, 0, points))),
      profit: r2(sum(slice(F.rev, 0, points)) - sum(slice(F.exp, 0, points))),
      cashNet: r2(sum(slice(F.cin, 0, points)) - sum(slice(F.cout, 0, points))),
    } : null,
    revenue: curRev.map(v => ({ v: r2(v) })),
    expenses: curExp.map(v => ({ v: r2(v) })),
    profit: curRev.map((v, i) => ({ v: r2(v - curExp[i]) })),
    cashNet: slice(F.cin, cur, fineCount).map((v, i) => r2(v - F.cout[cur + i])),
    rangeStart, rangeEnd,
  };

  return {
    usingLedger: hasLedgerPL,
    kpi,
    period,
    receivablesVsPayables: [{ name: 'Outstanding balance', receivables: r2(receivables), payables: r2(payables) }],
    receivablesAging: AGING_LABELS.map((name, i) => ({ name, value: r2(aging[i]) })),
    revenueByCategory: topN(categoryRevenue, input.topLimit ?? 8),
    topProducts: topN(productRevenue, input.topLimit ?? 7),
    grossProfitByProduct: topN(productProfit, input.topLimit ?? 7),
    customerContribution: topN(customerRevenue, input.topLimit ?? 7),
    expenseBreakdown,
    inventoryByCategory: topN(invByCat, input.topLimit ?? 8),
    stockQtyVsValue,
    costVsPrice,
  };
}
