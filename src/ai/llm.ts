export interface ModelOption { id: string; label: string; note: string }

/** Small instruction-tuned models that run in the browser on CPU (4-bit quantised ONNX). */
export const LLM_MODELS: ModelOption[] = [
  { id: 'onnx-community/SmolLM2-360M-Instruct', label: 'Lightest (SmolLM2 360M)', note: 'smallest download, fastest, simplest wording' },
  { id: 'onnx-community/Qwen2.5-0.5B-Instruct', label: 'Balanced (Qwen2.5 0.5B)', note: 'recommended for most computers' },
  { id: 'onnx-community/Qwen2.5-1.5B-Instruct', label: 'Best quality (Qwen2.5 1.5B)', note: 'large download, slower on weak CPUs' },
];
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';

export interface Progress { file?: string; loaded?: number; total?: number; pct: number }
type Pending = { resolve: (v: any) => void; reject: (e: Error) => void; onToken?: (t: string) => void; onProgress?: (p: Progress) => void };

class WorkerClient {
  private w: Worker | null = null;
  private pending = new Map<number, Pending>();
  private seq = 0;
  private files = new Map<string, { loaded: number; total: number }>();

  private ensure() {
    if (this.w) return this.w;
    this.w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.w.onmessage = (e: MessageEvent) => {
      const m = e.data; const p = this.pending.get(m.id); if (!p) return;
      if (m.type === 'token') p.onToken?.(m.t);
      else if (m.type === 'progress') {
        const x = m.p;
        if (x.file && x.total) {
          this.files.set(x.file, { loaded: x.loaded, total: x.total });
          let l = 0, t = 0; this.files.forEach(f => { l += f.loaded; t += f.total; });
          p.onProgress?.({ file: x.file, loaded: l, total: t, pct: t ? Math.round((l / t) * 100) : 0 });
        }
      } else if (m.type === 'done') { this.pending.delete(m.id); p.resolve(m.result); }
      else if (m.type === 'error') { this.pending.delete(m.id); p.reject(new Error(m.error)); }
    };
    this.w.onerror = (ev) => { this.pending.forEach(p => p.reject(new Error(ev.message || 'Worker crashed'))); this.pending.clear(); };
    return this.w;
  }

  call<T = any>(msg: Record<string, any>, hooks: Partial<Pending> = {}): Promise<T> {
    const id = ++this.seq;
    return new Promise<T>((resolve, reject) => { this.pending.set(id, { resolve, reject, ...hooks }); this.ensure().postMessage({ id, ...msg }); });
  }
  stop() { this.w?.postMessage({ id: -1, type: 'stop' }); }
  terminate() { this.w?.terminate(); this.w = null; this.pending.clear(); this.files.clear(); }
}

export type EngineState = 'off' | 'loading' | 'ready' | 'error';

/** Two independent workers: embeddings stay responsive while the LLM is generating. */
export class AIEngine {
  private embedW = new WorkerClient();
  private llmW = new WorkerClient();
  embedState: EngineState = 'off';
  llmState: EngineState = 'off';
  llmModel: string | null = null;
  lastError = '';

  async loadEmbedder(onProgress?: (p: Progress) => void) {
    if (this.embedState === 'ready' || this.embedState === 'loading') return;
    this.embedState = 'loading';
    try { await this.embedW.call({ type: 'load-embedder', model: EMBED_MODEL }, { onProgress }); this.embedState = 'ready'; }
    catch (e: any) { this.embedState = 'error'; this.lastError = e.message; throw e; }
  }
  async loadLLM(model: string, onProgress?: (p: Progress) => void) {
    if (this.llmState === 'loading') return;
    if (this.llmState === 'ready' && this.llmModel === model) return;
    if (this.llmState === 'ready') this.unloadLLM();
    this.llmState = 'loading'; this.llmModel = model;
    try { await this.llmW.call({ type: 'load-llm', model }, { onProgress }); this.llmState = 'ready'; }
    catch (e: any) { this.llmState = 'error'; this.lastError = e.message; throw e; }
  }
  unloadLLM() { this.llmW.terminate(); this.llmState = 'off'; this.llmModel = null; }

  embedReady() { return this.embedState === 'ready'; }
  llmReady() { return this.llmState === 'ready'; }

  embed = async (texts: string[]): Promise<number[][]> => {
    if (!this.embedReady()) throw new Error('Embedder not loaded');
    return this.embedW.call({ type: 'embed', texts });
  };

  generate(messages: { role: string; content: string }[], opts: { maxTokens?: number; onToken?: (t: string) => void } = {}): Promise<string> {
    if (!this.llmReady()) return Promise.reject(new Error('Language model not loaded'));
    return this.llmW.call<string>({ type: 'generate', messages, maxTokens: opts.maxTokens ?? 80 }, { onToken: opts.onToken });
  }
  stopGeneration() { this.llmW.stop(); }
}
