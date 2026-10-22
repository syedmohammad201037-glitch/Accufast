import { TOOLS } from '../ai/registry';
import { describe, it, expect } from 'vitest';
import { TOOL_MAP } from '../ai/registry';
import type { TenantSnapshot as _TS } from '../ai/types';
import { parsePeriod, previousPeriod, defaultPeriod } from '../ai/period';
import { plan } from '../ai/router';
import { verifyNarrative } from '../ai/verify';
import { MemoryStore, MemoryBackend, parseMemoryCommand } from '../ai/memory';
import type { TenantSnapshot, ToolContext } from '../ai/types';

const NOW = new Date(2026, 9, 17, 12); // 17 Oct 2026
const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 10).toISOString();

import { ALL_COLLECTION_NAMES, resolveCollection, excludedMention } from '../ai/collections';
const EXTRA = { stockMovements: [], warehouses: [], branches: [], departments: [], attendance: [], auditLogs: [], estimates: [], recurringInvoices: [], purchaseOrders: [], extra: {}, loaded: ALL_COLLECTION_NAMES };
const snap: TenantSnapshot = {
  ...EXTRA, tenantId: 't1', loadedAt: 0, unavailable: [],
  accounts: [
    { id: 'cash', name: 'Cash in Hand', code: '1001', type: 'asset', assetClass: 'current', balance: 5000 },
    { id: 'ar', name: 'Accounts Receivable', code: '1100', type: 'asset', assetClass: 'current', balance: 700 },
    { id: 'ap', name: 'Accounts Payable', code: '2000', type: 'liability', balance: 1000 },
    { id: 'cap', name: 'Owner Capital', code: '3000', type: 'equity', balance: 3000 },
    { id: 'sales', name: 'Sales', code: '4000', type: 'income', balance: 1500 },
    { id: 'cogs', name: 'Cost of Goods Sold', code: '5500', type: 'expense', balance: 600 },
    { id: 'rent', name: 'Rent Expense', code: '5900', type: 'expense', balance: 200 },
  ],
  journalEntries: [
    { id: 'j1', status: 'posted', date: d(2026, 10, 5), description: 'sale', lines: [{ accountId: 'cash', debit: 1000, credit: 0 }, { accountId: 'sales', debit: 0, credit: 1000 }] },
    { id: 'j2', status: 'posted', date: d(2026, 10, 6), description: 'cogs', lines: [{ accountId: 'cogs', debit: 400, credit: 0 }, { accountId: 'cash', debit: 0, credit: 400 }] },
    { id: 'j3', status: 'posted', date: d(2026, 10, 7), description: 'rent', lines: [{ accountId: 'rent', debit: 200, credit: 0 }, { accountId: 'cash', debit: 0, credit: 200 }] },
    { id: 'j4', status: 'posted', date: d(2026, 9, 10), description: 'sep sale', lines: [{ accountId: 'ar', debit: 500, credit: 0 }, { accountId: 'sales', debit: 0, credit: 500 }] },
    { id: 'j5', status: 'voided', isVoided: true, date: d(2026, 10, 8), description: 'void', lines: [{ accountId: 'cash', debit: 9999, credit: 0 }, { accountId: 'sales', debit: 0, credit: 9999 }] },
    { id: 'j6', status: 'posted', date: d(2026, 10, 9), description: 'broken', lines: [{ accountId: 'cash', debit: 50, credit: 0 }] },
  ],
  sales: [
    { id: 's1', date: d(2026, 10, 5), invoiceNumber: 'INV-1', customerName: 'Ahmed Traders', totalAmount: 1000, paymentStatus: 'paid', items: [{ productId: 'p1', name: 'Widget', quantity: 10, price: 100, subtotal: 1000, cost: 40 }] },
    { id: 's2', date: d(2026, 9, 10), invoiceNumber: 'INV-0', customerName: 'Bilal Store', totalAmount: 700, paymentStatus: 'partial', amountDue: 700, dueDate: d(2026, 9, 20), items: [{ productId: 'p2', name: 'Gadget', quantity: 7, price: 100, subtotal: 700, cost: 60 }] },
  ],
  purchases: [], expenses: [],
  contacts: [{ id: 'c1', type: 'customer', name: 'Bilal Store', balance: 700 }, { id: 'c2', type: 'customer', name: 'Ahmed Traders', balance: 0 }],
  products: [{ id: 'p1', name: 'Widget', sku: 'W', stockLevel: 0, cost: 40, minStock: 5 }, { id: 'p2', name: 'Gadget', sku: 'G', stockLevel: 3, cost: 60, minStock: 5 }, { id: 'p3', name: 'Gizmo', sku: 'Z', stockLevel: 20, cost: 10 }],
  payments: [], budgets: [], employees: [], payroll: [], fixedAssets: [], salesReturns: [], purchaseReturns: [],
};

const fmt = (n: number) => `Rs ${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const ctx = (over: Partial<ToolContext> = {}): ToolContext => ({ data: snap, currency: 'PKR', fmt, period: { ...parsePeriod('this month', NOW)!, end: NOW }, limit: 5, now: NOW, ...over });
const run = (name: string, over: Partial<ToolContext> = {}) => TOOL_MAP.get(name)!.run(ctx(over));

describe('period parsing', () => {
  it('handles English and Roman Urdu', () => {
    expect(parsePeriod('profit this month', NOW)!.label).toMatch(/October 2026/);
    expect(parsePeriod('pichle mahine ki sale', NOW)!.label).toMatch(/September 2026/);
    expect(parsePeriod('sales in august', NOW)!.label).toMatch(/August 2026/);
    expect(parsePeriod('last 7 days', NOW)!.label).toBe('Last 7 days');
    expect(parsePeriod('may I see profit', NOW)).toBeNull(); // "may" is not the month here
    expect(parsePeriod('hello', NOW)).toBeNull();
  });
  it('previous period of a full month is the previous calendar month', () => {
    expect(previousPeriod(parsePeriod('last month', NOW)!).label).toMatch(/August 2026/);
  });
});

describe('tools use only real data', () => {
  it('P&L comes from posted journal entries, ignoring voided ones', () => {
    const r = run('profit_loss');
    const f = Object.fromEntries(r.facts.map(x => [x.label, x.value]));
    expect(f['Revenue']).toBe(1000);       // voided 9999 excluded, September excluded
    expect(f['COGS']).toBe(400);
    expect(f['Operating expenses']).toBe(200);
    expect(f['Net profit']).toBe(400);
    expect(r.chart?.type).toBe('waterfall');
  });
  it('compare_periods computes real deltas', () => {
    const r = run('compare_periods');
    expect(r.table!.rows[0]).toMatchObject({ metric: 'Revenue', current: 1000, previous: 500, change: 500, changePct: 100 });
  });
  it('sales_trend totals invoices in the period', () => {
    const r = run('sales_trend');
    expect(r.facts.find(f => f.label === 'Total sales')!.value).toBe(1000);
  });
  it('receivables aging finds the overdue customer', () => {
    const r = run('receivables_aging');
    expect(r.facts.find(f => f.label === 'Total outstanding')!.value).toBe(700);
    expect(r.table!.rows[0].name).toBe('Bilal Store');
  });
  it('cash position reads liquid accounts', () => {
    expect(run('cash_position').facts[0].value).toBe(5000);
  });
  it('balance sheet reports the imbalance instead of hiding it', () => {
    const r = run('balance_sheet'); // 5700 assets vs 1000+3000+(1500-800)=4700
    expect(r.facts.find(f => f.label === 'Difference')!.value).toBe(1000);
    expect(r.warnings.join(' ')).toMatch(/differ/);
  });
  it('inventory flags out-of-stock and low items', () => {
    const r = run('inventory_status');
    expect(r.facts.find(f => f.label === 'Out of stock')!.value).toBe(1);
    expect(r.facts.find(f => f.label === 'Low stock')!.value).toBe(1);
  });
  it('ledger health detects the unbalanced entry', () => {
    const r = run('ledger_health');
    expect(r.facts.find(f => f.label === 'Unbalanced')!.value).toBe(1);
  });
  it('contact lookup matches real names only', () => {
    const ok = run('contact_lookup', { entity: 'how much does Bilal owe me' });
    expect(ok.ok).toBe(true); expect(ok.facts[0].value).toBe(700);
    const none = run('contact_lookup', { entity: 'how much does Zubair owe me' });
    expect(none.ok).toBe(false);
  });
  it('empty periods answer honestly instead of inventing', () => {
    const r = run('sales_trend', { period: parsePeriod('in january 2020', NOW)! });
    expect(r.ok).toBe(false); expect(r.summary).toMatch(/won't guess/);
  });
  it('reports unreadable collections', () => {
    const r = TOOL_MAP.get('cash_position')!.run(ctx({ data: { ...snap, unavailable: ['accounts'] } }));
    expect(r.warnings.join(' ')).toMatch(/accounts/);
  });
});

describe('router', () => {
  const p = (t: string, lastTool?: string) => plan({ text: t, snap, lastTool });
  it('maps English and Roman Urdu questions', () => {
    expect(p('what is my profit this month').calls[0].tool).toBe('profit_loss');
    expect(p('is mahine ka munafa kitna hai').calls[0].tool).toBe('profit_loss');
    expect(p('who owes me money').calls[0].tool).toBe('receivables_aging');
    expect(p('kitna cash hai').calls[0].tool).toBe('cash_position');
    expect(p('show top 5 products').calls[0].tool).toBe('top_products');
  });
  it('routes named customers to the lookup tool', () => {
    expect(p('how much does Bilal owe me').calls[0].tool).toBe('contact_lookup');
  });
  it('supports compound questions and follow-ups', () => {
    expect(p('show profit and cash balance').calls.map(c => c.tool).sort()).toEqual(['cash_position', 'profit_loss']);
    expect(p('and last month?', 'sales_trend').calls[0].tool).toBe('sales_trend');
  });
  it('refuses to guess on unrelated input', () => {
    expect(p('tell me a joke about cats').calls.length).toBe(0);
  });
});

describe('anti-hallucination gate', () => {
  const r = run('profit_loss');
  it('accepts text that reuses real numbers', () => {
    expect(verifyNarrative('Net profit is Rs 400, a 40% margin.', [r]).ok).toBe(true);
  });
  it('rejects invented numbers', () => {
    const v = verifyNarrative('Profit grew 37% to Rs 1,234,567.', [r]);
    expect(v.ok).toBe(false); expect(v.unknown.length).toBeGreaterThan(0);
  });
});

describe('memory', () => {
  const mem = () => new MemoryStore(new MemoryBackend());
  it('stores, dedupes, recalls and forgets', async () => {
    const m = mem();
    await m.add('fact', 'My fiscal year starts in July', 0.9);
    const again = await m.add('fact', 'my fiscal year starts in july', 0.9);
    expect(again.created).toBe(false);
    await m.add('fact', 'Our main supplier is ABC Traders', 0.8);
    const hit = await m.recall('which supplier do we mainly use', 1);
    expect(hit[0]?.text).toMatch(/ABC/);
    expect((await m.forget('ABC Traders')).length).toBe(1);
    expect((await m.list(['fact'])).length).toBe(1);
  });
  it('prunes low-value episodes but never facts', async () => {
    const m = new MemoryStore(new MemoryBackend(), 5);
    await m.add('fact', 'keep me forever', 1);
    for (let i = 0; i < 12; i++) await m.add('episode', `episode number ${i} about topic${i}`, 0.1);
    expect((await m.list(['episode'])).length).toBe(5);
    expect((await m.list(['fact'])).length).toBe(1);
  });
  it('keeps conversations per thread', async () => {
    const m = mem(); const t = await m.createThread('x');
    await m.saveMessage({ threadId: t.id, role: 'user', text: 'hi' });
    expect((await m.loadMessages(t.id)).length).toBe(1);
    await m.deleteThread(t.id); expect((await m.listThreads()).length).toBe(0);
  });
  it('parses memory commands in English and Roman Urdu', () => {
    expect(parseMemoryCommand('remember that rent is due on the 5th')).toMatchObject({ type: 'remember' });
    expect(parseMemoryCommand('yaad rakho ke mera accountant Ali hai')).toMatchObject({ type: 'remember' });
    expect(parseMemoryCommand('forget the rent thing')).toMatchObject({ type: 'forget' });
    expect(parseMemoryCommand('what do you remember about me')).toMatchObject({ type: 'list' });
    expect(parseMemoryCommand('what is my profit')).toBeNull();
  });
});


/* ───────────────────────── prediction ───────────────────────── */
import { forecastSeries, winsorize } from '../ai/forecast';
import { parseHorizon, isPredictive } from '../ai/period';

const ACC = snap.accounts;
/** n complete months before Oct 2026, one entry/month: revenue = base + slope*i, cogs 40%, opex fixed */
function monthlyBooks(n: number, base = 10000, slope = 500, opex = 2000): TenantSnapshot {
  const entries: any[] = [];
  for (let i = 0; i < n; i++) {
    const dt = new Date(2026, 9 - n + i, 10, 10).toISOString(); // oldest first, newest = Sep 2026
    const rev = base + slope * i;
    entries.push({ id: `r${i}`, status: 'posted', date: dt, lines: [{ accountId: 'cash', debit: rev, credit: 0 }, { accountId: 'sales', debit: 0, credit: rev }] });
    entries.push({ id: `c${i}`, status: 'posted', date: dt, lines: [{ accountId: 'cogs', debit: rev * 0.4, credit: 0 }, { accountId: 'cash', debit: 0, credit: rev * 0.4 }] });
    entries.push({ id: `o${i}`, status: 'posted', date: dt, lines: [{ accountId: 'rent', debit: opex, credit: 0 }, { accountId: 'cash', debit: 0, credit: opex }] });
  }
  return { ...snap, journalEntries: entries, sales: [], accounts: ACC };
}
const runOn = (name: string, data: TenantSnapshot, over: Partial<ToolContext> = {}) => TOOL_MAP.get(name)!.run(ctx({ data, ...over }));

describe('forecast math', () => {
  it('extrapolates a clean linear trend closely and the band contains the truth', () => {
    const y = Array.from({ length: 18 }, (_, i) => 10000 + 500 * i);
    const f = forecastSeries(y, 3, { nonNegative: true })!;
    expect(f.model).not.toMatch(/Recent average/);
    expect(Math.abs(f.point[0] - 19000) / 19000).toBeLessThan(0.05);
    expect(f.lo[0]).toBeLessThanOrEqual(19000); expect(f.hi[0]).toBeGreaterThanOrEqual(19000);
    expect(f.quality).toBe('high');
  });
  it('widens the band with the horizon and never returns negatives for revenue', () => {
    const f = forecastSeries([100, 80, 60, 40, 20, 10, 5], 4, { nonNegative: true })!;
    expect(f.hi[3] - f.lo[3]).toBeGreaterThanOrEqual(f.hi[0] - f.lo[0]);
    f.lo.concat(f.point).forEach(v => expect(v).toBeGreaterThanOrEqual(0));
  });
  it('refuses when history is too short', () => { expect(forecastSeries([1, 2, 3], 2)).toBeNull(); });
  it('winsorize caps one-off spikes', () => {
    const w = winsorize([10, 11, 9, 10, 12, 10, 9, 5000]);
    expect(w.capped).toBe(1); expect(Math.max(...w.values)).toBeLessThan(100);
  });
  it('picks a seasonal model when 2 years show a clear annual pattern', () => {
    const y = Array.from({ length: 36 }, (_, i) => 1000 + (i % 12 === 11 ? 2000 : 0) + (i % 12 === 5 ? -500 : 0));
    const f = forecastSeries(y, 12)!;
    expect(f.model).toMatch(/Seasonal/);
    expect(f.point[11]).toBeGreaterThan(f.point[0] * 2);
  });
});

describe('prediction tools', () => {
  it('forecast_revenue gives expected value with range and method, from the ledger', () => {
    const r = runOn('forecast_revenue', monthlyBooks(18), { horizon: { unit: 'month', n: 3 } });
    expect(r.ok).toBe(true);
    const next = r.facts.find(f => f.label === 'Next month (expected)')!.value!;
    expect(Math.abs(next - 19000) / 19000).toBeLessThan(0.06);
    expect(r.table!.rows.length).toBe(3);
    expect(r.summary).toMatch(/Method:/); expect(r.warnings.join(' ')).toMatch(/cannot know/);
  });
  it('refuses to forecast with too little history instead of inventing', () => {
    const r = runOn('forecast_revenue', monthlyBooks(2));
    expect(r.ok).toBe(false); expect(r.summary).toMatch(/can't forecast/);
  });
  it('forecast_profit combines revenue, cogs and opex', () => {
    const r = runOn('forecast_profit', monthlyBooks(18));
    const p = r.facts.find(f => f.label === 'Next month profit')!.value!;
    expect(Math.abs(p - (19000 * 0.6 - 2000)) / 15000).toBeLessThan(0.08); // 9,400 expected
  });
  it('forecast_cash projects the balance and flags a cash-out', () => {
    const entries: any[] = [];
    for (let w = 1; w <= 14; w++) { const dt = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - w * 7 - 1, 10).toISOString();
      entries.push({ id: `w${w}`, status: 'posted', date: dt, lines: [{ accountId: 'rent', debit: 500, credit: 0 }, { accountId: 'cash', debit: 0, credit: 500 }] }); } // burn 500/week
    const data: TenantSnapshot = { ...snap, journalEntries: entries, accounts: ACC.map(a => a.id === 'cash' ? { ...a, balance: 2000 } : a) };
    const r = runOn('forecast_cash', data, { horizon: { unit: 'week', n: 8 } });
    expect(r.ok).toBe(true);
    expect(r.summary).toMatch(/negative around week|lasts about/);
    expect(r.facts.find(f => f.label === 'Runway (weeks)')!.value).toBe(4); // 2000 / 500
  });
  it('stockout_forecast computes days left from real sales speed', () => {
    const sales = Array.from({ length: 30 }, (_, i) => ({ id: `s${i}`, date: new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() - i - 1).toISOString(), totalAmount: 30, items: [{ productId: 'p9', name: 'Fast item', quantity: 3, price: 10, subtotal: 30 }] }));
    const data: TenantSnapshot = { ...snap, sales, products: [{ id: 'p9', name: 'Fast item', stockLevel: 24, cost: 5, minStock: 5 }] };
    const r = runOn('stockout_forecast', data);
    const row = r.table!.rows[0];
    expect(row.name).toBe('Fast item'); expect(row.perDay).toBeCloseTo(3, 0); expect(row.daysLeft).toBeLessThan(10); expect(row.status).toBe('Reorder soon');
  });
  it('anomaly_scan flags a sudden expense spike only', () => {
    const books = monthlyBooks(8, 10000, 0, 2000);
    const last = books.journalEntries.filter(e => e.id.startsWith('o')).pop()!; last.lines[0].debit = 9000; last.lines[1].credit = 9000;
    const r = runOn('anomaly_scan', books);
    expect(r.table!.rows.map((x: any) => x.account)).toEqual(['Rent Expense']);
    expect(r.table!.rows[0].direction).toBe('Higher');
  });
  it('data_explorer reaches any collection and filters honestly', () => {
    const e1 = runOn('data_explorer', snap, { entity: 'how many products do I have' });
    expect(e1.facts[0].value).toBe(3);
    const e2 = runOn('data_explorer', snap, { entity: 'list sales for Bilal' });
    expect(e2.facts[0].value).toBe(1);
    const e3 = runOn('data_explorer', { ...snap, unavailable: ['auditLogs'] }, { entity: 'show audit logs' });
    expect(e3.ok).toBe(false);
    expect(runOn('data_explorer', snap, { entity: 'banana smoothie' }).ok).toBe(false);
  });
});

describe('predictive routing', () => {
  const p = (t: string) => plan({ text: t, snap }).calls.map(c => c.tool);
  it('sends future questions to forecasts and present ones to reports', () => {
    expect(p('predict my sales for next month')).toEqual(['forecast_revenue']);
    expect(p('show my sales')).toEqual(['sales_trend']);
    expect(p('will I run out of cash')).toEqual(['forecast_cash']);
    expect(p('which products will run out soon')).toEqual(['stockout_forecast']);
    expect(p('agle mahine ka munafa kitna hoga')).toEqual(['forecast_profit']);
    expect(p('what is my profit this month')).toEqual(['profit_loss']);
  });
  it('subject-less prediction gives profit and cash outlook', () => {
    expect(p('predict the future of my business').sort()).toEqual(['forecast_cash', 'forecast_profit']);
  });
  it('routes counting questions to the explorer', () => {
    expect(p('how many invoices do I have')).toEqual(['data_explorer']);
    expect(p('anything unusual in my expenses')).toEqual(['anomaly_scan']);
  });
  it('parses horizons', () => {
    expect(parseHorizon('next 3 months')).toEqual({ unit: 'month', n: 3 });
    expect(parseHorizon('next quarter')).toEqual({ unit: 'month', n: 3 });
    expect(parseHorizon('agle 2 hafte')).toEqual({ unit: 'week', n: 2 });
    expect(isPredictive('what is my profit')).toBe(false);
  });
});

describe('receivables match the Receivables page (contact balances, not just invoices)', () => {
  const paidOnly: TenantSnapshot = {
    ...snap,
    sales: [{ id: 'p1', date: d(2026, 10, 1), totalAmount: 500, paymentStatus: 'paid', customerName: 'Ahmed Traders' }], // every invoice is paid
    contacts: [
      { id: 'c1', type: 'customer', name: 'Bilal Store', balance: 600000 },
      { id: 'c2', type: 'customer', name: 'Ahmed Traders', balance: 9749 },
      { id: 'c3', type: 'customer', name: 'Settled Co', balance: 0 },
      { id: 'c4', type: 'supplier', name: 'ABC Supplies', balance: 40000 },
      { id: 'c5', type: 'customer', name: 'Deleted', balance: 999, isDeleted: true },
    ],
  };
  it('totals customer balances even when no invoice is open', () => {
    const r = runOn('receivables_aging', paidOnly);
    expect(r.facts.find(f => f.label === 'Total outstanding')!.value).toBe(609749);
    expect(r.facts.find(f => f.label === 'Not tied to an invoice')!.value).toBe(609749);
    expect(r.summary).not.toMatch(/Nothing outstanding/);
    expect(r.table!.rows[0].name).toBe('Bilal Store');
  });
  it('payables use supplier balances', () => {
    expect(runOn('payables_aging', paidOnly).facts.find(f => f.label === 'Total outstanding')!.value).toBe(40000);
  });
  it('ages like the Aging Report page and warns when ledger AR differs', () => {
    const r = runOn('receivables_aging', { ...paidOnly, sales: [{ id: 'o1', customerId: 'c1', customerName: 'Bilal Store', date: d(2026, 6, 1), totalAmount: 1000, totalPaid: 0, paymentStatus: 'unpaid' }], accounts: ACC });
    const f = (l: string) => r.facts.find(x => x.label === l)!.value;
    expect(f('90+ days')).toBe(1000);                 // invoice is ~138 days old
    expect(f('0–30 days')).toBe(599000 + 9749);       // unexplained balance goes to 0–30 (page rule) + Ahmed with no invoices
    expect(f('Not tied to an invoice')).toBe(608749);
    expect(r.warnings.join(' ')).toMatch(/Accounts Receivable ledger account/);
  });
  it('contact lookup headlines the contact balance', () => {
    const r = runOn('contact_lookup', paidOnly, { entity: 'how much does Bilal owe me' });
    expect(r.facts[0].value).toBe(600000);
  });
});

/* ─────────── parity with the app's own pages ─────────── */
import { computeDashboardAnalytics } from '../lib/dashboard-analytics';
import { computePnL, computePnLBalances, dashboardFor } from '../ai/finance';
import { calculateOwnersEquity } from '../lib/equity-utils';

describe('parity: Dashboard engine', () => {
  const periods = ['this month', 'last month', 'last 90 days', 'this year'];
  for (const books of [['fixture', () => snap], ['18 months', () => monthlyBooks(18)]] as const) {
    it(`P&L totals equal computeDashboardAnalytics (${books[0]})`, () => {
      const data = (books[1] as () => TenantSnapshot)();
      for (const p of periods) {
        const per = { ...parsePeriod(p, NOW)!, end: parsePeriod(p, NOW)!.end > NOW ? NOW : parsePeriod(p, NOW)!.end };
        const mine = computePnL(data, per);
        const dash = computeDashboardAnalytics({ accounts: data.accounts, entries: data.journalEntries, sales: data.sales, purchases: data.purchases, expenses: data.expenses, products: data.products, contacts: data.contacts, timeframe: 'custom', range: { start: per.start.getTime(), end: per.end.getTime() + 1 }, now: NOW.getTime() } as any);
        expect(mine.revenue).toBe(dash.kpi.totals.revenue);
        expect(mine.cogs).toBe(dash.kpi.totals.cogs);
        expect(r2c(mine.cogs + mine.opex)).toBe(dash.kpi.totals.expenses);
        expect(mine.netProfit).toBe(dash.kpi.totals.profit);
      }
    });
  }
  it('line items add up to the totals (ledger mode)', () => {
    const pl = computePnL(monthlyBooks(6), { ...parsePeriod('this year', NOW)!, end: NOW });
    expect(r2c(pl.income.reduce((a, b) => a + b.value, 0))).toBe(pl.revenue);
    expect(r2c(pl.expenseLines.reduce((a, b) => a + b.value, 0))).toBe(pl.opex);
  });
  it('top products / customers equal the Dashboard lists', () => {
    const data: TenantSnapshot = { ...snap, journalEntries: [] };
    const per = { ...parsePeriod('this year', NOW)!, end: NOW };
    const dash = dashboardFor(data, per, 50);
    const tp = runOn('top_products', data, { period: per, limit: 5 });
    expect(tp.table!.rows.map((r: any) => [r.name, r.revenue])).toEqual(dash.topProducts.slice(0, 5).map(x => [x.name, x.value]));
    const tc = runOn('top_customers', data, { period: per, limit: 5 });
    expect(tc.table!.rows.map((r: any) => [r.name, r.total])).toEqual(dash.customerContribution.slice(0, 5).map(x => [x.name, x.value]));
  });
  it('expense breakdown uses the Dashboard groups', () => {
    const r = runOn('expense_breakdown', monthlyBooks(6), { period: { ...parsePeriod('this year', NOW)!, end: NOW } });
    expect(r.table!.rows.map((x: any) => x.name)).toEqual(expect.arrayContaining(['Cost of Goods Sold (COGS)', 'Rent']));
  });
});
const r2c = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

describe('parity: Reports pages', () => {
  it('all-time P&L uses account balances like Reports → Profit & Loss', () => {
    const pl = computePnLBalances(snap);
    expect(pl.revenue).toBe(1500); expect(pl.cogs).toBe(600); expect(pl.opex).toBe(200); expect(pl.netProfit).toBe(700);
    const r = run('profit_loss', { period: { start: new Date(2000, 0, 1), end: NOW, label: 'All time', allTime: true } });
    expect(r.facts.find(f => f.label === 'Net profit')!.value).toBe(700);
    expect(r.sources.map(s => s.collection).join(' ')).toMatch(/Reports/);
  });
  it('balance sheet equals calculateOwnersEquity', () => {
    const eq = calculateOwnersEquity(snap.accounts as any, snap.journalEntries as any);
    const r = run('balance_sheet'); const f = (l: string) => r.facts.find(x => x.label === l)!.value;
    expect(f('Total assets')).toBe(r2c(eq.totalAssets)); expect(f('Liabilities')).toBe(r2c(eq.totalLiabilities)); expect(f('Equity')).toBe(r2c(eq.closingEquity));
  });
  it('trial balance uses the page rule (asset/expense = debit, others = credit)', () => {
    const r = run('trial_balance'); const f = (l: string) => r.facts.find(x => x.label === l)!.value;
    expect(f('Total debits')).toBe(5000 + 700 + 600 + 200);
    expect(f('Total credits')).toBe(1000 + 3000 + 1500);
  });
  it('cash position equals the Dashboard liquid accounts', () => { expect(run('cash_position').facts[0].value).toBe(5000); });
});

describe('parity: Inventory, Budgets, Payroll pages', () => {
  it('inventory uses the page rules: default minimum 5, raw valuation', () => {
    const data = { ...snap, products: [{ id: 'a', name: 'A', stockLevel: 5, cost: 10 }, { id: 'b', name: 'B', stockLevel: 6, cost: 10 }, { id: 'c', name: 'C', stockLevel: -2, cost: 10, minStockLevel: 3 }] };
    const r = runOn('inventory_status', data);
    expect(r.facts.find(f => f.label === 'Low stock')!.value).toBe(1);   // A: 0 < 5 ≤ default min 5
    expect(r.facts.find(f => f.label === 'Out of stock')!.value).toBe(1); // C
    expect(r.facts.find(f => f.label === 'Stock value (cost)')!.value).toBe(5 * 10 + 6 * 10 - 20); // negative stock is not clamped
  });
  it('budgets are yearly: whole-year ledger vs budget, expense and income signs', () => {
    const data: TenantSnapshot = { ...snap,
      budgets: [{ id: 'b1', accountId: 'rent', period: '2026', budgetAmount: 150 }, { id: 'b2', accountId: 'sales', period: '2026', budgetAmount: 5000 }, { id: 'b3', accountId: 'rent', period: '2025', budgetAmount: 1 }] };
    const r = runOn('budget_vs_actual', data);
    const rent = r.table!.rows.find((x: any) => x.name === 'Rent Expense'), sales = r.table!.rows.find((x: any) => x.name === 'Sales');
    expect(rent).toMatchObject({ budget: 150, actual: 200, variance: -50 });
    expect(sales).toMatchObject({ budget: 5000, actual: 1000 + 500 + 9999 * 0 });
    expect(r.table!.rows.length).toBe(2); // 2025 budget ignored
  });
  it('receivables "Overdue" follows the Receivables page rule', () => {
    const data: TenantSnapshot = { ...snap, contacts: [{ id: 'c1', type: 'customer', name: 'Old Debtor', balance: 800 }, { id: 'c2', type: 'customer', name: 'Fresh', balance: 300 }],
      sales: [{ id: 'x1', customerId: 'c1', date: d(2026, 8, 1), totalAmount: 800, paymentStatus: 'unpaid' }, { id: 'x2', customerId: 'c2', date: d(2026, 10, 12), totalAmount: 300, paymentStatus: 'unpaid' }] };
    const r = runOn('receivables_aging', data);
    expect(r.facts.find(f => f.label === 'Overdue (as Receivables page)')!.value).toBe(800);
  });
  it('payroll counts only status "active" employees', () => {
    const data: TenantSnapshot = { ...snap, employees: [{ id: 'e1', status: 'active', basicSalary: 1000, allowances: 100, deductions: 50 }, { id: 'e2', status: 'on_leave', basicSalary: 999 }, { id: 'e3', status: 'terminated', basicSalary: 999 }] };
    const r = runOn('payroll_summary', data);
    expect(r.facts.find(f => f.label === 'Active employees')!.value).toBe(1);
    expect(r.facts.find(f => f.label === 'Monthly net bill')!.value).toBe(1050);
  });
});

/* ─────────── reconciliation awareness ─────────── */
import { computeRebuild as _rebuild } from '../lib/ledger-rebuild';

describe('reconcile_check and drift warnings', () => {
  const consistent = (): TenantSnapshot => {
    const r = _rebuild({ accounts: snap.accounts, entries: snap.journalEntries, contacts: snap.contacts, sales: snap.sales, purchases: snap.purchases, payments: snap.payments });
    return { ...snap,
      accounts: snap.accounts.map(a => ({ ...a, balance: r.balances[a.id] || 0 })),
      contacts: snap.contacts.map(c => ({ ...c, balance: r.contactBalances[c.id] || 0 })) };
  };
  it('says everything matches when stored balances equal the books', () => {
    const tiny: TenantSnapshot = { ...snap, contacts: [], sales: [], purchases: [], payments: [],
      accounts: [{ id: 'cash', code: '1001', name: 'Cash in Hand', type: 'asset', balance: 100 }, { id: 'ar', code: '1100', name: 'Accounts Receivable', type: 'asset', balance: 0 }, { id: 'cap', code: '3000', name: 'Capital', type: 'equity', balance: 100 }],
      journalEntries: [{ id: 'j', status: 'posted', date: d(2026, 10, 1), lines: [{ accountId: 'cash', debit: 100, credit: 0 }, { accountId: 'cap', debit: 0, credit: 100 }] }] };
    const r = runOn('reconcile_check', tiny);
    expect(r.ok).toBe(true); expect(r.summary).toMatch(/^Everything matches/);
    expect(r.facts.find(f => f.label === 'Accounts off')!.value).toBe(0);
    // fixture: stored balances equal the books, but AR ledger (0) ≠ customers → explained, not hidden
    const fx = runOn('reconcile_check', consistent());
    expect(fx.summary).toMatch(/control accounts disagree/);
  });
  it('lists the drifted accounts and warns inside other answers', () => {
    const data = consistent(); data.accounts = data.accounts.map(a => (a.id === 'cash' ? { ...a, balance: a.balance + 250 } : a));
    const r = runOn('reconcile_check', data);
    expect(r.table!.rows[0]).toMatchObject({ kind: 'Account', diff: 250 });
    const cash = runOn('cash_position', data);
    expect(cash.warnings.join(' ')).toMatch(/Data check: stored balances differ/);
    expect(runOn('cash_position', consistent()).warnings.join(' ')).not.toMatch(/Data check/);
  });
  it('routes "why do my pages show different numbers" to the check', () => {
    expect(plan({ text: 'why do my pages show different numbers', snap }).calls[0].tool).toBe('reconcile_check');
    expect(plan({ text: 'chart of accounts does not match receivables', snap }).calls[0].tool).toBe('reconcile_check');
  });
});

/* ─────────── access to every collection ─────────── */
describe('collection registry', () => {
  it('resolves natural names to the right collection (longest alias wins)', () => {
    expect(resolveCollection('list purchase returns')!.name).toBe('purchaseReturns');
    expect(resolveCollection('how many payroll runs')!.name).toBe('payroll_runs');
    expect(resolveCollection('show stock movements')!.name).toBe('stockMovements');
    expect(resolveCollection('show audit logs')!.name).toBe('auditLogs');
    expect(resolveCollection('banana smoothie')).toBeNull();
  });
  it('knows what is deliberately off-limits', () => {
    expect(excludedMention('show me the api_keys')!.reason).toMatch(/secret/);
    expect(excludedMention('read chatMessages')!.reason).toMatch(/private/);
    expect(excludedMention('list patients')!.reason).toMatch(/health/);
    expect(ALL_COLLECTION_NAMES).not.toContain('api_keys');
    expect(ALL_COLLECTION_NAMES).toEqual(expect.arrayContaining(['journalEntries', 'stockMovements', 'payroll_runs', 'fixedAssets', 'auditLogs', 'warehouse_transfers', 'goods_received_notes']));
  });
});

describe('explorer, global search and overview', () => {
  const withExtra: TenantSnapshot = { ...snap, extra: { stock_adjustments: [{ id: 'a1', date: d(2026, 10, 3), reason: 'damaged', quantity: 4, apiToken: 'SECRET-123', password: 'x' }], projects: [{ id: 'pr1', name: 'Bilal Villa', budget: 5000 }] } };
  it('reads an on-demand collection and never shows secrets', () => {
    const r = runOn('data_explorer', withExtra, { entity: 'list stock adjustments' });
    expect(r.ok).toBe(true); expect(r.facts[0].value).toBe(1);
    expect(JSON.stringify(r)).not.toMatch(/SECRET-123|password/);
  });
  it('declines excluded collections with the reason', () => {
    const r = runOn('data_explorer', snap, { entity: 'show api_keys' });
    expect(r.ok).toBe(false); expect(r.summary).toMatch(/on purpose/);
  });
  it('respects role permissions per collection', () => {
    const r = runOn('data_explorer', snap, { entity: 'how many employees do we have', canUse: p => p !== 'payroll' });
    expect(r.ok).toBe(false); expect(r.summary).toMatch(/role does not have access/);
    expect(runOn('data_explorer', snap, { entity: 'how many employees do we have' }).ok).toBe(true);
  });
  it('global search finds a name across many collections', () => {
    const r = runOn('global_search', withExtra, { entity: 'search everywhere for Bilal' });
    const cols = r.table!.rows.map((x: any) => x.collection);
    expect(cols).toEqual(expect.arrayContaining(['Sales invoices', 'Customers & suppliers', 'Projects']));
    expect(runOn('global_search', snap, { entity: 'search everywhere' }).ok).toBe(false);
    expect(runOn('global_search', snap, { entity: 'search everywhere for Zzzyyxx' }).facts[0].value).toBe(0);
  });
  it('global search skips collections the user cannot access', () => {
    const r = runOn('global_search', withExtra, { entity: 'search everywhere for Bilal', canUse: p => p !== 'crm' });
    expect(r.table!.rows.map((x: any) => x.collection)).not.toContain('Projects');
  });
  it('overview lists every collection with counts and what is blocked', () => {
    const r = runOn('database_overview', { ...withExtra, unavailable: ['auditLogs'] }, { canUse: p => p !== 'payroll' });
    expect(r.table!.rows.length).toBe(ALL_COLLECTION_NAMES.length);
    expect(r.table!.rows.find((x: any) => x.name === 'auditLogs').status).toMatch(/Cannot read/);
    expect(r.table!.rows.find((x: any) => x.name === 'employees').status).toMatch(/No access/);
    expect(r.table!.rows.find((x: any) => x.name === 'products').records).toBe(3);
    expect(r.warnings.join(' ')).toMatch(/api_keys/);
  });
  it('legacy collection names that are unreadable are "not in use", not "blocked"', () => {
    const r = runOn('database_overview', { ...snap, unavailable: ['invoices', 'auditLogs'] });
    expect(r.table!.rows.find((x: any) => x.name === 'invoices').status).toMatch(/Not in use/);
    expect(r.facts.find(f => f.label === 'Blocked / unreadable')!.value).toBe(1); // only auditLogs
  });
  it('routes access questions to the right tool', () => {
    const p = (t: string) => plan({ text: t, snap }).calls.map(c => c.tool);
    expect(p('what databases can you access')).toEqual(['database_overview']);
    expect(p('give ai access to every database')).toEqual(['database_overview']);
    expect(p('search everywhere for Bilal')).toEqual(['global_search']);
    expect(p('list stock movements')).toEqual(['data_explorer']);
  });
});

describe('payroll reads the payroll_runs collection', () => {
  it('splits paid and draft runs', () => {
    const data: TenantSnapshot = { ...snap, employees: [{ id: 'e1', status: 'active', basicSalary: 1000 }],
      payroll: [{ id: 'r1', payrollNumber: 'PAY-1', month: '2026-10', status: 'paid', totalNetPayable: 900, processingDate: d(2026, 10, 5) }, { id: 'r2', payrollNumber: 'PAY-2', month: '2026-10', status: 'draft', totalNetPayable: 700, processingDate: d(2026, 10, 6) }] };
    const r = runOn('payroll_summary', data);
    expect(r.facts.find(f => f.label === 'Paid in period')!.value).toBe(900);
    expect(r.facts.find(f => f.label === 'Draft (not posted)')!.value).toBe(700);
  });

describe('new tools: routing', () => {
  const p = (x: string, lastTool?: string) => plan({ text: x, snap, lastTool }).calls.map(c => c.tool);
  const CASES: [string, string][] = [
    ['how much tax did we collect this month', 'tax_summary'],
    ['gst payable', 'tax_summary'],
    ['sales returns last month', 'sales_returns_summary'],
    ['is mahine kitna maal wapis aaya', 'sales_returns_summary'],
    ['which products make the most profit', 'product_margin'],
    ['least profitable items', 'product_margin'],
    ['cash vs card sales', 'payment_methods'],
    ['kitni sale udhaar mein hui', 'payment_methods'],
    ['which day has the most sales', 'sales_by_time'],
    ['peak hours', 'sales_by_time'],
    ['how many quotations are pending', 'estimates_status'],
    ['which recurring invoices are due soon', 'recurring_upcoming'],
    ['how much did we purchase this month', 'purchases_summary'],
    ['top suppliers', 'purchases_summary'],
    ['purchase returns this month', 'purchase_returns_summary'],
    ['which purchase orders are pending', 'purchase_orders_status'],
    ['which bills are unpaid', 'bills_unpaid'],
    ['dead stock', 'dead_stock'],
    ['which products are not selling', 'dead_stock'],
    ['which batches are expiring soon', 'batch_expiry'],
    ['stock adjustments this month', 'stock_adjustments_summary'],
    ['stock by warehouse', 'warehouse_stock'],
    ['cash flow this month', 'cash_flow'],
    ['show cash book', 'cash_flow'],
    ['show my fixed assets', 'fixed_assets_summary'],
    ['transfers this month', 'transfers_summary'],
    ['what is waiting for my approval', 'approvals_pending'],
    ['attendance this month', 'attendance_summary'],
    ['who was absent today', 'attendance_summary'],
    ['which follow ups are overdue', 'crm_followups'],
    ['production orders status', 'production_status'],
    ['which tables are occupied', 'restaurant_status'],
    ['which units are vacant', 'rental_status'],
    ['which memberships are expiring', 'membership_status'],
    ['project status', 'status_breakdown'],
  ];
  for (const [q, tool] of CASES) it(`"${q}" → ${tool}`, () => { expect(p(q)[0]).toBe(tool); });
  it('old questions still go to the old tools', () => {
    expect(p('what is my profit this month')).toEqual(['profit_loss']);
    expect(p('show my sales')).toEqual(['sales_trend']);
    expect(p('top customers')).toEqual(['top_customers']);
    expect(p('show balance sheet')).toEqual(['balance_sheet']);
    expect(p('show cash position')).toEqual(['cash_position']);
  });
});

describe('new tools: run on data', () => {
  const S = (over: Partial<TenantSnapshot>) => ({ ...snap, ...over, extra: { ...snap.extra, ...(over.extra || {}) } }) as TenantSnapshot;
  const base = { ...parsePeriod('in october 2026', NOW)! };
  const sales = [
    { id: 'a', date: d(2026, 10, 3), invoiceNumber: 'S1', totalAmount: 1150, subtotal: 1000, taxAmount: 150, discountAmount: 0, paymentMethod: 'cash', paymentStatus: 'paid', customerName: 'Ali', items: [{ productId: 'p1', name: 'Soap', quantity: 10, price: 100, subtotal: 1000, cost: 60 }] },
    { id: 'b', date: d(2026, 10, 4), invoiceNumber: 'S2', totalAmount: 500, subtotal: 500, taxAmount: 0, discountAmount: 0, paymentMethod: 'credit', paymentStatus: 'unpaid', customerName: 'Bilal', items: [{ productId: 'p2', name: 'Tea', quantity: 5, price: 100, subtotal: 500, cost: 90 }] },
  ];
  it('tax_summary', () => { const r = runOn('tax_summary', S({ sales }), { period: base }); expect(r.ok).toBe(true); expect(r.facts[0].value).toBe(150); });
  it('product_margin ranks by profit', () => { const r = runOn('product_margin', S({ sales }), { period: base }); expect(r.ok).toBe(true); expect(r.table!.rows[0].name).toBe('Soap'); expect(r.table!.rows[0].profit).toBe(400); });
  it('payment_methods splits cash and credit', () => { const r = runOn('payment_methods', S({ sales }), { period: base }); expect(r.table!.rows.map((x: any) => x.method).sort()).toEqual(['cash', 'credit']); });
  it('sales_returns_summary', () => {
    const r = runOn('sales_returns_summary', S({ sales, salesReturns: [{ id: 'r1', date: d(2026, 10, 5), totalRefundAmount: 100, customerName: 'Ali', items: [{ name: 'Soap', quantity: 1, subtotal: 100, reason: 'damaged' }] }] }), { period: base });
    expect(r.ok).toBe(true); expect(r.facts.find(f => f.label === 'Total refunded')!.value).toBe(100);
  });
  it('purchases_summary + bills_unpaid', () => {
    const purchases = [{ id: 'p', date: d(2026, 10, 2), billNumber: 'B1', supplierName: 'Acme', totalAmount: 800, totalPaid: 300, paymentStatus: 'partial', items: [] }];
    expect(runOn('purchases_summary', S({ purchases }), { period: base }).ok).toBe(true);
    const u = runOn('bills_unpaid', S({ purchases }), { period: base }); expect(u.ok).toBe(true); expect(u.facts[1].value).toBe(500);
  });
  it('dead_stock finds unsold products', () => {
    const products = [{ id: 'p1', name: 'Soap', stockLevel: 5, cost: 60 }, { id: 'p9', name: 'Old Radio', stockLevel: 2, cost: 1000 }];
    const r = runOn('dead_stock', S({ sales, products }), {}); expect(r.table!.rows[0].name).toBe('Old Radio');
  });
  it('batch_expiry buckets', () => {
    const batch_records = [{ id: 'x', batchNumber: 'L1', productName: 'Panadol', expiryDate: '2026-10-01', quantity: 10, unitCost: 5 }, { id: 'y', batchNumber: 'L2', productName: 'Syrup', expiryDate: '2026-11-05', quantity: 4, unitCost: 10 }];
    const r = runOn('batch_expiry', S({ extra: { batch_records } }), { now: NOW }); expect(r.facts[0].value).toBe(1);
  });
  it('approvals, crm, members, rentals, production', () => {
    expect(runOn('approvals_pending', S({ extra: { approvals: [{ id: 'a', status: 'pending', module: 'purchase', title: 'PO', priority: 'high', createdAt: d(2026, 10, 1), amount: 500 }] } }), {}).facts[0].value).toBe(1);
    expect(runOn('crm_followups', S({ extra: { crm_activities: [{ id: 'c', status: 'pending', title: 'Call', dueDate: d(2026, 10, 1), date: d(2026, 10, 1) }] } }), { now: NOW }).facts[1].value).toBe(1);
    expect(runOn('membership_status', S({ extra: { members: [{ id: 'm', fullName: 'Z', status: 'Active', expiryDate: '2026-10-25', feePaid: 3000 }] } }), { now: NOW }).facts[1].value).toBe(1);
    expect(runOn('rental_status', S({ extra: { realestate_units: [{ id: 'u', unitNumber: '1', propertyName: 'P', status: 'Vacant', monthlyRent: 50000 }] } }), {}).facts[1].value).toBe(1);
    expect(runOn('production_status', S({ extra: { production_orders: [{ id: 'o', status: 'in progress', targetQty: 10, completedQty: 4, totalCost: 1000 }], boms: [] } }), {}).ok).toBe(true);
  });
  it('tools with no data answer honestly instead of crashing', () => {
    for (const n of ['tax_summary', 'sales_returns_summary', 'product_margin', 'payment_methods', 'sales_by_time', 'estimates_status', 'purchases_summary', 'purchase_returns_summary', 'purchase_orders_status', 'bills_unpaid', 'dead_stock', 'batch_expiry', 'stock_adjustments_summary', 'warehouse_stock', 'cash_flow', 'fixed_assets_summary', 'transfers_summary', 'approvals_pending', 'attendance_summary', 'crm_followups', 'production_status', 'restaurant_status', 'rental_status', 'membership_status', 'recurring_upcoming', 'status_breakdown'])
      expect(() => runOn(n, S({ sales: [], purchases: [], products: [] }), {})).not.toThrow();
  });
});

describe('discount questions', () => {
  const p = (x: string, lastTool?: string) => plan({ text: x, snap, lastTool }).calls.map(c => c.tool);
  it('routes discount questions to discount_summary, never to sales', () => {
    expect(p('discount')).toEqual(['discount_summary']);
    expect(p('discount?', 'sales_trend')).toEqual(['discount_summary']);
    expect(p('how much discount did we give on sales this month')).toEqual(['discount_summary']);
    expect(p('is mahine kitna discount diya')).toEqual(['discount_summary']);
  });
  it('short unknown questions are NOT glued to the previous tool', () => {
    expect(p('blah?', 'sales_trend')).toEqual([]);
    expect(p('and last month?', 'sales_trend')).toEqual(['sales_trend']);
  });
  it('sums discountAmount on live sales in the period', () => {
    const s2 = { ...snap, sales: [
      { id: 'a', date: d(2026, 10, 3), totalAmount: 900, subtotal: 1000, discountAmount: 100, customerName: 'Ali' },
      { id: 'b', date: d(2026, 10, 4), totalAmount: 500, subtotal: 500, discountAmount: 0, customerName: 'Bilal' },
    ] } as TenantSnapshot;
    const r = runOn('discount_summary', s2, {});
    expect(r.ok).toBe(true);
    expect(r.facts[0].value).toBe(100);
  });
});

describe('round 3 tools', () => {
  const S = (over: any) => ({ ...snap, ...over, extra: { ...snap.extra, ...(over.extra || {}) } }) as TenantSnapshot;
  const products = [{ id: 'p1', name: 'Zebra Soap', sku: 'ZS1', stockLevel: 4, cost: 60, price: 100, category: 'Care' }, { id: 'p2', name: 'Kolson Tea', stockLevel: 50, cost: 90, price: 120, category: 'Food' }];
  const contacts = [{ id: 'c1', type: 'customer', name: 'Ali Raza', balance: 5000, creditLimit: 3000, createdAt: d(2026, 10, 2) }, { id: 's1', type: 'supplier', name: 'Acme Traders', balance: -2000 }];
  const sales = [{ id: 'a', date: d(2026, 10, 3), invoiceNumber: 'S1', customerId: 'c1', customerName: 'Ali Raza', totalAmount: 1000, subtotal: 1000, paymentStatus: 'unpaid', branchId: 'b1', items: [{ productId: 'p1', name: 'Zebra Soap', quantity: 10, price: 100, subtotal: 1000, cost: 60 }] }, { id: 'v', date: d(2026, 10, 4), invoiceNumber: 'S2', customerName: 'X', totalAmount: 300, isVoided: true, items: [] }];
  const purchases = [{ id: 'p', date: d(2026, 10, 2), billNumber: 'B1', supplierId: 's1', supplierName: 'Acme Traders', totalAmount: 800, totalPaid: 300, items: [{ name: 'Tea', subtotal: 800 }] }];
  const data = S({ products, contacts, sales, purchases, branches: [{ id: 'b1', name: 'Main Shop' }] });
  const pl = (x: string, le?: any) => plan({ text: x, snap: data, lastEntity: le }).calls.map(c => c.tool);

  const CASES: [string, string][] = [
    ['how much stock of Zebra Soap do we have', 'product_lookup'], ['Zebra Soap ki price kya hai', 'product_lookup'],
    ['how much did we sell to Ali Raza this month', 'customer_activity'], ['Ali Raza ko is mahine kitna becha', 'customer_activity'],
    ['how much did we buy from Acme Traders', 'supplier_activity'], ['Acme Traders se kitna maal liya', 'supplier_activity'],
    ['recoveries this month', 'payments_summary'], ['how much did we receive from customers this month', 'payments_summary'],
    ['sales by branch', 'branch_sales'], ['how many invoices were voided', 'voided_invoices'],
    ['how many new customers this month', 'customer_growth'], ['who is over their credit limit', 'credit_limit_check'],
    ['sales by cashier', 'cashier_sales'], ['top salesman', 'sales_reps_summary'], ['loyalty points outstanding', 'loyalty_summary'],
    ['show customer groups', 'customer_groups_summary'], ['how much other income did we have', 'other_incomes'],
    ['who deleted something today', 'audit_activity'], ['how many employees do we have', 'employees_summary'],
    ['sales by category', 'category_summary'], ['recent uploaded files', 'documents_summary'],
    ['find duplicate products', 'data_quality'], ['any negative stock', 'data_quality'], ['how many phones are in stock imei', 'serial_stock'],
    ['which sizes are out of stock', 'variants_stock'],
    ['give me today summary', 'daily_brief'], ['any alerts', 'alerts'], ['what needs my attention', 'alerts'], ['how is my business doing', 'business_health'],
  ];
  for (const [q, tool] of CASES) it(`"${q}" → ${tool}`, () => { expect(pl(q)[0]).toBe(tool); });

  it('does not hijack list questions or older routes', () => {
    expect(pl('top products this month')).toEqual(['top_products']);
    expect(pl('what is my profit this month')).toEqual(['profit_loss']);
    expect(pl('how much does Ali Raza owe')).toEqual(['contact_lookup']);
    expect(pl('show my sales')).toEqual(['sales_trend']);
  });
  it('remembers the last customer for "his sales?" style follow-ups', () => {
    expect(pl('and his sales this month?', { tool: 'contact_lookup', name: 'Ali Raza' })).toEqual(['customer_activity']);
    expect(pl('uska balance?', { tool: 'customer_activity', name: 'Ali Raza' })).toEqual(['contact_lookup']);
    expect(pl('and the price?', { tool: 'product_lookup', name: 'Zebra Soap' })).toEqual(['product_lookup']);
    expect(pl('and his sales this month?')).not.toContain('customer_activity');
  });
  it('product_lookup / customer_activity / supplier_activity answer from data', () => {
    const per = { period: parsePeriod('in october 2026', NOW)! };
    const r1 = runOn('product_lookup', data, { ...per, entity: 'stock of Zebra Soap' }); expect(r1.ok).toBe(true); expect(r1.entity).toBe('Zebra Soap'); expect(r1.facts[0].value).toBe(4);
    const r2_ = runOn('customer_activity', data, { ...per, entity: 'sold to Ali Raza' }); expect(r2_.facts[1].value).toBe(1000);
    const r3 = runOn('supplier_activity', data, { ...per, entity: 'bought from Acme Traders' }); expect(r3.facts[1].value).toBe(800);
    expect(runOn('product_lookup', data, { ...per, entity: 'nothing here' }).ok).toBe(false);
  });
  it('voided, credit limit, branch, data quality, alerts, health, daily brief', () => {
    const per = { period: parsePeriod('in october 2026', NOW)! };
    expect(runOn('voided_invoices', data, per).facts[0].value).toBe(1);
    expect(runOn('credit_limit_check', data, per).facts[0].value).toBe(1);
    expect(runOn('branch_sales', data, per).table!.rows[0].branch).toBe('Main Shop');
    expect(runOn('data_quality', S({ products: [...products, { id: 'n', name: 'Neg', stockLevel: -2, cost: 5, price: 3 }] }), per).ok).toBe(true);
    const al = runOn('alerts', data, { now: NOW }); expect(al.ok).toBe(true); expect(al.table!.rows.length).toBeGreaterThan(0);
    expect(runOn('business_health', data, per).table!.rows.length).toBe(6);
    expect(runOn('daily_brief', data, { now: NOW }).ok).toBe(true);
  });
  it('all new tools survive empty data', () => {
    for (const n of ['product_lookup', 'customer_activity', 'supplier_activity', 'payments_summary', 'branch_sales', 'voided_invoices', 'customer_growth', 'credit_limit_check', 'cashier_sales', 'sales_reps_summary', 'loyalty_summary', 'customer_groups_summary', 'other_incomes', 'audit_activity', 'employees_summary', 'category_summary', 'documents_summary', 'data_quality', 'serial_stock', 'variants_stock', 'daily_brief', 'alerts', 'business_health'])
      expect(() => runOn(n, S({ sales: [], purchases: [], products: [], contacts: [] }), {})).not.toThrow();
  });
});

describe('urdu script + self check', () => {
  const p = (x: string) => plan({ text: x, snap }).calls.map(c => c.tool);
  it('understands Urdu script questions', () => {
    expect(p('ٹیکس کتنا لگا')[0]).toBe('tax_summary');
    expect(p('ڈسکاؤنٹ کتنا دیا')[0]).toBe('discount_summary');
    expect(p('حاضری')[0]).toBe('attendance_summary');
    expect(p('آج کا حساب')[0]).toBe('daily_brief');
  });
  it('self_check runs every tool without throwing and flags none as crashed on fixtures', () => {
    expect(p('run self check')[0]).toBe('self_check');
    const r = runOn('self_check', snap, {});
    expect(r.ok).toBe(true);
    expect(r.table!.rows.filter((x: any) => x.status === 'FAILS')).toEqual([]);
    expect(r.table!.rows.length).toBeGreaterThan(50);
  });
});

describe('list follow-ups and insight guard', () => {
  const p = (x: string, lastTool?: string) => plan({ text: x, snap, lastTool });
  it('"give me list" re-runs the previous tool with a big limit', () => {
    for (const q of ['give me list', 'give me the list', 'show all', 'full list', 'list please', 'poori list dikhao', 'sab dikhao', 'list do', 'details'])
      { const r = p(q, 'dead_stock'); expect(r.calls[0]).toMatchObject({ tool: 'dead_stock', limit: 200 }); }
  });
  it('without a previous answer it is not hijacked', () => { expect(p('give me list').calls[0]?.tool).not.toBe('dead_stock'); });
  it('real list questions still go to their own tool', () => { expect(p('list all customers', 'dead_stock').calls[0].tool).not.toBe('dead_stock'); });
  it('dead_stock shows every idle product when asked for the list and opens the table', () => {
    const products = Array.from({ length: 30 }, (_, i) => ({ id: 'x' + i, name: 'Item ' + i, stockLevel: 3, cost: 10 + i }));
    const r = runOn('dead_stock', { ...snap, products, sales: [] } as TenantSnapshot, { limit: 200 });
    expect(r.table!.rows.length).toBe(30); expect(r.openTable).toBe(true);
    expect(runOn('dead_stock', { ...snap, products, sales: [] } as TenantSnapshot, {}).openTable).toBeFalsy();
  });
  it('rejects an insight that invents a time span', () => {
    const res: any = { ok: true, tool: 't', title: 'Dead stock', summary: '13 products had no sale in the last 90 days.', facts: [{ label: 'Window', text: '90 days', value: 90 }], warnings: [], numbers: [13, 90], sources: [] };
    expect(verifyNarrative('13 products were inactive over the past year.', [res]).ok).toBe(false);
    expect(verifyNarrative('13 products had no sale in 90 days.', [res]).ok).toBe(true);
  });
});

describe('round 4: more tools + cashier on invoices', () => {
  const S = (over: any) => ({ ...snap, ...over, extra: { ...snap.extra, ...(over.extra || {}) } }) as TenantSnapshot;
  const per = { period: parsePeriod('in october 2026', NOW)! };
  const products = [{ id: 'p1', name: 'Zebra Soap', stockLevel: 4, cost: 60, price: 100, minStockLevel: 5 }, { id: 'p2', name: 'Kolson Tea', stockLevel: 500, cost: 90, price: 120 }];
  const mkSale = (id: string, day: number, cashier: string | undefined, cust: string, qty: number, price: number, extra: any = {}) => ({ id, date: d(2026, 10, day), invoiceNumber: id, customerId: cust, customerName: cust, cashierName: cashier, totalAmount: qty * price, subtotal: qty * price, paymentStatus: 'unpaid', items: [{ productId: 'p1', name: 'Zebra Soap', quantity: qty, price, subtotal: qty * price, cost: 60 }], ...extra });
  const sales = [mkSale('A1', 3, 'Bilal', 'Ali', 10, 100), mkSale('A2', 4, 'Bilal', 'Ali', 5, 100), mkSale('A3', 5, 'Sara', 'Zed', 2, 50, { dueDate: d(2026, 10, 6) })];
  const data = S({ products, sales });
  const pl = (x: string) => plan({ text: x, snap: data }).calls.map(c => c.tool);

  const CASES: [string, string][] = [
    ['what should I reorder', 'reorder_suggestions'], ['kya order karna chahiye', 'reorder_suggestions'],
    ['average invoice value', 'basket_analysis'], ['what is bought together', 'basket_analysis'],
    ['how many repeat customers', 'repeat_customers'], ['regular customers', 'repeat_customers'],
    ['month by month sales', 'monthly_summary'], ['last 12 months profit', 'monthly_summary'],
    ['which products are trending', 'product_trend'], ['products whose sales are falling', 'product_trend'],
    ['which customers are most profitable', 'customer_profitability'],
    ['which items were sold below cost', 'below_cost_sales'], ['sales at a loss', 'below_cost_sales'],
    ['what were the biggest expenses this month', 'top_expenses'], ['list of expenses', 'top_expenses'],
    ['which products got more expensive from suppliers', 'cost_price_changes'], ['purchase price changes', 'cost_price_changes'],
    ['which invoices are overdue', 'overdue_invoices'], ['late payments from customers', 'overdue_invoices'],
    ['who made the most invoices', 'cashier_sales'], ['kis cashier ne kitni sale ki', 'cashier_sales'],
  ];
  for (const [q, tool] of CASES) it(`"${q}" → ${tool}`, () => { expect(pl(q)[0]).toBe(tool); });

  it('cashier_sales groups invoices by the cashier saved on them', () => {
    const r = runOn('cashier_sales', data, per); expect(r.ok).toBe(true);
    expect(r.table!.rows[0]).toMatchObject({ cashier: 'Bilal', invoices: 2, sales: 1500 });
  });
  it('cashier_sales explains itself when old invoices have no cashier', () => {
    const r = runOn('cashier_sales', S({ sales: sales.map(s => ({ ...s, cashierName: undefined })) }), per);
    expect(r.ok).toBe(false); expect(r.summary).toMatch(/do not record who made/);
  });
  it('reorder, basket, repeat, trend, below cost, profitability, overdue', () => {
    expect(runOn('reorder_suggestions', data, { now: NOW }).table!.rows[0].name).toBe('Zebra Soap');
    expect(runOn('basket_analysis', data, per).ok).toBe(true);
    expect(runOn('repeat_customers', data, per).facts.find(f => f.label === 'Repeat')!.value).toBe(1);
    expect(runOn('product_trend', data, per).ok).toBe(true);
    const below = runOn('below_cost_sales', data, per); expect(below.table!.rows[0]).toMatchObject({ invoice: 'A3', loss: 20 });
    expect(runOn('customer_profitability', data, per).table!.rows[0].name).toBe('Ali');
    expect(runOn('overdue_invoices', data, { now: NOW }).facts[0].value).toBeGreaterThan(0);
  });
  it('monthly_summary gives 12 rows and top_expenses ranks by amount', () => {
    expect(runOn('monthly_summary', data, { now: NOW }).table!.rows.length).toBe(12);
    const ex = S({ expenses: [{ id: 'e1', date: d(2026, 10, 2), description: 'Rent', amount: 5000, accountId: 'x' }, { id: 'e2', date: d(2026, 10, 3), description: 'Tea', amount: 200, accountId: 'x' }] });
    expect(runOn('top_expenses', ex, per).table!.rows[0].description).toBe('Rent');
  });
  it('cost_price_changes spots a price rise', () => {
    const purchases = [{ id: 'a', date: d(2026, 9, 1), supplierName: 'Acme', items: [{ name: 'Tea', cost: 100 }] }, { id: 'b', date: d(2026, 10, 1), supplierName: 'Acme', items: [{ name: 'Tea', cost: 120 }] }];
    expect(runOn('cost_price_changes', S({ purchases }), {}).table!.rows[0]).toMatchObject({ name: 'Tea', pct: 20 });
  });
  it('full list requests are not capped at 20/25 rows on older tools', () => {
    const many = Array.from({ length: 60 }, (_, i) => ({ id: 'q' + i, name: 'Low ' + i, stockLevel: 0, minStockLevel: 5, cost: 1 }));
    expect(runOn('inventory_status', S({ products: many }), { limit: 200 }).table!.rows.length).toBe(60);
    expect(runOn('inventory_status', S({ products: many }), {}).table!.rows.length).toBeLessThanOrEqual(25);
  });
  it('all new tools survive empty data', () => {
    for (const n of ['reorder_suggestions', 'basket_analysis', 'repeat_customers', 'monthly_summary', 'product_trend', 'customer_profitability', 'below_cost_sales', 'top_expenses', 'cost_price_changes', 'overdue_invoices', 'cashier_sales'])
      expect(() => runOn(n, S({ sales: [], purchases: [], products: [], expenses: [] }), {})).not.toThrow();
  });
});

describe('chart units', () => {
  it('count / days charts are not drawn as money', () => {
    const bad: string[] = [];
    const extra = { ...snap.extra, approvals: [{ id: 'a', status: 'pending', module: 'purchase', title: 'PO', priority: 'high', createdAt: d(2026, 10, 1) }], members: [{ id: 'm', fullName: 'Z', status: 'Active' }], production_orders: [{ id: 'o', status: 'in progress', targetQty: 1 }], restaurant_tables: [{ id: 't', status: 'vacant' }], serial_numbers: [{ id: 's', status: 'In Stock' }] };
    const rich = { ...snap, extra, estimates: [{ id: 'e', date: d(2026, 10, 2), status: 'sent', totalAmount: 5 }], products: [{ id: 'p', name: 'A', stockLevel: 3, cost: 1, price: 2 }, ...snap.products] } as TenantSnapshot;
    for (const tool of TOOLS) {
      if (tool.usesEntity) continue;
      let r: any; try { r = tool.run({ data: rich, currency: 'PKR', fmt: (n: number) => String(n), now: NOW, period: parsePeriod('in october 2026', NOW)!, limit: 5, canUse: () => true } as any); } catch { continue; }
      const c = r?.chart; if (!c) continue;
      if (/status|headcount|attendance|repeat|matches|records per|top actions|pending by|days of stock/i.test(c.title) && (!c.unit || c.unit === 'money')) bad.push(`${tool.name}: ${c.title}`);
    }
    expect(bad).toEqual([]);
  });
  it('stock-out chart is in days', () => {
    const r = runOn('stockout_forecast', snap, {}); if (r.chart) expect(r.chart.unit).toBe('days');
  });
});

describe('unit conversions (strips vs tablets)', () => {
  const per = { period: parsePeriod('in october 2026', NOW)! };
  // 2 strips of 10 tablets sold for 30 total; cost is per TABLET (1.00) -> cost 20, profit 10
  const sale = { id: 's', date: d(2026, 10, 3), invoiceNumber: 'U1', customerName: 'X', totalAmount: 30, subtotal: 30, items: [{ productId: 'p', name: 'Panadol', quantity: 2, unit: 'strip', unitMultiplier: 10, baseQuantity: 20, price: 15, subtotal: 30, cost: 1 }] };
  const data = { ...snap, sales: [sale], products: [{ id: 'p', name: 'Panadol', stockLevel: 200, cost: 1, price: 1.5 }] } as TenantSnapshot;
  it('product_margin uses base-unit cost', () => { const r = runOn('product_margin', data, per); expect(r.table!.rows[0]).toMatchObject({ cost: 20, profit: 10, qty: 20 }); });
  it('customer_profitability uses base-unit cost', () => { expect(runOn('customer_profitability', data, per).table!.rows[0].profit).toBe(10); });
  it('below_cost_sales does not flag a profitable strip sale', () => { expect(runOn('below_cost_sales', data, per).facts[0].value).toBe(0); });
  it('reorder uses base units for selling speed', () => {
    const d2 = { ...data, products: [{ id: 'p', name: 'Panadol', stockLevel: 8, cost: 1, price: 1.5 }], sales: [{ ...sale, date: new Date(NOW.getTime() - 5 * 86400000).toISOString() }] } as TenantSnapshot;
    const r = runOn('reorder_suggestions', d2, { now: NOW }); expect(r.table!.rows[0]).toMatchObject({ name: 'Panadol', sold: 20 });
  });
});

describe('round 5: industry AI tools', () => {
  const S = (extra: any, over: any = {}) => ({ ...snap, ...over, extra: { ...snap.extra, ...extra } }) as TenantSnapshot;
  const per = { period: parsePeriod('in october 2026', NOW)! };
  const pl = (x: string) => plan({ text: x, snap }).calls.map(c => c.tool);
  const CASES: [string, string][] = [
    ['how many gift cards are active', 'gift_cards_summary'], ['gift card balance outstanding', 'gift_cards_summary'],
    ['controlled medicine register this month', 'controlled_register_summary'], ['how much controlled medicine was dispensed', 'controlled_register_summary'],
    ['substitute for Panadol', 'substitute_lookup'], ['alternatives to Brufen', 'substitute_lookup'],
    ['which riders are available', 'delivery_summary'], ['delivery areas and charges', 'delivery_summary'],
    ['how many workout plans are active', 'workout_summary'], ['how many exercises in the library', 'workout_summary'],
    ['how many sessions are owed to customers', 'package_balances_summary'], ['package balances', 'package_balances_summary'],
    ['which machines are down', 'work_centers_summary'], ['work center status', 'work_centers_summary'],
    ['do we have enough raw materials for production', 'mrp_shortages'], ['material shortages', 'mrp_shortages'],
    ['show my BOQs', 'boq_summary'], ['approved BOQ value by project', 'boq_summary'],
    ['any safety incidents', 'site_reports_summary'], ['site reports this month', 'site_reports_summary'],
    ['how much retention are we holding', 'ipc_summary'], ['approved variation orders', 'ipc_summary'],
  ];
  for (const [q, tool] of CASES) it(`"${q}" → ${tool}`, () => { expect(pl(q)[0]).toBe(tool); });

  it('gift cards: liability excludes expired cards', () => {
    const r = runOn('gift_cards_summary', S({ gift_cards: [{ id: 'a', code: 'GC1', status: 'Active', balance: 700, issuedAmount: 1000, expiryDate: '2027-01-01' }, { id: 'b', code: 'GC2', status: 'Active', balance: 300, issuedAmount: 300, expiryDate: '2020-01-01' }, { id: 'c', code: 'GC3', status: 'Redeemed', balance: 0, issuedAmount: 500 }] }), { now: NOW });
    expect(r.facts.find(f => f.label === 'Balance owed to customers')!.value).toBe(700);
  });
  it('controlled register sums by type in the period', () => {
    const r = runOn('controlled_register_summary', S({ controlled_medicine_register: [{ id: '1', date: '2026-10-02', medicineName: 'Morphine', entryType: 'Received', quantity: 100, balanceAfter: 100 }, { id: '2', date: '2026-10-05', medicineName: 'Morphine', entryType: 'Dispensed', quantity: 10, balanceAfter: 90 }] }), per);
    expect(r.facts.find(f => f.label === 'Dispensed')!.value).toBe(10); expect(r.table!.rows[0]).toMatchObject({ medicine: 'Morphine', balance: 90 });
  });
  it('substitute_lookup finds generic siblings and recorded substitutes', () => {
    const rows = [{ id: '1', brandName: 'Panadol', genericName: 'Paracetamol', strength: '500 mg', substitutes: 'Calpol, Disprol' }, { id: '2', brandName: 'Tylenol', genericName: 'Paracetamol', strength: '500 mg' }];
    const r = runOn('substitute_lookup', S({ medicine_substitutes: rows }), { entity: 'substitute for Panadol' });
    expect(r.ok).toBe(true); expect(r.entity).toBe('Panadol'); expect(r.summary).toMatch(/Tylenol/); expect(r.summary).toMatch(/Calpol/);
    expect(runOn('substitute_lookup', S({ medicine_substitutes: rows }), { entity: 'substitute for Zyzzyva' }).ok).toBe(false);
  });
  it('package balances count sessions owed', () => {
    const r = runOn('package_balances_summary', S({ package_balances: [{ id: 'p', customerName: 'Sara', packageName: '10 facials', status: 'Active', sessionsTotal: 10, sessionsUsed: 4, pricePaid: 20000, expiryDate: '2027-01-01' }] }), { now: NOW });
    expect(r.facts.find(f => f.label === 'Sessions owed')!.value).toBe(6);
  });
  it('mrp_shortages uses BOMs and open orders', () => {
    const r = runOn('mrp_shortages', S({ boms: [{ id: 'b', finishedProductName: 'Chair', outputQty: 1, items: [{ materialId: 'w', materialName: 'Wood', quantity: 5, unit: 'kg' }] }], production_orders: [{ id: 'o', bomId: 'b', targetQty: 10, status: 'in progress' }] }, { products: [{ id: 'w', name: 'Wood', stockLevel: 20, cost: 10 }] }), {});
    expect(r.table!.rows[0]).toMatchObject({ material: 'Wood', required: 50, shortage: 30, buyCost: 300 });
  });
  it('ipc_summary: retention and amounts awaiting payment', () => {
    const r = runOn('ipc_summary', S({ ipc_certificates: [{ id: 'i', ipcNumber: 'IPC-1', projectName: 'P', status: 'Certified', thisCertificate: 400000, retention: 40000, netPayable: 360000, periodTo: '2026-10-01' }, { id: 'j', ipcNumber: 'IPC-2', status: 'Draft', thisCertificate: 99, retention: 9, netPayable: 90 }], variation_orders: [{ id: 'v', status: 'Approved', amount: 50000 }] }), {});
    expect(r.facts.find(f => f.label === 'Awaiting payment')!.value).toBe(360000); expect(r.facts.find(f => f.label === 'Retention held')!.value).toBe(40000);
  });
  it('alerts include industry problems', () => {
    const r = runOn('alerts', S({ work_centers: [{ id: 'w', name: 'Lathe', status: 'Breakdown' }], site_reports: [{ id: 's', projectName: 'Tower', date: new Date(NOW.getTime() - 86400000).toISOString(), safetyIncidents: 1 }] }), { now: NOW });
    expect(JSON.stringify(r.table!.rows)).toMatch(/work center/); expect(JSON.stringify(r.table!.rows)).toMatch(/safety/);
  });
  it('all industry tools survive empty data', () => {
    for (const n of ['gift_cards_summary', 'controlled_register_summary', 'delivery_summary', 'workout_summary', 'package_balances_summary', 'work_centers_summary', 'mrp_shortages', 'boq_summary', 'site_reports_summary', 'ipc_summary', 'substitute_lookup'])
      expect(() => runOn(n, snap, {})).not.toThrow();
  });
});
});
