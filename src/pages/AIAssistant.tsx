import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, Send, Square, Brain, Cpu, Database, ExternalLink, Download, Trash2, Plus, History, AlertTriangle, ShieldCheck, ChevronDown, X } from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { formatCurrency, cn } from '../lib/utils';
import { hasPagePermission } from '../App';
import { AIEngine, LLM_MODELS, type Progress } from '../ai/llm';
import { openMemory, type MemItem, type StoredMsg, type Thread } from '../ai/memory';
import { runAgent, suggestionFor, type AgentReply } from '../ai/agent';
import { invalidateTenantData } from '../ai/data';
import type { ToolResult, ColType } from '../ai/types';
import ChartView from '../ai/ChartView';

interface ChatMsg { id: string; role: 'user' | 'assistant'; text: string; results?: ToolResult[]; notes?: string[]; insight?: string; insightRejected?: boolean; general?: boolean; suggestions?: string[]; via?: string }

const LS = { embed: 'ai_embed_on', llm: 'ai_llm_model' };
const DEFAULT_CHIPS = ['What is my profit this month?', 'Forecast my sales for the next 3 months', 'Will I run out of cash?', 'Who owes me money?', 'Which products will run out soon?', 'Any unusual expenses?', 'Compare this month with last month', 'How many invoices do I have?'];

function Cell({ v, type, fmt }: { v: any; type?: ColType; fmt: (n: number) => string }) {
  if (v === undefined || v === null || v === '') return <span className="text-text-muted">—</span>;
  if (type === 'money') return <>{fmt(Number(v))}</>;
  if (type === 'percent') return <>{Number(v)}%</>;
  if (type === 'number') return <>{Number(v).toLocaleString()}</>;
  if (type === 'date') return <>{new Date(v).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</>;
  return <>{String(v)}</>;
}

function downloadCsv(r: ToolResult) {
  if (!r.table) return;
  const head = r.table.columns.map(c => c.label).join(',');
  const body = r.table.rows.map(row => r.table!.columns.map(c => `"${String(row[c.key] ?? '').replace(/"/g, '""')}"`).join(','));
  const url = URL.createObjectURL(new Blob([[head, ...body].join('\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = `${r.tool}.csv`; a.click(); URL.revokeObjectURL(url);
}

function ResultBlock({ r, currency, fmt }: { r: ToolResult; currency: string; fmt: (n: number) => string }) {
  const nav = useNavigate();
  const [open, setOpen] = useState(!!r.openTable);
  if (!r.ok) return <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-text-main flex gap-2"><AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" /><span>{r.summary}</span></div>;
  const rows = r.table?.rows || [];
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">{r.title}{r.period ? ` · ${r.period.label}${r.period.assumed ? ' (assumed)' : ''}` : ''}</h4></div>
      {r.facts.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {r.facts.map((f, i) => (
            <div key={i} className="rounded-xl border border-border-subtle bg-bg-alt/50 px-3 py-2 min-w-0">
              <p className="text-[10px] uppercase tracking-wide text-text-muted truncate">{f.label}</p>
              <p className={cn('text-sm font-bold truncate', f.tone === 'good' && 'text-emerald-600', f.tone === 'bad' && 'text-rose-600')} title={f.text}>{f.text}</p>
            </div>))}
        </div>)}
      {r.chart && <ChartView spec={r.chart} currency={currency} />}
      {r.table && rows.length > 0 && (
        <div className="rounded-xl border border-border-subtle overflow-hidden">
          <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold bg-bg-alt/50 hover:bg-bg-alt">
            <span>Details ({rows.length} row{rows.length === 1 ? '' : 's'})</span><ChevronDown className={cn('w-4 h-4 transition-transform', open && 'rotate-180')} />
          </button>
          {open && (
            <div className="overflow-x-auto max-h-72">
              <table className="w-full text-xs">
                <thead className="bg-bg-alt sticky top-0"><tr>{r.table.columns.map(c => <th key={c.key} className={cn('px-3 py-2 font-semibold text-text-muted', c.type && c.type !== 'text' && c.type !== 'date' ? 'text-right' : 'text-left')}>{c.label}</th>)}</tr></thead>
                <tbody>{rows.slice(0, 100).map((row, i) => <tr key={i} className="border-t border-border-subtle">{r.table!.columns.map(c => <td key={c.key} className={cn('px-3 py-1.5', c.type && c.type !== 'text' && c.type !== 'date' ? 'text-right tabular-nums' : 'text-left')}><Cell v={row[c.key]} type={c.type} fmt={fmt} /></td>)}</tr>)}</tbody>
              </table>
            </div>)}
        </div>)}
      {r.warnings.map((w, i) => <p key={i} className="text-[11px] text-amber-600 flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0" />{w}</p>)}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-text-muted">
        <span className="inline-flex items-center gap-1"><Database className="w-3 h-3" />Source: {r.sources.map(s => `${s.collection} (${s.count})`).join(', ') || 'calculated'}</span>
        {r.link && <button onClick={() => nav(r.link!.path)} className="inline-flex items-center gap-1 text-brand-primary hover:underline"><ExternalLink className="w-3 h-3" />{r.link.label}</button>}
        {r.table && rows.length > 0 && <button onClick={() => downloadCsv(r)} className="inline-flex items-center gap-1 hover:text-text-main"><Download className="w-3 h-3" />CSV</button>}
      </div>
    </div>
  );
}

export default function AIAssistant() {
  const { user, tenant } = useAuthStore();
  const engine = useMemo(() => new AIEngine(), []);
  const memory = useMemo(() => (tenant && user ? openMemory(tenant.id, user.uid) : null), [tenant?.id, user?.uid]);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [stream, setStream] = useState('');
  const [panel, setPanel] = useState(false);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [threadId, setThreadId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [memItems, setMemItems] = useState<MemItem[]>([]);
  const [newFact, setNewFact] = useState('');
  const [chips, setChips] = useState<string[]>(DEFAULT_CHIPS);
  const [, force] = useState(0);
  const [progress, setProgress] = useState<{ embed?: Progress; llm?: Progress }>({});
  const [embedOn, setEmbedOn] = useState(() => localStorage.getItem(LS.embed) !== 'off');
  const [llmModel, setLlmModel] = useState<string>(() => localStorage.getItem(LS.llm) || LLM_MODELS[1].id);
  const [llmWanted, setLlmWanted] = useState<boolean>(() => !!localStorage.getItem(LS.llm));
  const lastTool = useRef<string | undefined>(undefined);
  const lastEntity = useRef<{ tool: string; name: string } | undefined>(undefined);
  const lastQuestion = useRef<string | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  const rerender = () => force(n => n + 1);

  const fmt = useCallback((n: number) => formatCurrency(n, tenant?.currency, tenant?.currencySymbol), [tenant?.currency, tenant?.currencySymbol]);

  /* models */
  const startEmbedder = useCallback(async () => {
    try { await engine.loadEmbedder(p => { setProgress(s => ({ ...s, embed: p })); rerender(); }); memory?.setEmbedder(engine.embed); memory?.backfillEmbeddings(); } catch { /* shown via status pill */ }
    rerender();
  }, [engine, memory]);
  const startLLM = useCallback(async (model: string) => {
    localStorage.setItem(LS.llm, model); setLlmWanted(true); rerender();
    try { await engine.loadLLM(model, p => { setProgress(s => ({ ...s, llm: p })); rerender(); }); } catch { /* shown via status pill */ }
    rerender();
  }, [engine]);
  useEffect(() => { if (embedOn) startEmbedder(); }, [embedOn, startEmbedder]);
  useEffect(() => { if (llmWanted && engine.llmState === 'off') startLLM(llmModel); /* eslint-disable-next-line */ }, []);

  /* history */
  const refreshMemory = useCallback(async () => { if (memory) setMemItems(await memory.list(['fact', 'preference'])); }, [memory]);
  useEffect(() => {
    if (!memory) return;
    (async () => {
      const ts = await memory.listThreads(); setThreads(ts);
      if (ts[0]) { setThreadId(ts[0].id); setMsgs((await memory.loadMessages(ts[0].id)).map(toChat)); }
      const top = await memory.topTools(3); const personal = top.map(suggestionFor).filter(Boolean);
      setChips([...new Set([...personal, ...DEFAULT_CHIPS])].slice(0, 8));
      refreshMemory();
    })();
  }, [memory, refreshMemory]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [msgs, stream, status]);
  useEffect(() => () => { engine.unloadLLM(); }, [engine]);

  const toChat = (m: StoredMsg): ChatMsg => ({ id: m.id, role: m.role, text: m.text, results: m.results, notes: m.notes });

  const send = async (raw?: string) => {
    const q = (raw ?? input).trim();
    if (!q || busy || !tenant || !user || !memory) return;
    setInput(''); setBusy(true); setStream(''); setStatus('Thinking…');
    let tid = threadId;
    if (!tid) { const t = await memory.createThread(q.slice(0, 50)); tid = t.id; setThreadId(tid); setThreads(await memory.listThreads()); }
    else if (msgs.length === 0) await memory.renameThread(tid, q.slice(0, 50));
    const um = await memory.saveMessage({ threadId: tid, role: 'user', text: q });
    setMsgs(m => [...m, { id: um.id, role: 'user', text: q }]);
    invalidateTenantData(); // always answer from fresh data
    let reply: AgentReply;
    try {
      reply = await runAgent(q, { user, tenant, memory, engine, fmt, lastTool: lastTool.current, lastEntity: lastEntity.current, lastQuestion: lastQuestion.current, canUse: perm => hasPagePermission(user, perm), onStatus: setStatus, onToken: t => setStream(s => s + t) });
    } catch (e: any) {
      reply = { text: `Something went wrong while reading your data (${e?.message || 'unknown error'}). I won’t guess an answer.`, results: [], notes: [], via: 'none' };
    }
    const okTool = reply.results.find(r => r.ok)?.tool; if (okTool && reply.via !== 'followup') lastQuestion.current = q;
    if (okTool) lastTool.current = okTool;
    const entRes = reply.results.find(r => r.ok && r.entity); if (entRes) lastEntity.current = { tool: entRes.tool, name: entRes.entity! };
    const stored = await memory.saveMessage({ threadId: tid, role: 'assistant', text: reply.text, results: reply.results, notes: reply.notes });
    setMsgs(m => [...m, { id: stored.id, role: 'assistant', text: reply.text, results: reply.results, notes: reply.notes, insight: reply.insight, insightRejected: reply.insightRejected, general: reply.generalKnowledge, suggestions: reply.suggestions, via: reply.via }]);
    setBusy(false); setStatus(''); setStream(''); refreshMemory();
  };

  const newChat = async () => { setThreadId(null); setMsgs([]); lastTool.current = undefined; lastEntity.current = undefined; lastQuestion.current = undefined; setShowHistory(false); };
  const openThread = async (t: Thread) => { if (!memory) return; setThreadId(t.id); setMsgs((await memory.loadMessages(t.id)).map(toChat)); setShowHistory(false); lastTool.current = undefined; lastEntity.current = undefined; lastQuestion.current = undefined; };
  const delThread = async (t: Thread) => { if (!memory) return; await memory.deleteThread(t.id); setThreads(await memory.listThreads()); if (t.id === threadId) newChat(); };

  if (!tenant || !user) return null;
  const pill = (label: string, state: string, pct?: number) => (
    <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border',
      state === 'ready' ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600' : state === 'loading' ? 'border-amber-500/30 bg-amber-500/10 text-amber-600' : state === 'error' ? 'border-rose-500/30 bg-rose-500/10 text-rose-600' : 'border-border-subtle bg-bg-alt text-text-muted')}>
      <span className="w-1.5 h-1.5 rounded-full bg-current" />{label}: {state === 'loading' ? `downloading ${pct ?? 0}%` : state}
    </span>);

  return (
    <div className="flex flex-col h-[calc(100vh-7rem)] max-w-5xl mx-auto w-full">
      {/* header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle">
        <div className="flex items-center gap-3"><div className="w-9 h-9 rounded-xl bg-brand-primary text-text-contrast flex items-center justify-center"><Sparkles className="w-5 h-5" /></div>
          <div><h1 className="text-base font-bold text-text-main leading-tight">AI Assistant</h1><p className="text-[11px] text-text-muted">Answers come from your real books · read-only · runs on your CPU</p></div></div>
        <div className="flex flex-wrap items-center gap-2">
          {pill('Smart search', embedOn ? engine.embedState : 'off', progress.embed?.pct)}
          {pill('Language model', engine.llmState, progress.llm?.pct)}
          <button onClick={() => setShowHistory(s => !s)} className="p-2 rounded-lg border border-border-subtle hover:bg-hover-soft" title="History"><History className="w-4 h-4" /></button>
          <button onClick={newChat} className="p-2 rounded-lg border border-border-subtle hover:bg-hover-soft" title="New chat"><Plus className="w-4 h-4" /></button>
          <button onClick={() => { setPanel(p => !p); refreshMemory(); }} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border-subtle hover:bg-hover-soft text-xs font-semibold"><Brain className="w-4 h-4" />Memory &amp; models</button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex gap-3 pt-3">
        {showHistory && (
          <aside className="w-56 shrink-0 border border-border-subtle rounded-2xl bg-bg-card overflow-y-auto p-2 space-y-1">
            {threads.length === 0 && <p className="text-xs text-text-muted p-2">No saved chats yet.</p>}
            {threads.map(t => <div key={t.id} className={cn('group flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs cursor-pointer hover:bg-hover-soft', t.id === threadId && 'bg-bg-alt font-semibold')} onClick={() => openThread(t)}><span className="truncate flex-1">{t.title}</span><button onClick={e => { e.stopPropagation(); delThread(t); }} className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>)}
          </aside>)}

        {/* conversation */}
        <div className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 overflow-y-auto space-y-4 pr-1 pb-2">
            {msgs.length === 0 && (
              <div className="text-center py-10 space-y-2"><Sparkles className="w-8 h-8 mx-auto text-brand-primary" /><p className="text-sm font-semibold text-text-main">Ask anything about your accounts</p>
                <p className="text-xs text-text-muted max-w-md mx-auto">Every number is calculated from your ledger, invoices, bills and stock — never made up. English and Roman Urdu both work (e.g. “is mahine ka munafa kitna hai?”).</p></div>)}
            {msgs.map(m => m.role === 'user' ? (
              <div key={m.id} className="flex justify-end"><div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-primary text-text-contrast px-4 py-2.5 text-sm whitespace-pre-wrap">{m.text}</div></div>
            ) : (
              <div key={m.id} className="flex gap-2.5"><div className="w-7 h-7 rounded-lg bg-bg-alt border border-border-subtle flex items-center justify-center shrink-0"><Sparkles className="w-4 h-4 text-brand-primary" /></div>
                <div className="flex-1 min-w-0 space-y-3">
                  {(!m.results || m.results.length === 0) && <div className="rounded-2xl rounded-tl-md bg-bg-card border border-border-subtle px-4 py-3 text-sm whitespace-pre-wrap text-text-main">{m.text}{m.general && <p className="mt-2 text-[11px] text-amber-600 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />General knowledge — not calculated from your books.</p>}</div>}
                  {m.results?.map((r, i) => <div key={i} className="rounded-2xl rounded-tl-md bg-bg-card border border-border-subtle p-4 space-y-3">{r.ok && <p className="text-sm text-text-main">{r.summary}</p>}<ResultBlock r={r} currency={tenant.currency} fmt={fmt} /></div>)}
                  {m.insight && <div className="rounded-xl border border-brand-primary/20 bg-brand-primary/5 px-3 py-2 text-xs text-text-main flex gap-2"><ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" /><div><p className="font-semibold text-[10px] uppercase tracking-wide text-text-muted mb-0.5">AI insight · every number checked against your data</p>{m.insight}</div></div>}
                  {m.insightRejected && <p className="text-[11px] text-text-muted flex gap-1.5"><ShieldCheck className="w-3.5 h-3.5" />The language model’s comment was withheld because it contained numbers not found in your data.</p>}
                  {m.notes && m.notes.length > 0 && <div className="text-[11px] text-text-muted space-y-0.5">{m.notes.map((n, i) => <p key={i}>• {n}</p>)}</div>}
                  {m.suggestions && m.suggestions.length > 0 && <div className="flex flex-wrap gap-2">{m.suggestions.map(s => <button key={s} onClick={() => send(s)} className="px-3 py-1.5 rounded-full border border-border-subtle text-xs hover:bg-hover-soft">{s}</button>)}</div>}
                </div></div>))}
            {busy && <div className="flex gap-2.5"><div className="w-7 h-7 rounded-lg bg-bg-alt border border-border-subtle flex items-center justify-center shrink-0"><Cpu className="w-4 h-4 text-text-muted animate-pulse" /></div><div className="text-xs text-text-muted pt-1.5">{status}{stream && <span className="block mt-1 text-text-main">{stream}</span>}</div></div>}
            <div ref={endRef} />
          </div>

          {msgs.length === 0 && <div className="flex flex-wrap gap-2 pb-2">{chips.map(c => <button key={c} onClick={() => send(c)} className="px-3 py-1.5 rounded-full border border-border-subtle text-xs hover:bg-hover-soft text-text-main">{c}</button>)}</div>}
          <div className="flex items-end gap-2 border border-border-subtle rounded-2xl bg-bg-card p-2">
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} placeholder="Ask about profit, sales, cash, receivables, stock… or say “remember that …”" className="flex-1 resize-none bg-transparent outline-none text-sm px-2 py-2 max-h-32 text-text-main" />
            {busy && engine.llmReady() ? <button onClick={() => engine.stopGeneration()} className="p-2.5 rounded-xl bg-rose-600 text-white" title="Stop"><Square className="w-4 h-4" /></button>
              : <button onClick={() => send()} disabled={busy || !input.trim()} className="p-2.5 rounded-xl bg-brand-primary text-text-contrast disabled:opacity-40" title="Send"><Send className="w-4 h-4" /></button>}
          </div>
        </div>

        {/* memory + models panel */}
        {panel && (
          <aside className="w-80 shrink-0 border border-border-subtle rounded-2xl bg-bg-card overflow-y-auto p-4 space-y-5 text-xs">
            <div className="flex items-center justify-between"><h3 className="font-bold text-sm">Memory &amp; models</h3><button onClick={() => setPanel(false)}><X className="w-4 h-4" /></button></div>
            <section className="space-y-2"><h4 className="font-semibold uppercase tracking-wide text-text-muted text-[10px]">Smart search (~25 MB)</h4>
              <p className="text-text-muted">Understands rephrased questions and recalls related memories. Optional — keyword mode works without it.</p>
              <button onClick={() => { const v = !embedOn; setEmbedOn(v); localStorage.setItem(LS.embed, v ? 'on' : 'off'); }} className="px-3 py-1.5 rounded-lg border border-border-subtle hover:bg-hover-soft">{embedOn ? 'Turn off' : 'Turn on'}</button></section>
            <section className="space-y-2"><h4 className="font-semibold uppercase tracking-wide text-text-muted text-[10px]">Language model (CPU, optional)</h4>
              <p className="text-text-muted">Adds a short written insight after each answer and plain-language routing. All figures stay calculated by code and are verified.</p>
              <select value={llmModel} onChange={e => setLlmModel(e.target.value)} className="w-full rounded-lg border border-border-subtle bg-bg-main px-2 py-1.5">{LLM_MODELS.map(m => <option key={m.id} value={m.id}>{m.label} — {m.note}</option>)}</select>
              <div className="flex gap-2">
                <button onClick={() => startLLM(llmModel)} disabled={engine.llmState === 'loading'} className="px-3 py-1.5 rounded-lg bg-brand-primary text-text-contrast disabled:opacity-50">{engine.llmState === 'ready' ? 'Reload' : 'Download & enable'}</button>
                {engine.llmState !== 'off' && <button onClick={() => { engine.unloadLLM(); localStorage.removeItem(LS.llm); setLlmWanted(false); rerender(); }} className="px-3 py-1.5 rounded-lg border border-border-subtle hover:bg-hover-soft">Disable</button>}
              </div>
              {engine.lastError && engine.llmState === 'error' && <p className="text-rose-600">{engine.lastError}</p>}</section>
            <section className="space-y-2"><h4 className="font-semibold uppercase tracking-wide text-text-muted text-[10px]">What I remember</h4>
              <div className="flex gap-1.5"><input value={newFact} onChange={e => setNewFact(e.target.value)} placeholder="e.g. My fiscal year starts in July" className="flex-1 rounded-lg border border-border-subtle bg-bg-main px-2 py-1.5" />
                <button onClick={async () => { if (newFact.trim() && memory) { await memory.add('fact', newFact, 0.9); setNewFact(''); refreshMemory(); } }} className="px-2.5 rounded-lg bg-brand-primary text-text-contrast">Add</button></div>
              {memItems.length === 0 && <p className="text-text-muted">Nothing saved yet.</p>}
              {memItems.map(i => <div key={i.id} className="flex items-start gap-2 rounded-lg bg-bg-alt/60 px-2 py-1.5"><span className="flex-1">{i.text}<span className="block text-[10px] text-text-muted">{i.kind} · used {i.uses}×</span></span><button onClick={async () => { await memory!.remove(i.id); refreshMemory(); }} className="text-text-muted hover:text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button></div>)}
              {memItems.length > 0 && <button onClick={async () => { if (window.confirm('Erase all AI memory and chat history on this device?')) { await memory!.clearAll(); setMsgs([]); setThreads([]); setThreadId(null); refreshMemory(); } }} className="text-rose-600 hover:underline">Erase everything</button>}
              <p className="text-text-muted">Stored only in this browser (IndexedDB), separately per business and user.</p></section>
          </aside>)}
      </div>
    </div>
  );
}
