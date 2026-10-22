import type { AIEngine } from './llm';
import type { MemoryStore, MemItem } from './memory';
import { parseMemoryCommand } from './memory';
import type { AppUser, Tenant } from '../types';
import type { PeriodSpec, TenantSnapshot, ToolContext, ToolResult } from './types';
import { TOOLS, TOOL_MAP } from './registry';
import { plan, entityTool, type ExampleEmbeddings, type Plan } from './router';
import { defaultPeriod, parseHorizon, parseLimit, parsePeriod } from './period';
import { verifyNarrative } from './verify';
import { loadTenantData } from './data';
import { ALL_COLLECTION_NAMES } from './collections';

export interface AgentReply {
  text: string;
  results: ToolResult[];
  notes: string[];
  via: Plan['via'] | 'memory' | 'general';
  /** LLM-written insight that passed number verification */
  insight?: string;
  /** shown when an LLM insight was produced but rejected */
  insightRejected?: boolean;
  generalKnowledge?: boolean;
  suggestions?: string[];
}

export interface AgentDeps {
  user: AppUser; tenant: Tenant; memory: MemoryStore; engine: AIEngine;
  canUse: (perm: string) => boolean;
  fmt: (n: number) => string;
  lastTool?: string;
  lastEntity?: { tool: string; name: string };
  /** the question that produced the previous answer (so follow-ups like "give me list" keep its period) */
  lastQuestion?: string;
  onStatus?: (s: string) => void;
  onToken?: (t: string) => void;
}

let exEmb: ExampleEmbeddings | undefined;
async function ensureExampleEmbeddings(engine: AIEngine) {
  if (exEmb || !engine.embedReady()) return exEmb;
  const flat = TOOLS.flatMap(t => t.examples.map(e => ({ tool: t.name, e })));
  const vecs = await engine.embed(flat.map(f => f.e));
  const m: ExampleEmbeddings = new Map();
  flat.forEach((f, i) => { const a = m.get(f.tool) || []; a.push(vecs[i]); m.set(f.tool, a); });
  exEmb = m; return m;
}

export const suggestionFor = (tool: string) => TOOL_MAP.get(tool)?.examples[0] ?? '';

const QUESTIONISH = /^(what|why|how|when|where|which|who|whom|whose|is|are|do|does|did|can|could|should|will|would|show|give|tell|list|kya|kyun|kyon|kaise|kab|kahan|kaun|kis|kitna|kitni|kitne|batao|dikhao)\b/i;
const STARTER_SUGGESTIONS = ['give me today summary', 'any alerts', 'sales this month', 'top customers this month', 'which products are not selling', 'how much discount did we give this month'];
const moreSuggestions = (ranked: { tool: string }[]) => [...new Set([...ranked.slice(0, 3).map(r => suggestionFor(r.tool)).filter(Boolean), ...STARTER_SUGGESTIONS])].slice(0, 6);
const NONE_TEXT = 'I could not turn that into a calculation on your accounting data, and I won’t guess. Here are things I can answer — tap one, or ask about a customer, product, supplier, invoice number or amount:';
const GENERAL_Q = /^(what is|what are|what's|explain|define|difference between|how does|how do|why|kya hota|kya hai|matlab)\b/i;

async function llmPlan(engine: AIEngine, question: string): Promise<string | null> {
  const list = TOOLS.map(t => `${t.name}: ${t.description}`).join('\n');
  const out = await engine.generate([
    { role: 'system', content: 'You route accounting questions to ONE tool. Reply with JSON only, like {"tool":"profit_loss"}. If no tool fits reply {"tool":null}.\nTools:\n' + list },
    { role: 'user', content: question },
  ], { maxTokens: 24 });
  const m = /"tool"\s*:\s*"([a-z_]+)"/.exec(out);
  return m && TOOL_MAP.has(m[1]) ? m[1] : null;
}

function narrationPrompt(question: string, results: ToolResult[]) {
  const data = results.filter(r => r.ok).map(r => `# ${r.title} (${r.period?.label || ''})\n${r.summary}\n` + r.facts.map(f => `- ${f.label}: ${f.text}`).join('\n')).join('\n\n');
  return [
    { role: 'system', content: 'You are a careful accounting assistant. Using ONLY the DATA, write at most two short sentences: one key insight and one practical suggestion. Never invent or compute new numbers; only reuse numbers that appear in DATA. Never mention a time span (day, week, month, quarter, year) unless the same word is in DATA, and never guess causes. Say "products" for products, not "stocks". If nothing is notable, say so briefly.' },
    { role: 'user', content: `Question: ${question}\n\nDATA:\n${data}` },
  ];
}

export async function runAgent(question: string, deps: AgentDeps): Promise<AgentReply> {
  const { memory, engine, user, tenant } = deps;
  const status = deps.onStatus || (() => {});
  const notes: string[] = [];

  /* 1 ─ memory commands */
  const cmd = parseMemoryCommand(question);
  if (cmd) {
    if (cmd.type === 'remember') {
      const { created } = await memory.add('fact', cmd.text, 0.9);
      return { text: created ? `Got it — I'll remember: “${cmd.text}”.` : `I already knew that; I refreshed it: “${cmd.text}”.`, results: [], notes, via: 'memory' };
    }
    if (cmd.type === 'forget') {
      const gone = await memory.forget(cmd.text);
      return { text: gone.length ? `Forgot ${gone.length} item(s): ${gone.map(g => `“${g.text}”`).join(', ')}.` : 'I could not find anything in memory matching that.', results: [], notes, via: 'memory' };
    }
    if (cmd.type === 'list') {
      const items = (await memory.list(['fact', 'preference'])).slice(0, 30);
      return { text: items.length ? 'Here is what I remember about you and your business:\n' + items.map(i => `• ${i.text}`).join('\n') : 'I have not saved anything yet. Say “remember that …” to teach me.', results: [], notes, via: 'memory' };
    }
    if (cmd.type === 'auto') {
      await memory.add('preference', cmd.text, 0.6);
      notes.push('Saved to memory (you can review or delete it in the Memory panel).');
    }
  }

  /* 2 ─ data + embeddings + recall */
  status('Reading your books…');
  const snap: TenantSnapshot = await loadTenantData(tenant.id);
  let queryEmb: number[] | undefined;
  if (engine.embedReady()) { try { queryEmb = (await engine.embed([question]))[0]; await ensureExampleEmbeddings(engine); } catch { /* lexical fallback */ } }
  const recalled: MemItem[] = await memory.recall(question, 4, ['fact', 'preference']);
  const prefs = await memory.list(['preference', 'fact']);
  let prefPeriod: PeriodSpec | null = null;
  for (const p of prefs) { const pp = /\b(usually|always|default|mostly|normally)\b/i.test(p.text) ? parsePeriod(p.text) : null; if (pp) { prefPeriod = { ...pp, assumed: true }; break; } }

  /* 3 ─ plan */
  status('Choosing the right tool…');
  let pl = plan({ text: question, snap, queryEmb, exEmb, lastTool: deps.lastTool, lastEntity: deps.lastEntity });
  if (!pl.calls.length && engine.llmReady()) {
    try { const t = await llmPlan(engine, question); if (t) pl = { calls: [{ tool: t, segment: question, limit: parseLimit(question) ?? undefined }], confidence: 0.5, via: 'llm', ranked: pl.ranked }; } catch { /* ignore */ }
  }

  if (!pl.calls.length) {
    const suggestions = pl.ranked.slice(0, 3).map(r => suggestionFor(r.tool)).filter(Boolean);
    if (GENERAL_Q.test(question.trim()) && engine.llmReady()) {
      status('Answering from general accounting knowledge…');
      const text = await engine.generate([
        { role: 'system', content: 'You are an accounting teacher. Answer in at most 3 short sentences. Do not mention any specific company numbers.' },
        { role: 'user', content: question }], { maxTokens: 110, onToken: deps.onToken });
      return { text: text.trim(), results: [], notes: [...notes], via: 'general', generalKnowledge: true, suggestions };
    }
    const q = question.trim();
    const searchable = !GENERAL_Q.test(q) && !QUESTIONISH.test(q) && q.split(/\s+/).length <= 5 && /[a-z0-9\u0600-\u06ff]{3,}/i.test(q) && deps.canUse('reports');
    if (searchable) {
      notes.push('No report matched, so I searched your records for that text.');
      pl = { calls: [{ tool: 'global_search', entity: q, segment: q }], confidence: 0.3, via: 'search-fallback', ranked: pl.ranked };
    } else {
      return {
        text: GENERAL_Q.test(q) && !engine.llmReady()
          ? 'That sounds like a general accounting question. Turn on the language model (Memory & Models panel) and I can explain concepts — but I will always label that as general knowledge, not from your books.'
          : NONE_TEXT,
        results: [], notes, via: 'none', suggestions: moreSuggestions(pl.ranked),
      };
    }
  }

  /* 4 ─ load any extra collections the chosen tools need, then execute */
  const wanted = new Set<string>();
  for (const call of pl.calls) {
    const tool = TOOL_MAP.get(call.tool)!;
    if (tool.needs === 'all') ALL_COLLECTION_NAMES.forEach(n => wanted.add(n));
    else (tool.needs || []).forEach(n => wanted.add(n));
    (tool.needsFor?.(call.entity ?? question) || []).forEach(n => wanted.add(n));
  }
  let data: TenantSnapshot = snap;
  if (wanted.size) { status('Opening more of your database…'); data = await loadTenantData(tenant.id, false, [...wanted]); }
  const results: ToolResult[] = [];
  for (const call of pl.calls) {
    const tool = TOOL_MAP.get(call.tool)!;
    status(`Running ${tool.title}…`);
    const base: Pick<ToolContext, 'data' | 'currency' | 'fmt' | 'now' | 'canUse'> = { data, currency: tenant.currency, fmt: deps.fmt, now: new Date(), canUse: deps.canUse };
    if (!deps.canUse(tool.perm)) {
      results.push({ ok: false, tool: tool.name, title: tool.title, summary: `Your role does not have access to ${tool.title.toLowerCase()} data, so I can’t answer this.`, facts: [], sources: [], warnings: [], numbers: [] });
      continue;
    }
    const explicit = parsePeriod(call.segment) || parsePeriod(question) || (pl.via === 'followup' && deps.lastQuestion ? parsePeriod(deps.lastQuestion) : null);
    const period = explicit || prefPeriod || defaultPeriod();
    if (!explicit && prefPeriod) notes.push(`Used your saved preference: ${prefPeriod.label}.`);
    try {
      const res = tool.run({ ...base, period, limit: call.limit ?? parseLimit(question) ?? 5, entity: call.entity ?? question, horizon: parseHorizon(call.segment) ?? parseHorizon(question) ?? undefined });
      results.push(res);
    } catch (err: any) {
      results.push({ ok: false, tool: tool.name, title: tool.title, summary: `The ${tool.title} calculation failed (${err?.message || 'unknown error'}). Nothing was guessed.`, facts: [], sources: [], warnings: [], numbers: [] });
    }
  }
  if (pl.via === 'search-fallback' && !(results[0]?.ok && results[0].table?.rows?.length)) {
    return { text: NONE_TEXT, results: [], notes: [...notes, 'I also searched your records for that text and found nothing.'], via: 'none', suggestions: moreSuggestions(pl.ranked) };
  }
  const okResults = results.filter(r => r.ok);
  if (pl.via === 'followup') notes.push(`Treated as a follow-up to your previous question (${TOOL_MAP.get(pl.calls[0].tool)?.title}).`);

  /* 5 ─ learn */
  try {
    for (const r of okResults) {
      await memory.recordToolUse(r.tool);
      await memory.add('episode', `Asked “${question.slice(0, 120)}” → ${r.title} (${r.period?.label || 'now'}): ${r.summary.slice(0, 200)}`, 0.3, { tool: r.tool, at: Date.now() });
    }
  } catch { /* memory is best-effort */ }

  /* 6 ─ optional LLM insight, verified */
  let insight: string | undefined, insightRejected = false;
  if (engine.llmReady() && okResults.length) {
    status('Writing insight…');
    try {
      const raw = (await engine.generate(narrationPrompt(question, okResults), { maxTokens: 80, onToken: deps.onToken })).trim();
      const v = verifyNarrative(raw, okResults);
      if (raw && v.ok) insight = raw; else insightRejected = !!raw;
    } catch { /* deterministic text still shown */ }
  }

  if (recalled.length) notes.push(...recalled.slice(0, 2).map(r => `Memory: ${r.text}`));
  const text = results.map(r => r.summary).join('\n\n');
  return { text, results, notes, via: pl.via, insight, insightRejected, suggestions: [] };
}

export { entityTool };
