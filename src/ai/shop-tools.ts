import type { ToolDef, ToolContext, PeriodSpec, Fact } from './types';
import { mk, empty, money, src, pct } from './tools';
import { inPeriod } from './period';
import { num, r2, liveDoc, toMs, saleTotal, saleDue, purchaseDue, trendBuckets, baseQty } from './finance';
import { toDate } from '../lib/utils';

const dateOf = (d: any) => d.date ?? d.createdAt;
const inRange = (ctx: ToolContext, rows: any[], p: PeriodSpec = ctx.period) =>
  (rows || []).filter(d => liveDoc(d) && inPeriod(new Date(toMs(dateOf(d))), p));
const bump = <K,>(m: Map<K, { n: number; v: number }>, k: K, v: number) => { const c = m.get(k) || { n: 0, v: 0 }; c.n++; c.v += v; m.set(k, c); };
const topOf = (m: Map<string, { n: number; v: number }>, n: number) => [...m.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, n);
const link = (label: string, path: string) => ({ label, path });
const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const keepRatio = (it: any) => { const q = num(it.quantity); return q > 0 ? (q - Math.min(q, num(it.returnedQuantity))) / q : 1; };

export const SHOP_TOOLS: ToolDef[] = [
  /* ── tax ── */
  {
    name: 'tax_summary', title: 'Tax / GST', perm: 'invoices', usesPeriod: true,
    description: 'Sales tax / GST collected on sales, tax paid on purchases, and the net amount payable or refundable.',
    keywords: ['ٹیکس', 'جی ایس ٹی', 'tax', 'gst', 'sales tax', 'vat', 'fbr', 'input tax', 'output tax', 'tax payable', 'tax collected', 'tax kitna', 'ٹیکس'],
    boost: /\b(tax|gst|vat|fbr)\b/i,
    examples: ['how much tax did we collect this month', 'gst payable', 'sales tax last month', 'is mahine kitna tax laga', 'input vs output tax'],
    run(ctx) {
      const t = 'tax_summary', title = 'Tax / GST';
      const sales = inRange(ctx, ctx.data.sales), purchases = inRange(ctx, ctx.data.purchases);
      if (!sales.length && !purchases.length) return empty(t, title, 'sales or purchase invoices', ctx);
      const out = r2(sales.reduce((s, x) => s + num(x.taxAmount ?? x.tax), 0));
      const inn = r2(purchases.reduce((s, x) => s + num(x.taxAmount ?? x.tax), 0));
      const net = r2(out - inn);
      return mk(t, title, {
        summary: `${ctx.period.label}: tax collected on sales ${ctx.fmt(out)}, tax paid on purchases ${ctx.fmt(inn)} → net ${net >= 0 ? 'payable' : 'refundable'} ${ctx.fmt(Math.abs(net))}.`,
        facts: [money(ctx, 'Tax collected (sales)', out), money(ctx, 'Tax paid (purchases)', inn), money(ctx, net >= 0 ? 'Net tax payable' : 'Net tax refundable', Math.abs(net), net > 0 ? 'bad' : 'good')],
        chart: { type: 'bar', title: 'Tax — collected vs paid', data: [{ name: 'Collected', value: out }, { name: 'Paid', value: inn }, { name: 'Net', value: net }], series: [{ key: 'value', name: 'Tax' }] },
        warnings: ['Uses the tax amount saved on each invoice/bill. Returns are not netted off.'],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('purchases', ctx.data.purchases)], link: link('Open Sales Invoices', '/app/sales/invoices'),
      }, ctx);
    },
  },
  /* ── sales returns ── */
  {
    name: 'sales_returns_summary', title: 'Sales returns', perm: 'invoices', usesPeriod: true,
    description: 'Customer returns: total refunded, number of returns, reasons, most returned products and customers.',
    keywords: ['واپسی', 'ریٹرن', 'ریٹرنز', 'sales return', 'sales returns', 'customer return', 'customer returns', 'credit note', 'returned', 'refund', 'refunds', 'wapsi', 'wapis', 'return hua', 'returns'],
    boost: /\b(sales? returns?|customer returns?|refunds?|credit notes?|wapsi|wapis)\b/i,
    examples: ['how much did customers return this month', 'sales returns last month', 'most returned products', 'total refunds', 'is mahine kitna maal wapis aaya'],
    run(ctx) {
      const t = 'sales_returns_summary', title = 'Sales returns';
      const rets = inRange(ctx, ctx.data.salesReturns);
      if (!rets.length) return empty(t, title, 'sales returns', ctx);
      const total = r2(rets.reduce((s, x) => s + num(x.totalRefundAmount), 0));
      const sales = r2(inRange(ctx, ctx.data.sales).reduce((s, x) => s + saleTotal(x), 0));
      const byReason = new Map<string, { n: number; v: number }>(), byProd = new Map<string, { n: number; v: number }>(), byCust = new Map<string, { n: number; v: number }>();
      rets.forEach(r => {
        bump(byCust, r.customerName || 'Walk-in Customer', num(r.totalRefundAmount));
        (r.items || []).forEach((it: any) => { bump(byReason, String(it.reason || 'not stated').replace(/_/g, ' '), num(it.subtotal)); bump(byProd, it.name || it.productId || 'Unknown', num(it.quantity)); });
      });
      const prods = topOf(byProd, Math.max(ctx.limit, 5)), reasons = topOf(byReason, 6), custs = topOf(byCust, 3);
      const rate = pct(total, sales);
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rets.length} return(s) totalling ${ctx.fmt(total)}${sales ? ` (${rate}% of sales)` : ''}.${prods[0] ? ` Most returned: ${prods[0][0]} (${prods[0][1].v} units).` : ''}${reasons[0] ? ` Top reason: ${reasons[0][0]}.` : ''}`,
        facts: [{ label: 'Returns', value: rets.length, text: String(rets.length) }, money(ctx, 'Total refunded', total, 'bad'), { label: 'Return rate (of sales)', value: rate, text: `${rate}%` }, ...(custs[0] ? [money(ctx, `Most refunded: ${custs[0][0]}`, r2(custs[0][1].v))] : [])],
        chart: reasons.length ? { type: 'hbar', title: 'Returns by reason (amount)', data: reasons.map(([k, v]) => ({ name: k, value: r2(v.v) })) } : undefined,
        table: { columns: [{ key: 'product', label: 'Product' }, { key: 'qty', label: 'Units returned', type: 'number' }, { key: 'returns', label: 'Returns', type: 'number' }], rows: prods.map(([k, v]) => ({ product: k, qty: r2(v.v), returns: v.n })) },
        period: ctx.period, sources: [src('salesReturns', ctx.data.salesReturns)], link: link('Open Sales Invoices', '/app/sales/invoices'),
      }, ctx);
    },
  },
  /* ── product margin ── */
  {
    name: 'product_margin', title: 'Product profit & margin', perm: 'invoices', usesPeriod: true,
    description: 'Profit and margin % per product (selling price minus cost), best and worst products.',
    keywords: ['منافع پروڈکٹ', 'most profit', 'highest profit', 'products profit', 'items profit', 'profit per product', 'product margin', 'product profit', 'margin by product', 'profit by product', 'product wise profit', 'most profitable', 'least profitable', 'profitable products', 'kis product mein munafa', 'product ka munafa'],
    boost: /^(?!.*\bcustomers?\b)(?:.*\b(product|item)s?\b.*\b(margin|profit|munafa)\b|.*\b(margin|profit|munafa)\b.*\b(product|item)s?\b|.*\bmost profitable\b|.*\bleast profitable\b)/i,
    examples: ['which products make the most profit', 'margin by product', 'least profitable items', 'product wise profit this month', 'kis product mein sab se zyada munafa hai'],
    run(ctx) {
      const t = 'product_margin', title = 'Product profit & margin';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const cost = new Map<string, number>(); ctx.data.products.forEach(p => cost.set(p.id, num(p.cost)));
      const agg = new Map<string, { qty: number; rev: number; cost: number; noCost: boolean }>();
      sales.forEach(s => (s.items || []).forEach((it: any) => {
        const k = it.name || it.productId || 'Unknown', keep = keepRatio(it), q = baseQty(it) * keep;
        const unitCost = it.cost !== undefined ? num(it.cost) : (cost.get(it.productId) ?? 0);
        const a = agg.get(k) || { qty: 0, rev: 0, cost: 0, noCost: false };
        a.qty += q; a.rev += num(it.subtotal ?? num(it.price) * num(it.quantity)) * keep; a.cost += unitCost * q; if (!unitCost) a.noCost = true; agg.set(k, a);
      }));
      const rows = [...agg.entries()].map(([name, a]) => ({ name, qty: r2(a.qty), revenue: r2(a.rev), cost: r2(a.cost), profit: r2(a.rev - a.cost), margin: a.rev ? r2(((a.rev - a.cost) / a.rev) * 100) : 0, noCost: a.noCost }));
      if (!rows.length) return empty(t, title, 'sold items', ctx);
      const byProfit = [...rows].sort((a, b) => b.profit - a.profit), best = byProfit[0], worst = byProfit[byProfit.length - 1];
      const missing = rows.filter(r => r.noCost).length;
      const totalProfit = r2(rows.reduce((s, r) => s + r.profit, 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: gross profit on items ${ctx.fmt(totalProfit)}. Best: ${best.name} (${ctx.fmt(best.profit)}, ${best.margin}% margin). ${rows.length > 1 ? `Weakest: ${worst.name} (${ctx.fmt(worst.profit)}, ${worst.margin}%).` : ''}`,
        facts: [money(ctx, 'Gross profit (items)', totalProfit, totalProfit >= 0 ? 'good' : 'bad'), money(ctx, `Best: ${best.name}`, best.profit, 'good'), { label: 'Best margin', value: best.margin, text: `${best.margin}%` }],
        chart: { type: 'hbar', title: 'Profit by product', data: byProfit.slice(0, 8).map(r => ({ name: r.name, value: r.profit })) },
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'qty', label: 'Qty (base unit)', type: 'number' }, { key: 'revenue', label: 'Revenue', type: 'money' }, { key: 'cost', label: 'Cost', type: 'money' }, { key: 'profit', label: 'Profit', type: 'money' }, { key: 'margin', label: 'Margin %', type: 'percent' }], rows: byProfit.slice(0, Math.max(ctx.limit, 10)).map(({ noCost: _n, ...r }) => r) },
        warnings: missing ? [`${missing} product(s) have no cost saved, so their profit is overstated.`] : [],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('products', ctx.data.products)], link: link('Open Inventory', '/app/inventory'),
      }, ctx);
    },
  },
  /* ── payment methods ── */
  {
    name: 'payment_methods', title: 'Payment methods', perm: 'invoices', usesPeriod: true,
    description: 'How customers paid: cash, card, bank, credit (udhaar) — amount and number of invoices per method.',
    keywords: ['ادھار', 'نقد', 'udhaar', 'udhar', 'udhaar mein', 'udhar mein', 'credit mein', 'payment method', 'payment methods', 'paid by', 'cash vs card', 'cash sales', 'card sales', 'credit sales', 'udhaar sale', 'udhar sale', 'how customers pay', 'payment type'],
    boost: /\b(payment (method|type)s?|cash (vs|or) card|cash sales|card sales|credit sales|udh?aar)\b/i,
    examples: ['cash vs card sales', 'how did customers pay this month', 'payment method breakdown', 'credit sales this month', 'kitni sale udhaar mein hui'],
    run(ctx) {
      const t = 'payment_methods', title = 'Payment methods';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const by = new Map<string, { n: number; v: number }>();
      sales.forEach(s => bump(by, String(s.paymentMethod || 'not stated').toLowerCase().replace(/_/g, ' '), saleTotal(s)));
      const total = r2(sales.reduce((s, x) => s + saleTotal(x), 0)), unpaid = r2(sales.reduce((s, x) => s + saleDue(x), 0));
      const rows = topOf(by, 10).map(([k, v]) => ({ method: k, invoices: v.n, amount: r2(v.v), share: pct(v.v, total) }));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.map(r => `${r.method} ${ctx.fmt(r.amount)} (${r.share}%)`).join(', ')}. Still unpaid across these invoices: ${ctx.fmt(unpaid)}.`,
        facts: [...rows.slice(0, 4).map(r => money(ctx, `${r.method} (${r.invoices} inv.)`, r.amount)), money(ctx, 'Unpaid (credit given)', unpaid, unpaid > 0 ? 'bad' : 'good')],
        chart: { type: 'donut', title: 'Sales by payment method', data: rows.map(r => ({ name: r.method, value: r.amount })) },
        table: { columns: [{ key: 'method', label: 'Method' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'share', label: 'Share %', type: 'percent' }], rows },
        period: ctx.period, sources: [src('sales', ctx.data.sales)], link: link('Open Sales Invoices', '/app/sales/invoices'),
      }, ctx);
    },
  },
  /* ── sales by weekday / hour ── */
  {
    name: 'sales_by_time', title: 'Sales by day and hour', perm: 'invoices', usesPeriod: true,
    description: 'Which weekday and which hour of the day brings the most sales.',
    keywords: ['busiest day', 'best day', 'peak hour', 'peak hours', 'busiest hour', 'weekday', 'sales by weekday', 'sales by hour', 'which day', 'kis din', 'sab se zyada sale kis din', 'rush'],
    boost: /\b(busiest|peak|rush|weekday|which day|best day|kis din|kon si din|konsa din)\b/i,
    examples: ['which day has the most sales', 'peak hours', 'busiest day of the week', 'sales by weekday', 'kis din sab se zyada sale hoti hai'],
    run(ctx) {
      const t = 'sales_by_time', title = 'Sales by day and hour';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      const day = new Map<number, { n: number; v: number }>(), hour = new Map<number, { n: number; v: number }>();
      sales.forEach(s => { const d = toDate(dateOf(s)); bump(day, d.getDay(), saleTotal(s)); bump(hour, d.getHours(), saleTotal(s)); });
      const days = DAYS.map((n, i) => ({ name: n, value: r2(day.get(i)?.v || 0), invoices: day.get(i)?.n || 0 }));
      const bestDay = [...days].sort((a, b) => b.value - a.value)[0];
      const hours = [...hour.entries()].sort((a, b) => b[1].v - a[1].v);
      const hourLabel = (h: number) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
      const times = new Set(sales.map(s => toDate(dateOf(s)).getHours())), hourReliable = times.size > 1;
      return mk(t, title, {
        summary: `${ctx.period.label}: best weekday is ${bestDay.name} (${ctx.fmt(bestDay.value)} from ${bestDay.invoices} invoices).${hourReliable && hours[0] ? ` Busiest hour: ${hourLabel(hours[0][0])} (${ctx.fmt(r2(hours[0][1].v))}).` : ''}`,
        facts: [{ label: 'Best weekday', text: bestDay.name }, money(ctx, 'Best weekday sales', bestDay.value, 'good'), ...(hourReliable && hours[0] ? [{ label: 'Busiest hour', text: hourLabel(hours[0][0]) } as Fact] : [])],
        chart: { type: 'bar', title: 'Sales by weekday', data: days.map(d => ({ name: d.name.slice(0, 3), value: d.value })), series: [{ key: 'value', name: 'Sales' }] },
        table: { columns: [{ key: 'name', label: 'Weekday' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'value', label: 'Sales', type: 'money' }], rows: days },
        warnings: hourReliable ? [] : ['Invoices have no real time of day saved, so hourly figures are skipped.'],
        period: ctx.period, sources: [src('sales', ctx.data.sales)],
      }, ctx);
    },
  },
  /* ── estimates ── */
  {
    name: 'estimates_status', title: 'Estimates / quotations', perm: 'invoices', usesPeriod: true, needs: ['estimates'],
    description: 'Quotations sent, accepted, declined, converted to invoices, expired and still open; conversion rate.',
    keywords: ['how many quotations', 'how many estimates', 'quotations pending', 'pending quotations', 'estimates pending', 'pending estimates', 'quotations are pending', 'estimate', 'estimates', 'quotation', 'quotations', 'quote', 'quotes', 'proforma', 'quotation status', 'conversion rate'],
    boost: /\b(estimates?|quotations?|quotes?)\b/i,
    examples: ['how many quotations are pending', 'estimates this month', 'quotation conversion rate', 'which estimates expired', 'kitne quotations pending hain'],
    run(ctx) {
      const t = 'estimates_status', title = 'Estimates / quotations';
      const all = ctx.data.estimates || [], rows = inRange(ctx, all);
      if (!rows.length) return empty(t, title, 'estimates', ctx);
      const st = new Map<string, { n: number; v: number }>(); rows.forEach(e => bump(st, e.status || 'draft', num(e.totalAmount)));
      const get = (k: string) => st.get(k) || { n: 0, v: 0 };
      const open = rows.filter(e => ['draft', 'sent'].includes(e.status)), expired = open.filter(e => e.expirationDate && toMs(e.expirationDate) < ctx.now.getTime());
      const decided = get('accepted').n + get('invoiced').n + get('declined').n;
      const conv = decided ? pct(get('accepted').n + get('invoiced').n, decided) : 0;
      const openValue = r2(open.reduce((s, e) => s + num(e.totalAmount), 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} estimate(s); ${open.length} still open worth ${ctx.fmt(openValue)} (${expired.length} past expiry); ${get('invoiced').n} converted to invoices. ${decided ? `Win rate ${conv}%.` : ''}`,
        facts: [{ label: 'Estimates', value: rows.length, text: String(rows.length) }, { label: 'Open (draft/sent)', value: open.length, text: String(open.length) }, money(ctx, 'Open value', openValue), { label: 'Past expiry', value: expired.length, text: String(expired.length), tone: expired.length ? 'bad' : 'good' }, { label: 'Win rate', value: conv, text: decided ? `${conv}%` : 'n/a' }],
        chart: { type: 'hbar', title: 'Estimates by status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v.n })) },
        table: { columns: [{ key: 'status', label: 'Status' }, { key: 'count', label: 'Count', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: [...st.entries()].map(([k, v]) => ({ status: k, count: v.n, amount: r2(v.v) })) },
        period: ctx.period, sources: [src('estimates', all)],
      }, ctx);
    },
  },
  /* ── recurring invoices ── */
  {
    name: 'recurring_upcoming', title: 'Recurring invoices', perm: 'invoices', needs: ['recurringInvoices'],
    description: 'Active recurring invoices and which ones are due to be generated soon, with expected amount.',
    keywords: ['recurring', 'recurring invoice', 'recurring invoices', 'subscription invoices', 'repeat invoices', 'auto invoices', 'next invoice due'],
    boost: /\b(recurring|repeat invoices?|subscriptions?)\b/i,
    examples: ['which recurring invoices are due soon', 'recurring invoices', 'upcoming subscription invoices', 'monthly recurring revenue'],
    run(ctx) {
      const t = 'recurring_upcoming', title = 'Recurring invoices';
      const all = (ctx.data.recurringInvoices || []).filter(r => liveDoc(r) && r.isActive !== false);
      if (!all.length) return mk(t, title, { summary: 'You have no active recurring invoices.', facts: [{ label: 'Active templates', value: 0, text: '0' }], sources: [src('recurringInvoices', ctx.data.recurringInvoices || [])] }, ctx);
      const horizon = ctx.now.getTime() + 30 * 86400000;
      const sorted = [...all].sort((a, b) => toMs(a.nextDueDate) - toMs(b.nextDueDate));
      const soon = sorted.filter(r => toMs(r.nextDueDate) <= horizon);
      const perMonth = r2(all.reduce((s, r) => s + num(r.totalAmount) * (r.frequency === 'weekly' ? 52 / 12 : r.frequency === 'yearly' ? 1 / 12 : 1), 0));
      return mk(t, title, {
        summary: `${all.length} active recurring invoice(s), about ${ctx.fmt(perMonth)} per month. ${soon.length} due in the next 30 days worth ${ctx.fmt(r2(soon.reduce((s, r) => s + num(r.totalAmount), 0)))}.`,
        facts: [{ label: 'Active templates', value: all.length, text: String(all.length) }, money(ctx, 'Approx. per month', perMonth), { label: 'Due in 30 days', value: soon.length, text: String(soon.length) }],
        table: { columns: [{ key: 'name', label: 'Template' }, { key: 'customer', label: 'Customer' }, { key: 'frequency', label: 'Frequency' }, { key: 'next', label: 'Next due', type: 'date' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: sorted.slice(0, Math.max(ctx.limit, 10)).map(r => ({ name: r.templateName, customer: r.customerName || '', frequency: r.frequency, next: iso(r.nextDueDate), amount: r2(num(r.totalAmount)) })) },
        sources: [src('recurringInvoices', ctx.data.recurringInvoices)], link: link('Open Recurring Invoices', '/app/sales/recurring'),
      }, ctx);
    },
  },
  /* ── purchases ── */
  {
    name: 'purchases_summary', title: 'Purchases', perm: 'bills', usesPeriod: true,
    description: 'Total purchases from suppliers, how much is paid or still due, top suppliers and most purchased items.',
    keywords: ['خریداری', 'خرید', 'purchase', 'purchased', 'we purchase', 'we bought', 'how much purchase', 'purchases', 'total purchases', 'purchase summary', 'top suppliers', 'biggest supplier', 'bought', 'khareedari', 'kharidari', 'maal kharida', 'purchase kitni', 'supplier wise'],
    boost: /\b(purchases?|khareedari|kharidari)\b/i,
    examples: ['how much did we purchase this month', 'top suppliers', 'total purchases last month', 'is mahine kitni khareedari hui', 'which supplier do we buy most from'],
    run(ctx) {
      const t = 'purchases_summary', title = 'Purchases';
      const rows = inRange(ctx, ctx.data.purchases);
      if (!rows.length) return empty(t, title, 'purchase bills', ctx);
      const total = r2(rows.reduce((s, x) => s + num(x.totalAmount), 0)), due = r2(rows.reduce((s, x) => s + purchaseDue(x), 0));
      const sup = new Map<string, { n: number; v: number }>(), items = new Map<string, { n: number; v: number }>();
      rows.forEach(p => { bump(sup, p.supplierName || 'Unknown supplier', num(p.totalAmount)); (p.items || []).forEach((it: any) => bump(items, it.name || it.productId || 'Unknown', num(it.subtotal))); });
      const ts = topOf(sup, Math.max(ctx.limit, 5)), ti = topOf(items, 5);
      const buckets = trendBuckets(ctx.period).map(b => ({ name: b.label, value: r2(rows.filter(s => inPeriod(toDate(dateOf(s)), b)).reduce((x, s) => x + num(s.totalAmount), 0)) }));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} bill(s) totalling ${ctx.fmt(total)}; ${ctx.fmt(r2(total - due))} paid, ${ctx.fmt(due)} still due. Top supplier: ${ts[0][0]} (${ctx.fmt(r2(ts[0][1].v))}).`,
        facts: [money(ctx, 'Total purchases', total), { label: 'Bills', value: rows.length, text: String(rows.length) }, money(ctx, 'Paid', r2(total - due), 'good'), money(ctx, 'Still due', due, due > 0 ? 'bad' : 'good')],
        chart: { type: buckets.length > 12 ? 'area' : 'bar', title: `Purchases — ${ctx.period.label}`, data: buckets, series: [{ key: 'value', name: 'Purchases' }] },
        table: { columns: [{ key: 'supplier', label: 'Supplier' }, { key: 'bills', label: 'Bills', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: ts.map(([k, v]) => ({ supplier: k, bills: v.n, amount: r2(v.v) })) },
        warnings: ti.length ? [`Most purchased items: ${ti.map(([k, v]) => `${k} (${ctx.fmt(r2(v.v))})`).join(', ')}.`] : [],
        period: ctx.period, sources: [src('purchases', ctx.data.purchases)], link: link('Open Purchase Bills', '/app/purchases/bills'),
      }, ctx);
    },
  },
  {
    name: 'purchase_returns_summary', title: 'Purchase returns', perm: 'bills', usesPeriod: true,
    description: 'Goods returned to suppliers: total value, number of returns, suppliers and products involved.',
    keywords: ['purchase return', 'purchase returns', 'debit note', 'debit notes', 'returned to supplier', 'supplier return', 'supplier ko wapsi', 'return to vendor'],
    boost: /\b(purchase returns?|debit notes?|supplier returns?|returned to (the )?supplier)\b/i,
    examples: ['how much did we return to suppliers', 'purchase returns this month', 'debit notes', 'supplier ko kitna maal wapis kiya'],
    run(ctx) {
      const t = 'purchase_returns_summary', title = 'Purchase returns';
      const rets = inRange(ctx, ctx.data.purchaseReturns);
      if (!rets.length) return empty(t, title, 'purchase returns', ctx);
      const total = r2(rets.reduce((s, x) => s + num(x.totalRefundAmount), 0));
      const sup = new Map<string, { n: number; v: number }>(), prod = new Map<string, { n: number; v: number }>();
      rets.forEach(r => { bump(sup, r.supplierName || 'Unknown supplier', num(r.totalRefundAmount)); (r.items || []).forEach((it: any) => bump(prod, it.name || it.productId || 'Unknown', num(it.quantity))); });
      const ts = topOf(sup, 5), tp = topOf(prod, Math.max(ctx.limit, 5));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rets.length} return(s) to suppliers worth ${ctx.fmt(total)}. Most: ${ts[0][0]} (${ctx.fmt(r2(ts[0][1].v))}).`,
        facts: [{ label: 'Returns', value: rets.length, text: String(rets.length) }, money(ctx, 'Total value', total)],
        table: { columns: [{ key: 'product', label: 'Product' }, { key: 'qty', label: 'Units returned', type: 'number' }], rows: tp.map(([k, v]) => ({ product: k, qty: r2(v.v) })) },
        period: ctx.period, sources: [src('purchaseReturns', ctx.data.purchaseReturns)], link: link('Open Purchase Returns', '/app/purchases/returns'),
      }, ctx);
    },
  },
  {
    name: 'purchase_orders_status', title: 'Purchase orders', perm: 'orders', usesPeriod: true, needs: ['purchaseOrders'],
    description: 'Purchase orders by status (pending, received, cancelled) and the value still open.',
    keywords: ['orders are pending', 'purchase orders pending', 'pending purchase orders', 'purchase order', 'purchase orders', 'po status', 'pending orders', 'open orders', 'orders pending', 'order status'],
    boost: /\b(purchase orders?|po)\b/i,
    examples: ['which purchase orders are pending', 'purchase orders this month', 'open purchase orders', 'kitne purchase orders pending hain'],
    run(ctx) {
      const t = 'purchase_orders_status', title = 'Purchase orders';
      const all = ctx.data.purchaseOrders || [], rows = inRange(ctx, all);
      if (!rows.length) return empty(t, title, 'purchase orders', ctx);
      const amt = (o: any) => num(o.totalAmount ?? o.total ?? o.amount);
      const st = new Map<string, { n: number; v: number }>(); rows.forEach(o => bump(st, String(o.status || 'unknown').toLowerCase(), amt(o)));
      const closed = /received|completed|closed|cancel|billed/;
      const open = rows.filter(o => !closed.test(String(o.status || '').toLowerCase()));
      const late = open.filter(o => { const d = o.expectedDate ?? o.expectedDeliveryDate ?? o.deliveryDate ?? o.dueDate; return d && toMs(d) < ctx.now.getTime(); });
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} purchase order(s); ${open.length} still open worth ${ctx.fmt(r2(open.reduce((s, o) => s + amt(o), 0)))}${late.length ? `, ${late.length} past their expected date` : ''}.`,
        facts: [{ label: 'Orders', value: rows.length, text: String(rows.length) }, { label: 'Open', value: open.length, text: String(open.length) }, { label: 'Past expected date', value: late.length, text: String(late.length), tone: late.length ? 'bad' : 'good' }],
        table: { columns: [{ key: 'status', label: 'Status' }, { key: 'count', label: 'Orders', type: 'number' }, { key: 'amount', label: 'Value', type: 'money' }], rows: [...st.entries()].map(([k, v]) => ({ status: k, count: v.n, amount: r2(v.v) })) },
        period: ctx.period, sources: [src('purchaseOrders', all)],
      }, ctx);
    },
  },
  {
    name: 'bills_unpaid', title: 'Unpaid supplier bills', perm: 'bills',
    description: 'Supplier bills that are still unpaid or part-paid, oldest first, with the total owed.',
    keywords: ['بل باقی', 'ادائیگی باقی', 'bills are unpaid', 'bills unpaid', 'bills pending', 'bills overdue', 'bills are due', 'unpaid bills', 'bills due', 'due bills', 'bills to pay', 'pending bills', 'overdue bills', 'kin ko payment deni', 'kis ko paisa dena', 'bills baqaya'],
    boost: /\b(unpaid|pending|overdue|due)\b.*\bbills?\b|\bbills?\b.*\b(unpaid|due|overdue)\b|\bpayment deni\b/i,
    examples: ['which bills are unpaid', 'bills due this week', 'overdue supplier bills', 'kin suppliers ko payment deni hai'],
    run(ctx) {
      const t = 'bills_unpaid', title = 'Unpaid supplier bills';
      const rows = ctx.data.purchases.filter(p => liveDoc(p) && purchaseDue(p) > 0.004).sort((a, b) => toMs(dateOf(a)) - toMs(dateOf(b)));
      if (!rows.length) return mk(t, title, { summary: 'All supplier bills are paid. Nothing is due.', facts: [money(ctx, 'Unpaid bills', 0, 'good')], sources: [src('purchases', ctx.data.purchases)] }, ctx);
      const total = r2(rows.reduce((s, p) => s + purchaseDue(p), 0));
      const withDue = rows.filter(p => p.dueDate), overdue = withDue.filter(p => toMs(p.dueDate) < ctx.now.getTime());
      const age = (p: any) => Math.floor((ctx.now.getTime() - toMs(dateOf(p))) / 86400000);
      return mk(t, title, {
        summary: `${rows.length} unpaid bill(s) totalling ${ctx.fmt(total)}. Oldest: ${rows[0].billNumber} from ${rows[0].supplierName || 'a supplier'} (${age(rows[0])} days old).${withDue.length ? ` ${overdue.length} past due date.` : ''}`,
        facts: [{ label: 'Unpaid bills', value: rows.length, text: String(rows.length) }, money(ctx, 'Total owed', total, 'bad'), ...(withDue.length ? [{ label: 'Past due date', value: overdue.length, text: String(overdue.length), tone: overdue.length ? 'bad' : 'good' } as Fact] : [])],
        table: { columns: [{ key: 'bill', label: 'Bill' }, { key: 'supplier', label: 'Supplier' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'age', label: 'Days old', type: 'number' }, { key: 'due', label: 'Due', type: 'money' }], rows: rows.slice(0, Math.max(ctx.limit, 10)).map(p => ({ bill: p.billNumber, supplier: p.supplierName || '', date: iso(dateOf(p)), age: age(p), due: r2(purchaseDue(p)) })) },
        sources: [src('purchases', ctx.data.purchases)], link: link('Open Purchase Bills', '/app/purchases/bills'),
      }, ctx);
    },
  },
  /* ── stock ── */
  {
    name: 'dead_stock', title: 'Dead / slow-moving stock', perm: 'inventory', usesPeriod: true,
    description: 'Products that are in stock but have not sold for a long time (default 90 days), and the money tied up in them.',
    keywords: ['پرانا مال', 'نہیں بک رہا', 'dead stock', 'slow moving', 'slow-moving', 'not selling', 'not sold', 'unsold', 'idle stock', 'stuck stock', 'maal nahi bik raha', 'nahi bikta', 'purana maal'],
    boost: /\b(dead stock|slow.?moving|not selling|unsold|idle stock|stuck stock|nahi bik)/i,
    examples: ['which products are not selling', 'dead stock', 'slow moving items', 'idle stock value', 'kaun sa maal nahi bik raha'],
    run(ctx) {
      const t = 'dead_stock', title = 'Dead / slow-moving stock';
      const days = ctx.period.assumed || ctx.period.allTime ? 90 : Math.max(7, Math.round((ctx.period.end.getTime() - ctx.period.start.getTime()) / 86400000) + 1);
      const since = ctx.now.getTime() - days * 86400000;
      const sold = new Set<string>();
      ctx.data.sales.filter(liveDoc).forEach(s => { if (toMs(dateOf(s)) >= since) (s.items || []).forEach((it: any) => { sold.add(it.productId); if (it.name) sold.add(it.name); }); });
      const stocked = ctx.data.products.filter(p => num(p.stockLevel) > 0);
      if (!stocked.length) return empty(t, title, 'products in stock', ctx);
      const idle = stocked.filter(p => !sold.has(p.id) && !sold.has(p.name)).map(p => ({ name: p.name, sku: p.sku || '', qty: num(p.stockLevel), value: r2(num(p.stockLevel) * num(p.cost)) })).sort((a, b) => b.value - a.value);
      const stuck = r2(idle.reduce((s, x) => s + x.value, 0)), totalVal = r2(stocked.reduce((s, p) => s + num(p.stockLevel) * num(p.cost), 0));
      if (!idle.length) return mk(t, title, { summary: `Every product in stock has sold at least once in the last ${days} days.`, facts: [{ label: 'Idle products', value: 0, text: '0', tone: 'good' }], sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)] }, ctx);
      return mk(t, title, {
        summary: `${idle.length} of ${stocked.length} stocked products had no sale in the last ${days} days, tying up ${ctx.fmt(stuck)} (${pct(stuck, totalVal)}% of stock value). Biggest: ${idle[0].name} (${ctx.fmt(idle[0].value)}).`,
        facts: [{ label: 'Idle products', value: idle.length, text: `${idle.length} of ${stocked.length}`, tone: 'bad' }, money(ctx, 'Money tied up', stuck, 'bad'), { label: 'Window', value: days, text: `${days} days` }],
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'qty', label: 'In stock', type: 'number' }, { key: 'value', label: 'Stock value', type: 'money' }], rows: idle.slice(0, Math.max(ctx.limit, 10)) },
        warnings: [`“Idle” means no sale in the last ${days} days. Say “last 180 days” to widen it.`],
        sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)], link: link('Open Inventory', '/app/inventory'),
      }, ctx);
    },
  },
  {
    name: 'batch_expiry', title: 'Batch expiry', perm: 'inventory', needs: ['batch_records'],
    description: 'Batches/lots that are expired or about to expire (30 / 90 days), with quantity and cost at risk.',
    keywords: ['ایکسپائری', 'میعاد', 'expiry', 'expired', 'expiring', 'expire', 'near expiry', 'expiry date', 'batch expiry', 'batches', 'shelf life', 'expire hone wali', 'expiry kab'],
    boost: /^(?!.*\b(members?|memberships?|subscriptions?)\b).*\b(expir\w*|near expiry|shelf life)\b/i,
    examples: ['which batches are expiring soon', 'expired stock', 'near expiry medicines', 'expiry in next 30 days', 'kaun si dawai expire hone wali hai'],
    run(ctx) {
      const t = 'batch_expiry', title = 'Batch expiry';
      const all = ctx.data.extra.batch_records || [];
      if (!all.length) return fail0(ctx, t, title, 'No batch records found. Add batches in Inventory → Batch & Expiry Tracker and I can track expiry.');
      const rows = all.filter(b => b.expiryDate && Number.isFinite(toMs(b.expiryDate)) && !/quarantin/i.test(String(b.status || ''))).map(b => ({ b, days: Math.ceil((toMs(b.expiryDate) - ctx.now.getTime()) / 86400000), val: num(b.quantity) * num(b.unitCost) })).sort((a, c) => a.days - c.days);
      const exp = rows.filter(r => r.days < 0), c30 = rows.filter(r => r.days >= 0 && r.days <= 30), c90 = rows.filter(r => r.days > 30 && r.days <= 90);
      const risk = (a: typeof rows) => r2(a.reduce((s, r) => s + r.val, 0));
      return mk(t, title, {
        summary: `${exp.length} batch(es) already expired (${ctx.fmt(risk(exp))}), ${c30.length} expire within 30 days (${ctx.fmt(risk(c30))}), ${c90.length} within 31–90 days (${ctx.fmt(risk(c90))}).`,
        facts: [{ label: 'Expired', value: exp.length, text: String(exp.length), tone: exp.length ? 'bad' : 'good' }, money(ctx, 'Expired value', risk(exp), exp.length ? 'bad' : 'good'), { label: 'Within 30 days', value: c30.length, text: String(c30.length), tone: c30.length ? 'bad' : 'good' }, { label: 'Within 90 days', value: c90.length, text: String(c90.length) }],
        table: { columns: [{ key: 'batch', label: 'Batch' }, { key: 'product', label: 'Product' }, { key: 'expiry', label: 'Expiry', type: 'date' }, { key: 'days', label: 'Days left', type: 'number' }, { key: 'qty', label: 'Qty', type: 'number' }, { key: 'value', label: 'Cost', type: 'money' }], rows: [...exp, ...c30, ...c90].slice(0, Math.max(ctx.limit, 10)).map(r => ({ batch: r.b.batchNumber, product: r.b.productName, expiry: iso(r.b.expiryDate), days: r.days, qty: num(r.b.quantity), value: r2(r.val) })) },
        sources: [src('batch_records', all)], link: link('Open Batch & Expiry', '/app/inventory/batch-expiry'),
      }, ctx);
    },
  },
  {
    name: 'stock_adjustments_summary', title: 'Stock adjustments', perm: 'inventory', usesPeriod: true, needs: ['stock_adjustments'],
    description: 'Stock adjustments (damage, theft, expired, count differences): number, cost impact and reasons.',
    keywords: ['stock adjustment', 'stock adjustments', 'adjustments', 'stock loss', 'stock damage', 'damaged stock', 'theft', 'shrinkage', 'stock difference', 'maal kharab', 'maal kam'],
    boost: /\b(stock adjustments?|shrinkage|damaged stock|stock loss)\b/i,
    examples: ['stock adjustments this month', 'how much stock was damaged', 'stock loss last month', 'shrinkage', 'kitna maal kharab hua'],
    run(ctx) {
      const t = 'stock_adjustments_summary', title = 'Stock adjustments';
      const all = ctx.data.extra.stock_adjustments || [], rows = inRange(ctx, all);
      if (!rows.length) return empty(t, title, 'stock adjustments', ctx);
      const by = new Map<string, { n: number; v: number }>(); rows.forEach(a => bump(by, String(a.reason || 'other').replace(/_/g, ' '), num(a.totalImpactAmount)));
      const net = r2(rows.reduce((s, a) => s + num(a.totalImpactAmount), 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} adjustment(s) with net cost impact ${ctx.fmt(net)}. Biggest reason: ${topOf(by, 1)[0][0]}.`,
        facts: [{ label: 'Adjustments', value: rows.length, text: String(rows.length) }, money(ctx, 'Net cost impact', net, net < 0 ? 'bad' : 'neutral')],
        chart: { type: 'hbar', title: 'Impact by reason', data: topOf(by, 6).map(([k, v]) => ({ name: k, value: r2(v.v) })) },
        table: { columns: [{ key: 'reason', label: 'Reason' }, { key: 'count', label: 'Adjustments', type: 'number' }, { key: 'impact', label: 'Cost impact', type: 'money' }], rows: topOf(by, 8).map(([k, v]) => ({ reason: k, count: v.n, impact: r2(v.v) })) },
        period: ctx.period, sources: [src('stock_adjustments', all)],
      }, ctx);
    },
  },
  {
    name: 'warehouse_stock', title: 'Stock by warehouse', perm: 'inventory', needs: ['stockMovements', 'warehouses'],
    description: 'Stock quantity and value held in each warehouse, built from stock movements.',
    keywords: ['warehouse stock', 'stock by warehouse', 'warehouse wise', 'godam wise', 'stock in warehouse', 'which warehouse', 'warehouse value'],
    boost: /\bwarehouses?\b.*\b(stock|value|quantity)\b|\bstock\b.*\bwarehouses?\b|\bgodam wise\b/i,
    examples: ['stock by warehouse', 'how much stock is in each warehouse', 'warehouse wise stock value', 'har godam mein kitna maal hai'],
    run(ctx) {
      const t = 'warehouse_stock', title = 'Stock by warehouse';
      const mv = ctx.data.stockMovements || [];
      if (!mv.length) return empty(t, title, 'stock movements', ctx);
      const names = new Map<string, string>(); (ctx.data.warehouses || []).forEach(w => names.set(w.id, w.name || w.id));
      const by = new Map<string, { n: number; v: number; q: number }>();
      mv.filter(liveDoc).forEach(m => { const k = names.get(m.warehouseId) || m.warehouseId || 'Main / unassigned'; const c = by.get(k) || { n: 0, v: 0, q: 0 }; c.n++; c.q += num(m.quantity); c.v += num(m.quantity) * num(m.unitCost); by.set(k, c); });
      const rows = [...by.entries()].map(([name, c]) => ({ warehouse: name, movements: c.n, quantity: r2(c.q), value: r2(c.v) })).sort((a, b) => b.value - a.value);
      return mk(t, title, {
        summary: `Stock held per warehouse (from ${mv.length} movements): ${rows.slice(0, 4).map(r => `${r.warehouse} ${ctx.fmt(r.value)}`).join(', ')}.`,
        facts: rows.slice(0, 4).map(r => money(ctx, r.warehouse, r.value)),
        chart: { type: 'hbar', title: 'Stock value by warehouse', data: rows.slice(0, 8).map(r => ({ name: r.warehouse, value: r.value })) },
        table: { columns: [{ key: 'warehouse', label: 'Warehouse' }, { key: 'movements', label: 'Movements', type: 'number' }, { key: 'quantity', label: 'Net qty', type: 'number' }, { key: 'value', label: 'Value', type: 'money' }], rows },
        warnings: ['Built by adding up stock movements, so it can differ slightly from the product stock levels.'],
        sources: [src('stockMovements', mv)],
      }, ctx);
    },
  },
];

function fail0(ctx: ToolContext, t: string, title: string, summary: string) {
  return mk(t, title, { ok: false, summary, sources: [] }, ctx);
}
