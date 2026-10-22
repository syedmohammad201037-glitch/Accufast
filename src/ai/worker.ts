/// <reference lib="webworker" />
// CPU-only inference worker (ONNX Runtime WASM). Never uses WebGPU.
import { pipeline, env, TextStreamer, InterruptableStoppingCriteria } from '@huggingface/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true; // after the first download the model is served from the browser cache (works offline)
const threads = (self as any).crossOriginIsolated ? Math.min(4, (navigator.hardwareConcurrency || 2)) : 1;
if (env.backends.onnx?.wasm) { env.backends.onnx.wasm.numThreads = threads; env.backends.onnx.wasm.proxy = false; }

let extractor: any = null;
let generator: any = null;
const stopper = new InterruptableStoppingCriteria();
const post = (m: any) => (self as any).postMessage(m);

self.onmessage = async (e: MessageEvent) => {
  const { id, type } = e.data;
  try {
    if (type === 'load-embedder') {
      extractor = await pipeline('feature-extraction', e.data.model, { dtype: 'q8', device: 'wasm', progress_callback: (p: any) => post({ id, type: 'progress', p }) } as any);
      post({ id, type: 'done' });
    } else if (type === 'load-llm') {
      generator = await pipeline('text-generation', e.data.model, { dtype: 'q4', device: 'wasm', progress_callback: (p: any) => post({ id, type: 'progress', p }) } as any);
      post({ id, type: 'done' });
    } else if (type === 'embed') {
      const out = await extractor(e.data.texts, { pooling: 'mean', normalize: true });
      post({ id, type: 'done', result: out.tolist() });
    } else if (type === 'generate') {
      stopper.reset();
      const streamer = new TextStreamer(generator.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (t: string) => post({ id, type: 'token', t }) });
      const out = await generator(e.data.messages, { max_new_tokens: e.data.maxTokens ?? 80, do_sample: false, repetition_penalty: 1.1, streamer, stopping_criteria: stopper });
      const last = out[0].generated_text.at(-1);
      post({ id, type: 'done', result: typeof last === 'string' ? last : last?.content ?? '' });
    } else if (type === 'stop') {
      stopper.interrupt();
    }
  } catch (err: any) {
    post({ id, type: 'error', error: String(err?.message || err) });
  }
};
