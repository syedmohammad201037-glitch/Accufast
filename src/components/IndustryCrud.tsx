import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Search, Trash2, Pencil, X, Save } from 'lucide-react';
import { collection, deleteDoc, doc, onSnapshot, query, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { formatCurrency, generateSecureCode, cn } from '../lib/utils';
import ScrollArrows from './ScrollArrows';

export type FieldType = 'text' | 'number' | 'money' | 'date' | 'select' | 'textarea' | 'lines';
export interface LineField { key: string; label: string; type?: 'text' | 'number' | 'money'; default?: any }
export interface Field {
  key: string; label: string; type?: FieldType; options?: string[]; required?: boolean; placeholder?: string;
  default?: any; hint?: string; wide?: boolean; lines?: LineField[]; readOnly?: boolean;
}
export interface Column { key: string; label: string; type?: 'text' | 'money' | 'number' | 'date' | 'badge' | 'count'; align?: 'right' }
export interface RowActionApi { save: (patch: Record<string, any>) => Promise<void> }
export interface RowAction {
  label: string;
  prompt?: { label: string; type?: 'number' | 'text'; min?: number };
  show?: (row: any) => boolean;
  /** return a message to show as a success toast */
  run: (row: any, input: string | number | undefined, api: RowActionApi) => Promise<string | void>;
}
export interface SummaryCard { label: string; value: string | number; tone?: 'good' | 'bad' | 'neutral' }

interface Props {
  collectionName: string;
  title: string;
  subtitle?: string;
  icon: React.ElementType;
  idPrefix: string;
  fields: Field[];
  columns: Column[];
  searchKeys: string[];
  /** a select/status field that gets a filter dropdown */
  filterField?: string;
  summary?: (rows: any[], fmt: (n: number) => string) => SummaryCard[];
  /** derive saved values (totals, balances…) from the form values */
  compute?: (values: Record<string, any>, existing?: Record<string, any>) => Record<string, any>;
  rowActions?: RowAction[];
  newLabel?: string;
  emptyText?: string;
  defaultSort?: { key: string; dir: 'asc' | 'desc' };
  /** hide the page header (when several lists share a tabbed page) */
  compact?: boolean;
}

const toneCls = (t?: string) => (t === 'good' ? 'text-emerald-600' : t === 'bad' ? 'text-rose-600' : 'text-text-main');
const fmtDate = (v: any) => { if (!v) return '—'; const d = v?.toDate ? v.toDate() : new Date(v); return Number.isFinite(d.getTime()) ? d.toLocaleDateString('en-GB') : String(v); };
const inputCls = 'w-full px-3 py-2 rounded-xl bg-bg-alt border border-border-subtle text-sm text-text-main focus:outline-none focus:ring-2 focus:ring-brand-primary/30';

export default function IndustryCrud(p: Props) {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [editing, setEditing] = useState<any | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Record<string, any>>({});
  const [saving, setSaving] = useState(false);
  const [action, setAction] = useState<{ a: RowAction; row: any } | null>(null);
  const [actionInput, setActionInput] = useState('');
  const fmt = (n: number) => formatCurrency(n, tenant?.currency);

  useEffect(() => {
    if (!tenant?.id) return;
    setLoading(true);
    const unsub = onSnapshot(query(collection(db, 'tenants', tenant.id, p.collectionName)), snap => {
      setRows(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter((r: any) => !r.isDeleted));
      setLoading(false);
    }, err => { console.error(`Error reading ${p.collectionName}:`, err); setLoading(false); });
    return () => unsub();
  }, [tenant?.id, p.collectionName]);

  const filterOptions = useMemo(() => (p.filterField ? Array.from(new Set(rows.map(r => r[p.filterField!]).filter(Boolean))) : []), [rows, p.filterField]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = rows.filter(r => (filter === 'all' || r[p.filterField || ''] === filter) && (!q || p.searchKeys.some(k => String(r[k] ?? '').toLowerCase().includes(q))));
    const s = p.defaultSort;
    if (s) list = [...list].sort((a, b) => (String(a[s.key] ?? '') < String(b[s.key] ?? '') ? -1 : 1) * (s.dir === 'desc' ? -1 : 1));
    return list;
  }, [rows, search, filter, p.filterField, p.searchKeys, p.defaultSort]);

  const blank = () => Object.fromEntries(p.fields.map(f => [f.key, f.default !== undefined ? (Array.isArray(f.default) ? JSON.parse(JSON.stringify(f.default)) : f.default) : f.type === 'lines' ? [] : f.type === 'select' ? (f.options?.[0] ?? '') : '']));
  const openNew = () => { setEditing(null); setForm(blank()); setOpen(true); };
  const openEdit = (r: any) => { setEditing(r); setForm({ ...blank(), ...Object.fromEntries(p.fields.map(f => [f.key, r[f.key] ?? blank()[f.key]])) }); setOpen(true); };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    for (const f of p.fields) {
      const v = form[f.key];
      if (f.required && (v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length))) { addToast?.(`${f.label} is required`, 'error'); return; }
    }
    const values: Record<string, any> = {};
    for (const f of p.fields) {
      const v = form[f.key];
      if (f.type === 'number' || f.type === 'money') values[f.key] = v === '' || v === undefined ? 0 : Number(v);
      else if (f.type === 'lines') values[f.key] = (v || []).map((l: any) => Object.fromEntries((f.lines || []).map(lf => [lf.key, lf.type === 'number' || lf.type === 'money' ? Number(l[lf.key]) || 0 : (l[lf.key] ?? '')])));
      else values[f.key] = v ?? '';
    }
    if ([...Object.values(values)].some(v => typeof v === 'number' && !Number.isFinite(v))) { addToast?.('A number is not valid', 'error'); return; }
    setSaving(true);
    try {
      const id = editing?.id || generateSecureCode(p.idPrefix, 6);
      const payload: Record<string, any> = { ...values, ...(p.compute ? p.compute(values, editing || undefined) : {}), id, updatedAt: serverTimestamp(), updatedBy: user?.uid || null };
      if (!editing) { payload.createdAt = serverTimestamp(); payload.createdBy = user?.uid || null; payload.createdByName = user?.name || user?.email || null; }
      await setDoc(doc(db, 'tenants', tenant.id, p.collectionName, id), payload, { merge: true });
      addToast?.(editing ? 'Saved' : 'Added', 'success');
      setOpen(false);
    } catch (err: any) { addToast?.(`Could not save: ${err.message}`, 'error'); } finally { setSaving(false); }
  };

  const remove = async (r: any) => {
    if (!tenant?.id || !window.confirm('Delete this record? This cannot be undone.')) return;
    try { await deleteDoc(doc(db, 'tenants', tenant.id, p.collectionName, r.id)); addToast?.('Deleted', 'info'); }
    catch (err: any) { addToast?.(`Only an admin can delete records (${err.message})`, 'error'); }
  };

  const runAction = async (a: RowAction, row: any, input?: string) => {
    if (!tenant?.id) return;
    try {
      const api: RowActionApi = { save: async patch => { await setDoc(doc(db, 'tenants', tenant.id!, p.collectionName, row.id), { ...patch, updatedAt: serverTimestamp(), updatedBy: user?.uid || null }, { merge: true }); } };
      const val = a.prompt ? (a.prompt.type === 'text' ? input : Number(input)) : undefined;
      if (a.prompt?.type !== 'text' && a.prompt && (!Number.isFinite(val as number) || (val as number) < (a.prompt.min ?? 0.0001))) { addToast?.('Enter a valid amount', 'error'); return; }
      const msg = await a.run(row, val, api);
      if (msg) addToast?.(msg, 'success');
      setAction(null); setActionInput('');
    } catch (err: any) { addToast?.(err?.message || 'Action failed', 'error'); }
  };

  const cards = p.summary ? p.summary(rows, fmt) : [];
  const Icon = p.icon;

  const cell = (r: any, c: Column) => {
    const v = r[c.key];
    if (c.type === 'money') return <span className="font-mono tabular-nums">{fmt(Number(v) || 0)}</span>;
    if (c.type === 'number') return <span className="font-mono tabular-nums">{Number(v) || 0}</span>;
    if (c.type === 'date') return fmtDate(v);
    if (c.type === 'count') return Array.isArray(v) ? v.length : 0;
    if (c.type === 'badge') return v ? <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-bg-alt border border-border-subtle text-text-main uppercase tracking-wide">{String(v)}</span> : '—';
    return v === undefined || v === null || v === '' ? '—' : String(v);
  };

  return (
    <div className={cn('space-y-4', !p.compact && 'p-2 sm:p-4')}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-bg-card border border-border-subtle p-4 sm:p-5 rounded-3xl">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2.5 bg-brand-primary/10 rounded-2xl text-brand-primary shrink-0"><Icon className="w-6 h-6" /></div>
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-text-main truncate">{p.title}</h2>
            {p.subtitle && <p className="text-xs text-text-muted mt-0.5">{p.subtitle}</p>}
          </div>
        </div>
        <button onClick={openNew} className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
          <Plus className="w-4 h-4" /> {p.newLabel || 'Add new'}
        </button>
      </div>

      {cards.length > 0 && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map(c => (
            <div key={c.label} className="bg-bg-card border border-border-subtle rounded-2xl p-4 text-center">
              <div className="text-[11px] text-text-muted font-medium">{c.label}</div>
              <div className={cn('mt-1 text-xl sm:text-2xl font-bold font-mono tabular-nums truncate', toneCls(c.tone))}>{c.value}</div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…" className={cn(inputCls, 'pl-9')} />
        </div>
        {p.filterField && filterOptions.length > 0 && (
          <select value={filter} onChange={e => setFilter(e.target.value)} className={cn(inputCls, 'sm:w-48')}>
            <option value="all">All</option>
            {filterOptions.map(o => <option key={String(o)} value={String(o)}>{String(o)}</option>)}
          </select>
        )}
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-3xl overflow-hidden">
        {loading ? <div className="p-10 text-center text-xs text-text-muted">Loading…</div> : shown.length === 0 ? (
          <div className="p-10 text-center">
            <div className="w-11 h-11 mx-auto rounded-2xl bg-brand-primary/10 text-brand-primary grid place-items-center mb-3"><Icon className="w-5 h-5" /></div>
            <p className="text-sm font-semibold text-text-main">{rows.length ? 'Nothing matches your search' : (p.emptyText || 'No records yet')}</p>
            {!rows.length && <button onClick={openNew} className="mt-3 px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer">{p.newLabel || 'Add the first one'}</button>}
          </div>
        ) : (
          <ScrollArrows variant="strip">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
                <tr>
                  {p.columns.map(c => <th key={c.key} className={cn('p-3.5 font-semibold whitespace-nowrap', c.align === 'right' && 'text-right')}>{c.label}</th>)}
                  <th className="p-3.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {shown.map(r => (
                  <tr key={r.id} className="hover:bg-bg-alt/50">
                    {p.columns.map(c => <td key={c.key} className={cn('p-3.5 text-text-main align-middle', (c.align === 'right' || c.type === 'money' || c.type === 'number') && 'text-right')}>{cell(r, c)}</td>)}
                    <td className="p-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {(p.rowActions || []).filter(a => !a.show || a.show(r)).map(a => (
                          <button key={a.label} onClick={() => (a.prompt ? (setAction({ a, row: r }), setActionInput('')) : runAction(a, r))} className="px-2.5 py-1 rounded-lg bg-brand-primary/10 text-brand-primary text-[11px] font-bold hover:bg-brand-primary/20 cursor-pointer">{a.label}</button>
                        ))}
                        <button onClick={() => openEdit(r)} className="p-1.5 rounded-lg text-text-muted hover:text-brand-primary hover:bg-bg-alt cursor-pointer" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => remove(r)} className="p-1.5 rounded-lg text-text-muted hover:text-rose-500 hover:bg-bg-alt cursor-pointer" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollArrows>
        )}
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" onMouseDown={e => { if (e.target === e.currentTarget) setOpen(false); }}>
          <form onSubmit={save} className="bg-bg-card border border-border-subtle rounded-3xl p-5 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-text-main">{editing ? 'Edit' : 'New'} — {p.title}</h3>
              <button type="button" onClick={() => setOpen(false)} className="p-1.5 rounded-lg text-text-muted hover:bg-bg-alt cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {p.fields.map(f => (
                <label key={f.key} className={cn('block', (f.wide || f.type === 'textarea' || f.type === 'lines') && 'sm:col-span-2')}>
                  <span className="text-[11px] font-semibold text-text-muted">{f.label}{f.required && ' *'}</span>
                  {f.type === 'select' ? (
                    <select value={form[f.key] ?? ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} className={inputCls}>{(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}</select>
                  ) : f.type === 'textarea' ? (
                    <textarea rows={3} value={form[f.key] ?? ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} placeholder={f.placeholder} className={inputCls} />
                  ) : f.type === 'lines' ? (
                    <div className="mt-1 space-y-2">
                      {(form[f.key] || []).map((l: any, i: number) => (
                        <div key={i} className="grid gap-2 items-center" style={{ gridTemplateColumns: `repeat(${(f.lines || []).length}, minmax(0, 1fr)) auto` }}>
                          {(f.lines || []).map(lf => (
                            <input key={lf.key} type={lf.type === 'text' || !lf.type ? 'text' : 'number'} step="any" placeholder={lf.label} value={l[lf.key] ?? ''} onChange={e => { const next = [...form[f.key]]; next[i] = { ...next[i], [lf.key]: e.target.value }; setForm({ ...form, [f.key]: next }); }} className={inputCls} />
                          ))}
                          <button type="button" onClick={() => setForm({ ...form, [f.key]: form[f.key].filter((_: any, j: number) => j !== i) })} className="p-1.5 text-text-muted hover:text-rose-500 cursor-pointer"><X className="w-4 h-4" /></button>
                        </div>
                      ))}
                      <button type="button" onClick={() => setForm({ ...form, [f.key]: [...(form[f.key] || []), Object.fromEntries((f.lines || []).map(lf => [lf.key, lf.default ?? '']))] })} className="px-3 py-1.5 rounded-lg bg-bg-alt border border-border-subtle text-[11px] font-bold text-text-main cursor-pointer">+ Add line</button>
                    </div>
                  ) : (
                    <input type={f.type === 'date' ? 'date' : f.type === 'number' || f.type === 'money' ? 'number' : 'text'} step="any" readOnly={f.readOnly} value={form[f.key] ?? ''} onChange={e => setForm({ ...form, [f.key]: e.target.value })} placeholder={f.placeholder} className={inputCls} />
                  )}
                  {f.hint && <span className="text-[10px] text-text-muted">{f.hint}</span>}
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl bg-bg-alt border border-border-subtle text-xs font-bold text-text-main cursor-pointer">Cancel</button>
              <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"><Save className="w-3.5 h-3.5" />{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}

      {action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" onMouseDown={e => { if (e.target === e.currentTarget) setAction(null); }}>
          <form onSubmit={e => { e.preventDefault(); runAction(action.a, action.row, actionInput); }} className="bg-bg-card border border-border-subtle rounded-3xl p-5 w-full max-w-sm space-y-3 shadow-2xl">
            <h3 className="text-base font-bold text-text-main">{action.a.label}</h3>
            <label className="block"><span className="text-[11px] font-semibold text-text-muted">{action.a.prompt!.label}</span>
              <input autoFocus type={action.a.prompt!.type === 'text' ? 'text' : 'number'} step="any" value={actionInput} onChange={e => setActionInput(e.target.value)} className={inputCls} /></label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAction(null)} className="px-4 py-2 rounded-xl bg-bg-alt border border-border-subtle text-xs font-bold text-text-main cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold cursor-pointer">Confirm</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
