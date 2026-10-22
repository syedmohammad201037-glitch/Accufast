import type { ToolResult } from './types';

const SUFFIX: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9 };

export function extractNumbers(text: string): number[] {
  const out: number[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*([kKmMbB])?\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const base = parseFloat(m[1].replace(/,/g, ''));
    if (Number.isNaN(base)) continue;
    out.push(m[2] ? base * SUFFIX[m[2].toLowerCase()] : base);
  }
  return out;
}

function allowedNumbers(results: ToolResult[]): number[] {
  const set: number[] = [];
  for (const r of results) {
    r.numbers.forEach(n => set.push(Math.abs(n)));
    extractNumbers([r.summary, ...r.facts.map(f => f.text), r.period?.label || '', r.title].join(' ')).forEach(n => set.push(n));
    (r.table?.rows || []).forEach(row => Object.values(row).forEach(v => {
      if (typeof v === 'string') extractNumbers(v).forEach(n => set.push(n));
    }));
    set.push(r.table?.rows.length ?? 0, r.facts.length);
  }
  for (let i = 0; i <= 10; i++) set.push(i);
  return set;
}

const close = (a: number, b: number) => Math.abs(a - b) <= 0.51 || (b !== 0 && Math.abs(a - b) / Math.abs(b) <= 0.006);

/**
 * Anti-hallucination gate: every number in generated text must exist in the tool results
 * (allowing rounding and k/M abbreviations). Otherwise the text is rejected.
 */
const SPAN_WORDS = ['year', 'quarter', 'week'];
function unknownSpans(text: string, results: ToolResult[]): string[] {
  const hay = results.map(r => [r.summary, r.title, r.period?.label || '', ...r.facts.map(f => `${f.label} ${f.text}`), ...r.warnings].join(' ')).join(' ').toLowerCase();
  const t = text.toLowerCase();
  return SPAN_WORDS.filter(w => new RegExp(`\\b${w}s?\\b`).test(t) && !new RegExp(`\\b${w}s?\\b`).test(hay) && !(w === 'year' && /\\b20\\d\\d\\b/.test(hay)));
}

export function verifyNarrative(text: string, results: ToolResult[]): { ok: boolean; unknown: number[]; spans?: string[] } {
  const allowed = allowedNumbers(results);
  const unknown = extractNumbers(text).filter(n => !allowed.some(a => close(n, a)));
  const spans = unknownSpans(text, results);
  return { ok: unknown.length === 0 && spans.length === 0, unknown, ...(spans.length ? { spans } : {}) };
}
