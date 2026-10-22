import type { ToolDef, ToolContext, Fact } from './types';
import { mk, empty, money, src } from './tools';
import { inPeriod } from './period';
import { num, r2, liveDoc, toMs, liveEntries, accountIndex, isLiquidPaymentAccount } from './finance';
import { toDate } from '../lib/utils';

const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const link = (label: string, path: string) => ({ label, path });
const inRange = (ctx: ToolContext, rows: any[], f: (r: any) => any) => (rows || []).filter(d => liveDoc(d) && f(d) && inPeriod(new Date(toMs(f(d))), ctx.period));

export const BOOKS_TOOLS: ToolDef[] = [
  /* ── cash book / bank book / cash flow ── */
  {
    name: 'cash_flow', title: 'Cash & bank movement', perm: 'ledger', usesPeriod: true,
    description: 'Money in and money out of cash and bank accounts over a period (cash book, bank book, cash flow), per account.',
    keywords: ['کیش فلو', 'بینک بک', 'cash flow', 'cashflow', 'cash book', 'bank book', 'money in', 'money out', 'cash in', 'cash out', 'inflow', 'outflow', 'cash movement', 'paisa aaya gaya', 'cash aaya'],
    boost: /\b(cash ?flow|cash book|bank book|money (in|out)|cash (in|out)|inflows?|outflows?)\b/i,
    examples: ['cash flow this month', 'show cash book', 'bank book last month', 'money in and money out', 'is mahine cash kitna aaya aur gaya'],
    run(ctx) {
      const t = 'cash_flow', title = 'Cash & bank movement';
      const idx = accountIndex(ctx.data);
      const per = new Map<string, { name: string; inn: number; out: number }>();
      let n = 0;
      liveEntries(ctx.data).filter(e => inPeriod(new Date(toMs(e.date)), ctx.period)).forEach(e => (e.lines || []).forEach((l: any) => {
        const a = idx.get(l.accountId); if (!a || !isLiquidPaymentAccount(a)) return;
        const c = per.get(a.id) || { name: a.name, inn: 0, out: 0 }; c.inn += num(l.debit); c.out += num(l.credit); per.set(a.id, c); n++;
      }));
      if (!n) return empty(t, title, 'cash or bank movements', ctx);
      const rows = [...per.values()].map(c => ({ account: c.name, moneyIn: r2(c.inn), moneyOut: r2(c.out), net: r2(c.inn - c.out) })).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
      const inn = r2(rows.reduce((s, r) => s + r.moneyIn, 0)), out = r2(rows.reduce((s, r) => s + r.moneyOut, 0)), net = r2(inn - out);
      return mk(t, title, {
        summary: `${ctx.period.label}: ${ctx.fmt(inn)} came into cash/bank and ${ctx.fmt(out)} went out, net ${net >= 0 ? '+' : '−'}${ctx.fmt(Math.abs(net))}.`,
        facts: [money(ctx, 'Money in', inn, 'good'), money(ctx, 'Money out', out, 'bad'), money(ctx, 'Net movement', net, net >= 0 ? 'good' : 'bad')],
        chart: { type: 'bar', title: 'In vs out by account', data: rows.slice(0, 8).map(r => ({ name: r.account, In: r.moneyIn, Out: r.moneyOut })), series: [{ key: 'In', name: 'In' }, { key: 'Out', name: 'Out' }] },
        table: { columns: [{ key: 'account', label: 'Account' }, { key: 'moneyIn', label: 'In', type: 'money' }, { key: 'moneyOut', label: 'Out', type: 'money' }, { key: 'net', label: 'Net', type: 'money' }], rows },
        warnings: ['Movement only — for the balance right now, ask “cash position”. Transfers between your own accounts appear as both in and out.'],
        period: ctx.period, sources: [src('journalEntries', ctx.data.journalEntries)], link: link('Open Cash Book', '/app/accounting/cash-book'),
      }, ctx);
    },
  },
  /* ── fixed assets ── */
  {
    name: 'fixed_assets_summary', title: 'Fixed assets', perm: 'assets',
    description: 'Fixed assets: purchase cost, accumulated depreciation and current book value, by category and status.',
    keywords: ['fixed asset', 'fixed assets', 'depreciation', 'book value', 'assets list', 'machinery', 'vehicles value', 'asset register', 'asasa', 'asasay jaat'],
    boost: /\b(fixed assets?|depreciation|book value|asset register)\b/i,
    examples: ['show my fixed assets', 'total depreciation', 'book value of assets', 'asset register', 'meri fixed assets ki value'],
    run(ctx) {
      const t = 'fixed_assets_summary', title = 'Fixed assets';
      const rows = (ctx.data.fixedAssets || []).filter(liveDoc);
      if (!rows.length) return mk(t, title, { summary: 'You have no fixed assets recorded.', facts: [{ label: 'Assets', value: 0, text: '0' }], sources: [src('fixedAssets', ctx.data.fixedAssets || [])] }, ctx);
      const accum = (a: any) => num(a.accumulatedDepreciation), book = (a: any) => a.currentBookValue !== undefined ? num(a.currentBookValue) : num(a.acquisitionCost) - accum(a);
      const cost = r2(rows.reduce((s, a) => s + num(a.acquisitionCost), 0)), dep = r2(rows.reduce((s, a) => s + accum(a), 0)), bv = r2(rows.reduce((s, a) => s + book(a), 0));
      const cat = new Map<string, { n: number; cost: number; bv: number }>();
      rows.forEach(a => { const k = a.category || 'Uncategorised'; const c = cat.get(k) || { n: 0, cost: 0, bv: 0 }; c.n++; c.cost += num(a.acquisitionCost); c.bv += book(a); cat.set(k, c); });
      const active = rows.filter(a => !a.status || a.status === 'active').length;
      return mk(t, title, {
        summary: `${rows.length} fixed asset(s): cost ${ctx.fmt(cost)}, accumulated depreciation ${ctx.fmt(dep)}, current book value ${ctx.fmt(bv)} (${active} active).`,
        facts: [{ label: 'Assets', value: rows.length, text: String(rows.length) }, money(ctx, 'Purchase cost', cost), money(ctx, 'Accumulated depreciation', dep), money(ctx, 'Book value', bv, 'good')],
        chart: { type: 'hbar', title: 'Book value by category', data: [...cat.entries()].map(([k, v]) => ({ name: k, value: r2(v.bv) })) },
        table: { columns: [{ key: 'category', label: 'Category' }, { key: 'assets', label: 'Assets', type: 'number' }, { key: 'cost', label: 'Cost', type: 'money' }, { key: 'bv', label: 'Book value', type: 'money' }], rows: [...cat.entries()].map(([k, v]) => ({ category: k, assets: v.n, cost: r2(v.cost), bv: r2(v.bv) })) },
        sources: [src('fixedAssets', ctx.data.fixedAssets)], link: link('Open Fixed Assets', '/app/finance/assets'),
      }, ctx);
    },
  },
  /* ── transfers ── */
  {
    name: 'transfers_summary', title: 'Transfers', perm: 'transfers', usesPeriod: true, needs: ['transfers'],
    description: 'Transfers between cash, bank and other accounts: number and total moved.',
    keywords: ['transfer', 'transfers', 'fund transfer', 'bank transfer', 'cash to bank', 'account transfer', 'transfer kiye'],
    boost: /\b(transfers?)\b/i,
    examples: ['transfers this month', 'how much did we transfer to the bank', 'account transfers', 'cash to bank transfers'],
    run(ctx) {
      const t = 'transfers_summary', title = 'Transfers';
      const all = ctx.data.extra.transfers || [], rows = inRange(ctx, all, d => d.date ?? d.createdAt);
      if (!rows.length) return empty(t, title, 'transfers', ctx);
      const amt = (r: any) => num(r.amount ?? r.totalAmount);
      const total = r2(rows.reduce((s, r) => s + amt(r), 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} transfer(s) moving ${ctx.fmt(total)} in total.`,
        facts: [{ label: 'Transfers', value: rows.length, text: String(rows.length) }, money(ctx, 'Total moved', total)],
        table: { columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'from', label: 'From' }, { key: 'to', label: 'To' }, { key: 'amount', label: 'Amount', type: 'money' }], rows: [...rows].sort((a, b) => toMs(b.date ?? b.createdAt) - toMs(a.date ?? a.createdAt)).slice(0, Math.max(ctx.limit, 10)).map(r => ({ date: iso(r.date ?? r.createdAt), from: r.fromAccountName ?? r.fromAccount ?? r.from ?? '', to: r.toAccountName ?? r.toAccount ?? r.to ?? '', amount: r2(amt(r)) })) },
        period: ctx.period, sources: [src('transfers', all)], link: link('Open Transfers', '/app/finance/transfers'),
      }, ctx);
    },
  },
  /* ── approvals ── */
  {
    name: 'approvals_pending', title: 'Approvals', perm: 'approvals', needs: ['approvals'],
    description: 'Approval requests waiting for a decision (purchases, expenses, discounts, adjustments, payroll, journals), oldest and highest priority first.',
    keywords: ['منظوری', 'approval', 'approvals', 'pending approval', 'pending approvals', 'waiting approval', 'approve', 'approval requests', 'manzoori', 'manzuri'],
    boost: /\b(approvals?|approve|manzoori|manzuri)\b/i,
    examples: ['what is waiting for my approval', 'pending approvals', 'approval requests', 'kitni approvals pending hain'],
    run(ctx) {
      const t = 'approvals_pending', title = 'Approvals';
      const all = ctx.data.extra.approvals || [], pend = all.filter(a => a.status === 'pending');
      if (!all.length) return mk(t, title, { summary: 'There are no approval requests.', facts: [{ label: 'Requests', value: 0, text: '0' }], sources: [src('approvals', all)] }, ctx);
      if (!pend.length) return mk(t, title, { summary: `No approvals are waiting (${all.length} request(s) already decided).`, facts: [{ label: 'Pending', value: 0, text: '0', tone: 'good' }], sources: [src('approvals', all)] }, ctx);
      const by = new Map<string, number>(); pend.forEach(a => by.set(a.module, (by.get(a.module) || 0) + 1));
      const rank: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };
      const sorted = [...pend].sort((a, b) => (rank[a.priority] ?? 9) - (rank[b.priority] ?? 9) || toMs(a.createdAt) - toMs(b.createdAt));
      const value = r2(pend.reduce((s, a) => s + num(a.amount), 0));
      return mk(t, title, {
        summary: `${pend.length} approval(s) waiting${value ? ` worth ${ctx.fmt(value)}` : ''}: ${[...by.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}. Oldest: ${sorted[0].title} (requested by ${sorted[0].requestedByName || 'unknown'}).`,
        facts: [{ label: 'Pending', value: pend.length, text: String(pend.length), tone: 'bad' }, ...(value ? [money(ctx, 'Amount involved', value)] : [])],
        chart: { type: 'hbar', title: 'Pending by type', unit: 'count', data: [...by.entries()].map(([k, v]) => ({ name: k, value: v })) },
        table: { columns: [{ key: 'number', label: 'Request' }, { key: 'title', label: 'What' }, { key: 'by', label: 'Requested by' }, { key: 'priority', label: 'Priority' }, { key: 'amount', label: 'Amount', type: 'money' }, { key: 'date', label: 'Date', type: 'date' }], rows: sorted.slice(0, Math.max(ctx.limit, 10)).map(a => ({ number: a.requestNumber, title: a.title, by: a.requestedByName || '', priority: a.priority, amount: a.amount !== undefined ? r2(num(a.amount)) : undefined, date: iso(a.createdAt) })) },
        sources: [src('approvals', all)], link: link('Open Approvals', '/app/governance/approvals'),
      }, ctx);
    },
  },
  /* ── attendance ── */
  {
    name: 'attendance_summary', title: 'Attendance', perm: 'payroll', usesPeriod: true,
    description: 'Staff attendance: present, absent, late, leave and half-days, and who is absent or late most.',
    keywords: ['حاضری', 'غیر حاضر', 'attendance', 'absent', 'absents', 'late', 'present today', 'who is absent', 'leave', 'half day', 'haziri', 'ghair hazir', 'chhutti', 'late aaye'],
    boost: /\b(attendance|absent|haziri|ghair hazir|late comers?)\b/i,
    examples: ['attendance this month', 'who was absent today', 'who comes late', 'staff attendance summary', 'is mahine kis ki haziri kam hai'],
    run(ctx) {
      const t = 'attendance_summary', title = 'Attendance';
      const all = ctx.data.attendance || [];
      const rows = all.filter(a => a.date && inPeriod(new Date(toMs(a.date)), ctx.period));
      if (!rows.length) return empty(t, title, 'attendance records', ctx);
      const st = new Map<string, number>(); rows.forEach(a => st.set(a.status, (st.get(a.status) || 0) + 1));
      const per = new Map<string, { absent: number; late: number; present: number }>();
      rows.forEach(a => { const k = a.employeeName || a.employeeId; const c = per.get(k) || { absent: 0, late: 0, present: 0 }; if (a.status === 'absent') c.absent++; else if (a.status === 'late') c.late++; else if (a.status === 'present') c.present++; per.set(k, c); });
      const worst = [...per.entries()].sort((a, b) => (b[1].absent + b[1].late) - (a[1].absent + a[1].late)).slice(0, Math.max(ctx.limit, 5));
      const g = (k: string) => st.get(k) || 0;
      const ot = r2(rows.reduce((s, a) => s + num(a.overtimeHours), 0));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} record(s) — ${g('present')} present, ${g('absent')} absent, ${g('late')} late, ${g('leave')} on leave, ${g('half_day')} half-day.${worst[0] && (worst[0][1].absent + worst[0][1].late) ? ` Most absences/lates: ${worst[0][0]}.` : ''}`,
        facts: [{ label: 'Present', value: g('present'), text: String(g('present')), tone: 'good' }, { label: 'Absent', value: g('absent'), text: String(g('absent')), tone: g('absent') ? 'bad' : 'good' }, { label: 'Late', value: g('late'), text: String(g('late')) }, { label: 'On leave', value: g('leave'), text: String(g('leave')) }, ...(ot ? [{ label: 'Overtime hours', value: ot, text: String(ot) } as Fact] : [])],
        chart: { type: 'donut', title: 'Attendance status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) },
        table: { columns: [{ key: 'employee', label: 'Employee' }, { key: 'present', label: 'Present', type: 'number' }, { key: 'absent', label: 'Absent', type: 'number' }, { key: 'late', label: 'Late', type: 'number' }], rows: worst.map(([k, v]) => ({ employee: k, ...v })) },
        period: ctx.period, sources: [src('attendance', all)],
      }, ctx);
    },
  },
  /* ── CRM ── */
  {
    name: 'crm_followups', title: 'CRM follow-ups', perm: 'contacts', needs: ['crm_activities'],
    description: 'Pending CRM follow-ups, calls and deals: what is overdue, due soon, and by priority.',
    keywords: ['crm', 'follow up', 'follow-up', 'followup', 'follow ups', 'followups', 'leads', 'pending calls', 'pending tasks', 'customer follow up', 'rabta'],
    boost: /\b(crm|follow.?ups?|leads?)\b/i,
    examples: ['which follow ups are overdue', 'pending crm tasks', 'my follow ups this week', 'customer follow ups', 'kin customers ko follow up karna hai'],
    run(ctx) {
      const t = 'crm_followups', title = 'CRM follow-ups';
      const all = ctx.data.extra.crm_activities || [];
      if (!all.length) return mk(t, title, { summary: 'There are no CRM activities recorded.', facts: [{ label: 'Activities', value: 0, text: '0' }], sources: [src('crm_activities', all)] }, ctx);
      const pend = all.filter(a => a.status === 'pending'), due = (a: any) => toMs(a.dueDate ?? a.date);
      const overdue = pend.filter(a => due(a) < ctx.now.getTime()), soon = pend.filter(a => due(a) >= ctx.now.getTime() && due(a) <= ctx.now.getTime() + 7 * 86400000);
      const sorted = [...pend].sort((a, b) => due(a) - due(b));
      return mk(t, title, {
        summary: `${pend.length} pending activit${pend.length === 1 ? 'y' : 'ies'}: ${overdue.length} overdue, ${soon.length} due in the next 7 days.${sorted[0] ? ` Oldest: “${sorted[0].title}” for ${sorted[0].customerName || 'a customer'}.` : ''}`,
        facts: [{ label: 'Pending', value: pend.length, text: String(pend.length) }, { label: 'Overdue', value: overdue.length, text: String(overdue.length), tone: overdue.length ? 'bad' : 'good' }, { label: 'Due in 7 days', value: soon.length, text: String(soon.length) }],
        table: { columns: [{ key: 'title', label: 'Task' }, { key: 'customer', label: 'Customer' }, { key: 'type', label: 'Type' }, { key: 'priority', label: 'Priority' }, { key: 'due', label: 'Due', type: 'date' }], rows: sorted.slice(0, Math.max(ctx.limit, 10)).map(a => ({ title: a.title, customer: a.customerName || '', type: a.type, priority: a.priority, due: iso(a.dueDate ?? a.date) })) },
        sources: [src('crm_activities', all)], link: link('Open CRM', '/app/contacts/crm'),
      }, ctx);
    },
  },
];
