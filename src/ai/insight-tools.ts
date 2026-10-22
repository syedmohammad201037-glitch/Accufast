import type { ToolDef, ToolContext, PeriodSpec, Fact } from './types';
import { mk, money, src } from './tools';
import { inPeriod, monthRange } from './period';
import { num, r2, liveDoc, toMs, saleTotal, saleDue, purchaseDue, computePnL, partyBalances, deduplicateAccounts, isLiquidPaymentAccount } from './finance';

const DAY = 86400000;
const dateOf = (d: any) => d.date ?? d.createdAt;
const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const eod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const dayPeriod = (d: Date, label: string): PeriodSpec => ({ start: sod(d), end: eod(d), label });
const live = (ctx: ToolContext, rows: any[], p: PeriodSpec) => (rows || []).filter(r => liveDoc(r) && inPeriod(new Date(toMs(dateOf(r))), p));
const cashTotal = (ctx: ToolContext) => r2(deduplicateAccounts(ctx.data.accounts as any).filter(isLiquidPaymentAccount).reduce((s: number, a: any) => s + num(a.balance), 0));
const minStock = (p: any) => Number(p.minStockLevel || p.minStock || 5);
type Tone = 'good' | 'bad' | 'neutral';

export const INSIGHT_TOOLS: ToolDef[] = [
  /* ───── morning brief ───── */
  {
    name: 'daily_brief', title: 'Daily brief', perm: 'reports', needs: ['approvals'],
    description: "Today's snapshot: sales and purchases today vs yesterday, cash, what customers owe, what you owe, low stock and pending approvals.",
    keywords: ['آج کا حساب', 'آج کا خلاصہ', 'daily brief', 'morning brief', 'today summary', 'summary of today', 'todays summary', "today's summary", 'daily summary', 'aaj ka hisab', 'aaj ka summary', 'aaj ki report', 'end of day', 'day summary', 'overview of today', 'how is business today', 'business today'],
    boost: /\b(daily (brief|summary)|morning brief|end of day|aaj (ka|ki) (hisab|summary|report)|today'?s? summary|summary of today)\b/i,
    examples: ['give me today summary', 'daily brief', 'morning brief', 'aaj ka hisab', 'how is business today', 'end of day summary'],
    run(ctx) {
      const t = 'daily_brief', title = 'Daily brief';
      const today = dayPeriod(ctx.now, 'Today'), yest = dayPeriod(new Date(ctx.now.getTime() - DAY), 'Yesterday');
      const sT = live(ctx, ctx.data.sales, today), sY = live(ctx, ctx.data.sales, yest);
      const pT = live(ctx, ctx.data.purchases, today);
      const saleToday = r2(sT.reduce((s, x) => s + saleTotal(x), 0)), saleYest = r2(sY.reduce((s, x) => s + saleTotal(x), 0));
      const buyToday = r2(pT.reduce((s, x) => s + num(x.totalAmount), 0)), expToday = r2(computePnL(ctx.data, today).opex);
      const pb = partyBalances(ctx.data), cash = cashTotal(ctx);
      const low = ctx.data.products.filter(p => liveDoc(p) && num(p.stockLevel) <= minStock(p)).length;
      const pend = (ctx.data.extra.approvals || []).filter((a: any) => a.status === 'pending').length;
      const diff = saleYest ? Math.round(((saleToday - saleYest) / saleYest) * 100) : null;
      const facts: Fact[] = [
        money(ctx, 'Sales today', saleToday, 'good'), { label: 'Invoices today', value: sT.length, text: String(sT.length) },
        money(ctx, 'Sales yesterday', saleYest), money(ctx, 'Purchases today', buyToday), money(ctx, 'Operating expenses today', expToday),
        money(ctx, 'Cash & bank now', cash, cash >= 0 ? 'good' : 'bad'), money(ctx, 'Customers owe you', pb.recvTotal), money(ctx, 'You owe suppliers', pb.payTotal),
        { label: 'Low / out of stock', value: low, text: String(low), tone: low ? 'bad' : 'good' },
      ];
      if (pend) facts.push({ label: 'Approvals pending', value: pend, text: String(pend), tone: 'bad' });
      return mk(t, title, {
        summary: `Today: ${sT.length} invoice(s), ${ctx.fmt(saleToday)} sold${diff !== null ? ` (${diff >= 0 ? '+' : ''}${diff}% vs yesterday's ${ctx.fmt(saleYest)})` : ''}; purchases ${ctx.fmt(buyToday)}, operating expenses ${ctx.fmt(expToday)} (from the ledger). Cash & bank ${ctx.fmt(cash)}. Customers owe ${ctx.fmt(pb.recvTotal)}, you owe ${ctx.fmt(pb.payTotal)}. ${low} product(s) low or out of stock${pend ? `, ${pend} approval(s) waiting` : ''}.`,
        facts, chart: { type: 'bar', title: 'Sales: yesterday vs today', data: [{ name: 'Yesterday', value: saleYest }, { name: 'Today', value: saleToday }], series: [{ key: 'value', name: 'Sales' }] },
        period: today, sources: [src('sales', ctx.data.sales), src('purchases', ctx.data.purchases), src('accounts', ctx.data.accounts), src('contacts', ctx.data.contacts), src('products', ctx.data.products)],
        link: { label: 'Open Dashboard', path: '/app/dashboard' },
      }, ctx);
    },
  },
  /* ───── alerts ───── */
  {
    name: 'alerts', title: 'Things that need attention', perm: 'reports', needs: ['approvals', 'batch_records', 'work_centers', 'gift_cards', 'package_balances', 'site_reports', 'ipc_certificates'],
    description: 'A checklist of problems right now: out-of-stock items, customers owing for 60+ days, customers over credit limit, supplier bills older than 30 days, expiring batches, negative cash and pending approvals.',
    keywords: ['کوئی مسئلہ', 'توجہ طلب', 'alerts', 'alert', 'warnings', 'what needs attention', 'needs attention', 'any problems', 'anything wrong', 'red flags', 'urgent', 'kya masla', 'kuch masla', 'kya dekhna', 'attention', 'what should i worry about', 'issues'],
    boost: /\b(alerts?|red flags?|needs? attention|anything wrong|any problems?|urgent|kya masla|kuch masla|worry about)\b/i,
    examples: ['any alerts', 'what needs my attention', 'is anything wrong', 'red flags in my business', 'koi masla to nahi', 'what should I worry about'],
    run(ctx) {
      const t = 'alerts', title = 'Things that need attention';
      const items: { level: 'high' | 'medium'; what: string; detail: string }[] = [];
      const P = ctx.data.products.filter(liveDoc), out = P.filter(p => num(p.stockLevel) <= 0), low = P.filter(p => num(p.stockLevel) > 0 && num(p.stockLevel) <= minStock(p));
      if (out.length) items.push({ level: 'high', what: `${out.length} product(s) out of stock`, detail: out.slice(0, 4).map(p => p.name).join(', ') });
      if (low.length) items.push({ level: 'medium', what: `${low.length} product(s) low on stock`, detail: low.slice(0, 4).map(p => p.name).join(', ') });
      const old = ctx.data.sales.filter(s => liveDoc(s) && saleDue(s) > 0.004 && ctx.now.getTime() - toMs(dateOf(s)) > 60 * DAY);
      if (old.length) items.push({ level: 'high', what: `${ctx.fmt(r2(old.reduce((s, x) => s + saleDue(x), 0)))} unpaid for over 60 days`, detail: `${old.length} invoice(s), oldest ${old.sort((a, b) => toMs(dateOf(a)) - toMs(dateOf(b)))[0].invoiceNumber}` });
      const lim = ctx.data.contacts.filter((c: any) => !c.isDeleted && c.type !== 'supplier' && num(c.creditLimit) > 0 && num(c.balance) > num(c.creditLimit));
      if (lim.length) items.push({ level: 'high', what: `${lim.length} customer(s) over credit limit`, detail: lim.slice(0, 4).map((c: any) => c.name).join(', ') });
      const bills = ctx.data.purchases.filter(p => liveDoc(p) && purchaseDue(p) > 0.004 && ctx.now.getTime() - toMs(dateOf(p)) > 30 * DAY);
      if (bills.length) items.push({ level: 'medium', what: `${bills.length} supplier bill(s) unpaid for over 30 days`, detail: `${ctx.fmt(r2(bills.reduce((s, x) => s + purchaseDue(x), 0)))} in total` });
      const batches = (ctx.data.extra.batch_records || []).filter((b: any) => b.expiryDate && toMs(b.expiryDate) <= ctx.now.getTime() + 30 * DAY);
      if (batches.length) items.push({ level: 'high', what: `${batches.length} batch(es) expired or expiring within 30 days`, detail: batches.slice(0, 3).map((b: any) => b.productName).join(', ') });
      const cash = cashTotal(ctx); if (cash < 0) items.push({ level: 'high', what: 'Cash/bank balance is negative', detail: ctx.fmt(cash) });
      const pend = (ctx.data.extra.approvals || []).filter((a: any) => a.status === 'pending'); if (pend.length) items.push({ level: 'medium', what: `${pend.length} approval(s) waiting`, detail: pend.slice(0, 3).map((a: any) => a.title).join(', ') });
      const wcDown = (ctx.data.extra.work_centers || []).filter((w: any) => w.status === 'Breakdown'); if (wcDown.length) items.push({ level: 'high', what: `${wcDown.length} work center(s) in breakdown`, detail: wcDown.slice(0, 3).map((w: any) => w.name).join(', ') });
      const gcSoon = (ctx.data.extra.gift_cards || []).filter((g: any) => g.status === 'Active' && num(g.balance) > 0 && g.expiryDate && toMs(g.expiryDate) >= ctx.now.getTime() && toMs(g.expiryDate) < ctx.now.getTime() + 14 * DAY); if (gcSoon.length) items.push({ level: 'medium', what: `${gcSoon.length} gift card(s) expire within 14 days`, detail: `${ctx.fmt(r2(gcSoon.reduce((a: number, g: any) => a + num(g.balance), 0)))} unused balance` });
      const pkgSoon = (ctx.data.extra.package_balances || []).filter((b: any) => b.status === 'Active' && b.expiryDate && toMs(b.expiryDate) >= ctx.now.getTime() && toMs(b.expiryDate) < ctx.now.getTime() + 14 * DAY && num(b.sessionsTotal) - num(b.sessionsUsed) > 0); if (pkgSoon.length) items.push({ level: 'medium', what: `${pkgSoon.length} service package(s) expire within 14 days with sessions unused`, detail: pkgSoon.slice(0, 3).map((b: any) => b.customerName).join(', ') });
      const safe = (ctx.data.extra.site_reports || []).filter((r: any) => num(r.safetyIncidents) > 0 && toMs(r.date) >= ctx.now.getTime() - 7 * DAY); if (safe.length) items.push({ level: 'high', what: `${safe.length} site report(s) with safety incidents in the last 7 days`, detail: safe.slice(0, 3).map((r: any) => r.projectName).join(', ') });
      const ipcUnpaid = (ctx.data.extra.ipc_certificates || []).filter((i: any) => i.status === 'Certified'); if (ipcUnpaid.length) items.push({ level: 'medium', what: `${ipcUnpaid.length} certified IPC(s) not yet paid`, detail: ctx.fmt(r2(ipcUnpaid.reduce((a: number, i: any) => a + num(i.netPayable), 0))) });
      const neg = P.filter(p => num(p.stockLevel) < 0); if (neg.length) items.push({ level: 'medium', what: `${neg.length} product(s) with negative stock`, detail: neg.slice(0, 4).map(p => p.name).join(', ') });
      if (!items.length) return mk(t, title, { summary: 'Nothing urgent found: stock, receivables, supplier bills, credit limits and cash all look fine.', facts: [{ label: 'Alerts', value: 0, text: '0', tone: 'good' }], sources: [src('products', ctx.data.products), src('sales', ctx.data.sales)] }, ctx);
      const high = items.filter(i => i.level === 'high');
      return mk(t, title, {
        summary: `${items.length} thing(s) need attention (${high.length} high priority): ${items.slice(0, 4).map(i => i.what).join('; ')}.`,
        facts: [{ label: 'Alerts', value: items.length, text: String(items.length), tone: 'bad' as Tone }, { label: 'High priority', value: high.length, text: String(high.length), tone: (high.length ? 'bad' : 'good') as Tone }],
        table: { columns: [{ key: 'level', label: 'Priority' }, { key: 'what', label: 'What' }, { key: 'detail', label: 'Details' }], rows: [...high, ...items.filter(i => i.level !== 'high')] },
        warnings: ['Rules used: stock at/below its minimum (default 5), invoices unpaid 60+ days, supplier bills unpaid 30+ days, credit limit exceeded, batches expiring in 30 days.'],
        sources: [src('products', ctx.data.products), src('sales', ctx.data.sales), src('purchases', ctx.data.purchases), src('contacts', ctx.data.contacts)],
      }, ctx);
    },
  },
  /* ───── health ───── */
  {
    name: 'business_health', title: 'Business health', perm: 'reports', usesPeriod: true,
    description: 'Overall health check with traffic-light indicators: profit margin, sales trend vs previous period, cash cover, customer dues, stock level and supplier dues.',
    keywords: ['بزنس کیسا', 'کاروبار کیسا', 'business health', 'health check', 'how is my business', 'how is business', 'business doing', 'overall performance', 'business status', 'overall status', 'mera business kaisa', 'business kaisa chal raha', 'kaisa chal raha', 'financial health'],
    boost: /\b(business health|health check|how is (my|the) business|business doing|kaisa chal raha|mera business kaisa|financial health)\b/i,
    examples: ['how is my business doing', 'business health check', 'overall performance this month', 'mera business kaisa chal raha hai', 'financial health'],
    run(ctx) {
      const t = 'business_health', title = 'Business health';
      const p = ctx.period.assumed || ctx.period.allTime ? monthRange(ctx.now.getFullYear(), ctx.now.getMonth()) : ctx.period;
      const prevStart = new Date(p.start.getTime() - (p.end.getTime() - p.start.getTime() + 1)); const prev: PeriodSpec = { start: prevStart, end: new Date(p.start.getTime() - 1), label: 'previous period' };
      const pl = computePnL(ctx.data, p), plPrev = computePnL(ctx.data, prev);
      const pb = partyBalances(ctx.data), cash = cashTotal(ctx);
      const rows: { indicator: string; value: string; status: string; why: string }[] = [], tone = (s: string): Tone => (s === 'Good' ? 'good' : s === 'Watch' ? 'neutral' : 'bad');
      const margin = pl.revenue ? r2((pl.netProfit / pl.revenue) * 100) : null;
      rows.push({ indicator: 'Net profit margin', value: margin === null ? 'n/a' : `${margin}%`, status: margin === null ? 'Watch' : margin >= 10 ? 'Good' : margin >= 0 ? 'Watch' : 'Bad', why: 'Good ≥ 10%, Watch 0–10%, Bad below 0%' });
      const growth = plPrev.revenue ? r2(((pl.revenue - plPrev.revenue) / plPrev.revenue) * 100) : null;
      rows.push({ indicator: 'Sales vs previous period', value: growth === null ? 'n/a' : `${growth >= 0 ? '+' : ''}${growth}%`, status: growth === null ? 'Watch' : growth >= 0 ? 'Good' : growth > -15 ? 'Watch' : 'Bad', why: 'Good ≥ 0%, Watch down up to 15%, Bad worse' });
      const monthlyCost = r2((pl.cogs + pl.opex) || 0), cover = monthlyCost > 0 ? r2(cash / monthlyCost) : null;
      rows.push({ indicator: 'Cash cover (periods of costs)', value: cover === null ? ctx.fmt(cash) : `${cover}×`, status: cash < 0 ? 'Bad' : cover === null ? 'Watch' : cover >= 1 ? 'Good' : cover >= 0.5 ? 'Watch' : 'Bad', why: 'Cash ÷ costs of the period: Good ≥ 1, Watch 0.5–1, Bad below 0.5' });
      const dueShare = pl.revenue ? r2((pb.recvTotal / pl.revenue) * 100) : null;
      rows.push({ indicator: 'Customer dues vs sales', value: dueShare === null ? ctx.fmt(pb.recvTotal) : `${dueShare}%`, status: dueShare === null ? 'Watch' : dueShare <= 30 ? 'Good' : dueShare <= 60 ? 'Watch' : 'Bad', why: 'Dues ÷ period sales: Good ≤ 30%, Watch 30–60%, Bad above 60%' });
      const P = ctx.data.products.filter(liveDoc), bad = P.filter(x => num(x.stockLevel) <= minStock(x)).length, badShare = P.length ? r2((bad / P.length) * 100) : 0;
      rows.push({ indicator: 'Low / out-of-stock products', value: `${bad} of ${P.length}`, status: badShare <= 10 ? 'Good' : badShare <= 25 ? 'Watch' : 'Bad', why: 'Share of products at/below minimum: Good ≤ 10%, Watch ≤ 25%' });
      const payCover = pb.payTotal > 0 ? r2(cash / pb.payTotal) : null;
      rows.push({ indicator: 'Cash vs supplier dues', value: payCover === null ? 'no dues' : `${payCover}×`, status: payCover === null || payCover >= 1 ? 'Good' : payCover >= 0.5 ? 'Watch' : 'Bad', why: 'Cash ÷ what you owe suppliers: Good ≥ 1, Watch 0.5–1' });
      const counts = { Good: 0, Watch: 0, Bad: 0 } as Record<string, number>; rows.forEach(r => counts[r.status]++);
      return mk(t, title, {
        summary: `${p.label}: ${counts.Good} good, ${counts.Watch} to watch, ${counts.Bad} bad of ${rows.length} indicators. Revenue ${ctx.fmt(pl.revenue)}, net profit ${ctx.fmt(pl.netProfit)}${margin !== null ? ` (${margin}%)` : ''}.${rows.filter(r => r.status === 'Bad').length ? ` Needs work: ${rows.filter(r => r.status === 'Bad').map(r => r.indicator).join(', ')}.` : ''}`,
        facts: [money(ctx, 'Revenue', pl.revenue), money(ctx, 'Net profit', pl.netProfit, pl.netProfit >= 0 ? 'good' : 'bad'), money(ctx, 'Cash & bank', cash, cash >= 0 ? 'good' : 'bad'), money(ctx, 'Customers owe you', pb.recvTotal), ...rows.map(r => ({ label: r.indicator, text: `${r.value} — ${r.status}`, tone: tone(r.status) } as Fact))],
        table: { columns: [{ key: 'indicator', label: 'Indicator' }, { key: 'value', label: 'Value' }, { key: 'status', label: 'Status' }, { key: 'why', label: 'Rule' }], rows },
        warnings: ['These are simple rules of thumb, not an official score. Adjust them to your kind of business.'],
        period: p, sources: [src('journalEntries', ctx.data.journalEntries), src('sales', ctx.data.sales), src('accounts', ctx.data.accounts), src('products', ctx.data.products)],
      }, ctx);
    },
  },
];
