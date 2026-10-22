import type { TenantSnapshot } from './types';
import { TOOLS, findByName } from './registry';
import { isPredictive, parseLimit, parsePeriod } from './period';

export interface PlannedCall { tool: string; entity?: string; limit?: number; segment: string }
export interface Plan { calls: PlannedCall[]; confidence: number; via: 'rules' | 'embedding' | 'followup' | 'llm' | 'search-fallback' | 'none'; ranked: { tool: string; score: number }[] }

export const KW_THRESHOLD = 0.34;
export const COMBINED_THRESHOLD = 0.5;

const norm = (s: string) => ' ' + s.toLowerCase().replace(/[^a-z0-9&\u0600-\u06ff\s]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';

export function keywordScore(text: string, kws: string[]): number {
  const t = norm(text);
  let pts = 0;
  for (const k of kws) {
    const nk = norm(k);
    if (t.includes(nk)) pts += 1 + 0.5 * (k.trim().split(/\s+/).length - 1);
  }
  return Math.min(1, pts / 2);
}

const cosine = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/** tool -> example embeddings, filled lazily by the agent when the embedder is available */
export type ExampleEmbeddings = Map<string, number[][]>;

export function rank(text: string, queryEmb?: number[], exEmb?: ExampleEmbeddings, predictive = isPredictive(text)) {
  return TOOLS.map(t => {
    let kw = keywordScore(text, t.keywords);
    if (t.predictive) kw = predictive && kw > 0 ? Math.min(1, kw + 0.5) : 0; // forecasts only when the question is about the future
    else {
      if (predictive) kw = Math.max(0, kw - 0.35);
      if (t.boost?.test(text)) kw = Math.min(1, kw + 0.3);
    }
    let emb = 0;
    if (queryEmb && exEmb?.get(t.name)) emb = Math.max(...exEmb.get(t.name)!.map(e => cosine(queryEmb, e)));
    let embScaled = Math.max(0, Math.min(1, (emb - 0.35) / 0.4));
    if (t.predictive && !predictive) embScaled = 0;
    const score = queryEmb && exEmb?.size ? 0.5 * kw + 0.5 * embScaled : kw;
    return { tool: t.name, kw, score, emb };
  }).sort((a, b) => b.score - a.score);
}

const CONTACT_WORDS = /\b(owe|owes|owed|balance|statement|baqaya|baqaye|dena|lena|kitna|kitne|due|pending|outstanding)\b/i;
const ACCOUNT_WORDS = /\b(ledger|account|khata|hisaab|balance|rent|postings?)\b/i;

const PRODUCT_WORDS = /\b(stock|price|cost|sold|sell|sale|sales|bika|bikri|bik|qty|quantity|kitna|kitni|kitne|margin|rate|available|maal|left|remaining|ka|ki)\b/i;
const CUSTOMER_ACT = /\b(sold|sell|sale|sales|bika|becha|bechi|bought|buy|invoices?|business|revenue|orders?|purchased|kharida|khareeda|ko)\b/i;
const SUPPLIER_ACT = /\b(bought|buy|purchase|purchases|purchased|maal|liya|bills?|supply|supplied|se)\b/i;
const CUSTOMER_STRONG = /\b(sold|sell|sale|sales|bika|becha|bechi|business|revenue)\b/i;
const SUPPLIER_STRONG = /\b(bought|buy|purchases?|purchased|maal|liya|kharida|khareeda)\b/i;
const LIST_INTENT = /\b(top|best|worst|most|least|all|which|list|total|highest|lowest)\b/i;

export type EntityToolName = 'contact_lookup' | 'account_lookup' | 'product_lookup' | 'customer_activity' | 'supplier_activity';

export function entityTool(text: string, snap: TenantSnapshot | null): EntityToolName | null {
  if (!snap) return null;
  const c: any = findByName(snap.contacts, (x: any) => `${x.name} ${x.companyName || ''}`, text).best;
  if (c && !LIST_INTENT.test(text)) {
    if (c.type === 'supplier' && SUPPLIER_STRONG.test(text)) return 'supplier_activity';
    if (c.type !== 'supplier' && CUSTOMER_STRONG.test(text)) return 'customer_activity';
  }
  if (c && CONTACT_WORDS.test(text)) return 'contact_lookup';
  if (c && !LIST_INTENT.test(text)) {
    if (c.type === 'supplier' && SUPPLIER_ACT.test(text)) return 'supplier_activity';
    if (c.type !== 'supplier' && CUSTOMER_ACT.test(text)) return 'customer_activity';
  }
  const a = findByName(snap.accounts, (x: any) => x.name, text).best;
  if (a && ACCOUNT_WORDS.test(text) && !/profit|sales trend/i.test(text)) return 'account_lookup';
  const pr = findByName(snap.products, (x: any) => `${x.name} ${x.sku || ''}`, text).best;
  if (pr && PRODUCT_WORDS.test(text) && !LIST_INTENT.test(text)) return 'product_lookup';
  return null;
}

/** "give me list", "show all", "poori list dikhao", "details" — a request to see the rows of the previous answer */
const LIST_FOLLOWUP = /^(please\s+)?(give me|show me|show|give|send|dikhao|do|mujhe)?\s*(the |a |me |mujhe )?(full |complete |entire |poori |puri |sab |saari |saray )?(list|lists|all|details?|more|everything|rows)(\s+(of (them|it|these|those)|please|do|dikhao|dikha do|chahiye|batao))?\s*[?.!]*$|^(list|sab|poori list|puri list|full list)\s+(do|dikhao|dikha do|chahiye|batao)\s*[?.!]*$/i;
export const isListFollowup = (t: string) => t.trim().split(/\s+/).length <= 6 && LIST_FOLLOWUP.test(t.trim());

export interface LastEntity { tool: string; name: string }
const PRONOUN = /\b(his|her|their|its|uska|uski|uske|us ka|us ki|iska|iski|isko|usko|woh|wo|same|him|them|bhi|also)\b/i;
/** "and his sales?" / "uska balance?" right after an answer about one product/customer/supplier. */
function followEntity(text: string, last?: LastEntity): { tool: EntityToolName; entity: string } | null {
  if (!last || !PRONOUN.test(text) && !/^(and|aur|what about|how about)\b/i.test(text.trim())) return null;
  const words = text.trim().split(/\s+/).length; if (words > 9) return null;
  const entity = `${last.name} ${text}`;
  if (last.tool === 'product_lookup') return PRODUCT_WORDS.test(text) ? { tool: 'product_lookup', entity } : null;
  if (CONTACT_WORDS.test(text)) return { tool: 'contact_lookup', entity };
  if (last.tool === 'supplier_activity' || (last.tool === 'contact_lookup' && SUPPLIER_ACT.test(text))) return SUPPLIER_ACT.test(text) ? { tool: 'supplier_activity', entity } : null;
  if (CUSTOMER_ACT.test(text)) return { tool: 'customer_activity', entity };
  return null;
}

function splitSegments(text: string): string[] {
  const parts = text.split(/\s*(?:;|\band then\b|\band also\b|\balso\b|\bthen\b|\bphir\b|\baur\b|\band\b)\s*/i).map(s => s.trim()).filter(s => s.length > 2);
  return parts.length > 1 ? parts : [text];
}

export interface PlanInput {
  text: string;
  snap: TenantSnapshot | null;
  queryEmb?: number[];
  exEmb?: ExampleEmbeddings;
  lastTool?: string;
  lastEntity?: LastEntity;
  /** segment-level embeddings are not computed; segments rely on keywords only */
}

export function plan({ text, snap, queryEmb, exEmb, lastTool, lastEntity }: PlanInput): Plan {
  const limit = parseLimit(text) ?? undefined;
  const ranked = rank(text, queryEmb, exEmb);
  const best = ranked[0];
  const rankedOut = ranked.slice(0, 4).map(r => ({ tool: r.tool, score: r.score }));

  const predictive = isPredictive(text);
  if (lastTool && isListFollowup(text)) return { calls: [{ tool: lastTool, entity: lastEntity?.name, limit: 200, segment: text }], confidence: 0.8, via: 'followup', ranked: rankedOut };
  const ent = predictive ? null : entityTool(text, snap);
  if (ent) return { calls: [{ tool: ent, entity: text, limit, segment: text }], confidence: 0.9, via: 'rules', ranked: rankedOut };
  const fe = predictive ? null : followEntity(text, lastEntity);
  if (fe) return { calls: [{ tool: fe.tool, entity: fe.entity, limit, segment: text }], confidence: 0.7, via: 'followup', ranked: rankedOut };

  // Compound question: only split if >1 segments each *independently* map to a tool by keywords
  const segs = splitSegments(text);
  if (segs.length > 1) {
    const calls: PlannedCall[] = [];
    for (const seg of segs) {
      const r = rank(seg, undefined, undefined, predictive)[0];
      if (r.kw >= KW_THRESHOLD && !calls.some(c => c.tool === r.tool)) calls.push({ tool: r.tool, limit: parseLimit(seg) ?? limit, segment: seg });
    }
    const wholeBest = best.kw >= KW_THRESHOLD ? best.tool : null;
    if (calls.length > 1) return { calls: calls.slice(0, 3), confidence: 0.8, via: 'rules', ranked: rankedOut };
    if (calls.length === 1 && !wholeBest) return { calls, confidence: 0.6, via: 'rules', ranked: rankedOut };
  }

  // "predict my business" with no specific subject -> profit and cash outlook
  if (predictive && best.kw < KW_THRESHOLD && !(queryEmb && best.score >= COMBINED_THRESHOLD))
    return { calls: [{ tool: 'forecast_profit', limit, segment: text }, { tool: 'forecast_cash', limit, segment: text }], confidence: 0.5, via: 'rules', ranked: rankedOut };

  if (best.kw >= KW_THRESHOLD) return { calls: [{ tool: best.tool, limit, segment: text }], confidence: Math.max(best.kw, best.score), via: 'rules', ranked: rankedOut };
  if (queryEmb && best.score >= COMBINED_THRESHOLD) return { calls: [{ tool: best.tool, limit, segment: text }], confidence: best.score, via: 'embedding', ranked: rankedOut };

  // Follow-up such as "and last month?" / "top 10?" / "what about this year"
  const followish = parsePeriod(text) || limit || /^(and|what about|how about|aur|phir|same|also)\b/i.test(text.trim());
  if (lastTool && followish) return { calls: [{ tool: lastTool, limit, segment: text }], confidence: 0.55, via: 'followup', ranked: rankedOut };

  return { calls: [], confidence: best.score, via: 'none', ranked: rankedOut };
}
