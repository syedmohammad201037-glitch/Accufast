import type { ToolDef, ToolContext, PeriodSpec, Fact } from './types';
import { mk, empty, money, src, pct } from './tools';
import { inPeriod, monthRange } from './period';
import { num, r2, liveDoc, toMs, saleTotal, saleDue, computePnL, baseQty } from './finance';
import { toDate } from '../lib/utils';

const DAY = 86400000;
const dateOf = (d: any) => d.date ?? d.createdAt;
const inRange = (ctx: ToolContext, rows: any[], p: PeriodSpec = ctx.period) => (rows || []).filter(d => liveDoc(d) && inPeriod(new Date(toMs(dateOf(d))), p));
const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const keep = (it: any) => { const q = num(it.quantity); return q > 0 ? (q - Math.min(q, num(it.returnedQuantity))) / q : 1; };
const prevPeriod = (p: PeriodSpec): PeriodSpec => { const len = p.end.getTime() - p.start.getTime() + 1; return { start: new Date(p.start.getTime() - len), end: new Date(p.start.getTime() - 1), label: 'previous period' }; };
const lim = (ctx: ToolContext, n: number) => (ctx.limit >= 50 ? ctx.limit : Math.max(ctx.limit, n));
const unitCostOf = (ctx: ToolContext, it: any) => (it.cost !== undefined ? num(it.cost) : num(ctx.data.products.find(p => p.id === it.productId)?.cost));

export const MORE_TOOLS: ToolDef[] = [
  {
    name: 'reorder_suggestions', title: 'What to reorder', perm: 'inventory',
    description: 'Products to reorder now: stock that will last under 14 days at the recent selling speed (or is at its minimum), with a suggested quantity for 30 days and its cost.',
    keywords: ['kya order', 'order karna', 'order karun', 'order karna chahiye', 'reorder', 're-order', 'restock', 'what should i order', 'what to order', 'what to buy', 'what should i buy', 'purchase suggestions', 'order suggestions', 'kya order karun', 'kya kharidna', 'kitna order', 'maal mangwana'],
    boost: /\b(re-?order|restock|what (should i|to) (order|buy)|kya (order|kharid\w*)|maal mangwana)\b/i,
    examples: ['what should I reorder', 'which products need restocking', 'what to buy this week', 'kya order karna chahiye'],
    run(ctx) {
      const t = 'reorder_suggestions', title = 'What to reorder';
      const since = ctx.now.getTime() - 30 * DAY, sold = new Map<string, number>();
      ctx.data.sales.filter(liveDoc).forEach(s => { if (toMs(dateOf(s)) >= since) (s.items || []).forEach((it: any) => sold.set(it.productId, (sold.get(it.productId) || 0) + baseQty(it) * keep(it))); });
      const P = ctx.data.products.filter(liveDoc);
      if (!P.length) return empty(t, title, 'products', ctx);
      const rows = P.map(p => { const q30 = sold.get(p.id) || 0, v = q30 / 30, stock = num(p.stockLevel), min = Number(p.minStockLevel || p.minStock || 5), cover = v > 0 ? stock / v : null; return { p, q30, stock, min, cover, need: Math.max(0, Math.ceil(v * 30 - stock)) }; })
        .filter(r => (r.cover !== null && r.cover < 14) || (r.stock <= r.min && r.q30 > 0)).sort((a, b) => (a.cover ?? 999) - (b.cover ?? 999));
      if (!rows.length) return mk(t, title, { summary: 'Nothing needs reordering: every product that sells has more than 14 days of stock.', facts: [{ label: 'To reorder', value: 0, text: '0', tone: 'good' }], sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)] }, ctx);
      const cost = r2(rows.reduce((s, r) => s + r.need * num(r.p.cost), 0));
      return mk(t, title, {
        summary: `${rows.length} product(s) should be reordered. Most urgent: ${rows[0].p.name} (${rows[0].stock} left, ${rows[0].cover !== null ? Math.floor(rows[0].cover) : 0} days of stock). Buying 30 days of stock for all of them would cost about ${ctx.fmt(cost)}.`,
        facts: [{ label: 'To reorder', value: rows.length, text: String(rows.length), tone: 'bad' }, money(ctx, 'Estimated cost (30 days)', cost)],
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'stock', label: 'In stock', type: 'number' }, { key: 'sold', label: 'Sold (30d)', type: 'number' }, { key: 'days', label: 'Days left', type: 'number' }, { key: 'qty', label: 'Suggested qty', type: 'number' }, { key: 'cost', label: 'Cost', type: 'money' }], rows: rows.slice(0, lim(ctx, 10)).map(r => ({ name: r.p.name, stock: r.stock, sold: r2(r.q30), days: r.cover === null ? 0 : Math.floor(r.cover), qty: r.need, cost: r2(r.need * num(r.p.cost)) })) },
        warnings: ['Based on the last 30 days of sales. Seasonal items may need a different quantity.'],
        sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)],
      }, ctx);
    },
  },
  {
    name: 'basket_analysis', title: 'Basket analysis', perm: 'invoices', usesPeriod: true,
    description: 'Average invoice value and items per invoice, and which products are most often bought together.',
    keywords: ['basket', 'average invoice', 'average sale', 'average bill', 'items per invoice', 'bought together', 'frequently bought', 'cross sell', 'avg invoice', 'ausat bill'],
    boost: /\b(basket|bought together|frequently bought|cross.?sell|average (invoice|bill|sale|order))\b/i,
    examples: ['average invoice value', 'what is bought together', 'items per invoice', 'basket analysis this month', 'ausat bill kitna hai'],
    run(ctx) {
      const t = 'basket_analysis', title = 'Basket analysis';
      const sales = inRange(ctx, ctx.data.sales).filter(s => (s.items || []).length);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const total = sales.reduce((s, x) => s + saleTotal(x), 0), items = sales.reduce((s, x) => s + (x.items || []).length, 0);
      const pairs = new Map<string, number>();
      sales.forEach(s => { const names = [...new Set((s.items || []).map((i: any) => i.name || i.productId))].sort() as string[]; for (let a = 0; a < names.length; a++) for (let b = a + 1; b < names.length; b++) { const k = `${names[a]} + ${names[b]}`; pairs.set(k, (pairs.get(k) || 0) + 1); } });
      const top = [...pairs.entries()].sort((a, b) => b[1] - a[1]).slice(0, lim(ctx, 5)), multi = sales.filter(s => (s.items || []).length > 1).length;
      return mk(t, title, {
        summary: `${ctx.period.label}: average invoice ${ctx.fmt(r2(total / sales.length))} with ${r2(items / sales.length)} item lines; ${pct(multi, sales.length)}% of invoices have more than one product.${top[0] ? ` Most common pair: ${top[0][0]} (${top[0][1]} times).` : ''}`,
        facts: [money(ctx, 'Average invoice', r2(total / sales.length)), { label: 'Items per invoice', value: r2(items / sales.length), text: String(r2(items / sales.length)) }, { label: 'Multi-product invoices', value: pct(multi, sales.length), text: `${pct(multi, sales.length)}%` }],
        table: top.length ? { columns: [{ key: 'pair', label: 'Bought together' }, { key: 'times', label: 'Invoices', type: 'number' }], rows: top.map(([k, v]) => ({ pair: k, times: v })) } : undefined,
        period: ctx.period, sources: [src('sales', ctx.data.sales)],
      }, ctx);
    },
  },
  {
    name: 'repeat_customers', title: 'Repeat vs one-time customers', perm: 'invoices', usesPeriod: true,
    description: 'How many customers bought more than once in the period, how many only once, and how much of the sales come from repeat customers.',
    keywords: ['repeat customers', 'repeat buyers', 'returning customers', 'loyal customers', 'one time customers', 'regular customers', 'customer retention', 'baar baar', 'regular gahak'],
    boost: /\b(repeat (customers?|buyers?)|returning customers?|one.?time customers?|regular customers?|retention|regular gahak)\b/i,
    examples: ['how many repeat customers', 'returning customers this month', 'regular customers', 'one time buyers'],
    run(ctx) {
      const t = 'repeat_customers', title = 'Repeat vs one-time customers';
      const sales = inRange(ctx, ctx.data.sales).filter(s => s.customerId || (s.customerName && !/walk.?in/i.test(s.customerName)));
      if (!sales.length) return empty(t, title, 'invoices with a named customer', ctx);
      const by = new Map<string, { name: string; n: number; v: number }>();
      sales.forEach(s => { const k = s.customerId || s.customerName; const c = by.get(k) || { name: s.customerName || k, n: 0, v: 0 }; c.n++; c.v += saleTotal(s); by.set(k, c); });
      const all = [...by.values()], rep = all.filter(c => c.n >= 2), one = all.length - rep.length, repV = r2(rep.reduce((s, c) => s + c.v, 0)), totV = r2(all.reduce((s, c) => s + c.v, 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${all.length} named customer(s) — ${rep.length} bought more than once (${pct(rep.length, all.length)}%), ${one} bought once. Repeat customers brought ${ctx.fmt(repV)} (${pct(repV, totV)}% of sales).`,
        facts: [{ label: 'Customers', value: all.length, text: String(all.length) }, { label: 'Repeat', value: rep.length, text: String(rep.length), tone: 'good' }, { label: 'One-time', value: one, text: String(one) }, money(ctx, 'Sales from repeat customers', repV, 'good')],
        chart: { type: 'donut', title: 'Repeat vs one-time', unit: 'count', data: [{ name: 'Repeat', value: rep.length }, { name: 'One-time', value: one }] },
        table: { columns: [{ key: 'name', label: 'Top repeat customers' }, { key: 'n', label: 'Invoices', type: 'number' }, { key: 'v', label: 'Sales', type: 'money' }], rows: rep.sort((a, b) => b.v - a.v).slice(0, lim(ctx, 10)).map(c => ({ name: c.name, n: c.n, v: r2(c.v) })) },
        period: ctx.period, sources: [src('sales', ctx.data.sales)],
      }, ctx);
    },
  },
  {
    name: 'monthly_summary', title: 'Month-by-month summary', perm: 'reports',
    description: 'Revenue, purchases and net profit for each of the last 12 months, best and worst month.',
    keywords: ['monthly summary', 'month by month', 'month wise', 'monthly report', 'last 12 months', 'each month', 'monthly trend', 'monthly sales', 'har mahine', 'mahine wise', 'mahana report'],
    boost: /\b(month by month|month.?wise|monthly (summary|report|trend|sales|profit)|last 12 months|each month|har mahine|mahine wise)\b/i,
    examples: ['month by month sales', 'monthly summary', 'last 12 months profit', 'har mahine ki sale', 'monthly report'],
    run(ctx) {
      const t = 'monthly_summary', title = 'Month-by-month summary';
      const rows: { month: string; revenue: number; purchases: number; profit: number }[] = [];
      for (let i = 11; i >= 0; i--) {
        const d = new Date(ctx.now.getFullYear(), ctx.now.getMonth() - i, 1), p = monthRange(d.getFullYear(), d.getMonth());
        const pl = computePnL(ctx.data, p), buys = inRange(ctx, ctx.data.purchases, p).reduce((s, x) => s + num(x.totalAmount), 0);
        rows.push({ month: p.label, revenue: r2(pl.revenue), purchases: r2(buys), profit: r2(pl.netProfit) });
      }
      const active = rows.filter(r => r.revenue || r.purchases || r.profit);
      if (!active.length) return empty(t, title, 'activity in the last 12 months', ctx);
      const best = [...active].sort((a, b) => b.revenue - a.revenue)[0], worst = [...active].sort((a, b) => a.revenue - b.revenue)[0];
      return mk(t, title, {
        summary: `Last 12 months: revenue ${ctx.fmt(r2(rows.reduce((s, r) => s + r.revenue, 0)))}, net profit ${ctx.fmt(r2(rows.reduce((s, r) => s + r.profit, 0)))}. Best month: ${best.month} (${ctx.fmt(best.revenue)}); weakest: ${worst.month} (${ctx.fmt(worst.revenue)}).`,
        facts: [money(ctx, 'Revenue (12 months)', r2(rows.reduce((s, r) => s + r.revenue, 0)), 'good'), money(ctx, 'Net profit (12 months)', r2(rows.reduce((s, r) => s + r.profit, 0))), money(ctx, `Best month: ${best.month}`, best.revenue)],
        chart: { type: 'bar', title: 'Revenue and profit by month', data: rows.map(r => ({ name: r.month.slice(0, 3), Revenue: r.revenue, Profit: r.profit })), series: [{ key: 'Revenue', name: 'Revenue' }, { key: 'Profit', name: 'Profit' }] },
        table: { columns: [{ key: 'month', label: 'Month' }, { key: 'revenue', label: 'Revenue', type: 'money' }, { key: 'purchases', label: 'Purchases', type: 'money' }, { key: 'profit', label: 'Net profit', type: 'money' }], rows },
        sources: [src('journalEntries', ctx.data.journalEntries), src('purchases', ctx.data.purchases)],
      }, ctx);
    },
  },
  {
    name: 'product_trend', title: 'Rising and falling products', perm: 'invoices', usesPeriod: true,
    description: 'Products whose sales went up or down compared with the previous equal period.',
    keywords: ['products are trending', 'are trending', 'trending', 'sales are falling', 'sales falling', 'products whose sales', 'sales going down', 'sales going up', 'trending products', 'rising products', 'falling products', 'declining products', 'product trend', 'sales going up', 'sales going down', 'growing products', 'bestsellers changing', 'kaun sa maal barh raha'],
    boost: /\b(trending|rising|falling|declining|growing|going (up|down)|product trend)\b.*\b(products?|items?)\b|\b(products?|items?)\b.*\b(trending|rising|falling|declining|growing|going (up|down))\b/i,
    examples: ['which products are trending', 'products whose sales are falling', 'rising products this month', 'declining items'],
    run(ctx) {
      const t = 'product_trend', title = 'Rising and falling products';
      const cur = new Map<string, number>(), prv = new Map<string, number>();
      const add = (m: Map<string, number>, rows: any[]) => rows.forEach(s => (s.items || []).forEach((it: any) => m.set(it.name || it.productId, (m.get(it.name || it.productId) || 0) + num(it.subtotal) * keep(it))));
      add(cur, inRange(ctx, ctx.data.sales)); add(prv, inRange(ctx, ctx.data.sales, prevPeriod(ctx.period)));
      const names = new Set([...cur.keys(), ...prv.keys()]);
      if (!names.size) return empty(t, title, 'sales', ctx);
      const rows = [...names].map(n => ({ name: n, now: r2(cur.get(n) || 0), before: r2(prv.get(n) || 0), change: r2((cur.get(n) || 0) - (prv.get(n) || 0)) })).map(r => ({ ...r, pct: r.before ? r2((r.change / r.before) * 100) : null }));
      const up = [...rows].sort((a, b) => b.change - a.change).filter(r => r.change > 0).slice(0, lim(ctx, 5)), down = [...rows].sort((a, b) => a.change - b.change).filter(r => r.change < 0).slice(0, lim(ctx, 5));
      return mk(t, title, {
        summary: `${ctx.period.label} vs the period before: ${up[0] ? `biggest riser ${up[0].name} (+${ctx.fmt(up[0].change)})` : 'no product grew'}; ${down[0] ? `biggest faller ${down[0].name} (${ctx.fmt(down[0].change)})` : 'no product fell'}.`,
        facts: [...(up[0] ? [money(ctx, `Rising: ${up[0].name}`, up[0].change, 'good')] : []), ...(down[0] ? [money(ctx, `Falling: ${down[0].name}`, down[0].change, 'bad')] : [])],
        table: { columns: [{ key: 'dir', label: '' }, { key: 'name', label: 'Product' }, { key: 'now', label: 'This period', type: 'money' }, { key: 'before', label: 'Before', type: 'money' }, { key: 'change', label: 'Change', type: 'money' }], rows: [...up.map(r => ({ dir: '▲', ...r })), ...down.map(r => ({ dir: '▼', ...r }))].map(({ pct: _p, ...r }) => r) },
        period: ctx.period, sources: [src('sales', ctx.data.sales)],
      }, ctx);
    },
  },
  {
    name: 'customer_profitability', title: 'Profit by customer', perm: 'invoices', usesPeriod: true,
    description: 'Revenue and profit (selling price minus cost) per customer: who brings the most profit and who the least.',
    keywords: ['customers are most profitable', 'most profitable customers', 'customers are profitable', 'which customers are most profitable', 'customer profit', 'profit by customer', 'profitable customers', 'least profitable customers', 'customer margin', 'most profitable customer', 'kis customer se munafa', 'customer ka munafa'],
    boost: /\b(customers?)\b.*\b(profit|margin|munafa|profitable)\b|\b(profit|margin|munafa|profitable)\b.*\b(customers?)\b/i,
    examples: ['which customers are most profitable', 'profit by customer', 'least profitable customers', 'kis customer se zyada munafa hota hai'],
    run(ctx) {
      const t = 'customer_profitability', title = 'Profit by customer';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const by = new Map<string, { rev: number; cost: number; n: number }>();
      sales.forEach(s => { const k = s.customerName || 'Walk-in Customer'; const c = by.get(k) || { rev: 0, cost: 0, n: 0 }; c.n++; (s.items || []).forEach((it: any) => { const kp = keep(it); c.rev += num(it.subtotal) * kp; c.cost += unitCostOf(ctx, it) * baseQty(it) * kp; }); by.set(k, c); });
      const rows = [...by.entries()].map(([name, c]) => ({ name, invoices: c.n, revenue: r2(c.rev), profit: r2(c.rev - c.cost), margin: c.rev ? r2(((c.rev - c.cost) / c.rev) * 100) : 0 })).sort((a, b) => b.profit - a.profit);
      return mk(t, title, {
        summary: `${ctx.period.label}: most profitable customer ${rows[0].name} (${ctx.fmt(rows[0].profit)}, ${rows[0].margin}% margin).${rows.length > 1 ? ` Least: ${rows[rows.length - 1].name} (${ctx.fmt(rows[rows.length - 1].profit)}).` : ''}`,
        facts: [money(ctx, `Top: ${rows[0].name}`, rows[0].profit, 'good'), ...(rows.length > 1 ? [money(ctx, `Lowest: ${rows[rows.length - 1].name}`, rows[rows.length - 1].profit, rows[rows.length - 1].profit < 0 ? 'bad' : 'neutral')] : [])],
        chart: { type: 'hbar', title: 'Profit by customer', data: rows.slice(0, 8).map(r => ({ name: r.name, value: r.profit })) },
        table: { columns: [{ key: 'name', label: 'Customer' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'revenue', label: 'Revenue', type: 'money' }, { key: 'profit', label: 'Profit', type: 'money' }, { key: 'margin', label: 'Margin %', type: 'percent' }], rows: rows.slice(0, lim(ctx, 10)) },
        warnings: ['Profit = selling price minus saved product cost. Products with no cost make profit look higher.'],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('products', ctx.data.products)],
      }, ctx);
    },
  },
  {
    name: 'below_cost_sales', title: 'Items sold below cost', perm: 'invoices', usesPeriod: true,
    description: 'Invoice lines where the selling price (after discount) was lower than the product cost, and the loss made.',
    keywords: ['items were sold below cost', 'sales at a loss', 'at a loss', 'sold at a loss', 'items sold below cost', 'sold below cost', 'below cost sales', 'selling at loss', 'sold at loss', 'loss making sales', 'negative margin', 'price below cost', 'loss pe becha', 'nuqsan mein becha'],
    boost: /\b(below cost|at (a )?loss|loss.?making|negative margin|nuqsan mein)\b/i,
    examples: ['which items were sold below cost', 'sales at a loss', 'negative margin invoices', 'kya maal nuqsan mein becha'],
    run(ctx) {
      const t = 'below_cost_sales', title = 'Items sold below cost';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const hits: any[] = [];
      sales.forEach(s => (s.items || []).forEach((it: any) => { const q = baseQty(it), c = unitCostOf(ctx, it); if (q > 0 && c > 0) { const unit = num(it.subtotal) / q; if (unit < c - 0.005) hits.push({ invoice: s.invoiceNumber, customer: s.customerName || 'Walk-in Customer', date: iso(dateOf(s)), product: it.name, price: r2(unit), cost: r2(c), loss: r2((c - unit) * q) }); } }));
      if (!hits.length) return mk(t, title, { summary: `No item was sold below its cost in ${ctx.period.label}.`, facts: [{ label: 'Lines below cost', value: 0, text: '0', tone: 'good' }], period: ctx.period, sources: [src('sales', ctx.data.sales)] }, ctx);
      hits.sort((a, b) => b.loss - a.loss);
      const loss = r2(hits.reduce((s, h) => s + h.loss, 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${hits.length} invoice line(s) were sold below cost, losing ${ctx.fmt(loss)}. Worst: ${hits[0].product} on ${hits[0].invoice} (${ctx.fmt(hits[0].loss)}).`,
        facts: [{ label: 'Lines below cost', value: hits.length, text: String(hits.length), tone: 'bad' }, money(ctx, 'Total loss', loss, 'bad')],
        table: { columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'customer', label: 'Customer' }, { key: 'product', label: 'Product' }, { key: 'price', label: 'Sold at (per base unit)', type: 'money' }, { key: 'cost', label: 'Cost (per base unit)', type: 'money' }, { key: 'loss', label: 'Loss', type: 'money' }], rows: hits.slice(0, lim(ctx, 10)).map(({ date: _d, ...h }) => h) },
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('products', ctx.data.products)],
      }, ctx);
    },
  },
  {
    name: 'top_expenses', title: 'Biggest expenses', perm: 'expenses', usesPeriod: true,
    description: 'The largest individual expenses in the period and the biggest expense accounts.',
    keywords: ['biggest expenses', 'largest expenses', 'top expenses', 'highest expenses', 'big expenses', 'expense list', 'list of expenses', 'sab se bara kharcha', 'bara kharcha', 'kharche ki list'],
    boost: /\b(biggest|largest|top|highest|big|bara|barey) (expenses?|kharch\w*)\b|\bexpense list\b|\blist of expenses\b|\bkharche ki list\b/i,
    examples: ['what were the biggest expenses this month', 'top expenses', 'list of expenses', 'sab se bara kharcha kya tha'],
    run(ctx) {
      const t = 'top_expenses', title = 'Biggest expenses';
      const rows = inRange(ctx, ctx.data.expenses);
      if (!rows.length) return empty(t, title, 'expenses', ctx);
      const acc = new Map<string, string>(); ctx.data.accounts.forEach((a: any) => acc.set(a.id, a.name));
      const amt = (e: any) => num(e.amount ?? e.totalAmount), total = r2(rows.reduce((s, e) => s + amt(e), 0)), ledgerOpex = r2(computePnL(ctx.data, ctx.period).opex);
      const sorted = [...rows].sort((a, b) => amt(b) - amt(a)), by = new Map<string, number>();
      rows.forEach(e => { const k = acc.get(e.accountId) || e.category || 'Other'; by.set(k, (by.get(k) || 0) + amt(e)); });
      const topAcc = [...by.entries()].sort((a, b) => b[1] - a[1]);
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} expense(s) totalling ${ctx.fmt(total)}. Biggest single expense: ${sorted[0].description || 'unnamed'} (${ctx.fmt(r2(amt(sorted[0])))}). Largest account: ${topAcc[0][0]} (${ctx.fmt(r2(topAcc[0][1]))}).`,
        facts: [money(ctx, 'Total expenses', total, 'bad'), { label: 'Expenses', value: rows.length, text: String(rows.length) }, money(ctx, 'Biggest single', r2(amt(sorted[0])))],
        chart: { type: 'hbar', title: 'By expense account', data: topAcc.slice(0, 8).map(([k, v]) => ({ name: k, value: r2(v) })) },
        table: { columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'description', label: 'Description' }, { key: 'account', label: 'Account' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: sorted.slice(0, lim(ctx, 10)).map(e => ({ date: iso(dateOf(e)), description: e.description || '', account: acc.get(e.accountId) || '', amount: r2(amt(e)) })) },
        warnings: Math.abs(ledgerOpex - total) > 1 ? [`Expense records add up to ${ctx.fmt(total)}, but the ledger shows operating expenses of ${ctx.fmt(ledgerOpex)} for the same period (salaries, depreciation and journal entries are in the ledger only). The Dashboard uses the ledger figure.`] : [],
        period: ctx.period, sources: [src('expenses', ctx.data.expenses)], link: { label: 'Open Expenses', path: '/app/accounting/expenses' },
      }, ctx);
    },
  },
  {
    name: 'cost_price_changes', title: 'Supplier price changes', perm: 'bills',
    description: 'Products whose purchase price changed between the last two purchases (price increases first).',
    keywords: ['got more expensive', 'more expensive', 'products got more expensive', 'expensive from suppliers', 'price increase', 'price increased', 'cost increase', 'cost increased', 'supplier price', 'purchase price change', 'price changes', 'rate increase', 'rate barh gaya', 'costlier', 'mehnga hua'],
    boost: /\b(supplier|purchase|cost|buying) price\b|\bprice (increase|increased|change|changes|hike)\b|\bcost increase\w*\b|\bmehnga\b/i,
    examples: ['which products got more expensive from suppliers', 'purchase price changes', 'cost increases', 'kaun sa maal mehnga hua'],
    run(ctx) {
      const t = 'cost_price_changes', title = 'Supplier price changes';
      const hist = new Map<string, { at: number; cost: number; supplier: string }[]>();
      ctx.data.purchases.filter(liveDoc).forEach(p => (p.items || []).forEach((it: any) => { const c = num(it.cost ?? it.unitCost ?? it.price); if (c > 0) { const k = it.name || it.productId; (hist.get(k) || hist.set(k, []).get(k)!).push({ at: toMs(dateOf(p)), cost: c, supplier: p.supplierName || '' }); } }));
      const rows = [...hist.entries()].filter(([, h]) => h.length >= 2).map(([name, h]) => { const s = [...h].sort((a, b) => a.at - b.at), a = s[s.length - 2], b = s[s.length - 1]; return { name, supplier: b.supplier, before: r2(a.cost), now: r2(b.cost), change: r2(b.cost - a.cost), pct: r2(((b.cost - a.cost) / a.cost) * 100), date: iso(b.at) }; }).filter(r => Math.abs(r.pct) >= 1).sort((a, b) => b.pct - a.pct);
      if (!rows.length) return mk(t, title, { summary: 'No product shows a purchase price change between its last two purchases.', facts: [{ label: 'Changed', value: 0, text: '0' }], sources: [src('purchases', ctx.data.purchases)] }, ctx);
      const up = rows.filter(r => r.pct > 0);
      return mk(t, title, {
        summary: `${up.length} product(s) became more expensive and ${rows.length - up.length} cheaper at the last purchase.${up[0] ? ` Biggest increase: ${up[0].name} (+${up[0].pct}%, from ${ctx.fmt(up[0].before)} to ${ctx.fmt(up[0].now)}).` : ''}`,
        facts: [{ label: 'Price increases', value: up.length, text: String(up.length), tone: up.length ? 'bad' : 'good' }, { label: 'Price drops', value: rows.length - up.length, text: String(rows.length - up.length), tone: 'good' }],
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'supplier', label: 'Supplier' }, { key: 'before', label: 'Before', type: 'money' }, { key: 'now', label: 'Now', type: 'money' }, { key: 'pct', label: 'Change %', type: 'percent' }], rows: rows.slice(0, lim(ctx, 10)).map(({ change: _c, date: _d, ...r }) => r) },
        warnings: ['Compares the last two purchase prices of each product; update selling prices if costs rose.'],
        sources: [src('purchases', ctx.data.purchases)],
      }, ctx);
    },
  },
  {
    name: 'overdue_invoices', title: 'Overdue invoices', perm: 'invoices',
    description: 'Unpaid invoices that are past their due date (or older than 30 days when no due date is set), oldest first.',
    keywords: ['overdue invoices', 'overdue', 'past due', 'late payments', 'invoices overdue', 'payment late', 'due date passed', 'wada guzar gaya', 'mudat guzar gayi', 'late invoices'],
    boost: /\b(overdue|past due|late (payments?|invoices?)|due date passed|mudat guzar\w*)\b/i,
    examples: ['which invoices are overdue', 'overdue invoices', 'late payments from customers', 'kis ki payment ki mudat guzar gayi'],
    run(ctx) {
      const t = 'overdue_invoices', title = 'Overdue invoices';
      const open = ctx.data.sales.filter(s => liveDoc(s) && saleDue(s) > 0.004);
      const rows = open.map(s => { const due = s.dueDate ? toMs(s.dueDate) : toMs(dateOf(s)) + 30 * DAY; return { s, due, late: Math.floor((ctx.now.getTime() - due) / DAY), noDue: !s.dueDate }; }).filter(r => r.late > 0).sort((a, b) => b.late - a.late);
      if (!rows.length) return mk(t, title, { summary: open.length ? `None of the ${open.length} open invoice(s) is overdue.` : 'There are no unpaid invoices.', facts: [{ label: 'Overdue', value: 0, text: '0', tone: 'good' }], sources: [src('sales', ctx.data.sales)] }, ctx);
      const total = r2(rows.reduce((s, r) => s + saleDue(r.s), 0)), approx = rows.filter(r => r.noDue).length;
      return mk(t, title, {
        summary: `${rows.length} invoice(s) are overdue, totalling ${ctx.fmt(total)}. Most late: ${rows[0].s.invoiceNumber} for ${rows[0].s.customerName || 'a customer'} (${rows[0].late} days late).`,
        facts: [{ label: 'Overdue invoices', value: rows.length, text: String(rows.length), tone: 'bad' }, money(ctx, 'Overdue amount', total, 'bad')],
        table: { columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'customer', label: 'Customer' }, { key: 'late', label: 'Days late', type: 'number' }, { key: 'due', label: 'Unpaid', type: 'money' }], rows: rows.slice(0, lim(ctx, 10)).map(r => ({ invoice: r.s.invoiceNumber, customer: r.s.customerName || '', late: r.late, due: r2(saleDue(r.s)) })) },
        warnings: approx ? [`${approx} invoice(s) have no due date, so 30 days after the invoice date was used.`] : [],
        sources: [src('sales', ctx.data.sales)], link: { label: 'Open Receivables', path: '/app/accounting/receivables' },
      }, ctx);
    },
  },
];
