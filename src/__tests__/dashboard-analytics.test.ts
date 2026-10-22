import { describe, it, expect, vi } from 'vitest';

vi.mock('../store/useAuthStore', () => ({
  useAuthStore: { getState: () => ({ tenant: { currency: 'PKR', currencySymbol: 'Rs.' } }) },
}));

import { computeDashboardAnalytics, makeBuckets, expenseBucket } from '../lib/dashboard-analytics';
import { formatCurrencyCompact, compactNumber, makeCurrencyFmt } from '../lib/utils';

const NOW = new Date(2026, 9, 3, 12, 0, 0).getTime(); // 3 Oct 2026
const d = (day: number, month = 9) => new Date(2026, month, day, 10).toISOString();

const accounts: any[] = [
  { id: 'cash', code: '1000', name: 'Cash in Hand', type: 'asset', balance: 5000 },
  { id: 'bank', code: '1010', name: 'Bank Account', type: 'asset', balance: 20000 },
  { id: 'ar', code: '1100', name: 'Accounts Receivable', type: 'asset', balance: 3000 },
  { id: 'ap', code: '2000', name: 'Accounts Payable', type: 'liability', balance: 1500 },
  { id: 'sales', code: '4000', name: 'Sales Revenue', type: 'income', balance: 0 },
  { id: 'cogs', code: '5500', name: 'Cost of Goods Sold', type: 'expense', balance: 0 },
  { id: 'rent', code: '5100', name: 'Shop Rent', type: 'expense', balance: 0 },
  { id: 'sal', code: '5200', name: 'Staff Salaries', type: 'expense', balance: 0 },
];
const je = (id: string, date: string, lines: [string, number, number][]): any => ({
  id, date, status: 'posted', lines: lines.map(([accountId, debit, credit]) => ({ accountId, debit, credit })),
});
const entries = [
  je('e1', d(1), [['cash', 10000, 0], ['sales', 0, 10000]]),         // cash sale 10k
  je('e2', d(2), [['cogs', 6000, 0], ['cash', 0, 6000]]),            // cogs paid 6k
  je('e3', d(2), [['rent', 1000, 0], ['bank', 0, 1000]]),            // rent 1k from bank
  je('e4', d(3), [['bank', 2000, 0], ['cash', 0, 2000]]),            // internal transfer
  { ...je('e5', d(3), [['cash', 99999, 0], ['sales', 0, 99999]]), isVoided: true },
];

describe('currency formatting (the "Rs." bug)', () => {
  it('keeps the amount when the symbol contains a dot', () => {
    expect(formatCurrencyCompact(12345)).toBe('Rs. 12.3k');
    expect(formatCurrencyCompact(-2_400_000)).toBe('-Rs. 2.4M');
    expect(formatCurrencyCompact(0)).toBe('Rs. 0');
    expect(formatCurrencyCompact(950)).toBe('Rs. 950');
  });
  it('promotes 999.96k to 1M instead of "1000k"', () => {
    expect(compactNumber(999_960)).toBe('1M');
  });
  it('axis is compact, tooltip is full', () => {
    const f = makeCurrencyFmt('PKR');
    expect(f(12500)).toBe('Rs. 12.5k');
    expect(f.full(12500)).toBe('Rs. 12,500.00');
  });
});

describe('buckets', () => {
  it('7d = 7 daily buckets ending today', () => {
    const b = makeBuckets('7d', NOW, NaN);
    expect(b).toHaveLength(7);
    expect(NOW).toBeGreaterThanOrEqual(b[6].start);
    expect(NOW).toBeLessThan(b[6].end);
  });
  it('30d = 30 daily buckets; a sale on a given day lands in that exact day', () => {
    const b = makeBuckets('30d', NOW, NaN);
    expect(b).toHaveLength(30);
    expect(b[29].end - b[29].start).toBeGreaterThan(0);
    expect(NOW).toBeGreaterThanOrEqual(b[29].start);
    expect(NOW).toBeLessThan(b[29].end);
    // buckets are contiguous: no gaps or overlaps
    for (let i = 1; i < b.length; i++) expect(b[i].start).toBe(b[i - 1].end);
  });
  it('90d = contiguous calendar weeks covering exactly the last 90 days', () => {
    const b = makeBuckets('90d', NOW, NaN);
    for (let i = 1; i < b.length; i++) expect(b[i].start).toBe(b[i - 1].end);
    expect(NOW).toBeGreaterThanOrEqual(b[b.length - 1].start);
    expect(NOW).toBeLessThan(b[b.length - 1].end);
    expect(Math.round((b[b.length - 1].end - b[0].start) / 86_400_000)).toBe(90); // rounds away a 23h/25h DST day
    // every inner bucket starts on a Monday
    b.slice(1).forEach(x => expect(new Date(x.start).getDay()).toBe(1));
  });
  it('ytd has one bucket per month so far', () => {
    expect(makeBuckets('ytd', NOW, NaN)).toHaveLength(10);
  });
  it('month = calendar days starting strictly from day 1 (1 Oct, 2 Oct, 3 Oct)', () => {
    const b = makeBuckets('month', NOW, NaN);
    expect(b).toHaveLength(3); // NOW is 3 Oct
    expect(b[0].label).toBe('1 Oct');
    expect(b[1].label).toBe('2 Oct');
    expect(b[2].label).toBe('3 Oct');
    expect(NOW).toBeGreaterThanOrEqual(b[2].start);
    expect(NOW).toBeLessThan(b[2].end);
  });
});

describe('computeDashboardAnalytics (ledger mode)', () => {
  const a = computeDashboardAnalytics({
    accounts, entries, sales: [], purchases: [], expenses: [], products: [], contacts: [], timeframe: '30d', now: NOW,
  });
  const sum = (k: keyof (typeof a.period)[0]) => a.period.reduce((s, p) => s + (Number(p[k]) || 0), 0);

  it('uses posted, non-voided entries', () => {
    expect(a.usingLedger).toBe(true);
    expect(sum('revenue')).toBe(10000);
    expect(sum('expenses')).toBe(7000);
    expect(sum('profit')).toBe(3000);
  });
  it('cash flow nets internal transfers away', () => {
    expect(sum('cashIn')).toBe(10000);
    expect(sum('cashOut')).toBe(7000);
  });
  it('each transaction lands in its own calendar day (sale on 1 Oct shows under "1 Oct")', () => {
    const oct1 = a.period.find(p => p.name === '1 Oct')!;
    const oct2 = a.period.find(p => p.name === '2 Oct')!;
    expect(oct1.revenue).toBe(10000);
    expect(oct2.expenses).toBe(7000);
    expect(a.period.find(p => p.name === '30 Sep')!.revenue).toBe(0);
  });
  it('margins', () => {
    const oct1 = a.period.find(p => p.name === '1 Oct')!;
    expect(oct1.grossMargin).toBe(100); // revenue only that day, no COGS posted on it
    expect(oct1.netMargin).toBe(100);
    expect(a.period.find(p => p.revenue === 0)!.grossMargin).toBeNull();
  });
  it('expense breakdown buckets', () => {
    expect(a.expenseBreakdown).toEqual([
      { name: 'Cost of Goods Sold (COGS)', value: 6000 }, { name: 'Rent', value: 1000 },
    ]);
    expect(expenseBucket('Staff Salaries')).toBe('Salaries');
    expect(expenseBucket('Electricity Bill')).toBe('Utilities');
    expect(expenseBucket('Misc')).toBe('Other');
  });
  it('receivables / payables come from the ledger accounts', () => {
    expect(a.receivablesVsPayables[0]).toMatchObject({ receivables: 3000, payables: 1500 });
  });
});

describe('computeDashboardAnalytics (documents fallback + product charts)', () => {
  const products: any[] = [
    { id: 'p1', name: 'Rice 5kg', category: 'Grocery', price: 1200, cost: 1000, stockLevel: 10 },
    { id: 'p2', name: 'Phone Case', category: 'Electronics', price: 500, cost: 300, stockLevel: 4 },
    { id: 'p3', name: 'No cost item', category: 'Grocery', price: 50, cost: 0, stockLevel: 3 },
  ];
  const sales: any[] = [
    { id: 's1', date: d(1), totalAmount: 2400, paymentStatus: 'paid', paidAmount: 2400, customerName: 'Ali', items: [{ productId: 'p1', name: 'Rice 5kg', quantity: 2, price: 1200, subtotal: 2400 }] },
    { id: 's2', date: d(2), totalAmount: 1000, paymentStatus: 'unpaid', paidAmount: 0, dueDate: d(20, 8), items: [{ productId: 'p2', name: 'Phone Case', quantity: 2, price: 500, subtotal: 1000 }] },
    { id: 's3', date: d(2), totalAmount: 500, paymentStatus: 'paid', paidAmount: 500, isVoided: true, items: [] },
  ];
  const purchases: any[] = [{ id: 'b1', date: d(1), totalAmount: 5000, totalPaid: 2000, paymentStatus: 'partial', items: [] }];
  const expenses: any[] = [{ id: 'x1', date: d(2), amount: 700, accountId: 'rent' }];
  const a = computeDashboardAnalytics({ accounts: [], entries: [], sales, purchases, expenses, products, contacts: [], timeframe: '30d', now: NOW });

  it('falls back to documents and ignores voided ones', () => {
    expect(a.usingLedger).toBe(false);
    expect(a.period.reduce((s, p) => s + p.revenue, 0)).toBe(3400);
    expect(a.period.reduce((s, p) => s + p.purchasesDocs, 0)).toBe(5000);
  });
  it('top products, gross profit and customers', () => {
    expect(a.topProducts[0]).toEqual({ name: 'Rice 5kg', value: 2400 });
    expect(a.grossProfitByProduct).toEqual([{ name: 'Rice 5kg', value: 400 }, { name: 'Phone Case', value: 400 }].sort((x, y) => y.value - x.value));
    expect(a.customerContribution.map(c => c.name).sort()).toEqual(['Ali', 'Walk-in Customer']);
    expect(a.revenueByCategory.map(c => c.name).sort()).toEqual(['Electronics', 'Grocery']);
  });
  it('aging uses days past the due date', () => {
    const b = Object.fromEntries(a.receivablesAging.map(x => [x.name, x.value]));
    expect(b['1–30 days']).toBe(1000);   // due 20 Sep, today 3 Oct = 13 days past due
    expect(b['Current']).toBe(0);
  });
  it('payables fall back to unpaid bills', () => {
    expect(a.receivablesVsPayables[0]).toMatchObject({ receivables: 1000, payables: 3000 });
  });
  it('inventory + scatter never invent costs', () => {
    expect(a.inventoryByCategory[0]).toEqual({ name: 'Grocery', value: 10000 });
    expect(a.costVsPrice.map(p => p.name)).toEqual(['Rice 5kg', 'Phone Case']);
    expect(a.stockQtyVsValue.map(p => p.name)).toEqual(['Rice 5kg', 'Phone Case']);
  });
});
