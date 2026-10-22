import type { ToolDef, ToolContext, Fact } from './types';
import { toDate } from '../lib/utils';
import { forecastSeries, winsorize, type Forecast } from './forecast';
import { mk, fail, src, money, pct } from './tools';
import { num, r2, liveDoc, partyBalances, liveEntries, accountIndex, computePnL, monthBuckets, isLiquidPaymentAccount, deduplicateAccounts } from './finance';
import { inPeriod } from './period';
import type { PeriodSpec, TenantSnapshot } from './types';

const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const eod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const monthLabel = (d: Date) => d.toLocaleDateString('en-GB', { month: 'short', year: '2-digit' });
const addMonths = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() + n, 1);

const DISCLAIMER = 'Statistical forecast from your own history — it cannot know about future events (price changes, new contracts, seasons not yet seen).';
const qualityText: Record<Forecast['quality'], string> = { high: 'high', medium: 'medium', low: 'low (treat as a rough guide)' };

/** First day of recorded activity (ledger first, otherwise invoices). */
function firstActivity(snap: TenantSnapshot): Date | null {
  const dates = [...liveEntries(snap).map(e => toDate(e.date)), ...snap.sales.filter(liveDoc).map(s => toDate(s.date))].map(d => d.getTime()).filter(Number.isFinite);
  return dates.length ? new Date(Math.min(...dates)) : null;
}

/** Complete calendar months (excludes the current, partial month). */
function completeMonths(snap: TenantSnapshot, now: Date) {
  const first = firstActivity(snap); if (!first) return [];
  const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999); // last day of previous month
  if (startOfMonth(first) > end) return [];
  const p: PeriodSpec = { start: startOfMonth(first), end, label: 'history' };
  return monthBuckets(p, 36);
}

function notEnough(tool: string, title: string, have: number, need: number, unit: string, ctx: ToolContext) {
  return fail(tool, title, `I can't forecast this reliably: only ${have} complete ${unit}${have === 1 ? '' : 's'} of history exist and I need at least ${need}. I'd rather say that than invent a number. Keep recording transactions and ask again later.`, ctx);
}

function band(f: Forecast, i: number) { return { point: r2(f.point[i]), lo: r2(f.lo[i]), hi: r2(f.hi[i]) }; }

const horizonMonths = (ctx: ToolContext, def = 3) => (ctx.horizon?.unit === 'month' ? ctx.horizon.n : ctx.horizon?.unit === 'week' ? Math.max(1, Math.round(ctx.horizon.n / 4.33)) : def);

/* ───────── revenue / profit ───────── */
function seriesFor(ctx: ToolContext, pick: 'revenue' | 'profit') {
  const months = completeMonths(ctx.data, ctx.now);
  const pl = months.map(m => computePnL(ctx.data, { start: m.start, end: m.end, label: m.label }));
  return { months, rev: pl.map(x => x.revenue), cogs: pl.map(x => x.cogs), opex: pl.map(x => x.opex), net: pl.map(x => x.netProfit), pick };
}

const forecastTable = (rows: { month: string; point: number; lo: number; hi: number }[]) => ({
  columns: [{ key: 'month', label: 'Month' }, { key: 'point', label: 'Expected', type: 'money' as const }, { key: 'lo', label: 'Low (80%)', type: 'money' as const }, { key: 'hi', label: 'High (80%)', type: 'money' as const }],
  rows,
});

const FORECAST_TOOLS: ToolDef[] = [
  {
    name: 'forecast_revenue', title: 'Revenue forecast', perm: 'reports', predictive: true,
    description: 'Predicts revenue for the next months from past monthly revenue, with a confidence range and back-test error.',
    keywords: ['sales', 'revenue', 'income', 'turnover', 'bikri', 'sale', 'forecast sales', 'predict sales', 'revenue forecast'],
    examples: ['forecast my sales for the next 3 months', 'predict next month revenue', 'how much will I sell next quarter', 'agle mahine ki sale ka andaza'],
    run(ctx) {
      const t = 'forecast_revenue', title = 'Revenue forecast';
      const s = seriesFor(ctx, 'revenue');
      const f = forecastSeries(s.rev, horizonMonths(ctx), { nonNegative: true });
      if (!f) return notEnough(t, title, s.months.length, 4, 'month', ctx);
      const h = f.point.length, base = startOfMonth(ctx.now);
      const rows = f.point.map((_, i) => ({ month: monthLabel(addMonths(base, i)), ...band(f, i) }));
      const last = s.rev[s.rev.length - 1], tot = r2(f.point.reduce((a, b) => a + b, 0));
      const facts: Fact[] = [
        { label: `Expected, next ${h} month${h > 1 ? 's' : ''}`, value: tot, text: ctx.fmt(tot) },
        { label: 'Next month (expected)', value: rows[0].point, text: ctx.fmt(rows[0].point) },
        { label: 'Next month range (80%)', text: `${ctx.fmt(rows[0].lo)} – ${ctx.fmt(rows[0].hi)}` },
        { label: 'Last full month', value: last, text: ctx.fmt(last) },
        { label: 'Back-test error', value: f.error === null ? undefined : pct(f.error, 1), text: f.error === null ? 'n/a' : `${r2(f.error * 100)}%` },
      ];
      return mk(t, title, {
        summary: `Expected revenue: ${ctx.fmt(rows[0].point)} next month (80% range ${ctx.fmt(rows[0].lo)}–${ctx.fmt(rows[0].hi)}), ${ctx.fmt(tot)} over ${h} month(s). Method: ${f.model} on ${f.n} months of history; back-test error ${f.error === null ? 'n/a' : r2(f.error * 100) + '%'}; confidence ${qualityText[f.quality]}.`,
        facts,
        chart: { type: 'bar', title: 'Revenue: history and forecast', data: [...s.months.slice(-12).map((m, i, a) => ({ name: m.label, Actual: s.rev[s.rev.length - a.length + i] })), ...rows.map(r => ({ name: r.month, Forecast: r.point }))], series: [{ key: 'Actual', name: 'Actual' }, { key: 'Forecast', name: 'Forecast' }] },
        table: forecastTable(rows),
        warnings: [DISCLAIMER, ...(f.quality === 'low' ? [`Low confidence: only ${f.n} months of history or high volatility.`] : [])],
        sources: [{ collection: 'journalEntries', count: ctx.data.journalEntries.length }, { collection: 'accounts', count: ctx.data.accounts.length }],
        link: { label: 'Open Analytics', path: '/app/accounting/analytics' },
      }, ctx);
    },
  },
  {
    name: 'forecast_profit', title: 'Profit & expense forecast', perm: 'reports', predictive: true,
    description: 'Predicts revenue, expenses and net profit for the next months with ranges.',
    keywords: ['profit', 'munafa', 'naafa', 'expenses', 'expense', 'kharcha', 'earnings', 'forecast profit', 'predict profit', 'loss', 'nuqsan'],
    examples: ['predict my profit for next month', 'will I make a profit next quarter', 'forecast expenses and profit', 'agle mahine munafa kitna hoga'],
    run(ctx) {
      const t = 'forecast_profit', title = 'Profit & expense forecast';
      const s = seriesFor(ctx, 'profit');
      const h = horizonMonths(ctx);
      const fr = forecastSeries(s.rev, h, { nonNegative: true }), fc = forecastSeries(s.cogs, h, { nonNegative: true }), fo = forecastSeries(s.opex, h, { nonNegative: true });
      if (!fr || !fc || !fo) return notEnough(t, title, s.months.length, 4, 'month', ctx);
      const base = startOfMonth(ctx.now);
      const rows = fr.point.map((_, i) => {
        const point = fr.point[i] - fc.point[i] - fo.point[i];
        const sig = Math.sqrt(fr.sigma ** 2 + fc.sigma ** 2 + fo.sigma ** 2) * Math.sqrt(i + 1) * 1.2816; // independence assumed
        return { month: monthLabel(addMonths(base, i)), revenue: r2(fr.point[i]), expenses: r2(fc.point[i] + fo.point[i]), point: r2(point), lo: r2(point - sig), hi: r2(point + sig) };
      });
      const tot = r2(rows.reduce((a, r) => a + r.point, 0)), lossRisk = rows.filter(r => r.lo < 0).length;
      const q: Forecast['quality'] = [fr, fc, fo].some(f => f.quality === 'low') ? 'low' : [fr, fc, fo].some(f => f.quality === 'medium') ? 'medium' : 'high';
      return mk(t, title, {
        summary: `Expected net profit: ${ctx.fmt(rows[0].point)} next month (80% range ${ctx.fmt(rows[0].lo)} to ${ctx.fmt(rows[0].hi)}), ${ctx.fmt(tot)} over ${h} month(s). ${lossRisk ? `The low end falls below zero in ${lossRisk} of ${h} month(s), so a loss is possible.` : 'The whole range stays profitable.'} Revenue, COGS and operating expenses were forecast separately (${fr.model}); confidence ${qualityText[q]}.`,
        facts: [
          { label: 'Next month profit', value: rows[0].point, text: ctx.fmt(rows[0].point), tone: rows[0].point >= 0 ? 'good' : 'bad' },
          { label: 'Next month revenue', value: rows[0].revenue, text: ctx.fmt(rows[0].revenue) }, { label: 'Next month expenses', value: rows[0].expenses, text: ctx.fmt(rows[0].expenses) },
          { label: `Total profit, ${h} mo`, value: tot, text: ctx.fmt(tot), tone: tot >= 0 ? 'good' : 'bad' },
        ],
        chart: { type: 'bar', title: 'Forecast: revenue, expenses, profit', data: rows.map(r => ({ name: r.month, Revenue: r.revenue, Expenses: r.expenses, Profit: r.point })), series: [{ key: 'Revenue', name: 'Revenue' }, { key: 'Expenses', name: 'Expenses' }, { key: 'Profit', name: 'Profit' }] },
        table: { columns: [{ key: 'month', label: 'Month' }, { key: 'revenue', label: 'Revenue', type: 'money' }, { key: 'expenses', label: 'Expenses', type: 'money' }, { key: 'point', label: 'Profit', type: 'money' }, { key: 'lo', label: 'Low (80%)', type: 'money' }, { key: 'hi', label: 'High (80%)', type: 'money' }], rows },
        warnings: [DISCLAIMER, 'Profit range assumes revenue and cost errors are independent (approximate).'],
        sources: [{ collection: 'journalEntries', count: ctx.data.journalEntries.length }, { collection: 'accounts', count: ctx.data.accounts.length }],
        link: { label: 'Open Profit & Loss', path: '/app/accounting/reports' },
      }, ctx);
    },
  },
  {
    name: 'forecast_cash', title: 'Cash forecast & runway', perm: 'ledger', predictive: true,
    description: 'Projects the cash/bank balance week by week from the real weekly net cash movement, and tells whether cash could run out.',
    keywords: ['cash', 'bank', 'liquidity', 'runway', 'paisa', 'money', 'cash flow', 'cashflow', 'run out of cash', 'forecast cash'],
    examples: ['forecast my cash for the next 8 weeks', 'will I run out of cash', 'what is my cash runway', 'agle mahine cash kitna hoga'],
    run(ctx) {
      const t = 'forecast_cash', title = 'Cash forecast & runway';
      const idx = accountIndex(ctx.data);
      const liquid = new Set(deduplicateAccounts(ctx.data.accounts as any).filter(isLiquidPaymentAccount).map((a: any) => a.id));
      if (!liquid.size) return fail(t, title, 'No cash or bank accounts were found, so I cannot project cash.', ctx);
      const start = r2(ctx.data.accounts.filter(a => liquid.has(a.id)).reduce((s, a) => s + num(a.balance), 0));
      const dow = (ctx.now.getDay() + 6) % 7;
      const thisMon = new Date(ctx.now.getFullYear(), ctx.now.getMonth(), ctx.now.getDate() - dow);
      const net = new Map<number, number>(); let first = Infinity;
      liveEntries(ctx.data).forEach(e => {
        const d = toDate(e.date); const wk = new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
        if (wk >= thisMon.getTime()) return; // complete weeks only
        (e.lines || []).forEach((l: any) => { const a = idx.get(l.accountId); if (a && liquid.has(a.id)) { net.set(wk, (net.get(wk) || 0) + num(l.debit) - num(l.credit)); first = Math.min(first, wk); } });
      });
      if (!Number.isFinite(first)) return fail(t, title, 'There is no cash movement history in the ledger, so I cannot project cash.', ctx);
      const weeks: number[] = []; for (let w = Math.max(first, thisMon.getTime() - 26 * 7 * 86400000); w < thisMon.getTime(); w += 7 * 86400000) weeks.push(net.get(w) || 0);
      if (weeks.length < 8) return notEnough(t, title, weeks.length, 8, 'week', ctx);
      const { values, capped } = winsorize(weeks);
      const hw = ctx.horizon?.unit === 'week' ? ctx.horizon.n : ctx.horizon ? Math.min(26, Math.round(ctx.horizon.n * 4.33)) : 8;
      const f = forecastSeries(values, hw, { minPoints: 8 });
      if (!f) return notEnough(t, title, weeks.length, 8, 'week', ctx);
      let cum = 0, cumVar = 0, firstNeg: number | null = null, firstNegLow: number | null = null;
      const rows = f.point.map((p, i) => {
        cum += p; cumVar += f.sigma ** 2; const sd = Math.sqrt(cumVar) * 1.2816;
        const bal = start + cum, lo = bal - sd, hi = bal + sd;
        if (firstNeg === null && bal < 0) firstNeg = i + 1; if (firstNegLow === null && lo < 0) firstNegLow = i + 1;
        return { week: `Week +${i + 1}`, point: r2(bal), lo: r2(lo), hi: r2(hi) };
      });
      const avg = r2(f.point.reduce((a, b) => a + b, 0) / f.point.length), end = rows[rows.length - 1];
      const weekly = r2(values.reduce((a, b) => a + b, 0) / values.length);
      const runway = avg < 0 && start > 0 ? Math.floor(start / -avg) : null;
      const pbal = partyBalances(ctx.data); const recvDue = pbal.recvTotal, payDue = pbal.payTotal;
      const verdict = firstNeg ? `Cash is projected to turn negative around week ${firstNeg}.` : firstNegLow ? `Expected cash stays positive, but the pessimistic end (80% band) dips below zero around week ${firstNegLow}.` : 'Cash stays positive across the whole range.';
      return mk(t, title, {
        summary: `Cash today ${ctx.fmt(start)}; projected ${ctx.fmt(end.point)} after ${hw} week(s) (80% range ${ctx.fmt(end.lo)} to ${ctx.fmt(end.hi)}). Average expected weekly movement ${ctx.fmt(avg)}. ${verdict}${runway !== null ? ` At this burn rate cash lasts about ${runway} week(s).` : ''} Confidence ${qualityText[f.quality]}.`,
        facts: [
          { label: 'Cash today', value: start, text: ctx.fmt(start) }, { label: `Projected, week ${hw}`, value: end.point, text: ctx.fmt(end.point), tone: end.point >= start ? 'good' : 'bad' },
          { label: 'Avg weekly movement', value: avg, text: ctx.fmt(avg), tone: avg >= 0 ? 'good' : 'bad' },
          ...(runway !== null ? [{ label: 'Runway (weeks)', value: runway, text: String(runway), tone: 'bad' as const }] : []),
          { label: 'Receivables outstanding', value: recvDue, text: ctx.fmt(recvDue) }, { label: 'Payables outstanding', value: payDue, text: ctx.fmt(payDue) },
        ],
        chart: { type: 'area', title: 'Projected cash balance (expected)', data: [{ name: 'Today', value: start }, ...rows.map(r => ({ name: r.week, value: r.point }))], series: [{ key: 'value', name: 'Expected balance' }] },
        table: { columns: [{ key: 'week', label: 'When' }, { key: 'point', label: 'Expected balance', type: 'money' }, { key: 'lo', label: 'Low (80%)', type: 'money' }, { key: 'hi', label: 'High (80%)', type: 'money' }], rows },
        warnings: [DISCLAIMER, 'Based on the average pattern of your weekly cash movement. Outstanding receivables/payables are shown for context only and are NOT added again (collections and payments are already part of the past pattern).', ...(capped ? [`${capped} unusual week(s) (e.g. one-off injections) were capped so they don't distort the projection.`] : [])],
        numbers: [weekly], sources: [{ collection: 'accounts', count: ctx.data.accounts.length }, { collection: 'journalEntries', count: ctx.data.journalEntries.length }, { collection: 'contacts', count: ctx.data.contacts.length }],
        link: { label: 'Open Cash Book', path: '/app/accounting/cash-book' },
      }, ctx);
    },
  },
  {
    name: 'stockout_forecast', title: 'Stock-out forecast', perm: 'inventory', predictive: true,
    description: 'Predicts which products will run out soon from their real sales speed and suggests reorder quantities.',
    keywords: ['stock', 'inventory', 'reorder', 'run out', 'stockout', 'maal', 'khatam', 'items', 'products', 'kab khatam'],
    examples: ['which products will run out soon', 'what should I reorder next', 'predict stock outs', 'kaun sa maal jaldi khatam hoga'],
    run(ctx) {
      const t = 'stockout_forecast', title = 'Stock-out forecast';
      const DAY = 86400000, now = ctx.now.getTime(), LEAD = 14;
      const vel = new Map<string, { d30: number; d90: number }>();
      const liveSales = ctx.data.sales.filter(s => liveDoc(s) && !s.excludeFromAccounting);
      // observation window: never divide by 90 days if the shop only has e.g. 30 days of sales history
      const oldest = liveSales.reduce((m, s) => { const a = (now - toDate(s.date).getTime()) / DAY; return a <= 90 && a >= 0 ? Math.max(m, a) : m; }, 0);
      const w90 = Math.max(7, Math.min(90, Math.ceil(oldest))), w30 = Math.min(30, w90);
      liveSales.forEach(s => {
        const age = (now - toDate(s.date).getTime()) / DAY; if (age > 90 || age < 0) return;
        (s.items || []).forEach((it: any) => {
          const q = num(it.quantity), keep = q > 0 ? (q - Math.min(q, num(it.returnedQuantity))) / q : 1;
          const base = (it.baseQuantity !== undefined ? num(it.baseQuantity) : q * (num(it.unitMultiplier) || 1)) * keep;
          const c = vel.get(it.productId) || { d30: 0, d90: 0 }; c.d90 += base; if (age <= 30) c.d30 += base; vel.set(it.productId, c);
        });
      });
      const rows = ctx.data.products.map(p => {
        const v = vel.get(p.id); if (!v) return null;
        const perDay = 0.6 * (v.d30 / w30) + 0.4 * (v.d90 / w90); if (perDay <= 0) return null;
        const stock = Math.max(0, num(p.stockLevel)), days = stock / perDay;
        return { name: p.name, stock: r2(stock), perDay: r2(perDay), daysLeft: r2(days), suggest: Math.max(0, Math.ceil(perDay * 30 - stock)), status: stock <= 0 ? 'Out now' : days <= 7 ? 'Critical' : days <= LEAD ? 'Reorder soon' : 'OK' };
      }).filter(Boolean) as any[];
      if (!rows.length) return fail(t, title, 'No product sales in the last 90 days, so I cannot estimate how fast any product sells.', ctx);
      rows.sort((a, b) => a.daysLeft - b.daysLeft);
      const urgent = rows.filter(r => r.status !== 'OK');
      return mk(t, title, {
        summary: `${urgent.length} of ${rows.length} selling products will run out within ${LEAD} days at their recent sales speed.${urgent[0] ? ` Most urgent: ${urgent[0].name} (${urgent[0].status === 'Out now' ? 'already out' : urgent[0].daysLeft + ' day(s) left'}).` : ''} Suggested reorder quantities cover 30 days of sales.`,
        facts: [{ label: 'Selling products', value: rows.length, text: String(rows.length) }, { label: 'Need attention (≤14 days)', value: urgent.length, text: String(urgent.length), tone: urgent.length ? 'bad' : 'good' }, ...(urgent[0] ? [{ label: 'Most urgent', text: urgent[0].name }] : [])],
        chart: { type: 'hbar', title: 'Days of stock left (lowest first)', unit: 'days', data: rows.slice(0, 8).map(r => ({ name: r.name, value: r.daysLeft })) },
        table: { columns: [{ key: 'name', label: 'Product' }, { key: 'stock', label: 'In stock', type: 'number' }, { key: 'perDay', label: 'Sold / day', type: 'number' }, { key: 'daysLeft', label: 'Days left', type: 'number' }, { key: 'suggest', label: 'Suggested order', type: 'number' }, { key: 'status', label: 'Status' }], rows: rows.slice(0, ctx.limit >= 50 ? ctx.limit : 40) },
        warnings: [`Assumes a ${LEAD}-day supplier lead time and that sales continue at the recent pace (60% last 30 days, 40% last 90 days). Seasonal spikes are not predicted.`],
        sources: [{ collection: 'products', count: ctx.data.products.length }, { collection: 'sales', count: ctx.data.sales.length }], link: { label: 'Open Inventory', path: '/app/inventory' },
      }, ctx);
    },
  },
];

/* ───────── anomaly scan (finds unusual activity vs your own history) ───────── */
const ANOMALY: ToolDef = {
  name: 'anomaly_scan', title: 'Unusual activity scan', perm: 'reports',
  boost: /\b(unusual|anomal\w*|spike|spikes|suspicious|abnormal|outlier|ajeeb)\b/i,
  description: 'Flags income/expense accounts whose last full month is unusually high or low compared with their own history.',
  keywords: ['anomaly', 'anomalies', 'unusual', 'strange', 'spike', 'suspicious', 'abnormal', 'outlier', 'fraud', 'ajeeb', 'unusual expense'],
  examples: ['any unusual expenses', 'find anomalies in my books', 'are there spikes in spending', 'koi ajeeb kharcha'],
  run(ctx) {
    const t = 'anomaly_scan', title = 'Unusual activity scan';
    const months = completeMonths(ctx.data, ctx.now);
    if (months.length < 4) return notEnough(t, title, months.length, 4, 'month', ctx);
    const per = months.map(m => computePnL(ctx.data, { start: m.start, end: m.end, label: m.label }));
    const names = new Set<string>(); per.forEach(p => [...p.income, ...p.cogsLines, ...p.expenseLines].forEach(l => names.add(l.name)));
    const incomeNames = new Set<string>(); per.forEach(pp => pp.income.forEach(l => incomeNames.add(l.name)));
    const rows: any[] = [];
    names.forEach(n => {
      const series = per.map(p => [...p.income, ...p.cogsLines, ...p.expenseLines].find(l => l.name === n)?.value || 0);
      const hist = series.slice(-13, -1), last = series[series.length - 1];
      if (hist.length < 3) return;
      const m = hist.reduce((a, b) => a + b, 0) / hist.length, sd = Math.sqrt(hist.reduce((a, b) => a + (b - m) ** 2, 0) / (hist.length - 1));
      const floor = Math.max(sd, Math.abs(m) * 0.1); if (floor < 1e-9) return;
      const z = (last - m) / floor;
      if (Math.abs(z) >= 2 && Math.abs(last - m) > 0) rows.push({ account: n, kind: incomeNames.has(n) ? 'Income' : 'Expense', month: months[months.length - 1].label, actual: r2(last), typical: r2(m), diff: r2(last - m), z: r2(z), direction: z > 0 ? 'Higher' : 'Lower' });
    });
    rows.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    if (!rows.length) return mk(t, title, { summary: `No account in ${months[months.length - 1].label} deviates strongly (≥2 standard deviations) from its own previous ${Math.min(12, months.length - 1)} months.`, facts: [{ label: 'Accounts flagged', value: 0, text: '0', tone: 'good' }], sources: [{ collection: 'journalEntries', count: ctx.data.journalEntries.length }] }, ctx);
    return mk(t, title, {
      summary: `${rows.length} account(s) look unusual in ${months[months.length - 1].label} versus their own history. Largest: ${rows[0].account} was ${ctx.fmt(rows[0].actual)} vs a typical ${ctx.fmt(rows[0].typical)} (${rows[0].direction.toLowerCase()}).`,
      facts: [{ label: 'Accounts flagged', value: rows.length, text: String(rows.length), tone: 'bad' }, { label: 'Top', text: rows[0].account }],
      chart: { type: 'bar', title: 'Last month vs typical', data: rows.slice(0, 8).map(r => ({ name: r.account, Actual: r.actual, Typical: r.typical })), series: [{ key: 'Actual', name: 'Last month' }, { key: 'Typical', name: 'Typical' }] },
      table: { columns: [{ key: 'account', label: 'Account' }, { key: 'month', label: 'Month' }, { key: 'actual', label: 'Actual', type: 'money' }, { key: 'typical', label: 'Typical', type: 'money' }, { key: 'diff', label: 'Difference', type: 'money' }, { key: 'z', label: 'Std devs', type: 'number' }, { key: 'direction', label: '' }], rows },
      warnings: ['Unusual does not mean wrong — it only means different from that account’s own past. Check the postings before concluding anything.'],
      sources: [{ collection: 'journalEntries', count: ctx.data.journalEntries.length }, { collection: 'accounts', count: ctx.data.accounts.length }], link: { label: 'Open General Ledger', path: '/app/accounting/ledger' },
    }, ctx);
  },
};

export const PREDICT_TOOLS: ToolDef[] = [...FORECAST_TOOLS, ANOMALY];
void src; void money; void inPeriod;
