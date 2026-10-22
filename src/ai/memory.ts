import type { ToolResult } from './types';

export type MemKind = 'fact' | 'preference' | 'episode' | 'stat';
export interface MemItem {
  id: string; kind: MemKind; text: string; emb?: number[];
  createdAt: number; lastUsed: number; uses: number; importance: number; meta?: Record<string, any>;
}
export interface Thread { id: string; title: string; updatedAt: number }
export interface StoredMsg { id: string; threadId: string; role: 'user' | 'assistant'; text: string; results?: ToolResult[]; notes?: string[]; createdAt: number }

export interface Backend {
  getAll<T>(store: string): Promise<T[]>;
  put(store: string, value: any): Promise<void>;
  del(store: string, id: string): Promise<void>;
  clear(store: string): Promise<void>;
}

const STORES = ['items', 'threads', 'messages'];

/* ───────── backends ───────── */
export class MemoryBackend implements Backend {
  private s: Record<string, Map<string, any>> = { items: new Map(), threads: new Map(), messages: new Map() };
  async getAll<T>(store: string) { return [...this.s[store].values()] as T[]; }
  async put(store: string, v: any) { this.s[store].set(v.id, structuredClone(v)); }
  async del(store: string, id: string) { this.s[store].delete(id); }
  async clear(store: string) { this.s[store].clear(); }
}

export class IDBBackend implements Backend {
  private dbp: Promise<IDBDatabase>;
  constructor(name: string) {
    this.dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => STORES.forEach(s => req.result.createObjectStore(s, { keyPath: 'id' }));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  private async tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.dbp;
    return new Promise((resolve, reject) => {
      const r = fn(db.transaction(store, mode).objectStore(store));
      r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error);
    });
  }
  getAll<T>(store: string) { return this.tx<T[]>(store, 'readonly', s => s.getAll() as IDBRequest<T[]>); }
  async put(store: string, v: any) { await this.tx(store, 'readwrite', s => s.put(v)); }
  async del(store: string, id: string) { await this.tx(store, 'readwrite', s => s.delete(id)); }
  async clear(store: string) { await this.tx(store, 'readwrite', s => s.clear()); }
}

/* ───────── helpers ───────── */
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const normText = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ').replace(/\s+/g, ' ').trim();
const toks = (s: string) => new Set(normText(s).split(' ').filter(t => t.length > 2));
export const jaccard = (a: string, b: string) => {
  const A = toks(a), B = toks(b); if (!A.size || !B.size) return 0;
  let i = 0; A.forEach(t => B.has(t) && i++); return i / (A.size + B.size - i);
};
const cos = (a: number[], b: number[]) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const DAY = 86400000;

export type Embedder = (texts: string[]) => Promise<number[][]>;

/* ───────── store ───────── */
export class MemoryStore {
  private embed?: Embedder;
  constructor(private backend: Backend, private maxEpisodes = 200) {}

  setEmbedder(e?: Embedder) { this.embed = e; }

  private async embedOne(text: string): Promise<number[] | undefined> {
    if (!this.embed) return undefined;
    try { return (await this.embed([text]))[0]; } catch { return undefined; }
  }

  private similarity(a: MemItem | { text: string; emb?: number[] }, b: { text: string; emb?: number[] }) {
    return a.emb && b.emb ? cos(a.emb, b.emb) : jaccard(a.text, b.text);
  }

  async list(kinds?: MemKind[]): Promise<MemItem[]> {
    const all = await this.backend.getAll<MemItem>('items');
    return (kinds ? all.filter(i => kinds.includes(i.kind)) : all).sort((a, b) => b.lastUsed - a.lastUsed);
  }

  /** Adds (or reinforces) a memory. Near-duplicates are merged instead of stored twice. */
  async add(kind: MemKind, text: string, importance = 0.5, meta?: Record<string, any>): Promise<{ item: MemItem; created: boolean }> {
    text = text.trim().replace(/\s+/g, ' ');
    const emb = await this.embedOne(text);
    const existing = (await this.list([kind]));
    const probe = { text, emb };
    const dupe = existing.find(i => normText(i.text) === normText(text) || this.similarity(i, probe) >= (emb ? 0.92 : 0.8));
    const now = Date.now();
    if (dupe) {
      dupe.uses++; dupe.lastUsed = now; dupe.importance = Math.max(dupe.importance, importance);
      if (kind === 'fact' || kind === 'preference') { dupe.text = text; if (emb) dupe.emb = emb; } // newest wording wins
      await this.backend.put('items', dupe);
      return { item: dupe, created: false };
    }
    const item: MemItem = { id: uid(), kind, text, emb, createdAt: now, lastUsed: now, uses: 1, importance, meta };
    await this.backend.put('items', item);
    if (kind === 'episode') await this.prune();
    return { item, created: true };
  }

  /** Hybrid recall: semantic (or lexical) similarity + recency + importance + usage. */
  async recall(query: string, k = 4, kinds: MemKind[] = ['fact', 'preference', 'episode'], minSim = 0.25): Promise<MemItem[]> {
    const items = await this.list(kinds);
    if (!items.length) return [];
    const emb = await this.embedOne(query);
    const probe = { text: query, emb };
    const now = Date.now();
    const scored = items.map(i => {
      const sim = this.similarity(i, probe);
      const recency = Math.exp(-(now - i.lastUsed) / (30 * DAY));
      const score = sim * 0.7 + recency * 0.1 + i.importance * 0.15 + Math.min(i.uses / 10, 1) * 0.05;
      return { i, sim, score };
    }).filter(x => x.sim >= (emb ? minSim : 0.12)).sort((a, b) => b.score - a.score).slice(0, k);
    for (const { i } of scored) { i.lastUsed = now; i.uses++; await this.backend.put('items', i); }
    return scored.map(s => s.i);
  }

  async forget(query: string): Promise<MemItem[]> {
    const items = await this.list(['fact', 'preference', 'episode']);
    const emb = await this.embedOne(query);
    const probe = { text: query, emb };
    const byId = items.find(i => i.id === query);
    const hits = byId ? [byId] : items.filter(i => normText(i.text).includes(normText(query)) || this.similarity(i, probe) >= (emb ? 0.7 : 0.45));
    for (const h of hits) await this.backend.del('items', h.id);
    return hits;
  }

  async remove(id: string) { await this.backend.del('items', id); }
  async clearAll() { for (const s of STORES) await this.backend.clear(s); }

  /** Add embeddings to items stored while no embedder was loaded. */
  async backfillEmbeddings(limit = 60) {
    if (!this.embed) return 0;
    const missing = (await this.list()).filter(i => !i.emb).slice(0, limit);
    if (!missing.length) return 0;
    const embs = await this.embed(missing.map(m => m.text));
    for (let n = 0; n < missing.length; n++) { missing[n].emb = embs[n]; await this.backend.put('items', missing[n]); }
    return missing.length;
  }

  /** Forgetting curve: keeps the most valuable episodes. Facts/preferences are never auto-deleted. */
  async prune() {
    const eps = await this.list(['episode']);
    if (eps.length <= this.maxEpisodes) return;
    const now = Date.now();
    const keep = (i: MemItem) => i.importance * 0.5 + Math.exp(-(now - i.lastUsed) / (30 * DAY)) * 0.3 + Math.min(i.uses / 10, 1) * 0.2;
    const drop = eps.sort((a, b) => keep(a) - keep(b)).slice(0, eps.length - this.maxEpisodes);
    for (const d of drop) await this.backend.del('items', d.id);
  }

  /* usage statistics → personalised suggestions */
  async recordToolUse(tool: string) {
    const id = `stat:${tool}`;
    const all = await this.backend.getAll<MemItem>('items');
    const cur = all.find(i => i.id === id);
    const now = Date.now();
    await this.backend.put('items', cur ? { ...cur, uses: cur.uses + 1, lastUsed: now } : { id, kind: 'stat', text: tool, createdAt: now, lastUsed: now, uses: 1, importance: 0.1 });
  }
  async topTools(n = 3): Promise<string[]> {
    return (await this.list(['stat'])).sort((a, b) => b.uses - a.uses).slice(0, n).map(i => i.text);
  }

  /* conversations */
  async createThread(title = 'New chat'): Promise<Thread> { const t = { id: uid(), title, updatedAt: Date.now() }; await this.backend.put('threads', t); return t; }
  async listThreads() { return (await this.backend.getAll<Thread>('threads')).sort((a, b) => b.updatedAt - a.updatedAt); }
  async renameThread(id: string, title: string) { const t = (await this.listThreads()).find(x => x.id === id); if (t) await this.backend.put('threads', { ...t, title: title.slice(0, 60), updatedAt: Date.now() }); }
  async touchThread(id: string) { const t = (await this.listThreads()).find(x => x.id === id); if (t) await this.backend.put('threads', { ...t, updatedAt: Date.now() }); }
  async saveMessage(m: Omit<StoredMsg, 'id' | 'createdAt'>) { const msg = { ...m, id: uid(), createdAt: Date.now() }; await this.backend.put('messages', msg); await this.touchThread(m.threadId); return msg; }
  async loadMessages(threadId: string) { return (await this.backend.getAll<StoredMsg>('messages')).filter(m => m.threadId === threadId).sort((a, b) => a.createdAt - b.createdAt); }
  async deleteThread(id: string) {
    for (const m of await this.loadMessages(id)) await this.backend.del('messages', m.id);
    await this.backend.del('threads', id);
  }
}

export function openMemory(tenantId: string, userId: string) {
  return new MemoryStore(new IDBBackend(`accufast-ai:${tenantId}:${userId}`));
}

/* ───────── natural-language memory commands (English + Roman Urdu) ───────── */
export type MemCommand =
  | { type: 'remember'; text: string }
  | { type: 'forget'; text: string }
  | { type: 'list' }
  | { type: 'auto'; text: string };

export function parseMemoryCommand(input: string): MemCommand | null {
  const t = input.trim();
  let m = /^(?:please\s+)?(?:remember|yaad\s*rakh(?:o|na)|yad\s*rakh(?:o|na))(?:\s+that|\s+ke|\s+ki)?[:,\s]+(.{3,})$/i.exec(t);
  if (m) return { type: 'remember', text: m[1].trim() };
  m = /^(?:please\s+)?(?:forget|bhool\s*jao|bhul\s*jao|delete from memory)(?:\s+that|\s+about)?[:,\s]+(.{2,})$/i.exec(t);
  if (m) return { type: 'forget', text: m[1].trim() };
  if (/\b(what do you (?:remember|know) about me|show (?:my )?memory|list (?:my )?memor(?:y|ies)|meri memory|tumhein kya yaad)\b/i.test(t)) return { type: 'list' };
  if (/^(?:i|we)\s+(?:always|usually|prefer|like to|want to see|mostly)\b.{4,}/i.test(t) || /^(?:my|our)\s+(?:fiscal year|financial year|business|shop|company|currency|accountant|boss|partner)\b.{4,}/i.test(t) || /^(?:mera|meri|hamara|hamari)\s+\w+.{6,}/i.test(t) && /\bhai\b/i.test(t))
    return { type: 'auto', text: t };
  return null;
}
