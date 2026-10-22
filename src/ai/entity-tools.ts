import type { ToolDef, ToolContext, PeriodSpec, Fact } from './types';
import { mk, empty, money, src, pct, findByName } from './tools';
import { inPeriod } from './period';
import { num, r2, liveDoc, toMs, saleTotal, saleDue, purchaseDue, baseQty } from './finance';
import { toDate } from '../lib/utils';

const dateOf = (d: any) => d.date ?? d.createdAt ?? d.timestamp;
const inRange = (ctx: ToolContext, rows: any[], f: (r: any) => any = dateOf, p: PeriodSpec = ctx.period) =>
  (rows || []).filter(d => liveDoc(d) && f(d) && inPeriod(new Date(toMs(f(d))), p));
const bump = <K,>(m: Map<K, { n: number; v: number }>, k: K, v: number) => { const c = m.get(k) || { n: 0, v: 0 }; c.n++; c.v += v; m.set(k, c); };
const topOf = (m: Map<string, { n: number; v: number }>, n: number) => [...m.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, n);
const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const link = (label: string, path: string) => ({ label, path });
const ex = (ctx: ToolContext, name: string): any[] => (ctx.data.extra[name] || []).filter(liveDoc);
const DAY = 86400000;
const nameOfContact = (c: any) => `${c.name || ''} ${c.companyName || ''}`;
const withEntity = (r: any, name: string) => ({ ...r, entity: name });

export const ENTITY_TOOLS: ToolDef[] = [
  /* ───── one product ───── */
  {
    name: 'product_lookup', title: 'Product detail', perm: 'inventory', usesPeriod: true, usesEntity: true,
    description: 'Details of one named product: stock, price, cost, margin, how much sold in the period and who bought it.',
    keywords: ['stock of', 'price of', 'cost of', 'how much stock', 'kitna stock', 'ka stock', 'ki price', 'ka rate', 'is item', 'this product', 'product detail', 'item detail'],
    examples: ['how much stock of Soap do we have', 'price of Tea', 'Soap ka stock kitna hai', 'how many Soap did we sell this month', 'Tea ki price kya hai'],
    run(ctx) {
      const t = 'product_lookup', title = 'Product detail';
      const { best, near } = findByName(ctx.data.products.filter(liveDoc), (p: any) => `${p.name} ${p.sku || ''} ${p.barcode || ''}`, ctx.entity || '');
      if (!best) return mk(t, title, { ok: false, summary: near.length ? `Which one did you mean? ${near.slice(0, 5).map((p: any) => p.name).join(', ')}.` : 'I could not find a product with that name.', sources: [src('products', ctx.data.products)] }, ctx);
      const p: any = best, sold = { qty: 0, rev: 0, n: 0 }; const buyers = new Map<string, { n: number; v: number }>();
      inRange(ctx, ctx.data.sales).forEach(s => (s.items || []).forEach((it: any) => { if (it.productId === p.id || it.name === p.name) { const keep = num(it.quantity) > 0 ? (num(it.quantity) - Math.min(num(it.quantity), num(it.returnedQuantity))) / num(it.quantity) : 1; sold.qty += baseQty(it) * keep; sold.rev += num(it.subtotal) * keep; sold.n++; bump(buyers, s.customerName || 'Walk-in Customer', baseQty(it) * keep); } }));
      const margin = num(p.price) ? r2(((num(p.price) - num(p.cost)) / num(p.price)) * 100) : 0, min = num(p.minStockLevel || p.minStock || 5);
      const tb = topOf(buyers, 3);
      return withEntity(mk(t, title, {
        summary: `${p.name}: ${num(p.stockLevel)} ${p.unit || 'units'} in stock (worth ${ctx.fmt(r2(num(p.stockLevel) * num(p.cost)))}), price ${ctx.fmt(num(p.price))}, cost ${ctx.fmt(num(p.cost))} (${margin}% margin). ${ctx.period.label}: sold ${r2(sold.qty)} for ${ctx.fmt(r2(sold.rev))}.${num(p.stockLevel) <= min ? ' Stock is at or below the reorder level.' : ''}`,
        facts: [{ label: 'In stock', value: num(p.stockLevel), text: `${num(p.stockLevel)} ${p.unit || ''}`.trim(), tone: num(p.stockLevel) <= min ? 'bad' : 'good' }, money(ctx, 'Selling price', num(p.price)), money(ctx, 'Cost', num(p.cost)), { label: 'Margin', value: margin, text: `${margin}%` }, { label: `Sold (${ctx.period.label})`, value: r2(sold.qty), text: String(r2(sold.qty)) }, money(ctx, 'Revenue', r2(sold.rev))],
        table: tb.length ? { columns: [{ key: 'customer', label: 'Top buyers' }, { key: 'qty', label: 'Qty', type: 'number' }], rows: tb.map(([k, v]) => ({ customer: k, qty: r2(v.v) })) } : undefined,
        period: ctx.period, sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)], link: link('Open Inventory', '/app/inventory'),
      }, ctx), p.name);
    },
  },
  /* ───── one customer ───── */
  {
    name: 'customer_activity', title: 'Customer activity', perm: 'contacts', usesPeriod: true, usesEntity: true,
    description: 'What one named customer bought in the period: invoices, total, discounts, what they still owe and favourite products.',
    keywords: ['sold to', 'sale to', 'becha', 'ko kitna', 'bought from us', 'customer sales', 'business with', 'revenue from'],
    examples: ['how much did we sell to Ali this month', 'Ali ko is mahine kitna becha', 'sales to Ahmed Traders', 'what did Bilal buy', 'business with Ali'],
    run(ctx) {
      const t = 'customer_activity', title = 'Customer activity';
      const custs = ctx.data.contacts.filter((c: any) => !c.isDeleted && c.type !== 'supplier');
      const { best, near } = findByName(custs, nameOfContact, ctx.entity || '');
      if (!best) return mk(t, title, { ok: false, summary: near.length ? `Which customer did you mean? ${near.slice(0, 5).map((c: any) => c.name).join(', ')}.` : 'I could not find a customer with that name.', sources: [src('contacts', ctx.data.contacts)] }, ctx);
      const c: any = best, mine = inRange(ctx, ctx.data.sales).filter(s => s.customerId === c.id || (s.customerName && s.customerName === c.name));
      const total = r2(mine.reduce((s, x) => s + saleTotal(x), 0)), due = r2(mine.reduce((s, x) => s + saleDue(x), 0)), disc = r2(mine.reduce((s, x) => s + num(x.discountAmount ?? x.discount), 0));
      const prod = new Map<string, { n: number; v: number }>(); mine.forEach(s => (s.items || []).forEach((it: any) => bump(prod, it.name || 'Unknown', num(it.subtotal))));
      const fav = topOf(prod, 3), all = ctx.data.sales.filter(s => liveDoc(s) && (s.customerId === c.id || s.customerName === c.name)), last = all.sort((a, b) => toMs(dateOf(b)) - toMs(dateOf(a)))[0];
      return withEntity(mk(t, title, {
        summary: mine.length ? `${c.name}, ${ctx.period.label}: ${mine.length} invoice(s) totalling ${ctx.fmt(total)}${disc ? ` (discounts ${ctx.fmt(disc)})` : ''}; ${ctx.fmt(due)} of it unpaid. Current balance ${ctx.fmt(num(c.balance))}.${fav[0] ? ` Mostly buys ${fav[0][0]}.` : ''}` : `${c.name} had no sales in ${ctx.period.label}.${last ? ` Last purchase: ${new Date(toMs(dateOf(last))).toLocaleDateString('en-GB')}.` : ''} Current balance ${ctx.fmt(num(c.balance))}.`,
        facts: [{ label: 'Invoices', value: mine.length, text: String(mine.length) }, money(ctx, 'Total sold', total, 'good'), money(ctx, 'Unpaid (these invoices)', due, due ? 'bad' : 'good'), money(ctx, 'Account balance', num(c.balance)), ...(disc ? [money(ctx, 'Discounts given', disc)] : [])],
        table: mine.length ? { columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'total', label: 'Total', type: 'money' }, { key: 'due', label: 'Unpaid', type: 'money' }], rows: mine.slice(0, Math.max(ctx.limit, 10)).map(s => ({ invoice: s.invoiceNumber, date: iso(dateOf(s)), total: r2(saleTotal(s)), due: r2(saleDue(s)) })) } : undefined,
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('contacts', ctx.data.contacts)], link: link('Open Contacts', '/app/contacts'),
      }, ctx), c.name);
    },
  },
  /* ───── one supplier ───── */
  {
    name: 'supplier_activity', title: 'Supplier activity', perm: 'contacts', usesPeriod: true, usesEntity: true,
    description: 'What we bought from one named supplier in the period: bills, total, paid, still owed, main items.',
    keywords: ['bought from', 'purchased from', 'maal liya', 'se kitna maal', 'purchases from', 'supplier purchases'],
    examples: ['how much did we buy from Acme this month', 'Acme se kitna maal liya', 'purchases from Acme Traders', 'what do we buy from Zia'],
    run(ctx) {
      const t = 'supplier_activity', title = 'Supplier activity';
      const sups = ctx.data.contacts.filter((c: any) => !c.isDeleted && c.type !== 'customer');
      const { best, near } = findByName(sups, nameOfContact, ctx.entity || '');
      if (!best) return mk(t, title, { ok: false, summary: near.length ? `Which supplier did you mean? ${near.slice(0, 5).map((c: any) => c.name).join(', ')}.` : 'I could not find a supplier with that name.', sources: [src('contacts', ctx.data.contacts)] }, ctx);
      const c: any = best, mine = inRange(ctx, ctx.data.purchases).filter(p => p.supplierId === c.id || (p.supplierName && p.supplierName === c.name));
      const total = r2(mine.reduce((s, x) => s + num(x.totalAmount), 0)), due = r2(mine.reduce((s, x) => s + purchaseDue(x), 0));
      const items = new Map<string, { n: number; v: number }>(); mine.forEach(p => (p.items || []).forEach((it: any) => bump(items, it.name || 'Unknown', num(it.subtotal))));
      const top = topOf(items, 3);
      return withEntity(mk(t, title, {
        summary: mine.length ? `${c.name}, ${ctx.period.label}: ${mine.length} bill(s) totalling ${ctx.fmt(total)}; ${ctx.fmt(r2(total - due))} paid, ${ctx.fmt(due)} still due. We owe them ${ctx.fmt(Math.abs(num(c.balance)))} in total.${top[0] ? ` Main item: ${top[0][0]}.` : ''}` : `No purchases from ${c.name} in ${ctx.period.label}. Current balance ${ctx.fmt(Math.abs(num(c.balance)))}.`,
        facts: [{ label: 'Bills', value: mine.length, text: String(mine.length) }, money(ctx, 'Total bought', total), money(ctx, 'Still due', due, due ? 'bad' : 'good'), money(ctx, 'Account balance', Math.abs(num(c.balance)))],
        table: mine.length ? { columns: [{ key: 'bill', label: 'Bill' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'total', label: 'Total', type: 'money' }, { key: 'due', label: 'Due', type: 'money' }], rows: mine.slice(0, Math.max(ctx.limit, 10)).map(p => ({ bill: p.billNumber, date: iso(dateOf(p)), total: r2(num(p.totalAmount)), due: r2(purchaseDue(p)) })) } : undefined,
        period: ctx.period, sources: [src('purchases', ctx.data.purchases), src('contacts', ctx.data.contacts)], link: link('Open Contacts', '/app/contacts'),
      }, ctx), c.name);
    },
  },
  /* ───── payments received / paid ───── */
  {
    name: 'payments_summary', title: 'Payments received & made', perm: 'payments', usesPeriod: true,
    description: 'Money received from customers (recoveries) and paid to suppliers in the period, with the biggest payers.',
    keywords: ['وصولی', 'receive from customers', 'how much did we receive', 'money received', 'received from customers this month', 'we receive', 'received from customers', 'recovery', 'recoveries', 'wasooli', 'wusool', 'receipts', 'payments received', 'payments made', 'paid to suppliers', 'payments to suppliers', 'collections', 'amount collected', 'udhaar wapas', 'kitna wasool'],
    boost: /\b(recover(y|ies)|wasooli|wusool|collections?|payments? (received|made)|paid to suppliers?)\b/i,
    examples: ['how much did we receive from customers this month', 'recoveries this month', 'payments made to suppliers', 'is mahine kitni wasooli hui', 'collections last month'],
    run(ctx) {
      const t = 'payments_summary', title = 'Payments received & made';
      const rows = inRange(ctx, ctx.data.payments);
      if (!rows.length) return empty(t, title, 'payments or receipts', ctx);
      const isIn = (p: any) => p.type === 'receipt' || p.targetType === 'sale' || p.targetType === 'customer';
      const rec = rows.filter(isIn), paid = rows.filter(p => !isIn(p));
      const sum = (a: any[]) => r2(a.reduce((s, p) => s + num(p.amount), 0));
      const who = new Map<string, { n: number; v: number }>(); rec.forEach(p => bump(who, p.contactName || 'Unknown', num(p.amount)));
      const tp = topOf(who, Math.max(ctx.limit, 5));
      return mk(t, title, {
        summary: `${ctx.period.label}: received ${ctx.fmt(sum(rec))} in ${rec.length} payment(s) from customers; paid ${ctx.fmt(sum(paid))} in ${paid.length} payment(s) to suppliers.${tp[0] ? ` Biggest payer: ${tp[0][0]} (${ctx.fmt(r2(tp[0][1].v))}).` : ''}`,
        facts: [money(ctx, 'Received from customers', sum(rec), 'good'), { label: 'Receipts', value: rec.length, text: String(rec.length) }, money(ctx, 'Paid to suppliers', sum(paid), 'bad'), { label: 'Supplier payments', value: paid.length, text: String(paid.length) }],
        chart: { type: 'bar', title: 'Received vs paid', data: [{ name: 'Received', value: sum(rec) }, { name: 'Paid', value: sum(paid) }], series: [{ key: 'value', name: 'Amount' }] },
        table: tp.length ? { columns: [{ key: 'customer', label: 'Customer' }, { key: 'payments', label: 'Payments', type: 'number' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: tp.map(([k, v]) => ({ customer: k, payments: v.n, amount: r2(v.v) })) } : undefined,
        warnings: ['Counts recorded receipts and supplier payments only. Money paid at the moment of sale on the invoice itself is not a separate payment record, so it is not included here.'],
        period: ctx.period, sources: [src('payments', ctx.data.payments)],
      }, ctx);
    },
  },
  /* ───── branches ───── */
  {
    name: 'branch_sales', title: 'Branch-wise sales', perm: 'invoices', usesPeriod: true, needs: ['branches'],
    description: 'Sales, discounts and invoice counts for each branch.',
    keywords: ['برانچ', 'branch', 'branches', 'branch wise', 'branch sales', 'which branch', 'shop wise', 'outlet', 'shaakh', 'shakh'],
    boost: /\b(branch(es)?|outlets?|shakh|shaakh)\b/i,
    examples: ['sales by branch', 'which branch sells the most', 'branch wise sales this month', 'har branch ki sale'],
    run(ctx) {
      const t = 'branch_sales', title = 'Branch-wise sales';
      const sales = inRange(ctx, ctx.data.sales);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const names = new Map<string, string>(); (ctx.data.branches || []).forEach(b => names.set(b.id, b.name || b.code || b.id));
      const by = new Map<string, { n: number; v: number }>(); sales.forEach(s => bump(by, names.get(s.branchId) || s.branchId || 'No branch', saleTotal(s)));
      const total = r2(sales.reduce((s, x) => s + saleTotal(x), 0)), rows = topOf(by, 12).map(([k, v]) => ({ branch: k, invoices: v.n, sales: r2(v.v), share: pct(v.v, total) }));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.map(r => `${r.branch} ${ctx.fmt(r.sales)} (${r.share}%)`).slice(0, 4).join(', ')}.`,
        facts: rows.slice(0, 4).map(r => money(ctx, r.branch, r.sales)),
        chart: { type: 'hbar', title: 'Sales by branch', data: rows.map(r => ({ name: r.branch, value: r.sales })) },
        table: { columns: [{ key: 'branch', label: 'Branch' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'sales', label: 'Sales', type: 'money' }, { key: 'share', label: 'Share %', type: 'percent' }], rows },
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('branches', ctx.data.branches || [])],
      }, ctx);
    },
  },
  /* ───── voided invoices ───── */
  {
    name: 'voided_invoices', title: 'Voided / cancelled documents', perm: 'invoices', usesPeriod: true,
    description: 'Voided (cancelled) sales invoices and purchase bills: how many, how much, and who did it.',
    keywords: ['کینسل انوائس', 'invoices were voided', 'voided invoices', 'how many voided', 'invoices voided', 'invoices were cancelled', 'how many invoices were voided', 'void', 'voided', 'cancelled invoices', 'canceled invoices', 'cancelled', 'cancelled sales', 'void invoices', 'invoices cancel', 'cancel hui'],
    boost: /\b(void(ed)?|cancell?ed)\b/i,
    examples: ['how many invoices were voided', 'voided invoices this month', 'cancelled sales', 'kitni invoices cancel hui'],
    run(ctx) {
      const t = 'voided_invoices', title = 'Voided / cancelled documents';
      const pick = (rows: any[]) => (rows || []).filter(d => d && d.isVoided && !d.isDeleted && inPeriod(new Date(toMs(dateOf(d))), ctx.period));
      const vs = pick(ctx.data.sales), vp = pick(ctx.data.purchases);
      const all = ctx.data.sales.filter(s => s && !s.isDeleted && inPeriod(new Date(toMs(dateOf(s))), ctx.period));
      if (!vs.length && !vp.length) return mk(t, title, { summary: `No voided invoices or bills in ${ctx.period.label}.`, facts: [{ label: 'Voided', value: 0, text: '0', tone: 'good' }], period: ctx.period, sources: [src('sales', ctx.data.sales)] }, ctx);
      const sv = r2(vs.reduce((s, x) => s + saleTotal(x), 0)), pv = r2(vp.reduce((s, x) => s + num(x.totalAmount), 0));
      const by = new Map<string, { n: number; v: number }>(); vs.forEach(s => bump(by, String(s.voidedBy || 'unknown'), saleTotal(s)));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${vs.length} sales invoice(s) voided worth ${ctx.fmt(sv)}${all.length ? ` (${pct(vs.length, all.length)}% of all invoices)` : ''}; ${vp.length} purchase bill(s) voided worth ${ctx.fmt(pv)}.`,
        facts: [{ label: 'Voided invoices', value: vs.length, text: String(vs.length), tone: vs.length ? 'bad' : 'good' }, money(ctx, 'Voided sales value', sv), { label: 'Voided bills', value: vp.length, text: String(vp.length) }, money(ctx, 'Voided bills value', pv)],
        table: vs.length ? { columns: [{ key: 'invoice', label: 'Invoice' }, { key: 'customer', label: 'Customer' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'total', label: 'Total', type: 'money' }, { key: 'by', label: 'Voided by' }], rows: vs.slice(0, Math.max(ctx.limit, 10)).map(s => ({ invoice: s.invoiceNumber, customer: s.customerName || '', date: iso(dateOf(s)), total: r2(saleTotal(s)), by: s.voidedBy || '' })) } : undefined,
        warnings: ['Invoices that were deleted (not voided) are not readable here.', ...(by.size && !by.has('unknown') ? [] : [])],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('purchases', ctx.data.purchases)],
      }, ctx);
    },
  },
  /* ───── new / inactive customers ───── */
  {
    name: 'customer_growth', title: 'New & inactive customers', perm: 'contacts', usesPeriod: true,
    description: 'How many new customers joined in the period, and which customers have not bought for 90 days.',
    keywords: ['نئے گاہک', 'نئے کسٹمر', 'new customers', 'naye customers', 'naye gahak', 'inactive customers', 'lost customers', 'not bought', 'dormant customers', 'purane customers', 'customers added', 'customer growth', 'churn'],
    boost: /\b(new customers?|inactive customers?|dormant|lost customers?|naye (customers?|gahak)|churn)\b/i,
    examples: ['how many new customers this month', 'which customers have not bought recently', 'inactive customers', 'naye customers kitne aaye'],
    run(ctx) {
      const t = 'customer_growth', title = 'New & inactive customers';
      const custs = ctx.data.contacts.filter((c: any) => !c.isDeleted && c.type !== 'supplier');
      if (!custs.length) return empty(t, title, 'customers', ctx);
      const fresh = custs.filter((c: any) => c.createdAt && inPeriod(new Date(toMs(c.createdAt)), ctx.period));
      const last = new Map<string, number>(); ctx.data.sales.filter(liveDoc).forEach(s => { const k = s.customerId || s.customerName; if (k) last.set(k, Math.max(last.get(k) || 0, toMs(dateOf(s)))); });
      const cutoff = ctx.now.getTime() - 90 * DAY;
      const inactive = custs.map((c: any) => ({ c, last: last.get(c.id) ?? last.get(c.name) ?? 0 })).filter(x => x.last && x.last < cutoff).sort((a, b) => a.last - b.last);
      const never = custs.filter((c: any) => !last.has(c.id) && !last.has(c.name)).length;
      return mk(t, title, {
        summary: `${ctx.period.label}: ${fresh.length} new customer(s). ${inactive.length} customer(s) have not bought in 90+ days; ${never} have never bought. Total customers: ${custs.length}.`,
        facts: [{ label: 'New customers', value: fresh.length, text: String(fresh.length), tone: 'good' }, { label: 'Inactive 90+ days', value: inactive.length, text: String(inactive.length), tone: inactive.length ? 'bad' : 'good' }, { label: 'Never bought', value: never, text: String(never) }, { label: 'Total customers', value: custs.length, text: String(custs.length) }],
        table: inactive.length ? { columns: [{ key: 'name', label: 'Customer' }, { key: 'last', label: 'Last purchase', type: 'date' }, { key: 'days', label: 'Days ago', type: 'number' }, { key: 'balance', label: 'Balance', type: 'money' }], rows: inactive.slice(0, Math.max(ctx.limit, 10)).map(x => ({ name: x.c.name, last: new Date(x.last).toISOString(), days: Math.floor((ctx.now.getTime() - x.last) / DAY), balance: r2(num(x.c.balance)) })) } : undefined,
        warnings: ['Customers who never bought include newly added contacts and ones who only owe an opening balance.'],
        period: ctx.period, sources: [src('contacts', ctx.data.contacts), src('sales', ctx.data.sales)], link: link('Open Contacts', '/app/contacts'),
      }, ctx);
    },
  },
  /* ───── credit limit ───── */
  {
    name: 'credit_limit_check', title: 'Credit limits', perm: 'contacts',
    description: 'Customers who owe more than their credit limit, or are close to it (80%+).',
    keywords: ['کریڈٹ لمٹ', 'credit limit', 'credit limits', 'over limit', 'exceeded limit', 'limit se zyada', 'limit cross', 'credit exceed'],
    boost: /\b(credit limits?|over (the )?limit|exceed\w* (the )?limit|limit cross)\b/i,
    examples: ['who is over their credit limit', 'credit limit check', 'which customers crossed their limit', 'kis customer ne limit cross ki'],
    run(ctx) {
      const t = 'credit_limit_check', title = 'Credit limits';
      const custs = ctx.data.contacts.filter((c: any) => !c.isDeleted && c.type !== 'supplier' && num(c.creditLimit) > 0);
      if (!custs.length) return mk(t, title, { summary: 'No customer has a credit limit set, so there is nothing to check. Set limits on each customer to use this.', facts: [{ label: 'Customers with a limit', value: 0, text: '0' }], sources: [src('contacts', ctx.data.contacts)] }, ctx);
      const rows = custs.map((c: any) => ({ name: c.name, limit: num(c.creditLimit), owed: Math.max(0, num(c.balance)) })).map(x => ({ ...x, used: pct(x.owed, x.limit) }));
      const over = rows.filter(r => r.owed > r.limit).sort((a, b) => (b.owed - b.limit) - (a.owed - a.limit)), near = rows.filter(r => r.owed <= r.limit && r.used >= 80);
      return mk(t, title, {
        summary: `${over.length} customer(s) are over their credit limit and ${near.length} are above 80% of it (of ${rows.length} with a limit).${over[0] ? ` Worst: ${over[0].name} owes ${ctx.fmt(r2(over[0].owed))} against a limit of ${ctx.fmt(over[0].limit)}.` : ''}`,
        facts: [{ label: 'Over limit', value: over.length, text: String(over.length), tone: over.length ? 'bad' : 'good' }, { label: 'Near limit (80%+)', value: near.length, text: String(near.length) }, { label: 'Customers with a limit', value: rows.length, text: String(rows.length) }],
        table: { columns: [{ key: 'name', label: 'Customer' }, { key: 'owed', label: 'Owes', type: 'money' }, { key: 'limit', label: 'Limit', type: 'money' }, { key: 'used', label: 'Used %', type: 'percent' }], rows: [...over, ...near].slice(0, Math.max(ctx.limit, 10)).map(r => ({ ...r, owed: r2(r.owed) })) },
        sources: [src('contacts', ctx.data.contacts)], link: link('Open Receivables', '/app/accounting/receivables'),
      }, ctx);
    },
  },
  /* ───── cashier-wise sales (invoices carry the cashier; POS shifts add cash differences) ───── */
  {
    name: 'cashier_sales', title: 'Sales by cashier', perm: 'invoices', usesPeriod: true, needs: ['cashier_shifts'],
    description: 'Sales per cashier / staff member who made the invoice: invoices, sales, discounts, average invoice and (from POS shifts) cash-count differences.',
    keywords: ['cashier', 'cashiers', 'cashier wise', 'cashier sales', 'shift', 'shifts', 'cash difference', 'cash short', 'cash variance', 'who sold', 'who made', 'staff sales', 'staff wise', 'user wise', 'invoice by user', 'kis ne becha', 'kis ne banayi'],
    boost: /\b(cashiers?|shifts?|cash (short|variance|difference)|staff wise|user wise|who (sold|made))\b/i,
    examples: ['sales by cashier', 'cashier wise sales this month', 'who made the most invoices', 'was any cashier short on cash', 'kis cashier ne kitni sale ki'],
    run(ctx) {
      const t = 'cashier_sales', title = 'Sales by cashier';
      const sales = inRange(ctx, ctx.data.sales), shifts = inRange(ctx, ex(ctx, 'cashier_shifts'), s => s.startTime ?? s.createdAt);
      const named = sales.filter(s => s.cashierName);
      if (!named.length && !shifts.length) return mk(t, title, { ok: false, summary: sales.length ? `${sales.length} invoice(s) in ${ctx.period.label} do not record who made them. Invoices created from now on store the cashier’s name, and I can then show sales per cashier.` : `No invoices or POS shifts found for ${ctx.period.label}.`, sources: [src('sales', ctx.data.sales)] }, ctx);
      const by = new Map<string, { n: number; sales: number; disc: number; cash: number; variance: number; shifts: number }>();
      const get = (k: string) => by.get(k) || { n: 0, sales: 0, disc: 0, cash: 0, variance: 0, shifts: 0 };
      named.forEach(s => { const k = String(s.cashierName); const c = get(k); c.n++; c.sales += saleTotal(s); c.disc += num(s.discountAmount ?? s.discount); by.set(k, c); });
      shifts.forEach(s => { const k = String(s.cashierName || s.cashierId || 'Unknown'); const c = get(k); c.shifts++; c.variance += num(s.variance); if (!named.length) { c.sales += num(s.totalSales); c.n += num(s.totalTransactions); } by.set(k, c); });
      const list = [...by.entries()].map(([name, c]) => ({ cashier: name, invoices: c.n, sales: r2(c.sales), avg: c.n ? r2(c.sales / c.n) : 0, discounts: r2(c.disc), shifts: c.shifts, cashDifference: r2(c.variance) })).sort((a, b) => b.sales - a.sales);
      const unnamed = sales.length - named.length, total = r2(list.reduce((s, l) => s + l.sales, 0)), short = list.filter(l => l.cashDifference < -0.5);
      return mk(t, title, {
        summary: `${ctx.period.label}: ${list.length} cashier(s), ${ctx.fmt(total)} sold. Top: ${list[0].cashier} (${ctx.fmt(list[0].sales)}, ${list[0].invoices} invoices).${short.length ? ` Cash short: ${short.map(s => `${s.cashier} (${ctx.fmt(Math.abs(s.cashDifference))})`).join(', ')}.` : ''}${unnamed ? ` ${unnamed} older invoice(s) have no cashier recorded.` : ''}`,
        facts: [{ label: 'Cashiers', value: list.length, text: String(list.length) }, money(ctx, 'Sales', total, 'good'), ...(short.length ? [{ label: 'Cashiers short on cash', value: short.length, text: String(short.length), tone: 'bad' } as Fact] : [])],
        chart: { type: 'hbar', title: 'Sales by cashier', data: list.slice(0, 8).map(l => ({ name: l.cashier, value: l.sales })) },
        table: { columns: [{ key: 'cashier', label: 'Cashier' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'sales', label: 'Sales', type: 'money' }, { key: 'avg', label: 'Avg invoice', type: 'money' }, { key: 'discounts', label: 'Discounts', type: 'money' }, { key: 'cashDifference', label: 'Cash difference', type: 'money' }], rows: list },
        warnings: unnamed ? ['Invoices made before the cashier field was added are not counted per cashier.'] : [],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('cashier_shifts', ex(ctx, 'cashier_shifts'))],
      }, ctx);
    },
  },
  /* ───── sales reps ───── */
  {
    name: 'sales_reps_summary', title: 'Sales reps & commission', perm: 'contacts', needs: ['sales_reps'],
    description: 'Sales representatives: orders booked, sales value, commission rate and commission earned.',
    keywords: ['sales rep', 'sales reps', 'salesman', 'salesmen', 'commission', 'commissions', 'rep wise', 'territory', 'route', 'booker'],
    boost: /\b(sales reps?|salesm[ae]n|commissions?|bookers?)\b/i,
    examples: ['sales by sales rep', 'how much commission is owed', 'top salesman', 'commission earned by reps'],
    run(ctx) {
      const t = 'sales_reps_summary', title = 'Sales reps & commission';
      const reps = ex(ctx, 'sales_reps');
      if (!reps.length) return mk(t, title, { summary: 'No sales reps are set up yet.', facts: [{ label: 'Reps', value: 0, text: '0' }], sources: [src('sales_reps', reps)] }, ctx);
      const sorted = [...reps].sort((a, b) => num(b.totalSalesValue) - num(a.totalSalesValue)), comm = r2(reps.reduce((s, r) => s + num(r.commissionEarned), 0)), val = r2(reps.reduce((s, r) => s + num(r.totalSalesValue), 0));
      return mk(t, title, {
        summary: `${reps.length} sales rep(s) booked ${ctx.fmt(val)} in total; commission earned ${ctx.fmt(comm)}. Top: ${sorted[0].name} (${ctx.fmt(r2(num(sorted[0].totalSalesValue)))}).`,
        facts: [{ label: 'Reps', value: reps.length, text: String(reps.length) }, money(ctx, 'Total booked', val), money(ctx, 'Commission earned', comm)],
        chart: { type: 'hbar', title: 'Sales value by rep', data: sorted.slice(0, 8).map(r => ({ name: r.name, value: r2(num(r.totalSalesValue)) })) },
        table: { columns: [{ key: 'name', label: 'Rep' }, { key: 'route', label: 'Route' }, { key: 'orders', label: 'Orders', type: 'number' }, { key: 'sales', label: 'Sales', type: 'money' }, { key: 'rate', label: 'Rate %', type: 'percent' }, { key: 'comm', label: 'Commission', type: 'money' }], rows: sorted.map(r => ({ name: r.name, route: r.territoryRoute || '', orders: num(r.totalBookedOrders), sales: r2(num(r.totalSalesValue)), rate: num(r.commissionRate), comm: r2(num(r.commissionEarned)) })) },
        warnings: ['All-time totals saved on each rep; not limited to a period.'], sources: [src('sales_reps', reps)],
      }, ctx);
    },
  },
  /* ───── loyalty ───── */
  {
    name: 'loyalty_summary', title: 'Loyalty points', perm: 'contacts', needs: ['loyalty_members'],
    description: 'Loyalty programme: members, points outstanding and top members.',
    keywords: ['loyalty', 'loyalty points', 'points balance', 'reward points', 'rewards', 'loyalty members', 'points'],
    boost: /\b(loyalty|reward points?)\b/i,
    examples: ['how many loyalty points are outstanding', 'top loyalty members', 'loyalty program summary', 'loyalty points kitne hain'],
    run(ctx) {
      const t = 'loyalty_summary', title = 'Loyalty points';
      const m = ex(ctx, 'loyalty_members');
      if (!m.length) return mk(t, title, { summary: 'No loyalty members yet.', facts: [{ label: 'Members', value: 0, text: '0' }], sources: [src('loyalty_members', m)] }, ctx);
      const bal = m.reduce((s, x) => s + num(x.pointsBalance), 0), life = m.reduce((s, x) => s + num(x.lifetimePoints), 0), top = [...m].sort((a, b) => num(b.pointsBalance) - num(a.pointsBalance)).slice(0, Math.max(ctx.limit, 5));
      return mk(t, title, {
        summary: `${m.length} loyalty member(s) hold ${bal} points (${life} earned in their lifetime). Top: ${top[0].customerName} with ${num(top[0].pointsBalance)} points.`,
        facts: [{ label: 'Members', value: m.length, text: String(m.length) }, { label: 'Points outstanding', value: bal, text: String(bal) }, { label: 'Points earned (lifetime)', value: life, text: String(life) }],
        table: { columns: [{ key: 'name', label: 'Member' }, { key: 'points', label: 'Points', type: 'number' }, { key: 'life', label: 'Lifetime', type: 'number' }], rows: top.map(x => ({ name: x.customerName, points: num(x.pointsBalance), life: num(x.lifetimePoints) })) },
        sources: [src('loyalty_members', m)],
      }, ctx);
    },
  },
  /* ───── customer groups ───── */
  {
    name: 'customer_groups_summary', title: 'Customer groups', perm: 'contacts', needs: ['customer_groups'],
    description: 'Customer groups with their discount %, credit limit and payment terms.',
    keywords: ['customer group', 'customer groups', 'price group', 'wholesale group', 'group discount', 'groups'],
    boost: /\bcustomer groups?\b/i,
    examples: ['show customer groups', 'which group gets the highest discount', 'customer group terms'],
    run(ctx) {
      const t = 'customer_groups_summary', title = 'Customer groups';
      const g = ex(ctx, 'customer_groups');
      if (!g.length) return mk(t, title, { summary: 'No customer groups are set up.', facts: [{ label: 'Groups', value: 0, text: '0' }], sources: [src('customer_groups', g)] }, ctx);
      const sorted = [...g].sort((a, b) => num(b.discountPercentage) - num(a.discountPercentage));
      return mk(t, title, {
        summary: `${g.length} customer group(s). Highest discount: ${sorted[0].name} (${num(sorted[0].discountPercentage)}%).`,
        facts: [{ label: 'Groups', value: g.length, text: String(g.length) }, { label: 'Highest discount', value: num(sorted[0].discountPercentage), text: `${sorted[0].name}: ${num(sorted[0].discountPercentage)}%` }],
        table: { columns: [{ key: 'name', label: 'Group' }, { key: 'disc', label: 'Discount %', type: 'percent' }, { key: 'limit', label: 'Credit limit', type: 'money' }, { key: 'days', label: 'Terms (days)', type: 'number' }], rows: sorted.map(x => ({ name: x.name, disc: num(x.discountPercentage), limit: r2(num(x.creditLimit)), days: num(x.paymentTermsDays) })) },
        warnings: ['Group-wise sales are not available because invoices do not store the customer group.'], sources: [src('customer_groups', g)],
      }, ctx);
    },
  },
  /* ───── other incomes ───── */
  {
    name: 'other_incomes', title: 'Other income', perm: 'ledger', usesPeriod: true, needs: ['incomes'],
    description: 'Income that is not from sales (commissions, rent received, interest…) in the period.',
    keywords: ['other income', 'other incomes', 'non sales income', 'miscellaneous income', 'additional income', 'income records', 'extra income', 'dosri aamdani'],
    boost: /\b(other incomes?|misc\w* income|additional income)\b/i,
    examples: ['how much other income did we have', 'other income this month', 'income apart from sales'],
    run(ctx) {
      const t = 'other_incomes', title = 'Other income';
      const rows = inRange(ctx, ex(ctx, 'incomes'));
      if (!rows.length) return empty(t, title, 'other income records', ctx);
      const amt = (r: any) => num(r.amount ?? r.totalAmount), by = new Map<string, { n: number; v: number }>(); rows.forEach(r => bump(by, String(r.category || r.type || r.description || 'Other'), amt(r)));
      const total = r2(rows.reduce((s, r) => s + amt(r), 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} other income record(s) totalling ${ctx.fmt(total)}. Largest source: ${topOf(by, 1)[0][0]}.`,
        facts: [{ label: 'Records', value: rows.length, text: String(rows.length) }, money(ctx, 'Total other income', total, 'good')],
        chart: { type: 'hbar', title: 'By source', data: topOf(by, 8).map(([k, v]) => ({ name: k, value: r2(v.v) })) },
        period: ctx.period, sources: [src('incomes', ex(ctx, 'incomes'))],
      }, ctx);
    },
  },
  /* ───── audit ───── */
  {
    name: 'audit_activity', title: 'Audit activity', perm: 'settings', usesPeriod: true, needs: ['auditLogs'],
    description: 'Who did what in the system: activity by user and by action, and sensitive actions such as voids, deletes and approvals.',
    keywords: ['audit', 'audit log', 'audit logs', 'who changed', 'who deleted', 'who did', 'activity log', 'user activity', 'kis ne', 'kis ne delete kiya', 'kis ne badla', 'login activity', 'sensitive actions'],
    boost: /\b(audit|who (changed|deleted|voided|edited|did)|kis ne)\b/i,
    examples: ['who deleted something today', 'audit log summary', 'what did each user do this week', 'kis ne kya badla'],
    run(ctx) {
      const t = 'audit_activity', title = 'Audit activity';
      const all = ctx.data.auditLogs || [], rows = all.filter(l => l.timestamp && inPeriod(new Date(toMs(l.timestamp)), ctx.period));
      if (!rows.length) return empty(t, title, 'audit log entries', ctx);
      const byUser = new Map<string, { n: number; v: number }>(), byAct = new Map<string, { n: number; v: number }>();
      rows.forEach(l => { bump(byUser, l.userEmail || l.userId || 'unknown', 1); bump(byAct, String(l.action || 'unknown'), 1); });
      const risky = rows.filter(l => /(DELETE|VOID|REVERSE|REJECT|OVERRIDE|ADJUST|WRITE_?OFF)/i.test(String(l.action))).sort((a, b) => toMs(b.timestamp) - toMs(a.timestamp));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} logged action(s) by ${byUser.size} user(s). Most active: ${topOf(byUser, 1)[0][0]}. ${risky.length} sensitive action(s) (delete/void/reverse/adjust).`,
        facts: [{ label: 'Actions logged', value: rows.length, text: String(rows.length) }, { label: 'Users', value: byUser.size, text: String(byUser.size) }, { label: 'Sensitive actions', value: risky.length, text: String(risky.length), tone: risky.length ? 'bad' : 'good' }],
        chart: { type: 'hbar', title: 'Top actions', unit: 'count', data: topOf(byAct, 8).map(([k, v]) => ({ name: k, value: v.n })) },
        table: { columns: [{ key: 'time', label: 'When', type: 'date' }, { key: 'user', label: 'User' }, { key: 'action', label: 'Action' }], rows: (risky.length ? risky : rows).slice(0, Math.max(ctx.limit, 10)).map(l => ({ time: iso(l.timestamp), user: l.userEmail || l.userId, action: l.action })) },
        period: ctx.period, sources: [src('auditLogs', all)],
      }, ctx);
    },
  },
  /* ───── employees ───── */
  {
    name: 'employees_summary', title: 'Employees', perm: 'payroll', usesPeriod: true,
    description: 'Headcount by department and status, total monthly salary bill, and recent joiners.',
    keywords: ['ملازمین', 'عملہ', 'employees', 'headcount', 'how many employees', 'staff count', 'department wise', 'new joiners', 'salary bill', 'mulazimeen', 'kitne mulazim', 'staff list', 'employee list'],
    boost: /\b(headcount|how many (employees|staff)|kitne mulazim\w*|staff count|employee list|new joiners?)\b/i,
    examples: ['how many employees do we have', 'staff by department', 'monthly salary bill', 'new joiners this month', 'kitne mulazim hain'],
    run(ctx) {
      const t = 'employees_summary', title = 'Employees';
      const emp = (ctx.data.employees || []).filter(liveDoc);
      if (!emp.length) return mk(t, title, { summary: 'No employees are recorded.', facts: [{ label: 'Employees', value: 0, text: '0' }], sources: [src('employees', ctx.data.employees || [])] }, ctx);
      const st = new Map<string, number>(), dep = new Map<string, { n: number; v: number }>();
      emp.forEach(e => { st.set(e.status || 'active', (st.get(e.status || 'active') || 0) + 1); bump(dep, e.department || 'No department', num(e.basicSalary) + num(e.allowances) - num(e.deductions)); });
      const active = emp.filter(e => (e.status || 'active') === 'active'), bill = r2(active.reduce((s, e) => s + num(e.basicSalary) + num(e.allowances) - num(e.deductions), 0));
      const joined = emp.filter(e => e.joiningDate && inPeriod(new Date(toMs(e.joiningDate)), ctx.period));
      return mk(t, title, {
        summary: `${emp.length} employee(s): ${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}. Monthly salary bill for active staff ${ctx.fmt(bill)}. ${joined.length} joined in ${ctx.period.label}.`,
        facts: [{ label: 'Employees', value: emp.length, text: String(emp.length) }, { label: 'Active', value: active.length, text: String(active.length) }, money(ctx, 'Monthly salary bill', bill), { label: `Joined (${ctx.period.label})`, value: joined.length, text: String(joined.length) }],
        chart: { type: 'hbar', title: 'Headcount by department', unit: 'count', data: [...dep.entries()].map(([k, v]) => ({ name: k, value: v.n })) },
        table: { columns: [{ key: 'dept', label: 'Department' }, { key: 'staff', label: 'Staff', type: 'number' }, { key: 'pay', label: 'Monthly pay', type: 'money' }], rows: topOf(dep, 12).map(([k, v]) => ({ dept: k, staff: v.n, pay: r2(v.v) })) },
        period: ctx.period, sources: [src('employees', ctx.data.employees)],
      }, ctx);
    },
  },
  /* ───── category-wise ───── */
  {
    name: 'category_summary', title: 'Category-wise sales & stock', perm: 'inventory', usesPeriod: true,
    description: 'Sales and stock value per product category.',
    keywords: ['کیٹیگری', 'category', 'categories', 'category wise', 'by category', 'category sales', 'which category', 'category ki sale'],
    boost: /\b(categor(y|ies)|category wise)\b/i,
    examples: ['sales by category', 'which category sells the most', 'stock value by category', 'category wise sale'],
    run(ctx) {
      const t = 'category_summary', title = 'Category-wise sales & stock';
      const cat = new Map<string, string>(); ctx.data.products.forEach(p => cat.set(p.id, p.category || 'Uncategorised'));
      const by = new Map<string, { sales: number; stock: number }>(); const get = (k: string) => by.get(k) || { sales: 0, stock: 0 };
      inRange(ctx, ctx.data.sales).forEach(s => (s.items || []).forEach((it: any) => { const k = cat.get(it.productId) || 'Uncategorised'; const c = get(k); c.sales += num(it.subtotal); by.set(k, c); }));
      ctx.data.products.filter(liveDoc).forEach(p => { const k = p.category || 'Uncategorised'; const c = get(k); c.stock += num(p.stockLevel) * num(p.cost); by.set(k, c); });
      if (!by.size) return empty(t, title, 'products or sales', ctx);
      const rows = [...by.entries()].map(([k, v]) => ({ category: k, sales: r2(v.sales), stock: r2(v.stock) })).sort((a, b) => b.sales - a.sales);
      return mk(t, title, {
        summary: `${ctx.period.label}: top category by sales is ${rows[0].category} (${ctx.fmt(rows[0].sales)}). Most stock value sits in ${[...rows].sort((a, b) => b.stock - a.stock)[0].category}.`,
        facts: rows.slice(0, 3).map(r => money(ctx, `${r.category} — sales`, r.sales)),
        chart: { type: 'hbar', title: 'Sales by category', data: rows.slice(0, 8).map(r => ({ name: r.category, value: r.sales })) },
        table: { columns: [{ key: 'category', label: 'Category' }, { key: 'sales', label: 'Sales', type: 'money' }, { key: 'stock', label: 'Stock value', type: 'money' }], rows },
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('products', ctx.data.products)],
      }, ctx);
    },
  },
  /* ───── documents ───── */
  {
    name: 'documents_summary', title: 'Documents', perm: 'settings', needs: ['documents'],
    description: 'Uploaded documents: count by category, total size and the most recent files.',
    keywords: ['documents', 'uploaded files', 'uploaded documents', 'attachments', 'files uploaded', 'contracts uploaded', 'document list'],
    boost: /\b(uploaded (files?|documents?)|documents? (list|summary))\b/i,
    examples: ['how many documents are uploaded', 'document summary', 'recent uploaded files', 'which contracts do we have'],
    run(ctx) {
      const t = 'documents_summary', title = 'Documents';
      const d = ex(ctx, 'documents');
      if (!d.length) return mk(t, title, { summary: 'No documents are uploaded.', facts: [{ label: 'Documents', value: 0, text: '0' }], sources: [src('documents', d)] }, ctx);
      const by = new Map<string, number>(); d.forEach(x => by.set(x.category || 'general', (by.get(x.category || 'general') || 0) + 1));
      const mb = r2(d.reduce((s, x) => s + num(x.fileSize), 0) / 1048576), recent = [...d].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)).slice(0, Math.max(ctx.limit, 5));
      return mk(t, title, {
        summary: `${d.length} document(s), ${mb} MB: ${[...by.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}.`,
        facts: [{ label: 'Documents', value: d.length, text: String(d.length) }, { label: 'Total size (MB)', value: mb, text: String(mb) }],
        table: { columns: [{ key: 'title', label: 'Title' }, { key: 'category', label: 'Category' }, { key: 'linked', label: 'Linked to' }, { key: 'date', label: 'Uploaded', type: 'date' }], rows: recent.map(x => ({ title: x.title, category: x.category, linked: x.linkedEntityName || '', date: iso(x.createdAt) })) },
        sources: [src('documents', d)],
      }, ctx);
    },
  },
  /* ───── data quality ───── */
  {
    name: 'data_quality', title: 'Data quality check', perm: 'inventory',
    description: 'Finds data mistakes: negative stock, products without cost or price, selling below cost, duplicate names/SKUs/barcodes, duplicate customers.',
    keywords: ['data quality', 'negative stock', 'duplicate', 'duplicates', 'missing cost', 'data mistakes', 'data errors', 'clean data', 'galat data', 'duplicate products'],
    boost: /\b(negative stock|duplicates?|missing (cost|price)|data (quality|errors?|mistakes?))\b/i,
    examples: ['any negative stock', 'find duplicate products', 'products sold below cost', 'data quality check', 'duplicate customers'],
    run(ctx) {
      const t = 'data_quality', title = 'Data quality check';
      const P = ctx.data.products.filter(liveDoc);
      const neg = P.filter(p => num(p.stockLevel) < 0), noCost = P.filter(p => !num(p.cost)), noPrice = P.filter(p => !num(p.price)), below = P.filter(p => num(p.cost) > 0 && num(p.price) > 0 && num(p.price) < num(p.cost));
      const dups = (list: any[], f: (x: any) => string) => { const m = new Map<string, number>(); list.forEach(x => { const k = f(x).trim().toLowerCase(); if (k) m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].filter(([, n]) => n > 1); };
      const dName = dups(P, p => p.name || ''), dSku = dups(P, p => p.sku || ''), dBar = dups(P, p => p.barcode || ''), dCon = dups(ctx.data.contacts.filter((c: any) => !c.isDeleted), c => `${c.type}:${c.name || ''}`);
      const issues = [['Negative stock', neg.length], ['No cost', noCost.length], ['No selling price', noPrice.length], ['Price below cost', below.length], ['Duplicate product names', dName.length], ['Duplicate SKUs', dSku.length], ['Duplicate barcodes', dBar.length], ['Duplicate customers/suppliers', dCon.length]] as [string, number][];
      const bad = issues.filter(i => i[1] > 0);
      if (!bad.length) return mk(t, title, { summary: `Checked ${P.length} products and ${ctx.data.contacts.length} contacts: no data problems found.`, facts: [{ label: 'Problems', value: 0, text: '0', tone: 'good' }], sources: [src('products', ctx.data.products)] }, ctx);
      const sample = [...neg.map(p => ({ issue: 'Negative stock', item: p.name, detail: `stock ${num(p.stockLevel)}` })), ...below.map(p => ({ issue: 'Price below cost', item: p.name, detail: `price ${ctx.fmt(num(p.price))} < cost ${ctx.fmt(num(p.cost))}` })), ...dName.map(([k, n]) => ({ issue: 'Duplicate name', item: k, detail: `${n} products` })), ...dCon.map(([k, n]) => ({ issue: 'Duplicate contact', item: k.split(':')[1], detail: `${n} records` }))].slice(0, 15);
      return mk(t, title, {
        summary: `Checked ${P.length} products: ${bad.map(([k, n]) => `${n} ${k.toLowerCase()}`).join(', ')}.`,
        facts: issues.map(([k, n]) => ({ label: k, value: n, text: String(n), tone: n ? 'bad' as const : 'good' as const })),
        table: { columns: [{ key: 'issue', label: 'Issue' }, { key: 'item', label: 'Item' }, { key: 'detail', label: 'Detail' }], rows: sample },
        sources: [src('products', ctx.data.products), src('contacts', ctx.data.contacts)], link: link('Open Inventory', '/app/inventory'),
      }, ctx);
    },
  },
  /* ───── serial / IMEI ───── */
  {
    name: 'serial_stock', title: 'Serial / IMEI stock', perm: 'inventory', needs: ['serial_numbers'],
    description: 'Serial-numbered items (phones, devices): in stock, sold, warranty claims, defective, and their value.',
    keywords: ['phones in stock', 'phones are in stock', 'how many phones', 'imei stock', 'phones in stock imei', 'imei', 'serial number', 'serial numbers', 'serial stock', 'phones in stock', 'warranty', 'warranty claim', 'defective', 'devices'],
    boost: /\b(imei|serial numbers?|warranty)\b/i,
    examples: ['how many phones are in stock', 'imei stock', 'warranty claims', 'which devices are defective', 'serial numbers by brand'],
    run(ctx) {
      const t = 'serial_stock', title = 'Serial / IMEI stock';
      const s = ex(ctx, 'serial_numbers');
      if (!s.length) return mk(t, title, { summary: 'No serial/IMEI items are recorded.', facts: [{ label: 'Items', value: 0, text: '0' }], sources: [src('serial_numbers', s)] }, ctx);
      const st = new Map<string, number>(); s.forEach(x => st.set(x.status || 'unknown', (st.get(x.status || 'unknown') || 0) + 1));
      const inStock = s.filter(x => x.status === 'In Stock'), val = r2(inStock.reduce((a, x) => a + num(x.purchaseCost), 0)), potential = r2(inStock.reduce((a, x) => a + num(x.salePrice), 0));
      const brand = new Map<string, { n: number; v: number }>(); inStock.forEach(x => bump(brand, x.brand || 'Other', num(x.purchaseCost)));
      return mk(t, title, {
        summary: `${s.length} serial item(s): ${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}. In-stock cost ${ctx.fmt(val)}, potential sales value ${ctx.fmt(potential)}.`,
        facts: [{ label: 'In stock', value: inStock.length, text: String(inStock.length) }, money(ctx, 'In-stock cost', val), money(ctx, 'Potential sale value', potential, 'good'), { label: 'Warranty claims', value: st.get('Warranty Claim') || 0, text: String(st.get('Warranty Claim') || 0) }, { label: 'Defective', value: st.get('Defective') || 0, text: String(st.get('Defective') || 0) }],
        chart: { type: 'donut', title: 'By status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) },
        table: brand.size ? { columns: [{ key: 'brand', label: 'Brand (in stock)' }, { key: 'units', label: 'Units', type: 'number' }, { key: 'cost', label: 'Cost', type: 'money' }], rows: topOf(brand, 8).map(([k, v]) => ({ brand: k, units: v.n, cost: r2(v.v) })) } : undefined,
        sources: [src('serial_numbers', s)],
      }, ctx);
    },
  },
  /* ───── variants ───── */
  {
    name: 'variants_stock', title: 'Variants stock', perm: 'inventory', needs: ['product_variants'],
    description: 'Size/colour variants: stock per variant, low and out-of-stock variants, and stock value.',
    keywords: ['variants', 'variant', 'sizes', 'colors', 'colours', 'size wise', 'color wise', 'size stock', 'variant stock', 'which sizes'],
    boost: /\b(variants?|sizes?|colou?rs?)\b.*\b(stock|left|available|finish)|\b(stock|out of)\b.*\b(variants?|sizes?|colou?rs?)\b/i,
    examples: ['which sizes are out of stock', 'variant stock', 'stock by color', 'low stock variants'],
    run(ctx) {
      const t = 'variants_stock', title = 'Variants stock';
      const v = ex(ctx, 'product_variants');
      if (!v.length) return mk(t, title, { summary: 'No product variants are recorded.', facts: [{ label: 'Variants', value: 0, text: '0' }], sources: [src('product_variants', v)] }, ctx);
      const out = v.filter(x => num(x.stockLevel) <= 0), low = v.filter(x => num(x.stockLevel) > 0 && (x.status === 'Low Stock' || num(x.stockLevel) <= 5)), val = r2(v.reduce((s, x) => s + num(x.stockLevel) * num(x.cost), 0));
      return mk(t, title, {
        summary: `${v.length} variant(s): ${out.length} out of stock, ${low.length} low. Stock value ${ctx.fmt(val)}.`,
        facts: [{ label: 'Variants', value: v.length, text: String(v.length) }, { label: 'Out of stock', value: out.length, text: String(out.length), tone: out.length ? 'bad' : 'good' }, { label: 'Low stock', value: low.length, text: String(low.length) }, money(ctx, 'Stock value', val)],
        table: { columns: [{ key: 'product', label: 'Product' }, { key: 'size', label: 'Size' }, { key: 'color', label: 'Colour' }, { key: 'stock', label: 'Stock', type: 'number' }], rows: [...out, ...low].slice(0, Math.max(ctx.limit, 15)).map(x => ({ product: x.parentProductName, size: x.size || '', color: x.color || '', stock: num(x.stockLevel) })) },
        sources: [src('product_variants', v)],
      }, ctx);
    },
  },
];
