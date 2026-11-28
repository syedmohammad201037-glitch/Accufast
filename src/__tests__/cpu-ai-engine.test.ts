import { describe, it, expect } from 'vitest';
import { AIEngine, cpuEmbedText, LLM_MODELS } from '../ai/llm';
import { verifyNarrative } from '../ai/verify';
import type { ToolResult } from '../ai/types';

function cosine(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

describe('CPU-only AI Engine (zero GPU)', () => {
  it('initializes immediately without GPU or external downloads', async () => {
    const engine = new AIEngine();
    expect(engine.embedReady()).toBe(true);
    expect(engine.llmReady()).toBe(true);
    expect(LLM_MODELS.length).toBeGreaterThan(0);

    await engine.loadEmbedder();
    await engine.loadLLM(LLM_MODELS[0].id);
    expect(engine.embedReady()).toBe(true);
    expect(engine.llmReady()).toBe(true);
  });

  it('produces normalized CPU embeddings and bridges English + Roman Urdu synonyms', async () => {
    const engine = new AIEngine();
    const [vProfit, vMunafa, vStock] = await engine.embed([
      'What is my profit this month?',
      'is mahine kitna munafa hua',
      'which products are low in stock',
    ]);
    const norm = Math.sqrt(vProfit.reduce((s, x) => s + x * x, 0));
    expect(norm).toBeCloseTo(1, 5);
    expect(cosine(vProfit, vMunafa)).toBeGreaterThan(cosine(vProfit, vStock));
    expect(cpuEmbedText('').every(v => v === 0)).toBe(true);
  });

  it('generates verified insights using only tool numbers and answers general accounting concepts on CPU', async () => {
    const engine = new AIEngine();
    const general = await engine.generate([
      { role: 'system', content: 'You are an accounting teacher.' },
      { role: 'user', content: 'What is a balance sheet?' },
    ]);
    expect(general.toLowerCase()).toContain('assets');

    const res: ToolResult = {
      ok: true,
      tool: 'profit_loss',
      title: 'Profit & Loss',
      period: { label: 'October 2026', start: new Date(2026, 9, 1), end: new Date(2026, 9, 31) },
      summary: 'Net profit is Rs 400.',
      facts: [
        { label: 'Revenue', value: 1000, text: 'Rs 1,000' },
        { label: 'Net profit', value: 400, text: 'Rs 400' },
      ],
      sources: [{ collection: 'journalEntries', count: 3 }],
      warnings: [],
      numbers: [1000, 400],
    };

    const narration = await engine.generate([
      { role: 'system', content: 'You are a careful accounting assistant.' },
      {
        role: 'user',
        content: 'Question: profit?\n\nDATA:\n# Profit & Loss (October 2026)\nNet profit is Rs 400.\n- Revenue: Rs 1,000\n- Net profit: Rs 400',
      },
    ]);
    expect(narration.length).toBeGreaterThan(10);
    expect(verifyNarrative(narration, [res]).ok).toBe(true);
  });
});
