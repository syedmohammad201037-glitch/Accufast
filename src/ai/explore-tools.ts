import type { ToolDef, ToolContext, Fact } from './types';
import { toDate } from '../lib/utils';
import { mk, fail, src } from './tools';
import { num, r2 } from './finance';
import { getRows } from './data';
import { COLLECTIONS, ALL_COLLECTION_NAMES, EXCLUDED, LEGACY, SENSITIVE_KEY, resolveCollection, excludedMention, type CollectionInfo } from './collections';

const AMOUNT_FIELDS = ['totalAmount', 'total', 'amount', 'balance', 'totalNetPayable', 'budgetAmount', 'basicSalary', 'stockLevel', 'totalRefundAmount', 'netPay', 'cost', 'price', 'value'];
const dateOf = (r: any) => r.date ?? r.createdAt ?? r.timestamp ?? r.processingDate;
const canRead = (ctx: ToolContext, info: CollectionInfo) => !ctx.canUse || ctx.canUse(info.perm);
const readable = (ctx: ToolContext, info: CollectionInfo) => canRead(ctx, info) && !ctx.data.unavailable.includes(info.name);

const STOP = new Set(['how', 'many', 'count', 'list', 'show', 'all', 'recent', 'latest', 'number', 'the', 'of', 'do', 'i', 'have', 'we', 'me', 'my', 'are', 'there', 'in', 'records', 'record', 'kitne', 'kitni', 'hain', 'hai', 'total', 'database', 'for', 'from', 'with', 'by', 'to', 'about', 'on', 'and', 'that', 'which', 'any', 'give', 'tell', 'what', 'ka', 'ki', 'ke', 'ko', 'se', 'wale', 'wali', 'dikhao', 'batao', 'search', 'find', 'everywhere', 'anywhere', 'everything', 'anything', 'data', 'talash', 'dhoondo', 'dhundo', 'is', 'a', 'an', 'it', 'across', 'every', 'each', 'whole', 'entire', 'through']);
const ALIAS_WORDS = new Set(COLLECTIONS.flatMap(c => [...c.aliases, c.name.toLowerCase()]).flatMap(a => a.split(/\s+/)));
const words = (text: string, dropAliases: boolean) => text.toLowerCase().replace(/[^a-z0-9\s@.\-]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !/^\d{1,2}$/.test(w) && (!dropAliases || !ALIAS_WORDS.has(w)));

/** Remove secrets before anything is shown. */
function clean(row: any) {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(row)) if (!SENSITIVE_KEY.test(k) && typeof v !== 'function') out[k] = v;
  return out;
}
const labelOf = (r: any) => String(r.name ?? r.title ?? r.invoiceNumber ?? r.billNumber ?? r.entryNumber ?? r.payrollNumber ?? r.reference ?? r.description ?? r.customerName ?? r.supplierName ?? r.sku ?? r.id ?? '').slice(0, 80);
const amountOf = (r: any) => { for (const f of AMOUNT_FIELDS) if (typeof r[f] === 'number') return { f, v: r[f] }; return null; };
const iso = (r: any) => { const d = dateOf(r); if (!d) return ''; const x = toDate(d); return Number.isFinite(x.getTime()) ? x.toISOString() : ''; };
const jsonLower = (r: any) => { try { return JSON.stringify(clean(r)).toLowerCase(); } catch { return ''; } };

/* ───────── explore one collection ───────── */
const EXPLORER: ToolDef = {
  name: 'data_explorer', title: 'Database explorer', perm: 'reports', usesEntity: true,
  boost: /\b(how many|count|number of|kitne|kitni|list all|all records|show all|records)\b/i,
  needsFor: (text) => { const c = resolveCollection(text); return c ? [c.name] : []; },
  description: 'Counts, totals and lists records from ANY accounting collection (sales, bills, payments, stock movements, journal, audit logs, employees, fixed assets, warehouses, projects …).',
  keywords: ['how many', 'count', 'list', 'records', 'show all', 'number of', 'kitne', 'kitni', 'audit log', 'stock movements', 'warehouses', 'branches', 'departments', 'attendance', 'payments list'],
  examples: ['how many sales invoices do I have', 'list recent payments', 'show audit logs', 'count of employees', 'kitne products hain', 'list stock movements'],
  run(ctx) {
    const t = 'data_explorer', title = 'Database explorer';
    const text = ctx.entity || '';
    const info = resolveCollection(text);
    if (!info) {
      const ex = excludedMention(text);
      if (ex) return fail(t, title, `I don't read “${ex.name}” on purpose (${ex.reason}).`, ctx);
      return fail(t, title, `I couldn't tell which records you mean. Try “how many sales invoices”, “list recent payments”, “count of employees” or “kitne products hain”. Ask “what databases can you access” to see everything I can open.`, ctx);
    }
    if (!canRead(ctx, info)) return fail(t, title, `Your role does not have access to ${info.title.toLowerCase()}, so I can't open it.`, ctx);
    if (ctx.data.unavailable.includes(info.name)) return fail(t, title, `${info.title} could not be read (database permissions or connection), so I can't answer.`, ctx);
    if (!ctx.data.loaded.includes(info.name)) return fail(t, title, `${info.title} was not loaded; please ask again.`, ctx);
    let rows = getRows(ctx.data, info.name);
    const w = words(text, true);
    if (w.length) rows = rows.filter(r => { const j = jsonLower(r); return w.every(x => j.includes(x)); });
    const dated = rows.filter(r => dateOf(r)).map(r => ({ r, d: toDate(dateOf(r)) })).filter(x => Number.isFinite(x.d.getTime()));
    const sums = AMOUNT_FIELDS.filter(f => rows.some(r => typeof r[f] === 'number')).slice(0, 3).map(f => ({ f, v: r2(rows.reduce((s, r) => s + num(r[f]), 0)) }));
    const ordered = dated.length ? dated.sort((a, b) => b.d.getTime() - a.d.getTime()).map(x => x.r) : rows;
    const sample = ordered.slice(0, Math.max(ctx.limit, 10)).map(clean);
    const cols = (sample[0] ? Object.keys(sample[0]).filter(k => ['string', 'number', 'boolean'].includes(typeof sample[0][k]) && k !== 'id' && !/tenant/i.test(k)) : []).slice(0, 6);
    const facts: Fact[] = [{ label: 'Records', value: rows.length, text: String(rows.length) }, ...sums.map(s => ({ label: `Sum of ${s.f}`, value: s.v, text: ctx.fmt(s.v) }))];
    if (dated.length) { const ds = dated.map(x => x.d.getTime()); facts.push({ label: 'Date range', text: `${new Date(Math.min(...ds)).toLocaleDateString('en-GB')} – ${new Date(Math.max(...ds)).toLocaleDateString('en-GB')}` }); }
    return mk(t, title, {
      summary: `${info.title}: ${rows.length} record(s)${w.length ? ` matching “${w.join(' ')}”` : ''}.${sums[0] ? ` Sum of ${sums[0].f}: ${ctx.fmt(sums[0].v)}.` : ''}${sample.length ? ` Showing the ${sample.length} most recent.` : ''}`,
      facts, table: sample.length ? { columns: cols.map(c => ({ key: c, label: c })), rows: sample.map(r => Object.fromEntries(cols.map(c => [c, r[c]]))) } : undefined,
      sources: [{ collection: info.name, count: getRows(ctx.data, info.name).length }],
    }, ctx);
  },
};

/* ───────── search across EVERY collection ───────── */
const SEARCH: ToolDef = {
  name: 'global_search', title: 'Search everything', perm: 'reports', usesEntity: true, needs: 'all',
  boost: /\b(search|find|look up|dhoondo|dhundo|talash)\b.*\b(everywhere|anywhere|all|everything|anything|database)\b|\b(everything|anything) (about|on|for)\b/i,
  description: 'Searches every accessible collection for a name, number, reference or phrase and shows where it appears.',
  keywords: ['search everywhere', 'search all', 'find anything', 'anything about', 'everything about', 'global search', 'search the database', 'search everything', 'talash', 'dhoondo', 'dhundo', 'where does', 'appears in'],
  examples: ['search everywhere for Bilal', 'find everything about INV-1024', 'anything about ABC Traders', 'search the database for rent', 'Ali ko sab jagah dhoondo'],
  run(ctx) {
    const t = 'global_search', title = 'Search everything';
    const w = words(ctx.entity || '', false);
    if (!w.length) return fail(t, title, 'Tell me what to search for — a name, invoice/bill number, reference or phrase (e.g. “search everywhere for Bilal”).', ctx);
    const hits: { info: CollectionInfo; rows: any[] }[] = [];
    let searched = 0, skipped = 0, total = 0;
    for (const info of COLLECTIONS) {
      if (!readable(ctx, info) || !ctx.data.loaded.includes(info.name)) { skipped++; continue; }
      searched++;
      const all = getRows(ctx.data, info.name); total += all.length;
      const m = all.filter(r => { const j = jsonLower(r); return w.every(x => j.includes(x)); });
      if (m.length) hits.push({ info, rows: m });
    }
    hits.sort((a, b) => b.rows.length - a.rows.length);
    const count = hits.reduce((s, h) => s + h.rows.length, 0);
    const sources = [{ collection: `${searched} collections searched`, count: total }];
    if (!hits.length) return mk(t, title, { summary: `Nothing found for “${w.join(' ')}” in ${searched} collection(s) (${total} records).${skipped ? ` ${skipped} collection(s) were not searched (no access or unreadable).` : ''}`, facts: [{ label: 'Matches', value: 0, text: '0' }], sources }, ctx);
    const rows = hits.flatMap(h => h.rows.slice(0, 5).map(r => { const a = amountOf(r); return { collection: h.info.title, record: labelOf(r), date: iso(r), amount: a ? r2(a.v) : undefined }; })).slice(0, 30);
    return mk(t, title, {
      summary: `“${w.join(' ')}” appears in ${count} record(s) across ${hits.length} collection(s). Most: ${hits[0].info.title} (${hits[0].rows.length}).${skipped ? ` ${skipped} collection(s) were not searched (no access or unreadable).` : ''}`,
      facts: [{ label: 'Matching records', value: count, text: String(count) }, { label: 'Collections with matches', value: hits.length, text: String(hits.length) }, { label: 'Collections searched', value: searched, text: String(searched) }],
      chart: { type: 'hbar', title: 'Matches by collection', unit: 'count', data: hits.slice(0, 10).map(h => ({ name: h.info.title, value: h.rows.length })) },
      table: { columns: [{ key: 'collection', label: 'Collection' }, { key: 'record', label: 'Record' }, { key: 'date', label: 'Date', type: 'date' }, { key: 'amount', label: 'Amount', type: 'money' }], rows },
      warnings: ['Search needs every word to appear in the same record. Only the first 5 records per collection are listed.'],
      sources,
    }, ctx);
  },
};

/* ───────── what can the AI see? ───────── */
const OVERVIEW: ToolDef = {
  name: 'database_overview', title: 'Database overview', perm: 'reports', needs: 'all',
  boost: /\b(what|which)\b.*\b(data|databases?|collections?)\b|\baccess to\b|\bevery database\b|\ball databases\b/i,
  description: 'Lists every database/collection the AI can read, how many records each holds, and which are off-limits and why.',
  keywords: ['what data', 'what databases', 'which databases', 'databases can you', 'can you access', 'what collections', 'which collections', 'all databases', 'every database', 'collections', 'what can you access', 'access to', 'kitna data', 'database overview', 'record counts', 'how big is my database', 'what do you have access'],
  examples: ['what databases can you access', 'give me an overview of all my data', 'how many records in each collection', 'do you have access to everything', 'kitna data hai database mein'],
  run(ctx) {
    const t = 'database_overview', title = 'Database overview';
    const rows = COLLECTIONS.map(info => {
      const ok = ctx.data.loaded.includes(info.name);
      const status = !canRead(ctx, info) ? 'No access (your role)'
        : ctx.data.unavailable.includes(info.name) || !ok ? (LEGACY.has(info.name) ? 'Not in use (legacy name)' : 'Cannot read (permissions/connection)')
        : 'Readable';
      return { group: info.group, collection: info.title, name: info.name, records: status === 'Readable' ? getRows(ctx.data, info.name).length : undefined, status };
    });
    const ok = rows.filter(r => r.status === 'Readable'), total = ok.reduce((s, r) => s + (r.records || 0), 0), empty = ok.filter(r => !r.records).length;
    const blocked = rows.filter(r => r.status !== 'Readable' && !r.status.startsWith('Not in use')).length;
    const unused = rows.filter(r => r.status.startsWith('Not in use')).length;
    return mk(t, title, {
      summary: `I can read ${ok.length} of ${rows.length} collections (${total} records in total, ${empty} of them empty).${unused ? ` ${unused} legacy name(s) are not in use.` : ''} ${blocked ? `${blocked} are blocked for your role or unreadable. ` : ''}${Object.keys(EXCLUDED).length} more are excluded on purpose (secrets, private chat, health records, system config). I only ever read — I never change data.`,
      facts: [{ label: 'Readable collections', value: ok.length, text: String(ok.length) }, { label: 'Total records', value: total, text: total.toLocaleString() }, { label: 'Empty collections', value: empty, text: String(empty) }, { label: 'Blocked / unreadable', value: blocked, text: String(blocked), tone: blocked ? 'bad' : 'good' }],
      chart: { type: 'hbar', title: 'Records per collection (top 10)', unit: 'count', data: [...ok].sort((a, b) => (b.records || 0) - (a.records || 0)).slice(0, 10).map(r => ({ name: r.collection, value: r.records || 0 })) },
      table: { columns: [{ key: 'group', label: 'Group' }, { key: 'collection', label: 'Collection' }, { key: 'records', label: 'Records', type: 'number' }, { key: 'status', label: 'Status' }], rows },
      warnings: [`Not accessible by design: ${Object.entries(EXCLUDED).map(([k, v]) => `${k} (${v})`).join('; ')}.`],
      sources: [{ collection: `${ALL_COLLECTION_NAMES.length} collections`, count: total }],
    }, ctx);
  },
};

export const EXPLORE_TOOLS: ToolDef[] = [OVERVIEW, SEARCH, EXPLORER];
void src;
