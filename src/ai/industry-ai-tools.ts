import type { ToolDef, ToolContext } from './types';
import { mk, empty, money, src } from './tools';
import { inPeriod } from './period';
import { num, r2, liveDoc, toMs } from './finance';
import { toDate } from '../lib/utils';
import { mrp, packageRemaining } from './../lib/industry-logic';

const DAY = 86400000;
const ex = (ctx: ToolContext, n: string): any[] => (ctx.data.extra[n] || []).filter(liveDoc);
const iso = (d: any) => { const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const lim = (ctx: ToolContext, n: number) => (ctx.limit >= 50 ? ctx.limit : Math.max(ctx.limit, n));
const countBy = (rows: any[], f: (r: any) => string) => { const m = new Map<string, number>(); rows.forEach(r => { const k = f(r); m.set(k, (m.get(k) || 0) + 1); }); return m; };
const none = (ctx: ToolContext, t: string, title: string, what: string) => mk(t, title, { summary: `No ${what} recorded yet.`, facts: [{ label: 'Records', value: 0, text: '0' }], sources: [] }, ctx);
const norm = (s: any) => String(s ?? '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff ]/g, ' ').replace(/\s+/g, ' ').trim();

export const INDUSTRY_AI_TOOLS: ToolDef[] = [
  {
    name: 'gift_cards_summary', title: 'Gift cards', perm: 'pos', needs: ['gift_cards'],
    description: 'Gift cards: how many are active, the total balance still owed to customers, cards expiring soon and recent redemptions.',
    keywords: ['gift card', 'gift cards', 'gift voucher', 'gift vouchers', 'prepaid cards', 'gift card balance', 'voucher balance'],
    boost: /\b(gift ?cards?|gift vouchers?)\b/i,
    examples: ['how many gift cards are active', 'gift card balance outstanding', 'which gift cards are expiring', 'gift card liability'],
    run(ctx) {
      const t = 'gift_cards_summary', title = 'Gift cards', all = ex(ctx, 'gift_cards');
      if (!all.length) return none(ctx, t, title, 'gift cards');
      const live = all.filter(c => c.status === 'Active' && !(c.expiryDate && toMs(c.expiryDate) < ctx.now.getTime()));
      const lost = all.filter(c => c.status === 'Active' && c.expiryDate && toMs(c.expiryDate) < ctx.now.getTime());
      const liability = r2(live.reduce((s, c) => s + num(c.balance), 0)), expired = r2(lost.reduce((s, c) => s + num(c.balance), 0));
      const soon = live.filter(c => c.expiryDate && toMs(c.expiryDate) < ctx.now.getTime() + 30 * DAY).sort((a, b) => toMs(a.expiryDate) - toMs(b.expiryDate));
      const issued = r2(all.reduce((s, c) => s + num(c.issuedAmount), 0));
      return mk(t, title, {
        summary: `${all.length} gift card(s) issued worth ${ctx.fmt(issued)}; ${live.length} active with ${ctx.fmt(liability)} still owed to customers. ${soon.length} expire within 30 days.${lost.length ? ` ${lost.length} expired with ${ctx.fmt(expired)} unused.` : ''}`,
        facts: [{ label: 'Cards issued', value: all.length, text: String(all.length) }, { label: 'Active', value: live.length, text: String(live.length), tone: 'good' }, money(ctx, 'Balance owed to customers', liability, liability ? 'bad' : 'neutral'), { label: 'Expiring in 30 days', value: soon.length, text: String(soon.length), tone: soon.length ? 'bad' : 'good' }, ...(lost.length ? [money(ctx, 'Expired, unused', expired)] : [])],
        chart: { type: 'donut', title: 'Cards by status', unit: 'count', data: [...countBy(all, c => String(c.status || 'Active')).entries()].map(([k, v]) => ({ name: k, value: v })) },
        table: { columns: [{ key: 'code', label: 'Code' }, { key: 'customer', label: 'Customer' }, { key: 'balance', label: 'Balance', type: 'money' }, { key: 'expiry', label: 'Expires', type: 'date' }], rows: (soon.length ? soon : live).slice(0, lim(ctx, 10)).map(c => ({ code: c.code, customer: c.customerName || '', balance: r2(num(c.balance)), expiry: iso(c.expiryDate) })) },
        sources: [src('gift_cards', all)], link: { label: 'Open Gift Cards', path: '/app/retail/gift-cards' },
      }, ctx);
    },
  },
  {
    name: 'controlled_register_summary', title: 'Controlled medicine register', perm: 'inventory', usesPeriod: true, needs: ['controlled_medicine_register'],
    description: 'Controlled medicine register: entries by type, quantity received/dispensed/destroyed in the period and the latest balance per medicine.',
    keywords: ['controlled medicine', 'controlled medicines', 'controlled drugs', 'controlled drug register', 'narcotics', 'narcotic register', 'psychotropic', 'dispensed controlled', 'controlled register'],
    boost: /\b(controlled (medicines?|drugs?|substances?|register)|narcotics?|psychotropic)\b/i,
    examples: ['controlled medicine register this month', 'how much controlled medicine was dispensed', 'controlled drugs balance', 'narcotic register'],
    run(ctx) {
      const t = 'controlled_register_summary', title = 'Controlled medicine register', all = ex(ctx, 'controlled_medicine_register');
      if (!all.length) return none(ctx, t, title, 'controlled-medicine entries');
      const rows = all.filter(r => r.date && inPeriod(new Date(toMs(r.date)), ctx.period));
      const sum = (ty: string) => rows.filter(r => r.entryType === ty).reduce((s, r) => s + num(r.quantity), 0);
      const latest = new Map<string, any>(); [...all].sort((a, b) => toMs(a.date) - toMs(b.date)).forEach(r => latest.set(r.medicineName, r));
      const bal = [...latest.values()].sort((a, b) => num(a.balanceAfter) - num(b.balanceAfter));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} register entr${rows.length === 1 ? 'y' : 'ies'} — received ${sum('Received')}, dispensed ${sum('Dispensed')}, destroyed ${sum('Destroyed')}, adjusted ${sum('Adjustment')}. ${bal.length} medicine(s) tracked; lowest balance: ${bal[0].medicineName} (${num(bal[0].balanceAfter)}).`,
        facts: [{ label: 'Entries', value: rows.length, text: String(rows.length) }, { label: 'Received', value: sum('Received'), text: String(sum('Received')), tone: 'good' }, { label: 'Dispensed', value: sum('Dispensed'), text: String(sum('Dispensed')) }, { label: 'Destroyed', value: sum('Destroyed'), text: String(sum('Destroyed')), tone: sum('Destroyed') ? 'bad' : 'neutral' }],
        table: { columns: [{ key: 'medicine', label: 'Medicine' }, { key: 'batch', label: 'Last batch' }, { key: 'balance', label: 'Balance', type: 'number' }, { key: 'date', label: 'Last entry', type: 'date' }], rows: bal.slice(0, lim(ctx, 10)).map(r => ({ medicine: r.medicineName, batch: r.batchNumber || '', balance: num(r.balanceAfter), date: iso(r.date) })) },
        warnings: ['Balances are the “balance after entry” typed on each register line, not recalculated from stock.'],
        period: ctx.period, sources: [src('controlled_medicine_register', all)], link: { label: 'Open Register', path: '/app/pharmacy/compliance' },
      }, ctx);
    },
  },
  {
    name: 'substitute_lookup', title: 'Medicine substitutes', perm: 'inventory', usesEntity: true, needs: ['medicine_substitutes'],
    description: 'Finds the generic name and substitute brands for a named medicine, or lists all brands of a generic.',
    keywords: ['alternatives to', 'alternative of', 'alternates of', 'alternatives of', 'substitute for', 'substitutes for', 'alternative for', 'alternative to', 'alternatives of', 'generic of', 'generic name of', 'same salt', 'equivalent of', 'badal', 'substitute', 'substitutes'],
    boost: /\b(substitutes?|alternatives?|equivalents?|same salt|generic (name )?of|badal)\b/i,
    examples: ['substitute for Panadol', 'what is the generic of Augmentin', 'alternatives to Brufen', 'Panadol ka substitute'],
    run(ctx) {
      const t = 'substitute_lookup', title = 'Medicine substitutes', all = ex(ctx, 'medicine_substitutes');
      if (!all.length) return none(ctx, t, title, 'medicines in the substitutes list');
      const q = norm(ctx.entity), words = q.split(' ').filter(w => w.length >= 3 && !/^(substitute|substitutes|alternative|alternatives|alternate|generic|name|what|which|for|the|and|any|medicine|medicines|equivalent|same|salt|badal|batao|koi|hai|ka|ki)$/.test(w));
      const hits = all.map(r => { const hay = norm(`${r.brandName} ${r.genericName} ${r.substitutes}`); return { r, score: words.filter(w => hay.includes(w)).length }; }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
      if (!hits.length) return mk(t, title, { ok: false, summary: `I could not find that medicine in your substitutes list (${all.length} medicines recorded). Add it in Pharmacy → Substitutes & generics.`, sources: [src('medicine_substitutes', all)] }, ctx);
      const top = hits[0].r, sameGeneric = all.filter(r => norm(r.genericName) === norm(top.genericName));
      const brands = [...new Set([...sameGeneric.map(r => r.brandName), ...String(top.substitutes || '').split(',').map(x => x.trim()).filter(Boolean)])].filter(b => norm(b) !== norm(top.brandName));
      return { ...mk(t, title, {
        summary: `${top.brandName} (${top.genericName}${top.strength ? `, ${top.strength}` : ''}${top.dosageForm ? `, ${top.dosageForm}` : ''}) can be substituted with: ${brands.length ? brands.join(', ') : 'no recorded substitutes'}.`,
        facts: [{ label: 'Generic', text: String(top.genericName) }, { label: 'Substitutes found', value: brands.length, text: String(brands.length), tone: brands.length ? 'good' : 'bad' }],
        table: { columns: [{ key: 'brand', label: 'Brand' }, { key: 'strength', label: 'Strength' }, { key: 'form', label: 'Form' }, { key: 'maker', label: 'Manufacturer' }], rows: sameGeneric.slice(0, lim(ctx, 10)).map(r => ({ brand: r.brandName, strength: r.strength || '', form: r.dosageForm || '', maker: r.manufacturer || '' })) },
        warnings: ['Substitution must be confirmed by a pharmacist or the prescribing doctor.'], sources: [src('medicine_substitutes', all)], link: { label: 'Open Substitutes', path: '/app/pharmacy/compliance' },
      }, ctx), entity: top.brandName };
    },
  },
  {
    name: 'delivery_summary', title: 'Delivery riders & areas', perm: 'pos', needs: ['restaurant_riders', 'restaurant_delivery_areas'],
    description: 'Delivery riders (available, on delivery, off duty), deliveries today and the delivery areas with their charges and minimum orders.',
    keywords: ['riders', 'rider', 'delivery riders', 'delivery boys', 'delivery areas', 'delivery charges', 'delivery charge', 'who is available for delivery', 'home delivery', 'delivery fee', 'rider kahan'],
    boost: /\b(riders?|delivery (boys?|areas?|charges?|fee|zones?)|home delivery)\b/i,
    examples: ['which riders are available', 'delivery areas and charges', 'how many deliveries today', 'delivery charge for each area'],
    run(ctx) {
      const t = 'delivery_summary', title = 'Delivery riders & areas', riders = ex(ctx, 'restaurant_riders'), areas = ex(ctx, 'restaurant_delivery_areas');
      if (!riders.length && !areas.length) return none(ctx, t, title, 'riders or delivery areas');
      const st = countBy(riders, r => String(r.status || 'Available')), today = riders.reduce((s, r) => s + num(r.deliveriesToday), 0);
      const act = areas.filter(a => (a.status || 'Active') === 'Active');
      return mk(t, title, {
        summary: `${riders.length} rider(s): ${[...st.entries()].map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ') || 'none'}; ${today} deliveries today. ${act.length} active delivery area(s)${act.length ? `, charges ${ctx.fmt(Math.min(...act.map(a => num(a.deliveryCharge))))} to ${ctx.fmt(Math.max(...act.map(a => num(a.deliveryCharge))))}` : ''}.`,
        facts: [{ label: 'Riders', value: riders.length, text: String(riders.length) }, { label: 'Available', value: st.get('Available') || 0, text: String(st.get('Available') || 0), tone: 'good' }, { label: 'On delivery', value: st.get('On delivery') || 0, text: String(st.get('On delivery') || 0) }, { label: 'Deliveries today', value: today, text: String(today) }, { label: 'Active areas', value: act.length, text: String(act.length) }],
        table: areas.length ? { columns: [{ key: 'area', label: 'Area' }, { key: 'charge', label: 'Charge', type: 'money' }, { key: 'min', label: 'Min. order', type: 'money' }, { key: 'mins', label: 'Minutes', type: 'number' }, { key: 'status', label: 'Status' }], rows: areas.slice(0, lim(ctx, 10)).map(a => ({ area: a.areaName, charge: r2(num(a.deliveryCharge)), min: r2(num(a.minimumOrder)), mins: num(a.estimatedMinutes), status: a.status || 'Active' })) } : undefined,
        sources: [src('restaurant_riders', riders), src('restaurant_delivery_areas', areas)], link: { label: 'Open Delivery', path: '/app/restaurant/delivery' },
      }, ctx);
    },
  },
  {
    name: 'workout_summary', title: 'Workout plans & exercises', perm: 'crm', needs: ['workout_plans', 'exercise_library'],
    description: 'Member workout plans (active, completed, by goal and trainer) and the size of the exercise library.',
    keywords: ['how many exercises', 'exercises in the library', 'exercises in library', 'how many workout plans', 'workout plans active', 'workout plans', 'workout plan', 'training plans', 'exercise library', 'exercises', 'trainer plans', 'members with plans', 'fitness plans', 'workout'],
    boost: /\b(workout plans?|training plans?|exercise library|fitness plans?)\b/i,
    examples: ['how many workout plans are active', 'workout plans by goal', 'which trainer has the most plans', 'how many exercises in the library'],
    run(ctx) {
      const t = 'workout_summary', title = 'Workout plans & exercises', plans = ex(ctx, 'workout_plans'), lib = ex(ctx, 'exercise_library');
      if (!plans.length && !lib.length) return none(ctx, t, title, 'workout plans or exercises');
      const goal = countBy(plans, p => String(p.goal || 'No goal')), trainer = countBy(plans, p => String(p.trainerName || 'No trainer')), active = plans.filter(p => p.status === 'Active');
      return mk(t, title, {
        summary: `${plans.length} workout plan(s) for ${new Set(plans.map(p => p.memberName)).size} member(s); ${active.length} active. Exercise library has ${lib.length} exercise(s) across ${new Set(lib.map(l => l.muscleGroup)).size} muscle group(s).${[...trainer.entries()].sort((a, b) => b[1] - a[1])[0] ? ` Busiest trainer: ${[...trainer.entries()].sort((a, b) => b[1] - a[1])[0][0]}.` : ''}`,
        facts: [{ label: 'Plans', value: plans.length, text: String(plans.length) }, { label: 'Active', value: active.length, text: String(active.length), tone: 'good' }, { label: 'Exercises in library', value: lib.length, text: String(lib.length) }],
        chart: goal.size ? { type: 'hbar', title: 'Plans by goal', unit: 'count', data: [...goal.entries()].map(([k, v]) => ({ name: k, value: v })) } : undefined,
        table: plans.length ? { columns: [{ key: 'plan', label: 'Plan' }, { key: 'member', label: 'Member' }, { key: 'goal', label: 'Goal' }, { key: 'trainer', label: 'Trainer' }, { key: 'status', label: 'Status' }], rows: plans.slice(0, lim(ctx, 10)).map(p => ({ plan: p.planName, member: p.memberName, goal: p.goal || '', trainer: p.trainerName || '', status: p.status || '' })) } : undefined,
        sources: [src('workout_plans', plans), src('exercise_library', lib)], link: { label: 'Open Workouts', path: '/app/gym/programs' },
      }, ctx);
    },
  },
  {
    name: 'package_balances_summary', title: 'Service package balances', perm: 'crm', needs: ['package_balances', 'service_packages'],
    description: 'Prepaid service packages: sessions owed to customers, packages nearly finished or expiring, and value sold.',
    keywords: ['sessions are owed', 'how many sessions', 'sessions owed to customers', 'owed to customers', 'sessions owed', 'package balance', 'package balances', 'sessions left', 'session balance', 'sessions remaining', 'prepaid packages', 'service packages', 'packages sold', 'package expiring', 'sessions owed'],
    boost: /\b(package balances?|sessions? (left|remaining|owed)|prepaid packages?|service packages?)\b/i,
    examples: ['how many sessions are owed to customers', 'which packages are expiring', 'package balances', 'customers with sessions left'],
    run(ctx) {
      const t = 'package_balances_summary', title = 'Service package balances', bal = ex(ctx, 'package_balances'), defs = ex(ctx, 'service_packages');
      if (!bal.length && !defs.length) return none(ctx, t, title, 'service packages');
      const act = bal.filter(b => b.status === 'Active'), owed = act.reduce((s, b) => s + packageRemaining(b), 0);
      const soon = act.filter(b => b.expiryDate && toMs(b.expiryDate) >= ctx.now.getTime() && toMs(b.expiryDate) < ctx.now.getTime() + 14 * DAY && packageRemaining(b) > 0).sort((a, b) => toMs(a.expiryDate) - toMs(b.expiryDate));
      const sold = r2(bal.reduce((s, b) => s + num(b.pricePaid), 0)), nearly = act.filter(b => packageRemaining(b) === 1);
      return mk(t, title, {
        summary: `${act.length} active package(s) with ${owed} session(s) still owed to customers; ${soon.length} expire within 14 days with sessions unused; ${nearly.length} have only one session left. Packages sold are worth ${ctx.fmt(sold)}. ${defs.length} package type(s) defined.`,
        facts: [{ label: 'Active packages', value: act.length, text: String(act.length), tone: 'good' }, { label: 'Sessions owed', value: owed, text: String(owed) }, { label: 'Expiring in 14 days', value: soon.length, text: String(soon.length), tone: soon.length ? 'bad' : 'good' }, money(ctx, 'Packages sold (value)', sold)],
        table: { columns: [{ key: 'customer', label: 'Customer' }, { key: 'package', label: 'Package' }, { key: 'left', label: 'Left', type: 'number' }, { key: 'expiry', label: 'Expires', type: 'date' }], rows: (soon.length ? soon : act).slice(0, lim(ctx, 10)).map(b => ({ customer: b.customerName, package: b.packageName, left: packageRemaining(b), expiry: iso(b.expiryDate) })) },
        sources: [src('package_balances', bal), src('service_packages', defs)], link: { label: 'Open Packages', path: '/app/gym/programs' },
      }, ctx);
    },
  },
  {
    name: 'work_centers_summary', title: 'Work centers & routings', perm: 'inventory', needs: ['work_centers', 'routings'],
    description: 'Work centers/machines by status (running, idle, maintenance, breakdown), hourly capacity and cost, and the routings defined.',
    keywords: ['work center', 'work centers', 'work centre', 'work centres', 'machines', 'machine status', 'machine breakdown', 'routing', 'routings', 'production capacity', 'capacity per hour', 'machines down'],
    boost: /\b(work ?cent(er|re)s?|machines?|routings?|production capacity)\b/i,
    examples: ['which machines are down', 'work center status', 'production capacity per hour', 'how many routings do we have'],
    run(ctx) {
      const t = 'work_centers_summary', title = 'Work centers & routings', wc = ex(ctx, 'work_centers'), rt = ex(ctx, 'routings');
      if (!wc.length && !rt.length) return none(ctx, t, title, 'work centers or routings');
      const st = countBy(wc, w => String(w.status || 'Running')), down = wc.filter(w => w.status === 'Breakdown' || w.status === 'Maintenance');
      const cap = wc.filter(w => w.status !== 'Breakdown').reduce((s, w) => s + num(w.capacityPerHour), 0);
      return mk(t, title, {
        summary: `${wc.length} work center(s): ${[...st.entries()].map(([k, v]) => `${v} ${k.toLowerCase()}`).join(', ') || 'none'}. Usable capacity ${cap} units/hour. ${rt.length} routing(s) defined${down.length ? `; down: ${down.map(d => d.name).join(', ')}` : ''}.`,
        facts: [{ label: 'Work centers', value: wc.length, text: String(wc.length) }, { label: 'Running', value: st.get('Running') || 0, text: String(st.get('Running') || 0), tone: 'good' }, { label: 'Down / maintenance', value: down.length, text: String(down.length), tone: down.length ? 'bad' : 'good' }, { label: 'Capacity / hour', value: cap, text: String(cap) }, { label: 'Routings', value: rt.length, text: String(rt.length) }],
        chart: st.size ? { type: 'donut', title: 'Work centers by status', unit: 'count', data: [...st.entries()].map(([k, v]) => ({ name: k, value: v })) } : undefined,
        table: wc.length ? { columns: [{ key: 'name', label: 'Work center' }, { key: 'type', label: 'Type' }, { key: 'cap', label: 'Capacity / hr', type: 'number' }, { key: 'cost', label: 'Cost / hr', type: 'money' }, { key: 'status', label: 'Status' }], rows: wc.slice(0, lim(ctx, 10)).map(w => ({ name: w.name, type: w.centerType || '', cap: num(w.capacityPerHour), cost: r2(num(w.hourlyCost)), status: w.status || '' })) } : undefined,
        sources: [src('work_centers', wc), src('routings', rt)], link: { label: 'Open Planning', path: '/app/manufacturing/planning' },
      }, ctx);
    },
  },
  {
    name: 'mrp_shortages', title: 'Material requirements (MRP)', perm: 'inventory', needs: ['boms', 'production_orders'],
    description: 'Materials needed by open production orders compared with stock: what is short and what it would cost to buy.',
    keywords: ['enough raw materials', 'raw materials for production', 'materials for production', 'enough materials', 'raw materials enough', 'mrp', 'material requirement', 'material requirements', 'material shortage', 'material shortages', 'raw material shortage', 'raw materials needed', 'materials needed', 'what to buy for production', 'short of material', 'kaccha maal', 'raw material kam'],
    boost: /\b(mrp|material (requirements?|shortages?)|raw materials?|kaccha maal)\b/i,
    examples: ['do we have enough raw materials for production', 'material shortages', 'MRP', 'what materials do we need to buy for open orders'],
    run(ctx) {
      const t = 'mrp_shortages', title = 'Material requirements (MRP)', boms = ex(ctx, 'boms'), orders = ex(ctx, 'production_orders');
      if (!boms.length && !orders.length) return none(ctx, t, title, 'recipes (BOMs) or production orders');
      const r = mrp(boms as any, orders as any, ctx.data.products as any);
      if (!r.rows.length) return mk(t, title, { summary: `No open production order needs materials right now (${boms.length} recipe(s), ${orders.length} order(s) in total).`, facts: [{ label: 'Open orders', value: r.openOrders, text: String(r.openOrders) }], sources: [src('boms', boms), src('production_orders', orders)] }, ctx);
      return mk(t, title, {
        summary: `${r.openOrders} open production order(s) need ${r.rows.length} material(s); ${r.short.length} ${r.short.length === 1 ? 'is' : 'are'} short. ${r.short[0] ? `Biggest shortage: ${r.short[0].material} (${r.short[0].shortage} ${r.short[0].unit}).` : 'Stock covers everything.'} Buying the shortage would cost about ${ctx.fmt(r.totalBuyCost)}.`,
        facts: [{ label: 'Open orders', value: r.openOrders, text: String(r.openOrders) }, { label: 'Materials short', value: r.short.length, text: String(r.short.length), tone: r.short.length ? 'bad' : 'good' }, money(ctx, 'Cost to buy shortage', r.totalBuyCost, r.totalBuyCost ? 'bad' : 'neutral')],
        table: { columns: [{ key: 'material', label: 'Material' }, { key: 'unit', label: 'Unit' }, { key: 'required', label: 'Required', type: 'number' }, { key: 'inStock', label: 'In stock', type: 'number' }, { key: 'shortage', label: 'Short', type: 'number' }, { key: 'buyCost', label: 'Cost to buy', type: 'money' }], rows: r.rows.slice(0, lim(ctx, 10)).map(({ materialId: _m, orders: _o, ...x }) => x) },
        sources: [src('boms', boms), src('production_orders', orders), src('products', ctx.data.products)], link: { label: 'Open Planning', path: '/app/manufacturing/planning' },
      }, ctx);
    },
  },
  {
    name: 'boq_summary', title: 'Bills of quantities', perm: 'expenses', needs: ['boqs'],
    description: 'BOQs by project and status: number of BOQs, approved contract value and what is waiting for approval.',
    keywords: ['boq', 'boqs', 'bill of quantities', 'bills of quantities', 'quantity surveying', 'project estimate', 'project boq', 'contract value'],
    boost: /\b(boqs?|bills? of quantit(y|ies))\b/i,
    examples: ['show my BOQs', 'approved BOQ value by project', 'how many BOQs are pending approval', 'bill of quantities summary'],
    run(ctx) {
      const t = 'boq_summary', title = 'Bills of quantities', all = ex(ctx, 'boqs');
      if (!all.length) return none(ctx, t, title, 'BOQs');
      const by = new Map<string, { n: number; v: number }>(); all.forEach(b => { const k = String(b.projectName || 'No project'); const c = by.get(k) || { n: 0, v: 0 }; c.n++; c.v += num(b.totalAmount); by.set(k, c); });
      const appr = r2(all.filter(b => b.status === 'Approved').reduce((s, b) => s + num(b.totalAmount), 0)), pend = all.filter(b => b.status === 'Submitted');
      return mk(t, title, {
        summary: `${all.length} BOQ(s) across ${by.size} project(s); approved value ${ctx.fmt(appr)}; ${pend.length} waiting for approval (${ctx.fmt(r2(pend.reduce((s, b) => s + num(b.totalAmount), 0)))}).`,
        facts: [{ label: 'BOQs', value: all.length, text: String(all.length) }, money(ctx, 'Approved value', appr, 'good'), { label: 'Waiting approval', value: pend.length, text: String(pend.length) }, { label: 'Projects', value: by.size, text: String(by.size) }],
        chart: { type: 'hbar', title: 'BOQ value by project', data: [...by.entries()].sort((a, b) => b[1].v - a[1].v).slice(0, 8).map(([k, v]) => ({ name: k, value: r2(v.v) })) },
        table: { columns: [{ key: 'project', label: 'Project' }, { key: 'title', label: 'BOQ' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total', type: 'money' }], rows: [...all].sort((a, b) => num(b.totalAmount) - num(a.totalAmount)).slice(0, lim(ctx, 10)).map(b => ({ project: b.projectName, title: b.title, status: b.status, total: r2(num(b.totalAmount)) })) },
        sources: [src('boqs', all)], link: { label: 'Open BOQ', path: '/app/construction/site' },
      }, ctx);
    },
  },
  {
    name: 'site_reports_summary', title: 'Daily site reports', perm: 'expenses', usesPeriod: true, needs: ['site_reports'],
    description: 'Daily site reports: number of reports, worker-days, safety incidents, delays and issues reported.',
    keywords: ['site report', 'site reports', 'daily report', 'daily reports', 'safety incident', 'safety incidents', 'worker days', 'workers on site', 'site issues', 'site delays', 'accidents on site'],
    boost: /\b(site reports?|safety incidents?|workers on site|site (issues|delays)|accidents?)\b/i,
    examples: ['site reports this month', 'any safety incidents', 'how many workers were on site', 'which sites reported issues'],
    run(ctx) {
      const t = 'site_reports_summary', title = 'Daily site reports', all = ex(ctx, 'site_reports');
      if (!all.length) return none(ctx, t, title, 'site reports');
      const rows = all.filter(r => r.date && inPeriod(new Date(toMs(r.date)), ctx.period));
      if (!rows.length) return empty(t, title, 'site reports', ctx);
      const inc = rows.reduce((s, r) => s + num(r.safetyIncidents), 0), wd = rows.reduce((s, r) => s + num(r.workersPresent), 0), issues = rows.filter(r => String(r.issues || '').trim());
      const by = countBy(rows, r => String(r.projectName || 'Unknown'));
      return mk(t, title, {
        summary: `${ctx.period.label}: ${rows.length} site report(s) from ${by.size} site(s); ${wd} worker-days; ${inc} safety incident(s); ${issues.length} report(s) mention issues or delays.`,
        facts: [{ label: 'Reports', value: rows.length, text: String(rows.length) }, { label: 'Worker-days', value: wd, text: String(wd) }, { label: 'Safety incidents', value: inc, text: String(inc), tone: inc ? 'bad' : 'good' }, { label: 'Reports with issues', value: issues.length, text: String(issues.length), tone: issues.length ? 'bad' : 'good' }],
        table: { columns: [{ key: 'date', label: 'Date', type: 'date' }, { key: 'site', label: 'Site' }, { key: 'workers', label: 'Workers', type: 'number' }, { key: 'incidents', label: 'Incidents', type: 'number' }, { key: 'issues', label: 'Issues / delays' }], rows: (issues.length ? issues : rows).sort((a, b) => toMs(b.date) - toMs(a.date)).slice(0, lim(ctx, 10)).map(r => ({ date: iso(r.date), site: r.projectName, workers: num(r.workersPresent), incidents: num(r.safetyIncidents), issues: String(r.issues || '').slice(0, 80) })) },
        period: ctx.period, sources: [src('site_reports', all)], link: { label: 'Open Site Reports', path: '/app/construction/site' },
      }, ctx);
    },
  },
  {
    name: 'ipc_summary', title: 'IPC billing & variations', perm: 'expenses', needs: ['ipc_certificates', 'variation_orders'],
    description: 'Progress certificates (IPC): amount certified, retention held, net payable still awaiting payment, plus approved and pending variation orders.',
    keywords: ['ipc', 'ipcs', 'payment certificate', 'payment certificates', 'interim payment', 'retention', 'retention money', 'retention held', 'variation order', 'variation orders', 'net payable', 'certified amount', 'progress billing'],
    boost: /\b(ipcs?|retention (money|held)?|payment certificates?|interim payment|variation orders?|progress billing)\b/i,
    examples: ['how much retention are we holding', 'IPC summary', 'which IPCs are unpaid', 'approved variation orders', 'amount certified to date'],
    run(ctx) {
      const t = 'ipc_summary', title = 'IPC billing & variations', ipc = ex(ctx, 'ipc_certificates'), vo = ex(ctx, 'variation_orders');
      if (!ipc.length && !vo.length) return none(ctx, t, title, 'IPCs or variation orders');
      const real = ipc.filter(i => i.status !== 'Draft'), cert = r2(real.reduce((s, i) => s + num(i.thisCertificate), 0)), ret = r2(real.reduce((s, i) => s + num(i.retention), 0));
      const unpaid = ipc.filter(i => i.status === 'Certified'), owed = r2(unpaid.reduce((s, i) => s + num(i.netPayable), 0));
      const voA = r2(vo.filter(v => v.status === 'Approved').reduce((s, v) => s + num(v.amount), 0)), voP = r2(vo.filter(v => v.status === 'Proposed').reduce((s, v) => s + num(v.amount), 0));
      return mk(t, title, {
        summary: `${ipc.length} IPC(s): ${ctx.fmt(cert)} certified (not draft), retention held ${ctx.fmt(ret)}, ${ctx.fmt(owed)} net payable still awaiting payment on ${unpaid.length} certificate(s). Variation orders: ${ctx.fmt(voA)} approved, ${ctx.fmt(voP)} proposed.`,
        facts: [{ label: 'IPCs', value: ipc.length, text: String(ipc.length) }, money(ctx, 'Certified', cert), money(ctx, 'Retention held', ret), money(ctx, 'Awaiting payment', owed, owed ? 'bad' : 'good'), money(ctx, 'Variations approved', voA, 'good'), money(ctx, 'Variations proposed', voP)],
        table: ipc.length ? { columns: [{ key: 'ipc', label: 'IPC' }, { key: 'project', label: 'Project' }, { key: 'cert', label: 'This certificate', type: 'money' }, { key: 'ret', label: 'Retention', type: 'money' }, { key: 'net', label: 'Net payable', type: 'money' }, { key: 'status', label: 'Status' }], rows: [...ipc].sort((a, b) => toMs(b.periodTo) - toMs(a.periodTo)).slice(0, lim(ctx, 10)).map(i => ({ ipc: i.ipcNumber, project: i.projectName, cert: r2(num(i.thisCertificate)), ret: r2(num(i.retention)), net: r2(num(i.netPayable)), status: i.status })) } : undefined,
        sources: [src('ipc_certificates', ipc), src('variation_orders', vo)], link: { label: 'Open IPC Billing', path: '/app/construction/site' },
      }, ctx);
    },
  },
];
