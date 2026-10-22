import type { ToolDef, ToolContext } from './types';
import { mk, money, src } from './tools';
import { num, r2, liveDoc, toMs } from './finance';
import { toDate } from '../lib/utils';
import { resolveCollection } from './collections';

const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const rowsOf = (ctx: ToolContext, name: string): any[] => (ctx.data.extra[name] || []).filter(liveDoc);
const countBy = (rows: any[], f: (r: any) => string) => { const m = new Map<string, number>(); rows.forEach(r => { const k = f(r); m.set(k, (m.get(k) || 0) + 1); }); return m; };
const none = (ctx: ToolContext, t: string, title: string, what: string) => mk(t, title, { summary: `No ${what} found yet.`, facts: [{ label: 'Records', value: 0, text: '0' }], sources: [] }, ctx);
const DAY = 86400000;

export const MODULE_TOOLS: ToolDef[] = [
  {
    name: 'production_status', title: 'Production', perm: 'inventory', needs: ['production_orders', 'boms'],
    description: 'Manufacturing: production orders by status, quantity completed vs target, total production cost, and recipes (BOMs).',
    keywords: ['production', 'production orders', 'manufacturing', 'bom', 'boms', 'bill of materials', 'work in progress', 'wip', 'production cost', 'finished goods', 'tayyar maal'],
    boost: /\b(production|manufacturing|boms?|work in progress|wip)\b/i,
    examples: ['production orders status', 'how much did production cost', 'which orders are in progress', 'manufacturing summary', 'production ka status'],
    run(ctx) {
      const t = 'production_status', title = 'Production';
      const po = rowsOf(ctx, 'production_orders'), boms = rowsOf(ctx, 'boms');
      if (!po.length && !boms.length) return none(ctx, t, title, 'production orders or BOMs');
      const st = countBy(po, r => String(r.status || 'unknown'));
      const cost = r2(po.reduce((s, o) => s + num(o.totalCost), 0)), target = po.reduce((s, o) => s + num(o.targetQty), 0), done = po.reduce((s, o) => s + num(o.completedQty), 0);
      return mk(t, title, {
        summary: `${po.length} production order(s) (${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}); ${done} of ${target} units completed; total cost ${ctx.fmt(cost)}. ${boms.length} recipe(s) (BOMs) defined.`,
        facts: [{ label: 'Production orders', value: po.length, text: String(po.length) }, { label: 'Units completed', value: done, text: `${done} / ${target}` }, money(ctx, 'Production cost', cost), { label: 'Recipes (BOMs)', value: boms.length, text: String(boms.length) }],
        chart: st.size ? { type: 'hbar', title: 'Orders by status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) } : undefined,
        table: po.length ? { columns: [{ key: 'product', label: 'Product' }, { key: 'status', label: 'Status' }, { key: 'done', label: 'Done', type: 'number' }, { key: 'target', label: 'Target', type: 'number' }, { key: 'cost', label: 'Cost', type: 'money' }], rows: po.slice(0, Math.max(ctx.limit, 10)).map(o => ({ product: o.finishedProductName, status: o.status, done: num(o.completedQty), target: num(o.targetQty), cost: r2(num(o.totalCost)) })) } : undefined,
        sources: [src('production_orders', po), src('boms', boms)],
      }, ctx);
    },
  },
  {
    name: 'restaurant_status', title: 'Restaurant', perm: 'pos', needs: ['restaurant_tables', 'restaurant_orders'],
    description: 'Restaurant: table status (vacant, occupied, billed), running bills on open tables and kitchen order status.',
    keywords: ['restaurant', 'tables', 'table status', 'occupied tables', 'vacant tables', 'kitchen', 'kitchen orders', 'kds', 'dining', 'table kitne khali'],
    boost: /\b(restaurant|dining|kitchen|kds|tables?)\b/i,
    examples: ['which tables are occupied', 'restaurant status', 'kitchen orders pending', 'how many tables are free', 'kitne tables khali hain'],
    run(ctx) {
      const t = 'restaurant_status', title = 'Restaurant';
      const tb = rowsOf(ctx, 'restaurant_tables'), ord = rowsOf(ctx, 'restaurant_orders');
      if (!tb.length && !ord.length) return none(ctx, t, title, 'restaurant tables or orders');
      const st = countBy(tb, x => String(x.status || 'unknown')), os = countBy(ord, x => String(x.status || 'unknown'));
      const open = r2(tb.filter(x => ['occupied', 'billed'].includes(x.status)).reduce((s, x) => s + num(x.currentTotal), 0));
      return mk(t, title, {
        summary: `${tb.length} table(s): ${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}. Running bills on open tables: ${ctx.fmt(open)}.${ord.length ? ` Kitchen orders: ${[...os.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}.` : ''}`,
        facts: [{ label: 'Tables', value: tb.length, text: String(tb.length) }, { label: 'Occupied', value: st.get('occupied') || 0, text: String(st.get('occupied') || 0) }, { label: 'Vacant', value: st.get('vacant') || 0, text: String(st.get('vacant') || 0) }, money(ctx, 'Open bills', open)],
        chart: st.size ? { type: 'donut', title: 'Tables by status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) } : undefined,
        sources: [src('restaurant_tables', tb), src('restaurant_orders', ord)],
      }, ctx);
    },
  },
  {
    name: 'rental_status', title: 'Properties & rent', perm: 'crm', needs: ['realestate_units'],
    description: 'Real estate: occupied vs vacant units, monthly rent roll, leases ending soon, security deposits.',
    keywords: ['units are vacant', 'units vacant', 'vacant', 'occupied units', 'khali units', 'units khali', 'rent', 'rental', 'rents', 'tenant', 'tenants', 'property', 'properties', 'vacant units', 'occupied units', 'lease', 'leases', 'kiraya', 'kiraye', 'real estate'],
    boost: /\b(vacant|occupied|leases?|tenants?|kiraya|kiraye|rent roll|real estate|properties)\b/i,
    examples: ['which units are vacant', 'monthly rent roll', 'leases ending soon', 'tenants list', 'kitne units khali hain', 'mahana kiraya kitna aata hai'],
    run(ctx) {
      const t = 'rental_status', title = 'Properties & rent';
      const u = rowsOf(ctx, 'realestate_units');
      if (!u.length) return none(ctx, t, title, 'rental units');
      const occ = u.filter(x => x.status === 'Occupied'), vac = u.filter(x => x.status === 'Vacant');
      const roll = r2(occ.reduce((s, x) => s + num(x.monthlyRent), 0)), lost = r2(vac.reduce((s, x) => s + num(x.monthlyRent), 0)), dep = r2(u.reduce((s, x) => s + num(x.securityDeposit), 0));
      const ending = occ.filter(x => x.leaseEnd && toMs(x.leaseEnd) <= ctx.now.getTime() + 60 * DAY).sort((a, b) => toMs(a.leaseEnd) - toMs(b.leaseEnd));
      return mk(t, title, {
        summary: `${u.length} unit(s): ${occ.length} occupied, ${vac.length} vacant. Monthly rent from occupied units ${ctx.fmt(roll)}; ${ctx.fmt(lost)} per month is lost on vacant units. ${ending.length} lease(s) end within 60 days.`,
        facts: [{ label: 'Occupied', value: occ.length, text: `${occ.length} of ${u.length}`, tone: 'good' }, { label: 'Vacant', value: vac.length, text: String(vac.length), tone: vac.length ? 'bad' : 'good' }, money(ctx, 'Monthly rent roll', roll, 'good'), money(ctx, 'Rent lost on vacant', lost, lost ? 'bad' : 'good'), money(ctx, 'Security deposits', dep)],
        table: ending.length ? { columns: [{ key: 'unit', label: 'Unit' }, { key: 'tenant', label: 'Tenant' }, { key: 'end', label: 'Lease ends', type: 'date' }, { key: 'rent', label: 'Rent', type: 'money' }], rows: ending.slice(0, ctx.limit >= 50 ? ctx.limit : 10).map(x => ({ unit: `${x.propertyName} ${x.unitNumber}`, tenant: x.tenantName || '', end: iso(x.leaseEnd), rent: r2(num(x.monthlyRent)) })) } : undefined,
        sources: [src('realestate_units', u)],
      }, ctx);
    },
  },
  {
    name: 'membership_status', title: 'Memberships', perm: 'crm', needs: ['members'],
    description: 'Memberships: active, expiring soon and expired members, fees collected, check-ins.',
    keywords: ['memberships are expiring', 'members are expiring', 'memberships expiring', 'members expiring', 'expiring memberships', 'expiring members', 'member', 'members', 'membership', 'memberships', 'gym', 'expiring members', 'expired members', 'renewal', 'renewals', 'subscription expiring', 'membership expire'],
    boost: /\b(members?|memberships?|gym|renewals?)\b/i,
    examples: ['which memberships are expiring', 'how many active members', 'expired members', 'membership fees collected', 'kin members ki membership khatam ho rahi hai'],
    run(ctx) {
      const t = 'membership_status', title = 'Memberships';
      const m = rowsOf(ctx, 'members');
      if (!m.length) return none(ctx, t, title, 'members');
      const st = countBy(m, x => String(x.status || 'unknown'));
      const soon = m.filter(x => x.expiryDate && toMs(x.expiryDate) >= ctx.now.getTime() && toMs(x.expiryDate) <= ctx.now.getTime() + 30 * DAY).sort((a, b) => toMs(a.expiryDate) - toMs(b.expiryDate));
      const lapsed = m.filter(x => x.expiryDate && toMs(x.expiryDate) < ctx.now.getTime());
      const fees = r2(m.reduce((s, x) => s + num(x.feePaid), 0));
      return mk(t, title, {
        summary: `${m.length} member(s): ${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}. ${soon.length} expire within 30 days; ${lapsed.length} already past expiry date. Fees recorded: ${ctx.fmt(fees)}.`,
        facts: [{ label: 'Members', value: m.length, text: String(m.length) }, { label: 'Expiring in 30 days', value: soon.length, text: String(soon.length), tone: soon.length ? 'bad' : 'good' }, { label: 'Past expiry', value: lapsed.length, text: String(lapsed.length) }, money(ctx, 'Fees recorded', fees)],
        chart: { type: 'donut', title: 'Members by status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) },
        table: soon.length ? { columns: [{ key: 'name', label: 'Member' }, { key: 'plan', label: 'Plan' }, { key: 'expiry', label: 'Expires', type: 'date' }, { key: 'phone', label: 'Phone' }], rows: soon.slice(0, Math.max(ctx.limit, 10)).map(x => ({ name: x.fullName, plan: x.planName, expiry: iso(x.expiryDate), phone: x.phone || '' })) } : undefined,
        sources: [src('members', m)],
      }, ctx);
    },
  },
  {
    name: 'status_breakdown', title: 'Status breakdown', perm: 'reports', usesEntity: true,
    needsFor: (text) => { const c = resolveCollection(text); return c && STATUS_OK.has(c.name) ? [c.name] : []; },
    description: 'Counts records by status for projects, contractors, timesheets, dispatch orders, serial numbers, product variants, cashier shifts, loyalty members and goods-received notes.',
    keywords: ['by status', 'status wise', 'status of', 'projects', 'project status', 'contractors', 'timesheets', 'dispatch', 'dispatch orders', 'serial numbers', 'imei', 'variants', 'cashier shifts', 'shifts', 'loyalty', 'loyalty members', 'goods received', 'grn'],
    boost: /\b(projects?|contractors?|timesheets?|dispatch|imei|serials?|variants?|cashier shifts?|loyalty|goods received|grn)\b/i,
    examples: ['project status', 'dispatch orders by status', 'how many serial numbers are in stock', 'loyalty members', 'cashier shifts'],
    run(ctx) {
      const t = 'status_breakdown', title = 'Status breakdown';
      const info = resolveCollection(ctx.entity || '');
      if (!info || !STATUS_OK.has(info.name)) return mk(t, title, { ok: false, summary: `Tell me which one: ${[...STATUS_OK].join(', ').replace(/_/g, ' ')}.`, sources: [] }, ctx);
      const rows = rowsOf(ctx, info.name);
      if (!rows.length) return none(ctx, t, title, info.title.toLowerCase());
      const st = countBy(rows, x => String(x.status ?? x.state ?? 'no status'));
      const amt = ['totalAmount', 'amount', 'budget', 'contractValue', 'total', 'hours'].find(f => rows.some(x => typeof x[f] === 'number'));
      const sum = amt ? r2(rows.reduce((s, x) => s + num(x[amt]), 0)) : null;
      return mk(t, title, {
        summary: `${info.title}: ${rows.length} record(s) — ${[...st.entries()].map(([k, v]) => `${v} ${k}`).join(', ')}.${amt ? ` Sum of ${amt}: ${amt === 'hours' ? sum : ctx.fmt(sum!)}.` : ''}`,
        facts: [{ label: 'Records', value: rows.length, text: String(rows.length) }, ...[...st.entries()].slice(0, 4).map(([k, v]) => ({ label: k, value: v, text: String(v) }))],
        chart: { type: 'donut', title: `${info.title} by status`, unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) },
        sources: [src(info.name, rows)],
      }, ctx);
    },
  },
];
const STATUS_OK = new Set(['projects', 'contractors', 'timesheets', 'dispatch_orders', 'serial_numbers', 'product_variants', 'cashier_shifts', 'loyalty_members', 'goods_received_notes', 'warehouse_transfers']);
