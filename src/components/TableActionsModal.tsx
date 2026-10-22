import React, { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { formatCurrency, cn } from '../lib/utils';
import { transferTable, mergeTables, splitCheck, type TableState } from '../lib/industry-logic';

type Mode = 'transfer' | 'merge' | 'split';
interface Props { tenantId: string; currency?: string; table: TableState & Record<string, any>; tables: (TableState & Record<string, any>)[]; onClose: () => void; toast: (m: string, t?: any) => void }

/** Move a running check to another table, merge two checks, or split one check into equal shares. */
export default function TableActionsModal({ tenantId, currency, table, tables, onClose, toast }: Props) {
  const [mode, setMode] = useState<Mode>('transfer');
  const [targetId, setTargetId] = useState('');
  const [ways, setWays] = useState('2');
  const [busy, setBusy] = useState(false);
  const free = useMemo(() => tables.filter(t => t.id !== table.id && (t.status === 'vacant' || t.status === 'reserved')), [tables, table.id]);
  const open = useMemo(() => tables.filter(t => t.id !== table.id && t.status === 'occupied'), [tables, table.id]);
  const options = mode === 'transfer' ? free : open;
  const fmt = (n: number) => formatCurrency(n, currency);
  const preview = useMemo(() => { try { return mode === 'split' ? splitCheck(Number(table.currentTotal) || 0, Number(ways)) : null; } catch { return null; } }, [mode, table.currentTotal, ways]);

  const run = async () => {
    setBusy(true);
    try {
      const batch = writeBatch(db); const ref = (id: string) => doc(db, 'tenants', tenantId, 'restaurant_tables', id); const stamp = { updatedAt: serverTimestamp() };
      if (mode === 'split') {
        const s = splitCheck(Number(table.currentTotal) || 0, Number(ways));
        batch.set(ref(table.id), { splitWays: Number(ways), splitAmounts: s.parts, ...stamp }, { merge: true });
        await batch.commit(); toast(`Check split ${ways} ways: ${s.parts.map(fmt).join(' + ')}`, 'success'); onClose(); return;
      }
      const target = tables.find(t => t.id === targetId); if (!target) throw new Error('Choose a table');
      if (mode === 'transfer') { const r = transferTable(table, target); batch.set(ref(table.id), { ...r.from, splitWays: 0, splitAmounts: [], ...stamp }, { merge: true }); batch.set(ref(target.id), { ...r.to, ...stamp }, { merge: true }); }
      else { const r = mergeTables(table, target); batch.set(ref(table.id), { ...r.from, ...stamp }, { merge: true }); batch.set(ref(target.id), { ...r.into, ...stamp }, { merge: true }); }
      await batch.commit(); toast(mode === 'transfer' ? `Check moved to ${target.name}` : `${table.name} merged into ${target.name}`, 'success'); onClose();
    } catch (e: any) { toast(e.message || 'Could not complete', 'error'); } finally { setBusy(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-bg-card border border-border-subtle rounded-3xl p-5 w-full max-w-md space-y-4 shadow-2xl">
        <div className="flex items-center justify-between"><h3 className="text-base font-bold text-text-main">{table.name} — {fmt(Number(table.currentTotal) || 0)}</h3><button onClick={onClose} className="p-1.5 rounded-lg text-text-muted hover:bg-bg-alt cursor-pointer"><X className="w-4 h-4" /></button></div>
        <div className="grid grid-cols-3 gap-1.5">
          {(['transfer', 'merge', 'split'] as Mode[]).map(m => <button key={m} onClick={() => { setMode(m); setTargetId(''); }} className={cn('px-3 py-2 rounded-xl text-xs font-bold capitalize border cursor-pointer', mode === m ? 'bg-brand-primary text-white border-brand-primary' : 'bg-bg-alt text-text-main border-border-subtle')}>{m}</button>)}
        </div>
        {mode !== 'split' ? (
          <label className="block"><span className="text-[11px] font-semibold text-text-muted">{mode === 'transfer' ? 'Move this check to (free table)' : 'Merge this check into (table with an open check)'}</span>
            <select value={targetId} onChange={e => setTargetId(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border-subtle text-sm text-text-main"><option value="">Choose a table…</option>{options.map(t => <option key={t.id} value={t.id}>{t.name} ({t.section || 'floor'})</option>)}</select>
            {options.length === 0 && <span className="text-[11px] text-text-muted">{mode === 'transfer' ? 'No free tables right now.' : 'No other table has an open check.'}</span>}
          </label>
        ) : (
          <div className="space-y-2"><label className="block"><span className="text-[11px] font-semibold text-text-muted">Split into how many equal shares?</span><input type="number" min={2} value={ways} onChange={e => setWays(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-bg-alt border border-border-subtle text-sm text-text-main" /></label>
            {preview && <div className="text-xs text-text-main bg-bg-alt rounded-xl p-3 font-mono">{preview.parts.map((p, i) => <div key={i} className="flex justify-between"><span>Share {i + 1}</span><span>{fmt(p)}</span></div>)}</div>}</div>
        )}
        <div className="flex justify-end gap-2"><button onClick={onClose} className="px-4 py-2 rounded-xl bg-bg-alt border border-border-subtle text-xs font-bold text-text-main cursor-pointer">Cancel</button><button disabled={busy || (mode !== 'split' && !targetId)} onClick={run} className="px-4 py-2 rounded-xl bg-brand-primary text-white text-xs font-bold disabled:opacity-50 cursor-pointer">{busy ? 'Working…' : 'Confirm'}</button></div>
      </div>
    </div>
  );
}
