import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, ArrowUp, Square, Brain, Database, ExternalLink, Download, Trash2, Plus, History, AlertTriangle, ShieldCheck, ChevronDown, X, TrendingUp, LineChart, Wallet, Users, Package, Settings2, MessageSquare } from 'lucide-react';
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
      <div className="flex items-center justify-between gap-2"><h4 className="text-xs font-bold uppercase tracking-wider text-text-muted">{r.title}{r.period ? ` · ${r.period.label}${r.period.assumed ? ' · assumed' : ''}` : ''}</h4></div>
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
            <span>Details · {rows.length} row{rows.length === 1 ? '' : 's'}</span><ChevronDown className={cn('w-4 h-4 transition-transform', open && 'rotate-180')} />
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
        <span className="inline-flex items-center gap-1"><Database className="w-3 h-3" />Source: {r.sources.map(s => `${s.collection} · ${s.count}`).join(', ') || 'calculated'}</span>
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
  const [llmModel, setLlmModel] = useState<string>(() => {
    const saved = localStorage.getItem(LS.llm);
    return LLM_MODELS.some(m => m.id === saved) ? saved! : LLM_MODELS[0].id;
  });
  const [llmWanted, setLlmWanted] = useState<boolean>(() => localStorage.getItem(LS.llm) !== 'off');
  const lastTool = useRef<string | undefined>(undefined);
  const lastEntity = useRef<{ tool: string; name: string } | undefined>(undefined);
  const lastQuestion = useRef<string | undefined>(undefined);
  const endRef = useRef<HTMLDivElement>(null);
  const rerender = () => force(n => n + 1);

  const fmt = useCallback((n: number) => formatCurrency(n, tenant?.currency, tenant?.currencySymbol), [tenant?.currency, tenant?.currencySymbol]);

  /* models (pure CPU, no GPU required) */
  const startEmbedder = useCallback(async () => {
    try { await engine.loadEmbedder(p => { setProgress(s => ({ ...s, embed: p })); rerender(); }); memory?.setEmbedder(engine.embed); memory?.backfillEmbeddings(); } catch { /* CPU fallback */ }
    rerender();
  }, [engine, memory]);
  const startLLM = useCallback(async (model: string) => {
    localStorage.setItem(LS.llm, model); setLlmWanted(true); rerender();
    try { await engine.loadLLM(model, p => { setProgress(s => ({ ...s, llm: p })); rerender(); }); } catch { /* CPU fallback */ }
    rerender();
  }, [engine]);
  useEffect(() => {
    if (embedOn) startEmbedder();
    else memory?.setEmbedder(undefined);
  }, [embedOn, startEmbedder, memory]);
  useEffect(() => {
    if (llmWanted) startLLM(llmModel);
    else engine.unloadLLM();
    /* eslint-disable-next-line */
  }, []);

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
  const dot = (state: string) => state === 'ready' ? 'bg-[#3EB780]' : state === 'loading' ? 'bg-[#FFC107]' : state === 'error' ? 'bg-rose-500' : 'bg-slate-300';
  const pill = (label: string, state: string, pct?: number) => (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-text-muted whitespace-nowrap">
      <span className={cn('w-2 h-2 rounded-full', dot(state))} />{label}{state === 'loading' ? ` ${pct ?? 0}%` : state === 'error' ? ' failed' : ''}
    </span>);
  const CARD_ICONS = [TrendingUp, LineChart, Wallet, Users, Package, AlertTriangle, Brain, Database];
  const avatar = <div className="w-8 h-8 rounded-lg bg-brand-primary/10 text-brand-primary flex items-center justify-center shrink-0"><Sparkles className="w-4 h-4" /></div>;

  return (
    <div className="flex h-[calc(100vh-7rem)] w-full max-w-[1400px] mx-auto gap-4">
      {/* chats */}
      <aside className={cn('w-64 shrink-0 bg-bg-card border border-border-subtle rounded-lg flex-col min-h-0', showHistory ? 'flex max-lg:fixed max-lg:inset-y-16 max-lg:left-3 max-lg:z-40 max-lg:shadow-lg' : 'hidden lg:flex')}>
        <div className="p-3 border-b border-border-subtle">
          <button onClick={newChat} className="w-full h-10 rounded-lg bg-brand-primary hover:bg-brand-bright text-white text-[14px] font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"><Plus className="w-4 h-4" />New chat</button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {threads.length === 0 && <p className="text-[13px] text-text-muted p-3">No chats yet.</p>}
          {threads.map(t => (
            <div key={t.id} onClick={() => openThread(t)} className={cn('group flex items-center gap-2 rounded-lg px-3 h-10 text-[14px] cursor-pointer transition-colors', t.id === threadId ? 'bg-brand-primary/10 text-brand-primary font-semibold' : 'text-text-main hover:bg-bg-alt')}>
              <MessageSquare className="w-4 h-4 shrink-0 opacity-70" />
              <span className="truncate flex-1">{t.title || 'New chat'}</span>
              <button onClick={e => { e.stopPropagation(); delThread(t); }} className="opacity-0 group-hover:opacity-100 p-1 text-rose-600 cursor-pointer" title="Delete" aria-label="Delete chat"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>))}
        </div>
      </aside>

      {/* conversation */}
      <section className="flex-1 min-w-0 flex flex-col bg-bg-card border border-border-subtle rounded-lg overflow-hidden">
        <header className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border-subtle">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-brand-primary text-white flex items-center justify-center shrink-0"><Sparkles className="w-5 h-5" /></div>
            <div className="min-w-0">
              <h1 className="text-[18px] font-bold text-text-main leading-tight">AI Assistant</h1>
              <div className="flex items-center gap-3 mt-0.5">{pill('CPU Ready', 'ready')}{pill('Semantic Search', embedOn ? engine.embedState : 'off', progress.embed?.pct)}{pill('Insights', llmWanted ? engine.llmState : 'off', progress.llm?.pct)}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowHistory(s => !s)} className="lg:hidden w-9 h-9 rounded-lg border border-border-subtle grid place-items-center hover:bg-bg-alt cursor-pointer" title="Chats" aria-label="Chats"><History className="w-4 h-4" /></button>
            <button onClick={() => { setPanel(p => !p); refreshMemory(); }} className={cn('h-9 px-3 rounded-lg border text-[14px] font-medium inline-flex items-center gap-2 cursor-pointer transition-colors', panel ? 'border-brand-primary text-brand-primary bg-brand-primary/5' : 'border-border-subtle hover:bg-bg-alt')}><Settings2 className="w-4 h-4" />Memory</button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 py-5 space-y-5">
          {msgs.length === 0 && (
            <div className="min-h-full flex flex-col items-center justify-center text-center gap-6 py-6">
              <div>
                <div className="w-14 h-14 rounded-2xl bg-brand-primary/10 text-brand-primary grid place-items-center mx-auto mb-4"><Sparkles className="w-7 h-7" /></div>
                <h2 className="text-[24px] font-bold text-text-main">How can I help?</h2>
                <p className="text-[14px] text-text-muted mt-1">Ask about your sales, cash, stock and dues.</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 w-full max-w-2xl">
                {chips.slice(0, 6).map((c, i) => { const Icon = CARD_ICONS[i % CARD_ICONS.length]; return (
                  <button key={c} onClick={() => send(c)} className="group flex items-center justify-start gap-3 text-left rounded-lg border border-border-subtle bg-bg-card px-4 py-3 hover:border-brand-primary hover:bg-brand-primary/5 transition-colors cursor-pointer">
                    <span className="w-9 h-9 rounded-lg bg-brand-primary/10 text-brand-primary grid place-items-center shrink-0"><Icon className="w-4 h-4" /></span>
                    <span className="text-[14px] text-text-main font-medium leading-snug">{c}</span>
                  </button>); })}
              </div>
            </div>)}

          {msgs.map(m => m.role === 'user' ? (
            <div key={m.id} className="flex justify-end"><div className="max-w-[85%] rounded-lg rounded-br-sm bg-brand-primary text-white px-4 py-2.5 text-[14px] whitespace-pre-wrap">{m.text}</div></div>
          ) : (
            <div key={m.id} className="flex gap-3">{avatar}
              <div className="flex-1 min-w-0 space-y-3">
                {(!m.results || m.results.length === 0) && <div className="rounded-lg rounded-tl-sm bg-bg-alt px-4 py-3 text-[14px] whitespace-pre-wrap text-text-main">{m.text}{m.general && <p className="mt-2 text-[12px] text-amber-700 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" />General knowledge, not from your books.</p>}</div>}
                {m.results?.map((r, i) => <div key={i} className="rounded-lg border border-border-subtle bg-bg-card p-4 space-y-3">{r.ok && <p className="text-[14px] text-text-main">{r.summary}</p>}<ResultBlock r={r} currency={tenant.currency} fmt={fmt} /></div>)}
                {m.insight && <div className="rounded-lg border border-brand-primary/25 bg-brand-primary/5 px-3 py-2.5 text-[13px] text-text-main flex gap-2"><ShieldCheck className="w-4 h-4 text-[#3EB780] shrink-0 mt-0.5" /><div><p className="font-semibold text-[12px] text-text-muted mb-0.5">AI insight · numbers checked against your data</p>{m.insight}</div></div>}
                {m.insightRejected && <p className="text-[12px] text-text-muted flex gap-1.5"><ShieldCheck className="w-3.5 h-3.5" />Model comment hidden: its numbers were not in your data.</p>}
                {m.notes && m.notes.length > 0 && <div className="text-[12px] text-text-muted space-y-0.5">{m.notes.map((n, i) => <p key={i}>• {n}</p>)}</div>}
                {m.suggestions && m.suggestions.length > 0 && <div className="flex flex-wrap gap-2">{m.suggestions.map(sg => <button key={sg} onClick={() => send(sg)} className="px-3 py-1.5 rounded-full border border-border-subtle text-[13px] hover:border-brand-primary hover:text-brand-primary transition-colors cursor-pointer">{sg}</button>)}</div>}
              </div>
            </div>))}

          {busy && (
            <div className="flex gap-3">{avatar}
              <div className="rounded-lg rounded-tl-sm bg-bg-alt px-4 py-3 text-[14px] text-text-muted min-w-[140px]">
                <span className="inline-flex items-center gap-1">{[0, 1, 2].map(i => <span key={i} className="w-1.5 h-1.5 rounded-full bg-brand-primary animate-bounce" style={{ animationDelay: `${i * 120}ms` }} />)}</span>
                {status && <span className="ml-2">{status}</span>}
                {stream && <span className="block mt-2 text-text-main whitespace-pre-wrap">{stream}</span>}
              </div>
            </div>)}
          <div ref={endRef} />
        </div>

        <div className="p-3 sm:p-4 border-t border-border-subtle bg-bg-card">
          <div className="flex items-end gap-2 rounded-lg border border-border-subtle bg-white px-3 py-2 focus-within:border-brand-primary focus-within:ring-2 focus-within:ring-brand-primary/15 transition">
            <textarea value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }} rows={1} placeholder="Ask about profit, sales, cash, stock…" aria-label="Message" className="flex-1 resize-none bg-transparent outline-none text-[14px] py-1.5 max-h-32 text-text-main !border-0 !shadow-none !ring-0" />
            {busy && engine.llmReady()
              ? <button onClick={() => engine.stopGeneration()} className="w-9 h-9 rounded-lg bg-rose-600 text-white grid place-items-center cursor-pointer" title="Stop" aria-label="Stop"><Square className="w-4 h-4" /></button>
              : <button onClick={() => send()} disabled={busy || !input.trim()} className="w-9 h-9 rounded-lg bg-brand-primary hover:bg-brand-bright text-white grid place-items-center disabled:opacity-40 cursor-pointer transition-colors" title="Send" aria-label="Send"><ArrowUp className="w-4 h-4" /></button>}
          </div>
        </div>
      </section>

      {/* memory + models */}
      {panel && (
        <aside className="w-80 shrink-0 bg-bg-card border border-border-subtle rounded-lg overflow-y-auto text-[14px] max-xl:fixed max-xl:inset-y-16 max-xl:right-3 max-xl:z-40 max-xl:shadow-lg">
          <div className="flex items-center justify-between px-4 py-3 border-b border-border-subtle"><h3 className="font-bold text-[16px]">Memory</h3><button onClick={() => setPanel(false)} aria-label="Close" className="cursor-pointer"><X className="w-4 h-4" /></button></div>
          <div className="p-4 space-y-6">
            <section className="space-y-2"><h4 className="font-semibold text-text-main">Smart search</h4>
              <p className="text-[12px] text-text-muted">Runs instantly on CPU. No GPU or download needed.</p>
              <button onClick={() => { const v = !embedOn; setEmbedOn(v); localStorage.setItem(LS.embed, v ? 'on' : 'off'); }} className="h-9 px-3 rounded-lg border border-border-subtle hover:bg-bg-alt cursor-pointer">{embedOn ? 'Turn off' : 'Turn on'}</button></section>
            <section className="space-y-2"><h4 className="font-semibold text-text-main">CPU AI Engine</h4>
              <p className="text-[12px] text-text-muted">Works on any CPU without a GPU or heavy weights.</p>
              <select value={llmModel} onChange={e => { const val = e.target.value; setLlmModel(val); startLLM(val); }} className="w-full h-10 rounded-lg border border-border-subtle bg-white px-2">{LLM_MODELS.map(m => <option key={m.id} value={m.id}>{m.label} · {m.note}</option>)}</select>
              <div className="flex gap-2">
                {llmWanted
                  ? <button onClick={() => { engine.unloadLLM(); localStorage.setItem(LS.llm, 'off'); setLlmWanted(false); rerender(); }} className="h-9 px-3 rounded-lg border border-border-subtle hover:bg-bg-alt cursor-pointer">Disable Insights</button>
                  : <button onClick={() => startLLM(llmModel)} className="h-9 px-3 rounded-lg bg-brand-primary hover:bg-brand-bright text-white font-semibold cursor-pointer">Enable Insights</button>}
              </div>
            </section>
            <section className="space-y-2"><h4 className="font-semibold text-text-main">What I remember</h4>
              <div className="flex gap-1.5"><input value={newFact} onChange={e => setNewFact(e.target.value)} placeholder="Add a note" className="flex-1 h-9 rounded-lg border border-border-subtle bg-white px-2.5" />
                <button onClick={async () => { if (newFact.trim() && memory) { await memory.add('fact', newFact, 0.9); setNewFact(''); refreshMemory(); } }} className="h-9 px-3 rounded-lg bg-brand-primary hover:bg-brand-bright text-white font-semibold cursor-pointer">Add</button></div>
              {memItems.length === 0 && <p className="text-text-muted text-[13px]">Nothing saved yet.</p>}
              {memItems.map(i => <div key={i.id} className="flex items-start gap-2 rounded-lg bg-bg-alt px-3 py-2"><span className="flex-1 text-[13px]">{i.text}<span className="block text-[12px] text-text-muted">{i.kind} · used {i.uses}×</span></span><button onClick={async () => { await memory!.remove(i.id); refreshMemory(); }} className="text-text-muted hover:text-rose-600 cursor-pointer" aria-label="Forget"><X className="w-3.5 h-3.5" /></button></div>)}
              {memItems.length > 0 && <button onClick={async () => { if (window.confirm('Erase all AI memory and chat history on this device?')) { await memory!.clearAll(); setMsgs([]); setThreads([]); setThreadId(null); refreshMemory(); } }} className="text-rose-600 text-[13px] hover:underline cursor-pointer">Erase everything</button>}
            </section>
          </div>
        </aside>)}
    </div>
  );
}
