import type { ToolDef, ToolContext, PeriodSpec, Fact } from './types';
import { mk, empty, money, src, pct } from './tools';
import { inPeriod } from './period';
import { num, r2, liveDoc, toMs, trendBuckets } from './finance';
import { toDate } from '../lib/utils';

const discOf = (d: any) => num(d.discountAmount ?? d.discount);
const inRange = (ctx: ToolContext, rows: any[], p: PeriodSpec = ctx.period) =>
  rows.filter(d => liveDoc(d) && inPeriod(new Date(toMs(d.date ?? d.createdAt)), p));

export const DISCOUNT_TOOLS: ToolDef[] = [
  {
    name: 'discount_summary', title: 'Discounts', perm: 'invoices', usesPeriod: true,
    description: 'Discounts given to customers on sales invoices (and received on purchases): total amount, how many invoices had a discount, share of gross sales, biggest discounts and customers who got the most.',
    keywords: ['ڈسکاؤنٹ', 'رعایت', 'چھوٹ', 'ڈسکاونٹ', 'discount', 'discounts', 'discounted', 'rebate', 'markdown', 'price cut', 'chhoot', 'choot', 'riayat', 'kam rate', 'discount diya', 'discount kitna'],
    boost: /\b(discount|discounts|discounted|rebate|chhoot|choot|riayat)\b/i,
    examples: ['how much discount did we give this month', 'total discounts last month', 'which invoices had a discount', 'top customers by discount', 'is mahine kitna discount diya'],
    run(ctx) {
      const t = 'discount_summary', title = 'Discounts';
      const sales = inRange(ctx, ctx.data.sales);
      const purchases = inRange(ctx, ctx.data.purchases || []);
      const given = sales.filter(s => discOf(s) > 0);
      const received = purchases.filter(s => discOf(s) > 0);
      if (!sales.length && !purchases.length) return empty(t, title, 'invoices', ctx);

      const totalGiven = r2(given.reduce((s, x) => s + discOf(x), 0));
      const totalReceived = r2(received.reduce((s, x) => s + discOf(x), 0));
      const gross = r2(sales.reduce((s, x) => s + (num(x.subtotal) || num(x.total ?? x.totalAmount) + discOf(x)), 0));
      const share = pct(totalGiven, gross);

      if (!given.length && !received.length) {
        return mk(t, title, {
          summary: `${ctx.period.label}: no discounts were given on ${sales.length} sales invoice(s).`,
          facts: [money(ctx, 'Discount given', 0, 'neutral'), { label: 'Invoices', value: sales.length, text: String(sales.length) }],
          period: ctx.period, sources: [src('sales', ctx.data.sales)], link: { label: 'Open Sales Invoices', path: '/app/sales/invoices' },
        }, ctx);
      }

      const byCust = new Map<string, { n: number; v: number }>();
      given.forEach(s => { const k = s.customerName || 'Walk-in Customer'; const c = byCust.get(k) || { n: 0, v: 0 }; c.n++; c.v += discOf(s); byCust.set(k, c); });
      const top = [...byCust.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, Math.max(ctx.limit, 5));
      const biggest = [...given].sort((a, b) => discOf(b) - discOf(a)).slice(0, Math.max(ctx.limit, 5));
      const buckets = trendBuckets(ctx.period).map(b => ({ name: b.label, value: r2(given.filter(s => inPeriod(toDate(s.date), b)).reduce((x, s) => x + discOf(s), 0)) }));

      const facts: Fact[] = [
        money(ctx, 'Discount given', totalGiven, 'neutral'),
        { label: 'Invoices with discount', value: given.length, text: `${given.length} of ${sales.length}` },
        { label: 'Share of gross sales', value: share, text: `${share}%` },
        money(ctx, 'Average discount', r2(totalGiven / Math.max(given.length, 1))),
      ];
      if (received.length) facts.push(money(ctx, 'Discount received (purchases)', totalReceived, 'good'));

      return mk(t, title, {
        summary: `${ctx.period.label}: you gave ${ctx.fmt(totalGiven)} in discounts on ${given.length} of ${sales.length} invoices (${share}% of gross sales).${received.length ? ` Suppliers gave you ${ctx.fmt(totalReceived)} on ${received.length} bill(s).` : ''}${top[0] ? ` Most discount: ${top[0][0]} (${ctx.fmt(top[0][1].v)}).` : ''}`,
        facts,
        chart: given.length ? { type: buckets.length > 12 ? 'area' : 'bar', title: `Discounts given — ${ctx.period.label}`, data: buckets, series: [{ key: 'value', name: 'Discount' }] } : undefined,
        table: {
          columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'customer', label: 'Customer' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'discount', label: 'Discount', type: 'money' }, { key: 'total', label: 'Invoice total', type: 'money' }],
          rows: biggest.map(s => ({ invoice: s.invoiceNumber, customer: s.customerName || 'Walk-in Customer', date: toDate(s.date).toISOString(), discount: r2(discOf(s)), total: r2(num(s.total ?? s.totalAmount)) })),
        },
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('purchases', ctx.data.purchases || [])],
        link: { label: 'Open Sales Invoices', path: '/app/sales/invoices' },
      }, ctx);
    },
  },
];
