import type { ToolDef, ToolResult, ToolContext, Fact, PeriodSpec } from './types';
import { toDate } from '../lib/utils';
import { calculateOwnersEquity } from '../lib/equity-utils';
import { isCurrentAssetAccount, isFixedAssetAccount } from '../lib/account-utils';
import { inPeriod, previousPeriod } from './period';
import {
  num, r2, liveDoc, saleTotal, saleDue, purchaseDue, liveEntries, accountIndex, computePnL, computePnLBalances, dashboardFor, trendBuckets, partyBalances, toMs, deduplicateAccounts, driftOf,
  classifyAccount, isLiquidPaymentAccount, signedBalance, isCurrentAsset,
} from './finance';

/* ───────────── helpers ───────────── */
const DRIFT_TOOLS = new Set(['receivables_aging', 'payables_aging', 'balance_sheet', 'trial_balance', 'cash_position', 'account_lookup', 'contact_lookup']);

export function mk(tool: string, title: string, p: Partial<ToolResult> & { summary: string }, ctx: ToolContext): ToolResult {
  const facts = p.facts || [];
  const numbers = new Set<number>(p.numbers || []);
  facts.forEach(f => { if (f.value !== undefined) numbers.add(f.value); });
  (p.table?.rows || []).forEach(r => Object.values(r).forEach(v => { if (typeof v === 'number') numbers.add(v); }));
  const warnings = [...(p.warnings || [])];
  if (DRIFT_TOOLS.has(tool)) {
    const dr = driftOf(ctx.data);
    if (dr && (dr.accounts.length || dr.contacts.length)) {
      const worst = [...dr.accounts.map(a => ({ n: a.name, d: a.diff })), ...dr.contacts.map(c => ({ n: c.name, d: c.diff }))].sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
      warnings.push(`Data check: stored balances differ from the ledger for ${dr.accounts.length} account(s) and ${dr.contacts.length} customer/supplier balance(s) (largest: ${worst.n}, off by ${ctx.fmt(Math.abs(worst.d))}). Pages show stored balances, so they can disagree until Chart of Accounts → Recalculate is run. Ask me “reconcile check” for details.`);
    }
  }
  const used = new Set((p.sources || []).map(s => s.collection.split(' ')[0]));
  const missing = ctx.data.unavailable.filter(u => used.has(u));
  if (missing.length) warnings.push(`Could not read: ${missing.join(', ')} — results may be incomplete.`);
  return { ok: true, tool, title, facts, sources: [], warnings, numbers: [...numbers], ...(ctx.limit >= 50 && p.table?.rows?.length ? { openTable: true } : {}), ...p } as ToolResult;
}
export const fail = (tool: string, title: string, summary: string, ctx: ToolContext, extra: Partial<ToolResult> = {}): ToolResult =>
  mk(tool, title, { ok: false, summary, ...extra }, ctx);

export const src = (name: string, arr: any[]) => ({ collection: name, count: arr.length });
export const pct = (a: number, b: number) => (b ? r2((a / b) * 100) : 0);
export const money = (ctx: ToolContext, label: string, v: number, tone?: Fact['tone']): Fact => ({ label, value: v, text: ctx.fmt(v), tone });
export const empty = (tool: string, title: string, what: string, ctx: ToolContext) =>
  fail(tool, title, `I found no ${what} for ${ctx.period.label}. I won't guess numbers — check the period or whether data was entered.`, ctx, { period: ctx.period });

const STOP = new Set(['the', 'a', 'an', 'of', 'for', 'to', 'me', 'my', 'show', 'what', 'is', 'how', 'much', 'does', 'do', 'owe', 'owes', 'balance', 'account', 'ledger', 'customer', 'supplier', 'vendor', 'statement', 'in', 'on', 'and', 'ka', 'ki', 'ke', 'ko', 'hai', 'kitna', 'kitni', 'batao', 'dikhao', 'this', 'last', 'month', 'year', 'week', 'today', 'with', 'about', 'tell', 'give', 'bill', 'bills', 'invoice', 'invoices', 'sales', 'purchase', 'payable', 'receivable', 'from', 'by']);
const tokens = (s: string) => (s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ').split(/\s+/).filter(t => t.length > 1 && !STOP.has(t));

export function findByName<T>(list: T[], nameOf: (x: T) => string, query: string): { best?: T; near: T[] } {
  const q = tokens(query);
  if (!q.length) return { near: [] };
  const scored = list.map(x => {
    const nt = tokens(nameOf(x));
    if (!nt.length) return { x, s: 0 };
    const hits = nt.filter(t => q.some(w => w === t || (w.length > 3 && (t.startsWith(w) || w.startsWith(t))))).length;
    return { x, s: hits / nt.length + (hits ? 0.01 * hits : 0) };
  }).filter(r => r.s > 0).sort((a, b) => b.s - a.s);
  const top = scored[0];
  return { best: top && top.s >= 0.5 ? top.x : undefined, near: scored.slice(0, 5).map(r => r.x) };
}

// Same rule as the Dashboard: every live (non-voided) sale, dated by its date (or createdAt)
const salesInPeriod = (ctx: ToolContext, p: PeriodSpec = ctx.period) =>
  ctx.data.sales.filter(s => liveDoc(s) && inPeriod(new Date(toMs(s.date ?? s.createdAt)), p));

/* ───────────── tools ───────────── */
export const TOOLS: ToolDef[] = [
  {
    name: 'profit_loss', title: 'Profit & Loss', perm: 'reports', usesPeriod: true,
    description: 'Revenue, cost of goods sold, gross profit, operating expenses and net profit for a period.',
    keywords: ['profit', 'loss', 'p&l', 'pnl', 'income statement', 'net income', 'earnings', 'margin', 'munafa', 'nuqsan', 'naafa', 'kamai', 'kitna kamaya', 'gross profit', 'net profit'],
    examples: ['what is my profit this month', 'show profit and loss', 'did I make money last month', 'income statement for this year', 'is my business profitable', 'is mahine ka munafa kitna hai'],
    run(ctx) {
      const t = 'profit_loss', title = 'Profit & Loss';
      const pl = ctx.period.allTime ? computePnLBalances(ctx.data) : computePnL(ctx.data, ctx.period);
      if (!pl.income.length && !pl.cogsLines.length && !pl.expenseLines.length) return empty(t, title, 'posted income or expense activity', ctx);
      const margin = pct(pl.netProfit, pl.revenue);
      const facts = [
        money(ctx, 'Revenue', pl.revenue), money(ctx, 'COGS', pl.cogs), money(ctx, 'Gross profit', pl.grossProfit),
        money(ctx, 'Operating expenses', pl.opex), money(ctx, 'Net profit', pl.netProfit, pl.netProfit >= 0 ? 'good' : 'bad'),
        { label: 'Net margin', value: margin, text: `${margin}%` },
      ];
      const warnings = pl.basis === 'documents' ? ['No posted ledger activity in this range, so figures come from invoices and expense records (same fallback the Dashboard uses).'] : [];
      return mk(t, title, {
        summary: `For ${ctx.period.label}: revenue ${ctx.fmt(pl.revenue)}, COGS ${ctx.fmt(pl.cogs)}, operating expenses ${ctx.fmt(pl.opex)} — net ${pl.netProfit >= 0 ? 'profit' : 'loss'} ${ctx.fmt(Math.abs(pl.netProfit))} (${margin}% margin).`,
        facts, warnings, period: ctx.period,
        chart: { type: 'waterfall', title: `P&L waterfall — ${ctx.period.label}`, data: [
          { name: 'Revenue', value: pl.revenue }, { name: 'COGS', value: -pl.cogs }, { name: 'Gross profit', value: 0, total: true },
          { name: 'Expenses', value: -pl.opex }, { name: 'Net profit', value: 0, total: true }] },
        table: { columns: [{ key: 'section', label: 'Section' }, { key: 'name', label: 'Account' }, { key: 'value', label: 'Amount', type: 'money' }],
          rows: [...pl.income.map(r => ({ section: 'Income', ...r })), ...pl.cogsLines.map(r => ({ section: 'COGS', ...r })), ...pl.expenseLines.map(r => ({ section: 'Expense', ...r }))] },
        sources: [src('accounts', ctx.data.accounts), { collection: pl.basis === 'balances' ? 'account balances (all time, as Reports → Profit & Loss)' : 'journalEntries (in period, as Dashboard)', count: pl.basis === 'balances' ? ctx.data.accounts.length : pl.entryCount }],
        link: { label: 'Open Profit & Loss', path: '/app/accounting/reports' },
      }, ctx);
    },
  },
  {
    name: 'compare_periods', title: 'Period comparison', perm: 'reports', usesPeriod: true,
    description: 'Compares revenue, expenses and net profit of a period against the previous period of the same length.',
    keywords: ['compare', 'comparison', 'versus', 'vs', 'growth', 'change', 'increase', 'decrease', 'better than', 'worse than', 'muqabla', 'muqabla karo', 'farq'],
    examples: ['compare this month with last month', 'how did we do versus last month', 'is revenue growing', 'revenue growth compared to previous period', 'pichle mahine se muqabla'],
    run(ctx) {
      const t = 'compare_periods', title = 'Period comparison';
      const prev = previousPeriod(ctx.period);
      const a = computePnL(ctx.data, ctx.period), b = computePnL(ctx.data, prev);
      if (!a.revenue && !b.revenue && !a.opex && !b.opex) return empty(t, title, 'activity in either period', ctx);
      const rows = [
        { metric: 'Revenue', current: a.revenue, previous: b.revenue },
        { metric: 'Expenses', current: r2(a.cogs + a.opex), previous: r2(b.cogs + b.opex) },
        { metric: 'Net profit', current: a.netProfit, previous: b.netProfit },
      ].map(r => ({ ...r, change: r2(r.current - r.previous), changePct: r.previous ? pct(r.current - r.previous, Math.abs(r.previous)) : 0 }));
      const rev = rows[0];
      const facts: Fact[] = rows.map(r => ({ label: `${r.metric} change`, value: r.changePct, text: r.previous ? `${r.changePct > 0 ? '+' : ''}${r.changePct}%` : 'n/a (no previous data)', tone: r.metric === 'Expenses' ? (r.change <= 0 ? 'good' : 'bad') : (r.change >= 0 ? 'good' : 'bad') }));
      return mk(t, title, {
        summary: `${ctx.period.label} vs ${prev.label}: revenue ${ctx.fmt(rev.current)} vs ${ctx.fmt(rev.previous)}${rev.previous ? ` (${rev.changePct > 0 ? '+' : ''}${rev.changePct}%)` : ''}; net profit ${ctx.fmt(rows[2].current)} vs ${ctx.fmt(rows[2].previous)}.`,
        facts, period: ctx.period,
        chart: { type: 'bar', title: 'Current vs previous period', data: rows.map(r => ({ name: r.metric, [ctx.period.label]: r.current, [prev.label]: r.previous })), series: [{ key: ctx.period.label, name: ctx.period.label }, { key: prev.label, name: prev.label }] },
        table: { columns: [{ key: 'metric', label: 'Metric' }, { key: 'current', label: ctx.period.label, type: 'money' }, { key: 'previous', label: prev.label, type: 'money' }, { key: 'change', label: 'Change', type: 'money' }, { key: 'changePct', label: 'Change %', type: 'percent' }], rows },
        sources: [src('journalEntries', ctx.data.journalEntries)], link: { label: 'Open Analytics', path: '/app/accounting/analytics' },
      }, ctx);
    },
  },
  {
    name: 'sales_trend', title: 'Sales trend', perm: 'invoices', usesPeriod: true,
    description: 'Total sales, number of invoices, average invoice and a trend chart over the period.',
    keywords: ['sales', 'sale', 'revenue', 'turnover', 'sold', 'selling', 'trend', 'invoices count', 'bikri', 'farokht', 'sale kitni', 'kitna becha'],
    examples: ['how much did we sell this month', 'show sales trend', 'total sales last month', 'sales chart for this year', 'revenue by day', 'is hafte ki sale kitni hai'],
    run(ctx) {
      const t = 'sales_trend', title = 'Sales';
      const sales = salesInPeriod(ctx);
      if (!sales.length) return empty(t, title, 'sales invoices', ctx);
      const total = r2(sales.reduce((s, x) => s + saleTotal(x), 0));
      const collected = r2(sales.reduce((s, x) => s + (saleTotal(x) - saleDue(x)), 0));
      const buckets = trendBuckets(ctx.period).map(b => ({ name: b.label, value: r2(sales.filter(s => inPeriod(toDate(s.date), b)).reduce((t2, s) => t2 + saleTotal(s), 0)) }));
      const best = [...buckets].sort((a, b) => b.value - a.value)[0];
      const avg = r2(total / sales.length);
      return mk(t, title, {
        summary: `${ctx.period.label}: ${sales.length} invoices totalling ${ctx.fmt(total)} (average ${ctx.fmt(avg)}); ${ctx.fmt(collected)} collected. Best ${buckets.length > 31 ? 'month' : 'day/month'}: ${best.name} at ${ctx.fmt(best.value)}.`,
        facts: [money(ctx, 'Total sales', total, 'good'), { label: 'Invoices', value: sales.length, text: String(sales.length) }, money(ctx, 'Average invoice', avg), money(ctx, 'Collected', collected), money(ctx, 'Uncollected', r2(total - collected), total - collected > 0 ? 'bad' : 'neutral')],
        chart: { type: buckets.length > 12 ? 'area' : 'bar', title: `Sales — ${ctx.period.label}`, data: buckets, series: [{ key: 'value', name: 'Sales' }] },
        period: ctx.period, sources: [src('sales', ctx.data.sales)], link: { label: 'Open Sales Invoices', path: '/app/sales/invoices' },
      }, ctx);
    },
  },
  {
    name: 'top_products', title: 'Top products', perm: 'invoices', usesPeriod: true,
    description: 'Best-selling products ranked by revenue (net of returns) with margin, using the Dashboard engine.',
    keywords: ['product', 'products', 'item', 'items', 'best selling', 'top selling', 'bestseller', 'most sold', 'popular', 'sab se zyada bikne', 'best product'],
    examples: ['top selling products', 'which products sell the most', 'best items this month', 'top 5 products by revenue', 'sab se zyada kya bika'],
    run(ctx) {
      const t = 'top_products', title = 'Top products';
      const dash = dashboardFor(ctx.data, ctx.period, Math.max(ctx.limit, 50));
      const profit = new Map(dash.grossProfitByProduct.map(x => [x.name, x.value]));
      const qty = new Map<string, number>();
      salesInPeriod(ctx).forEach(s => (s.items || []).forEach((it: any) => { const q = num(it.quantity), keep = q > 0 ? (q - Math.min(q, num(it.returnedQuantity))) / q : 1; const k = it.name || it.productId; qty.set(k, (qty.get(k) || 0) + (it.baseQuantity !== undefined ? num(it.baseQuantity) : q * (num(it.unitMultiplier) || 1)) * keep); }));
      const rows = dash.topProducts.slice(0, ctx.limit).map(r => { const m = profit.get(r.name); return { name: r.name, qty: r2(qty.get(r.name) || 0), revenue: r.value, margin: m === undefined ? undefined : r2(m), marginPct: m === undefined ? undefined : pct(m, r.value) }; });
      if (!rows.length) return empty(t, title, 'product sales', ctx);
      const totalRev = r2(dash.topProducts.reduce((s, v) => s + v.value, 0));
      return mk(t, title, {
        summary: `Top ${rows.length} products for ${ctx.period.label}: #1 is ${rows[0].name} with ${ctx.fmt(rows[0].revenue)} (${pct(rows[0].revenue, totalRev)}% of the listed product sales).`,
        facts: [{ label: 'Best seller', text: rows[0].name }, money(ctx, 'Its revenue', rows[0].revenue), { label: 'Share of listed sales', value: pct(rows[0].revenue, totalRev), text: `${pct(rows[0].revenue, totalRev)}%` }],
        chart: { type: 'hbar', title: `Top products — ${ctx.period.label}`, data: rows.map(r => ({ name: r.name, value: r.revenue })) },
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'qty', label: 'Qty (base unit)', type: 'number' }, { key: 'revenue', label: 'Revenue', type: 'money' }, { key: 'margin', label: 'Margin', type: 'money' }, { key: 'marginPct', label: 'Margin %', type: 'percent' }], rows },
        warnings: ['Margin is shown only for products that also rank in the Dashboard gross-profit list.'],
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('products', ctx.data.products)], link: { label: 'Open Dashboard', path: '/app' },
      }, ctx);
    },
  },
  {
    name: 'top_customers', title: 'Top customers', perm: 'invoices', usesPeriod: true,
    description: 'Customers ranked by total sales in the period (same ranking as the Dashboard).',
    keywords: ['customer', 'customers', 'client', 'clients', 'top customer', 'best customer', 'biggest customer', 'gahak', 'khareedar', 'buyers'],
    examples: ['who are my top customers', 'best clients this year', 'which customer buys the most', 'top 10 customers', 'sab se bara customer kaun hai'],
    run(ctx) {
      const t = 'top_customers', title = 'Top customers';
      const dash = dashboardFor(ctx.data, ctx.period, Math.max(ctx.limit, 50));
      const cname = new Map(ctx.data.contacts.map((c: any) => [c.id, c.name]));
      const extra = new Map<string, { n: number; due: number }>();
      salesInPeriod(ctx).forEach(s => { const k = s.customerName || (s.customerId ? cname.get(s.customerId) : '') || 'Walk-in Customer'; const c = extra.get(k) || { n: 0, due: 0 }; c.n++; c.due += saleDue(s); extra.set(k, c); });
      const rows = dash.customerContribution.slice(0, ctx.limit).map(r => ({ name: r.name, invoices: extra.get(r.name)?.n ?? 0, total: r.value, due: r2(extra.get(r.name)?.due ?? 0) }));
      if (!rows.length) return empty(t, title, 'customer sales', ctx);
      const all = r2(dash.customerContribution.reduce((s, v) => s + v.value, 0));
      return mk(t, title, {
        summary: `Top customer for ${ctx.period.label} is ${rows[0].name} with ${ctx.fmt(rows[0].total)} across ${rows[0].invoices} invoice(s) (${pct(rows[0].total, all)}% of the ranked sales).`,
        facts: [{ label: 'Top customer', text: rows[0].name }, money(ctx, 'Their sales', rows[0].total), { label: 'Share', value: pct(rows[0].total, all), text: `${pct(rows[0].total, all)}%` }],
        chart: { type: 'hbar', title: `Top customers — ${ctx.period.label}`, data: rows.map(r => ({ name: r.name, value: r.total })) },
        table: { columns: [{ key: 'name', label: 'Customer' }, { key: 'invoices', label: 'Invoices', type: 'number' }, { key: 'total', label: 'Sales', type: 'money' }, { key: 'due', label: 'Unpaid on these invoices', type: 'money' }], rows },
        period: ctx.period, sources: [src('sales', ctx.data.sales)], link: { label: 'Open Customers', path: '/app/contacts/customers' },
      }, ctx);
    },
  },
  {
    name: 'expense_breakdown', title: 'Expense breakdown', perm: 'ledger', usesPeriod: true,
    description: 'Where money was spent, grouped exactly like the Dashboard Expense Breakdown (COGS, Rent, Salaries, Utilities, Other).',
    keywords: ['expense', 'expenses', 'spending', 'spent', 'cost', 'costs', 'kharcha', 'akhrajat', 'kharche', 'opex', 'overheads'],
    examples: ['what are my biggest expenses', 'expense breakdown this month', 'where did we spend money', 'show expenses chart', 'kharche kitne hain'],
    run(ctx) {
      const t = 'expense_breakdown', title = 'Expense breakdown';
      const dash = dashboardFor(ctx.data, ctx.period);
      const rows = dash.expenseBreakdown;
      if (!rows.length) return empty(t, title, 'posted expenses', ctx);
      const total = r2(rows.reduce((s, r) => s + r.value, 0));
      const tot = dash.kpi.totals;
      return mk(t, title, {
        summary: `Total spending for ${ctx.period.label} is ${ctx.fmt(total)} (operating ${ctx.fmt(r2(tot.expenses - tot.cogs))}, COGS ${ctx.fmt(r2(tot.cogs))}). Largest group: ${rows.slice().sort((a, b) => b.value - a.value)[0].name} at ${ctx.fmt(rows.slice().sort((a, b) => b.value - a.value)[0].value)}.`,
        facts: [money(ctx, 'Total spending', total), money(ctx, 'Operating', r2(tot.expenses - tot.cogs)), money(ctx, 'COGS', r2(tot.cogs))],
        chart: { type: 'donut', title: `Spending — ${ctx.period.label}`, data: rows },
        table: { columns: [{ key: 'name', label: 'Group' }, { key: 'value', label: 'Amount', type: 'money' }, { key: 'share', label: 'Share', type: 'percent' }], rows: rows.map(r => ({ ...r, share: pct(r.value, total) })) },
        period: ctx.period, sources: [src('journalEntries', ctx.data.journalEntries), src('accounts', ctx.data.accounts)], link: { label: 'Open Dashboard', path: '/app' },
      }, ctx);
    },
  },
  ...(['receivables', 'payables'] as const).map((kind): ToolDef => ({
    name: `${kind}_aging`, title: kind === 'receivables' ? 'Receivables' : 'Payables', perm: kind === 'receivables' ? 'contacts' : 'bills',
    description: kind === 'receivables' ? 'Money customers owe you (customer balances, as on the Receivables page) with the Aging Report buckets.' : 'Money you owe suppliers (supplier balances, as on the Payables page) with the Aging Report buckets.',
    keywords: kind === 'receivables'
      ? ['receivable', 'receivables', 'who owes', 'owes me', 'owe me', 'owes us', 'owed to me', 'customers owe', 'outstanding', 'unpaid invoices', 'overdue', 'aging', 'ageing', 'collect', 'udhaar', 'wasooli', 'baqaya', 'lena hai', 'recovery']
      : ['payable', 'payables', 'i owe', 'owe suppliers', 'unpaid bills', 'bills due', 'supplier balance', 'dena hai', 'adaigi', 'payment due'],
    examples: kind === 'receivables'
      ? ['who owes me money', 'show overdue invoices', 'receivables aging', 'outstanding customer balances', 'kis se paise lene hain']
      : ['how much do I owe suppliers', 'unpaid bills', 'payables aging', 'which bills are due', 'suppliers ko kitna dena hai'],
    run(ctx) {
      const isR = kind === 'receivables';
      const t = `${kind}_aging`, title = isR ? 'Receivables' : 'Payables';
      const pb = partyBalances(ctx.data);
      const parties = isR ? pb.customers : pb.suppliers;
      const total = isR ? pb.recvTotal : pb.payTotal;
      const control = isR ? pb.arControl : pb.apControl;
      const sources = [src('contacts', ctx.data.contacts), src(isR ? 'sales' : 'purchases', isR ? ctx.data.sales : ctx.data.purchases), src('accounts', ctx.data.accounts)];
      if (!parties.length) return mk(t, title, { summary: `Nothing outstanding — no ${isR ? 'customer' : 'supplier'} has a balance in your contacts.`, facts: [money(ctx, 'Outstanding', 0, 'good')], sources }, ctx);

      // Aging Report page rules: by document date, outstanding = total − totalPaid (0 if paid);
      // any part of the contact balance not explained by documents is added to the 0–30 bucket.
      const DAY = 86400000;
      const docs = (isR ? ctx.data.sales : ctx.data.purchases).filter(d => !d.isVoided && !d.isDeleted);
      const b = [0, 0, 0, 0]; let unallocated = 0;
      parties.forEach(p => {
        const mine = docs.filter(d => (isR ? d.customerId : d.supplierId) === p.id);
        if (!mine.length) { b[0] += p.balance; unallocated += p.balance; return; }
        let calc = 0;
        mine.forEach(d => {
          const out = d.paymentStatus === 'paid' ? 0 : num(d.totalAmount) - num(d.totalPaid);
          if (out > 0) { const age = Math.ceil(Math.abs(ctx.now.getTime() - toDate(d.date).getTime()) / DAY); b[age <= 30 ? 0 : age <= 60 ? 1 : age <= 90 ? 2 : 3] += out; calc += out; }
        });
        const diff = p.balance - calc; if (diff !== 0) b[0] += diff; if (diff > 0) unallocated += diff;
      });
      const bk = b.map(v => r2(v)); unallocated = r2(unallocated);
      // "Overdue" KPI exactly as the Receivables / Payables page: balance of parties that have an unpaid/unreceived document older than 30 days
      const cutoff = ctx.now.getTime() - 30 * DAY;
      const overdueIds = new Set((isR
        ? ctx.data.sales.filter(s => s.paymentStatus !== 'paid' && toDate(s.date).getTime() < cutoff).map(s => s.customerId)
        : ctx.data.purchases.filter(p => p.status !== 'received' && toDate(p.createdAt).getTime() < cutoff).map(p => p.supplierId)).filter(Boolean));
      const overdue = r2(parties.filter(p => overdueIds.has(p.id)).reduce((s, p) => s + p.balance, 0));
      const older = r2(bk[1] + bk[2] + bk[3]);
      const rows = [...parties].sort((a, c) => c.balance - a.balance).slice(0, Math.max(ctx.limit, 10)).map(p => ({ name: p.name, value: p.balance }));
      const warnings = ['Aging follows the Aging Report page: by invoice date, and any balance not tied to an invoice is counted in 0–30 days.'];
      if (unallocated > 0.5) warnings.push(`${ctx.fmt(unallocated)} of this balance is not tied to any ${isR ? 'invoice' : 'bill'} (opening balances or manual entries), so its true age is unknown.`);
      if (control !== null && Math.abs(control - total) > 0.5) warnings.push(`Contact balances (${ctx.fmt(total)}) differ from the ${isR ? 'Accounts Receivable' : 'Accounts Payable'} ledger account (${ctx.fmt(control)}). The ${title} page uses contact balances; the Dashboard card uses the ledger account.`);
      return mk(t, title, {
        summary: `${isR ? 'Customers owe you' : 'You owe suppliers'} ${ctx.fmt(total)} across ${parties.length} ${isR ? 'customer' : 'supplier'}(s) (same total as the ${title} page). Largest: ${rows[0].name} (${ctx.fmt(rows[0].value)}). ${ctx.fmt(older)} is older than 30 days by invoice date.`,
        facts: [money(ctx, 'Total outstanding', total, 'bad'), money(ctx, `Overdue (as ${title} page)`, overdue, overdue > 0 ? 'bad' : 'good'), money(ctx, '0–30 days', bk[0]), money(ctx, '31–60 days', bk[1]), money(ctx, '61–90 days', bk[2]), money(ctx, '90+ days', bk[3], bk[3] > 0 ? 'bad' : 'good'), money(ctx, 'Not tied to an invoice', unallocated), { label: isR ? 'Customers with balance' : 'Suppliers with balance', value: parties.length, text: String(parties.length) }, ...(control !== null ? [money(ctx, isR ? 'AR ledger account' : 'AP ledger account', control)] : [])],
        chart: { type: 'bar', title: 'Aging buckets', data: [{ name: '0–30', value: bk[0] }, { name: '31–60', value: bk[1] }, { name: '61–90', value: bk[2] }, { name: '90+', value: bk[3] }], series: [{ key: 'value', name: 'Outstanding' }] },
        table: { columns: [{ key: 'name', label: isR ? 'Customer' : 'Supplier' }, { key: 'value', label: 'Outstanding', type: 'money' }], rows },
        warnings, sources, link: { label: isR ? 'Open Receivables' : 'Open Payables', path: `/app/accounting/${kind}` },
      }, ctx);
    },
  })),
  {
    name: 'cash_position', title: 'Cash & bank', perm: 'ledger',
    description: 'Current balances of cash and bank accounts (same accounts as the Dashboard Cash & Bank card).',
    keywords: ['cash', 'bank', 'cash balance', 'liquidity', 'funds', 'how much money', 'cash in hand', 'paisa', 'paise', 'naqd', 'cash position'],
    examples: ['how much cash do I have', 'bank balance', 'show cash position', 'what is my liquidity', 'mere paas kitna cash hai'],
    run(ctx) {
      const t = 'cash_position', title = 'Cash & bank';
      const accts = deduplicateAccounts(ctx.data.accounts as any).filter(isLiquidPaymentAccount).map((a: any) => ({ name: a.name, code: a.code, value: r2(num(a.balance)) })).sort((a, b) => b.value - a.value);
      if (!accts.length) return fail(t, title, 'No cash or bank accounts were found in your chart of accounts.', ctx);
      const total = r2(accts.reduce((s, a) => s + a.value, 0));
      return mk(t, title, {
        summary: `Total cash and bank balance is ${ctx.fmt(total)} across ${accts.length} account(s). Highest: ${accts[0].name} at ${ctx.fmt(accts[0].value)}.`,
        facts: [money(ctx, 'Total liquid funds', total, total >= 0 ? 'good' : 'bad'), { label: 'Accounts', value: accts.length, text: String(accts.length) }],
        chart: { type: 'hbar', title: 'Cash & bank balances', data: accts.map(a => ({ name: a.name, value: a.value })) },
        table: { columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Account' }, { key: 'value', label: 'Balance', type: 'money' }], rows: accts },
        sources: [src('accounts', ctx.data.accounts)], link: { label: 'Open Cash Book', path: '/app/accounting/cash-book' },
      }, ctx);
    },
  },
  {
    name: 'balance_sheet', title: 'Balance sheet', perm: 'reports',
    description: 'Assets, liabilities and owner’s equity exactly as the Balance Sheet report computes them, with the accounting-equation check.',
    keywords: ['balance sheet', 'assets', 'liabilities', 'equity', 'net worth', 'financial position', 'worth', 'capital', 'asasay', 'meezaniya'],
    examples: ['show balance sheet', 'what are my total assets and liabilities', 'what is my net worth', 'financial position', 'balance sheet dikhao'],
    run(ctx) {
      const t = 'balance_sheet', title = 'Balance sheet';
      const A = ctx.data.accounts;
      if (!A.length) return fail(t, title, 'No accounts found.', ctx);
      const eq = calculateOwnersEquity(A as any, ctx.data.journalEntries as any);
      const assets = A.filter(a => a.type === 'asset');
      const cur = r2(assets.filter(a => isCurrentAssetAccount(a)).reduce((s, a) => s + num(a.balance), 0));
      const other = r2(assets.filter(a => isFixedAssetAccount(a)).reduce((s, a) => s + num(a.balance), 0));
      const diff = r2(eq.totalAssets - (eq.totalLiabilities + eq.closingEquity));
      const warnings = !eq.isBalanced ? [`Assets and Liabilities + Equity differ by ${ctx.fmt(Math.abs(diff))}. Ledger may need review (try "check ledger health").`] : [];
      return mk(t, title, {
        summary: `Current position: assets ${ctx.fmt(r2(eq.totalAssets))}, liabilities ${ctx.fmt(r2(eq.totalLiabilities))}, owner’s equity ${ctx.fmt(r2(eq.closingEquity))} (includes current-year profit ${ctx.fmt(r2(eq.currentYearProfit))}). ${eq.isBalanced ? 'The equation balances.' : `It does NOT balance (difference ${ctx.fmt(Math.abs(diff))}).`}`,
        facts: [money(ctx, 'Total assets', r2(eq.totalAssets)), money(ctx, 'Current assets', cur), money(ctx, 'Fixed / other assets', other), money(ctx, 'Liabilities', r2(eq.totalLiabilities)), money(ctx, 'Equity', r2(eq.closingEquity)), money(ctx, 'Current-year profit', r2(eq.currentYearProfit)), money(ctx, 'Difference', diff, eq.isBalanced ? 'good' : 'bad')],
        chart: { type: 'bar', title: 'Assets vs funding', data: [{ name: 'Assets', value: r2(eq.totalAssets) }, { name: 'Liabilities', value: r2(eq.totalLiabilities) }, { name: 'Equity', value: r2(eq.closingEquity) }], series: [{ key: 'value', name: 'Amount' }] },
        warnings, sources: [src('accounts', A), src('journalEntries', ctx.data.journalEntries)], link: { label: 'Open Balance Sheet', path: '/app/accounting/reports' },
        period: { start: ctx.now, end: ctx.now, label: 'As of now (current balances)' },
      }, ctx);
    },
  },
  {
    name: 'trial_balance', title: 'Trial balance', perm: 'reports',
    description: 'All account balances in debit and credit columns with totals, computed like the Trial Balance report.',
    keywords: ['trial balance', 'debit credit totals', 'tb', 'do debits equal credits'],
    examples: ['show trial balance', 'trial balance report', 'do my books balance', 'list all account balances'],
    run(ctx) {
      const t = 'trial_balance', title = 'Trial balance';
      // Page rule: asset/expense balances are debit; every other type is credit — balance shown as stored.
      const accts = [...ctx.data.accounts].sort((a, b) => String(a.code).localeCompare(String(b.code)));
      const isDebit = (a: any) => ['asset', 'expense'].includes(a.type);
      const dr = r2(accts.reduce((s, a) => s + (isDebit(a) ? num(a.balance) : 0), 0));
      const cr = r2(accts.reduce((s, a) => s + (!isDebit(a) ? num(a.balance) : 0), 0));
      const rows = accts.filter(a => Math.abs(num(a.balance)) > 0.004).map(a => ({ code: a.code, name: a.name, type: a.type, debit: isDebit(a) ? r2(num(a.balance)) : 0, credit: isDebit(a) ? 0 : r2(num(a.balance)) }));
      if (!rows.length) return fail(t, title, 'All accounts have zero balance — nothing to list.', ctx);
      const diff = r2(dr - cr);
      return mk(t, title, {
        summary: `Total debits ${ctx.fmt(dr)} vs total credits ${ctx.fmt(cr)} — ${Math.abs(diff) < 0.01 ? 'balanced' : `OUT OF BALANCE by ${ctx.fmt(Math.abs(diff))}`}.`,
        facts: [money(ctx, 'Total debits', dr), money(ctx, 'Total credits', cr), money(ctx, 'Difference', diff, Math.abs(diff) < 0.01 ? 'good' : 'bad')],
        table: { columns: [{ key: 'code', label: 'Code' }, { key: 'name', label: 'Account' }, { key: 'type', label: 'Type' }, { key: 'debit', label: 'Debit', type: 'money' }, { key: 'credit', label: 'Credit', type: 'money' }], rows },
        sources: [src('accounts', ctx.data.accounts)], link: { label: 'Open Trial Balance', path: '/app/accounting/reports?type=trial' },
        period: { start: ctx.now, end: ctx.now, label: 'As of now (current balances)' },
      }, ctx);
    },
  },
  {
    name: 'inventory_status', title: 'Inventory status', perm: 'inventory',
    description: 'Stock value at cost, low-stock and out-of-stock items, using the Inventory page rules.',
    keywords: ['inventory', 'stock', 'low stock', 'out of stock', 'reorder', 'stock value', 'stock level', 'maal', 'godam', 'stock kam', 'khatam'],
    examples: ['what is running low on stock', 'inventory value', 'which items are out of stock', 'what should I reorder', 'stock kitna bacha hai'],
    run(ctx) {
      const t = 'inventory_status', title = 'Inventory status';
      const P = ctx.data.products;
      if (!P.length) return fail(t, title, 'No products found.', ctx);
      // Inventory page: valuation = stock × cost (no clamping), minimum defaults to 5, low = 0 < stock ≤ min, out = stock ≤ 0
      const value = r2(P.reduce((s, p) => s + num(p.stockLevel) * num(p.cost), 0));
      const min = (p: any) => Number(p.minStockLevel || p.minStock || 5);
      const out = P.filter(p => num(p.stockLevel) <= 0), low = P.filter(p => num(p.stockLevel) > 0 && num(p.stockLevel) <= min(p));
      const rows = [...out, ...low].map(p => ({ name: p.name, sku: p.sku, stock: num(p.stockLevel), min: min(p), status: num(p.stockLevel) <= 0 ? 'Out of stock' : 'Low' })).slice(0, ctx.limit >= 50 ? ctx.limit : 25);
      const top = [...P].map(p => ({ name: p.name, value: r2(num(p.stockLevel) * num(p.cost)) })).filter(x => x.value > 0).sort((a, b) => b.value - a.value).slice(0, 8);
      return mk(t, title, {
        summary: `${P.length} products valued at ${ctx.fmt(value)} (cost). ${out.length} out of stock, ${low.length} at or below minimum level.`,
        facts: [money(ctx, 'Stock value (cost)', value), { label: 'Products', value: P.length, text: String(P.length) }, { label: 'Out of stock', value: out.length, text: String(out.length), tone: out.length ? 'bad' : 'good' }, { label: 'Low stock', value: low.length, text: String(low.length), tone: low.length ? 'bad' : 'good' }],
        chart: top.length ? { type: 'hbar', title: 'Highest stock value', data: top } : undefined,
        table: rows.length ? { columns: [{ key: 'name', label: 'Product' }, { key: 'sku', label: 'SKU' }, { key: 'stock', label: 'Stock', type: 'number' }, { key: 'min', label: 'Min', type: 'number' }, { key: 'status', label: 'Status' }], rows } : undefined,
        sources: [src('products', P)], link: { label: 'Open Inventory', path: '/app/inventory' },
      }, ctx);
    },
  },
  {
    name: 'account_lookup', title: 'Account lookup', perm: 'ledger', usesPeriod: true, usesEntity: true,
    description: 'Balance and recent postings of one named account (e.g. Rent, Cash in Hand).',
    keywords: ['account', 'ledger of', 'balance of', 'statement of account', 'rent', 'salary account', 'hisaab', 'khata'],
    examples: ['balance of cash in hand', 'show ledger for rent expense', 'how much is in main bank account', 'account balance for sales'],
    run(ctx) {
      const t = 'account_lookup', title = 'Account lookup';
      const { best, near } = findByName(ctx.data.accounts, a => a.name, ctx.entity || '');
      if (!best) return fail(t, title, near.length ? `I couldn't tell which account you mean. Closest real accounts: ${near.map((a: any) => a.name).join(', ')}.` : 'I could not find an account matching that name in your chart of accounts.', ctx);
      const idx = accountIndex(ctx.data); const lines: any[] = [];
      liveEntries(ctx.data).forEach(e => { if (!inPeriod(toDate(e.date), ctx.period)) return; (e.lines || []).forEach((l: any) => { if (idx.get(l.accountId)?.id === best.id) lines.push({ date: toDate(e.date), ref: e.entryNumber || e.reference || '', description: l.description || e.description || '', debit: num(l.debit), credit: num(l.credit) }); }); });
      lines.sort((a, b) => b.date.getTime() - a.date.getTime());
      const dr = r2(lines.reduce((s, l) => s + l.debit, 0)), cr = r2(lines.reduce((s, l) => s + l.credit, 0));
      return mk(t, title, {
        summary: `${best.name} (${best.code}, ${best.type}) has a current balance of ${ctx.fmt(num(best.balance))}. In ${ctx.period.label}: ${lines.length} posting(s), debits ${ctx.fmt(dr)}, credits ${ctx.fmt(cr)}.`,
        facts: [money(ctx, 'Current balance', num(best.balance)), money(ctx, 'Period debits', dr), money(ctx, 'Period credits', cr), { label: 'Postings', value: lines.length, text: String(lines.length) }],
        table: lines.length ? { columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'ref', label: 'Ref' }, { key: 'description', label: 'Description' }, { key: 'debit', label: 'Debit', type: 'money' }, { key: 'credit', label: 'Credit', type: 'money' }], rows: lines.slice(0, ctx.limit >= 50 ? ctx.limit : 25).map(l => ({ ...l, date: l.date.toISOString() })) } : undefined,
        period: ctx.period, sources: [src('accounts', ctx.data.accounts), src('journalEntries', ctx.data.journalEntries)], link: { label: 'Open General Ledger', path: '/app/accounting/ledger' },
      }, ctx);
    },
  },
  {
    name: 'contact_lookup', title: 'Customer / supplier lookup', perm: 'contacts', usesEntity: true,
    description: 'Balance and open invoices/bills for one named customer or supplier.',
    keywords: ['balance of customer', 'supplier balance', 'statement', 'kitna dena', 'kitna lena', 'se kitne', 'party'],
    examples: ['how much does Ahmed owe me', 'what do I owe to ABC Traders', 'balance of customer Ali', 'show statement for supplier Khan', 'Ali ka kitna baqaya hai'],
    run(ctx) {
      const t = 'contact_lookup', title = 'Customer / supplier lookup';
      const { best, near } = findByName(ctx.data.contacts, c => `${c.name} ${c.companyName || ''}`, ctx.entity || '');
      if (!best) return fail(t, title, near.length ? `I couldn't tell which contact you mean. Closest real contacts: ${near.map((c: any) => c.name).join(', ')}.` : 'I could not find a customer or supplier with that name.', ctx);
      const isCust = best.type !== 'supplier';
      const docs = (isCust ? ctx.data.sales.filter(s => liveDoc(s) && (s.customerId === best.id || s.customerName === best.name)) : ctx.data.purchases.filter(p => liveDoc(p) && (p.supplierId === best.id || p.supplierName === best.name)));
      const open = docs.map(d => ({ d, due: isCust ? saleDue(d) : purchaseDue(d) })).filter(x => x.due > 0.004);
      const outstanding = r2(open.reduce((s, x) => s + x.due, 0));
      const lifetime = r2(docs.reduce((s, d) => s + num(d.totalAmount ?? d.total), 0));
      const rows = open.sort((a, b) => toDate(b.d.date).getTime() - toDate(a.d.date).getTime()).slice(0, ctx.limit >= 50 ? ctx.limit : 20).map(x => ({ number: x.d.invoiceNumber || x.d.billNumber, date: toDate(x.d.date).toISOString(), total: r2(num(x.d.totalAmount ?? x.d.total)), due: r2(x.due) }));
      return mk(t, title, {
        entity: (best as any).name,
        summary: `${best.name} (${isCust ? 'customer' : 'supplier'}): balance ${ctx.fmt(Math.abs(num(best.balance)))} ${isCust ? 'owed to you' : 'owed by you'} (as shown on the ${isCust ? 'Receivables' : 'Payables'} page). Open ${isCust ? 'invoices' : 'bills'} account for ${ctx.fmt(outstanding)} on ${open.length} document(s); ${docs.length} document(s) worth ${ctx.fmt(lifetime)} in total.`,
        facts: [money(ctx, 'Balance (contact)', Math.abs(num(best.balance)), Math.abs(num(best.balance)) > 0 ? 'bad' : 'good'), money(ctx, 'On open documents', outstanding), money(ctx, 'Lifetime volume', lifetime), { label: 'Open documents', value: open.length, text: String(open.length) }],
        table: rows.length ? { columns: [{ key: 'number', label: 'Document' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'total', label: 'Total', type: 'money' }, { key: 'due', label: 'Due', type: 'money' }], rows } : undefined,
        warnings: Math.abs(outstanding - Math.abs(num(best.balance))) > 0.5 ? ['The contact balance field differs from the sum of open documents (it may include opening balances or manual payments).'] : [],
        sources: [src('contacts', ctx.data.contacts), src(isCust ? 'sales' : 'purchases', docs)], link: { label: 'Open Statement', path: `/app/contacts/${best.id}/statement` },
      }, ctx);
    },
  },
  {
    name: 'budget_vs_actual', title: 'Budget vs actual', perm: 'ledger', usesPeriod: true,
    description: 'Compares yearly budgets with the actual ledger amount for the year, as on the Budgets page.',
    keywords: ['budget', 'budgets', 'over budget', 'under budget', 'budget vs actual', 'variance', 'bajat'],
    examples: ['am I over budget', 'budget versus actual this year', 'show budget variance', 'which budgets are exceeded'],
    run(ctx) {
      const t = 'budget_vs_actual', title = 'Budget vs actual';
      // Budgets page works per YEAR: period startsWith(year), actual = ledger of that calendar year (non-voided entries)
      const year = String(ctx.period.allTime ? ctx.now.getFullYear() : ctx.period.start.getFullYear());
      const B = ctx.data.budgets.filter(b => String(b.period || '').startsWith(year));
      if (!B.length) return fail(t, title, `No budgets are set for ${year}.`, ctx);
      const rows = B.map(b => {
        const a = ctx.data.accounts.find(x => x.id === b.accountId);
        let actual = 0;
        ctx.data.journalEntries.forEach(e => {
          if (e.isVoided || String(toDate(e.date).getFullYear()) !== year) return;
          (e.lines || []).forEach((l: any) => { if (l.accountId === b.accountId) actual += a?.type === 'income' ? num(l.credit) - num(l.debit) : num(l.debit) - num(l.credit); });
        });
        const bud = num(b.budgetAmount);
        return { name: a?.name || b.accountName || 'Unknown Account', budget: bud, actual: r2(actual), variance: r2(a?.type === 'income' ? actual - bud : bud - actual), usedPct: pct(actual, bud) };
      }).sort((x, y) => y.usedPct - x.usedPct);
      const over = rows.filter(r => r.variance < 0);
      return mk(t, title, {
        summary: `${rows.length} budget line(s) for ${year}; ${over.length} over budget (or under target for income).${over[0] ? ` Furthest: ${over[0].name} at ${over[0].usedPct}% of budget.` : ''}`,
        facts: [{ label: 'Budget lines', value: rows.length, text: String(rows.length) }, { label: 'Unfavourable', value: over.length, text: String(over.length), tone: over.length ? 'bad' : 'good' }],
        chart: { type: 'bar', title: `Budget vs actual — ${year}`, data: rows.slice(0, 10).map(r => ({ name: r.name, Budget: r.budget, Actual: r.actual })), series: [{ key: 'Budget', name: 'Budget' }, { key: 'Actual', name: 'Actual' }] },
        table: { columns: [{ key: 'name', label: 'Account' }, { key: 'budget', label: 'Budget', type: 'money' }, { key: 'actual', label: 'Actual', type: 'money' }, { key: 'variance', label: 'Variance', type: 'money' }, { key: 'usedPct', label: 'Used', type: 'percent' }], rows },
        period: { start: new Date(+year, 0, 1), end: ctx.now, label: `Year ${year}` }, sources: [src('budgets', B), src('journalEntries', ctx.data.journalEntries)], link: { label: 'Open Budgets', path: '/app/finance/budgets' },
      }, ctx);
    },
  },
  {
    name: 'payroll_summary', title: 'Payroll', perm: 'payroll', usesPeriod: true,
    description: 'Payroll runs (paid and draft) in the period and the current monthly net salary bill of active employees.',
    keywords: ['payroll', 'salary', 'salaries', 'employees', 'staff', 'wages', 'tankhwah', 'tankhuwah', 'mulazim'],
    examples: ['how much do we pay in salaries', 'payroll summary', 'how many employees do we have', 'tankhwah kitni hai'],
    run(ctx) {
      const t = 'payroll_summary', title = 'Payroll';
      const E = ctx.data.employees.filter(e => e.status === 'active');
      // Payroll page stores runs in "payroll_runs": totalNetPayable, status draft → paid (paid = posted to the ledger)
      const runs = ctx.data.payroll.filter(r => r.status !== 'voided' && inPeriod(toDate(r.processingDate || r.createdAt), ctx.period));
      if (!E.length && !runs.length) return fail(t, title, 'No active employees or payroll runs found.', ctx);
      const bill = r2(E.reduce((s, e) => s + num(e.basicSalary) + num(e.allowances) - num(e.deductions), 0));
      const paidRuns = runs.filter(r => r.status === 'paid'), draftRuns = runs.filter(r => r.status !== 'paid');
      const paid = r2(paidRuns.reduce((s, r) => s + num(r.totalNetPayable), 0)), draft = r2(draftRuns.reduce((s, r) => s + num(r.totalNetPayable), 0));
      return mk(t, title, {
        summary: `${E.length} active employee(s) with a monthly net salary bill of ${ctx.fmt(bill)}. In ${ctx.period.label}: ${paidRuns.length} paid run(s) totalling ${ctx.fmt(paid)} net, and ${draftRuns.length} draft run(s) worth ${ctx.fmt(draft)} not yet posted.`,
        facts: [{ label: 'Active employees', value: E.length, text: String(E.length) }, money(ctx, 'Monthly net bill', bill), money(ctx, 'Paid in period', paid), money(ctx, 'Draft (not posted)', draft), { label: 'Runs in period', value: runs.length, text: String(runs.length) }],
        chart: runs.length ? { type: 'bar', title: 'Payroll runs (net payable)', data: runs.map(r => ({ name: r.month || r.payrollNumber, value: r2(num(r.totalNetPayable)) })), series: [{ key: 'value', name: 'Net payable' }] } : undefined,
        table: runs.length ? { columns: [{ key: 'run', label: 'Run' }, { key: 'month', label: 'Month' }, { key: 'status', label: 'Status' }, { key: 'net', label: 'Net payable', type: 'money' }], rows: runs.map(r => ({ run: r.payrollNumber, month: r.month, status: r.status, net: r2(num(r.totalNetPayable)) })) } : undefined,
        period: ctx.period, sources: [src('employees', ctx.data.employees), { collection: 'payroll_runs', count: ctx.data.payroll.length }], link: { label: 'Open Payroll', path: '/app/hr/payroll' },
      }, ctx);
    },
  },
  {
    name: 'ledger_health', title: 'Ledger health check', perm: 'ledger',
    description: 'Verifies that every posted journal entry balances (debits = credits) and flags problems.',
    keywords: ['ledger health', 'check ledger', 'audit', 'errors', 'unbalanced', 'integrity', 'verify books', 'books correct', 'galat', 'check karo'],
    examples: ['check ledger health', 'are my books correct', 'find unbalanced journal entries', 'audit my ledger', 'kya hisaab sahi hai'],
    run(ctx) {
      const t = 'ledger_health', title = 'Ledger health check';
      const E = liveEntries(ctx.data);
      if (!E.length) return fail(t, title, 'There are no posted journal entries to check.', ctx);
      const idx = accountIndex(ctx.data);
      const bad = E.map(e => ({ e, dr: (e.lines || []).reduce((s: number, l: any) => s + num(l.debit), 0), cr: (e.lines || []).reduce((s: number, l: any) => s + num(l.credit), 0) })).filter(x => Math.abs(x.dr - x.cr) > 0.01);
      const orphan = E.reduce((n, e) => n + (e.lines || []).filter((l: any) => !idx.get(l.accountId)).length, 0);
      const rows = bad.slice(0, ctx.limit >= 50 ? ctx.limit : 20).map(x => ({ entry: x.e.entryNumber || x.e.id, date: toDate(x.e.date).toISOString(), description: x.e.description, debit: r2(x.dr), credit: r2(x.cr), diff: r2(x.dr - x.cr) }));
      return mk(t, title, {
        summary: `Checked ${E.length} posted entries: ${bad.length} unbalanced, ${orphan} line(s) pointing to missing accounts. ${bad.length === 0 && orphan === 0 ? 'No problems found.' : 'See details below.'}`,
        facts: [{ label: 'Entries checked', value: E.length, text: String(E.length) }, { label: 'Unbalanced', value: bad.length, text: String(bad.length), tone: bad.length ? 'bad' : 'good' }, { label: 'Orphan lines', value: orphan, text: String(orphan), tone: orphan ? 'bad' : 'good' }],
        table: rows.length ? { columns: [{ key: 'entry', label: 'Entry' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'description', label: 'Description' }, { key: 'debit', label: 'Debit', type: 'money' }, { key: 'credit', label: 'Credit', type: 'money' }, { key: 'diff', label: 'Diff', type: 'money' }], rows } : undefined,
        sources: [src('journalEntries', ctx.data.journalEntries), src('accounts', ctx.data.accounts)], link: { label: 'Open Journal', path: '/app/finance/journal' },
      }, ctx);
    },
  },
  {
    name: 'recent_transactions', title: 'Recent transactions', perm: 'ledger', usesPeriod: true,
    description: 'Latest sales, purchases and expenses.',
    keywords: ['recent', 'latest', 'last transactions', 'activity', 'what happened', 'day book', 'haal hi', 'akhri'],
    examples: ['show recent transactions', 'latest activity', 'what happened today', 'last 10 sales and expenses'],
    run(ctx) {
      const t = 'recent_transactions', title = 'Recent transactions';
      const rows = [
        ...ctx.data.sales.filter(liveDoc).map(s => ({ date: toDate(s.date), type: 'Sale', ref: s.invoiceNumber, party: s.customerName || '', amount: saleTotal(s) })),
        ...ctx.data.purchases.filter(liveDoc).map(p => ({ date: toDate(p.date), type: 'Purchase', ref: p.billNumber, party: p.supplierName || '', amount: num(p.totalAmount) })),
        ...ctx.data.expenses.filter(liveDoc).map(e => ({ date: toDate(e.date), type: 'Expense', ref: '', party: e.description || '', amount: num(e.amount) })),
      ].filter(r => inPeriod(r.date, ctx.period) || ctx.period.assumed).sort((a, b) => b.date.getTime() - a.date.getTime()).slice(0, Math.max(ctx.limit, 10));
      if (!rows.length) return empty(t, title, 'transactions', ctx);
      return mk(t, title, {
        summary: `Showing the ${rows.length} most recent transactions${ctx.period.assumed ? '' : ` in ${ctx.period.label}`}. Latest: ${rows[0].type} ${rows[0].ref || ''} ${rows[0].party ? 'with ' + rows[0].party : ''} for ${ctx.fmt(rows[0].amount)}.`,
        facts: [{ label: 'Latest', text: `${rows[0].type} · ${ctx.fmt(rows[0].amount)}` }],
        table: { columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'type', label: 'Type' }, { key: 'ref', label: 'Ref' }, { key: 'party', label: 'Party / note' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: rows.map(r => ({ ...r, date: r.date.toISOString() })) },
        period: ctx.period, sources: [src('sales', ctx.data.sales), src('purchases', ctx.data.purchases), src('expenses', ctx.data.expenses)], link: { label: 'Open Day Book', path: '/app/accounting/day-book' },
      }, ctx);
    },
  },
  {
    name: 'reconcile_check', title: 'Reconciliation check', perm: 'ledger',
    boost: /\b(reconcil\w*|mismatch\w*|out of sync|not matching|do(?:es)?n'?t match|drift|different numbers|match nahi|farq)\b/i,
    description: 'Finds accounts and customer/supplier balances whose stored value differs from what the ledger says, and whether AR/AP control accounts agree with customer/supplier totals.',
    keywords: ['reconcile', 'reconciliation', 'mismatch', 'out of sync', 'not matching', 'does not match', 'doesnt match', 'different numbers', 'chart of accounts different', 'balances differ', 'farq', 'match nahi', 'numbers galat'],
    examples: ['why do my pages show different numbers', 'reconcile my balances', 'chart of accounts does not match receivables', 'check for balance mismatches', 'pages ke numbers match nahi kar rahe'],
    run(ctx) {
      const t = 'reconcile_check', title = 'Reconciliation check';
      const dr = driftOf(ctx.data);
      if (!dr) return fail(t, title, 'I could not read all the collections needed to compare balances (accounts, journal entries, contacts, invoices, bills, payments).', ctx);
      const pb = partyBalances(ctx.data);
      const rows = [
        ...dr.accounts.map(a => ({ kind: 'Account', name: `${a.code ? a.code + ' · ' : ''}${a.name}`, stored: a.stored, ledger: a.computed, diff: a.diff })),
        ...dr.contacts.map(c => ({ kind: c.type === 'supplier' ? 'Supplier' : 'Customer', name: c.name, stored: c.stored, ledger: c.computed, diff: c.diff })),
      ].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
      const arGap = pb.arControl === null ? null : r2(pb.arControl - pb.recvTotal), apGap = pb.apControl === null ? null : r2(pb.apControl - pb.payTotal);
      const clean = !rows.length && !(arGap && Math.abs(arGap) > 0.5) && !(apGap && Math.abs(apGap) > 0.5);
      const facts: Fact[] = [
        { label: 'Accounts off', value: dr.accounts.length, text: String(dr.accounts.length), tone: dr.accounts.length ? 'bad' : 'good' },
        { label: 'Customers/suppliers off', value: dr.contacts.length, text: String(dr.contacts.length), tone: dr.contacts.length ? 'bad' : 'good' },
        ...(pb.arControl !== null ? [money(ctx, 'AR ledger − customer total', arGap!, Math.abs(arGap!) > 0.5 ? 'bad' : 'good')] : []),
        ...(pb.apControl !== null ? [money(ctx, 'AP ledger − supplier total', apGap!, Math.abs(apGap!) > 0.5 ? 'bad' : 'good')] : []),
      ];
      return mk(t, title, {
        summary: clean
          ? 'Everything matches: stored account and contact balances equal what the ledger and your invoices/payments say, and AR/AP agree with customer/supplier totals.'
          : !rows.length
            ? `Stored balances match the books, but the control accounts disagree with the people totals:${arGap && Math.abs(arGap) > 0.5 ? ` AR ledger ${ctx.fmt(pb.arControl!)} vs customers ${ctx.fmt(pb.recvTotal)}.` : ''}${apGap && Math.abs(apGap) > 0.5 ? ` AP ledger ${ctx.fmt(pb.apControl!)} vs suppliers ${ctx.fmt(pb.payTotal)}.` : ''} This usually means opening balances or manual journal entries were posted straight to AR/AP without a customer/supplier.`
            : `${dr.accounts.length} account balance(s) and ${dr.contacts.length} customer/supplier balance(s) differ from the books.${rows[0] ? ` Largest: ${rows[0].name} (stored ${ctx.fmt(rows[0].stored)}, should be ${ctx.fmt(rows[0].ledger)}).` : ''} Fix: Chart of Accounts → “Recalculate” (owner/admin).`,
        facts,
        table: rows.length ? { columns: [{ key: 'kind', label: 'Type' }, { key: 'name', label: 'Name' }, { key: 'stored', label: 'Stored', type: 'money' }, { key: 'ledger', label: 'Should be', type: 'money' }, { key: 'diff', label: 'Difference', type: 'money' }], rows: rows.slice(0, ctx.limit >= 50 ? ctx.limit : 40) } : undefined,
        warnings: clean ? [] : ['"Should be" = opening balance + posted, non-voided journal lines (accounts) or opening + unpaid invoices − standalone receipts/payments (customers/suppliers).'],
        sources: [src('accounts', ctx.data.accounts), src('journalEntries', ctx.data.journalEntries), src('contacts', ctx.data.contacts), src('payments', ctx.data.payments)],
        link: { label: 'Open Chart of Accounts', path: '/app/finance/accounts' },
      }, ctx);
    },
  },
];

export const TOOL_MAP = new Map(TOOLS.map(t => [t.name, t]));
export { classifyAccount };
