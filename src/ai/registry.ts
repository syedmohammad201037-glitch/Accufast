import type { ToolDef } from './types';
import { TOOLS as BASE_TOOLS, findByName } from './tools';
import { PREDICT_TOOLS } from './predict-tools';
import { EXPLORE_TOOLS } from './explore-tools';
import { DISCOUNT_TOOLS } from './discount-tools';
import { SHOP_TOOLS } from './shop-tools';
import { BOOKS_TOOLS } from './books-tools';
import { MODULE_TOOLS } from './module-tools';
import { ENTITY_TOOLS } from './entity-tools';
import { INSIGHT_TOOLS } from './insight-tools';
import { MORE_TOOLS } from './more-tools';
import { INDUSTRY_AI_TOOLS } from './industry-ai-tools';

/** Specific tools first, generic ones last (ties in routing go to the earlier tool). */
const selfCheck: ToolDef = {
  name: 'self_check', title: 'AI tools self-check', perm: 'reports', needs: 'all',
  description: 'Runs every AI tool on your real data and reports which ones work, which have no data yet and which fail. For admins to verify the assistant.',
  keywords: ['self check', 'selfcheck', 'check all tools', 'test all tools', 'which tools work', 'tools working', 'ai health check', 'ai tools check'],
  boost: /\b(self ?check|check all tools|test all tools|ai tools? check)\b/i,
  examples: ['run self check', 'test all tools', 'which AI tools are working'],
  run(ctx) {
    const rows: { tool: string; status: string; note: string }[] = [];
    for (const t of TOOLS) {
      if (t.name === 'self_check' || t.usesEntity) continue;
      try {
        const r = t.run({ ...ctx, entity: undefined, limit: 5 });
        const unreadable = r.warnings.find(w => w.startsWith('Could not read'));
        rows.push({ tool: t.name, status: r.ok ? (unreadable ? 'Partial' : 'Works') : 'No data / not ready', note: unreadable || (r.ok ? '' : r.summary.slice(0, 110)) });
      } catch (e: any) { rows.push({ tool: t.name, status: 'FAILS', note: String(e?.message || e).slice(0, 110) }); }
    }
    const c = (s: string) => rows.filter(r => r.status === s).length;
    const order: Record<string, number> = { 'FAILS': 0, 'Partial': 1, 'No data / not ready': 2, 'Works': 3 };
    return {
      ok: true, tool: 'self_check', title: 'AI tools self-check',
      summary: `Ran ${rows.length} tools on your data: ${c('Works')} work, ${c('No data / not ready')} have no data yet, ${c('Partial')} could not read some collections, ${c('FAILS')} crashed.${c('FAILS') ? ' Crashed: ' + rows.filter(r => r.status === 'FAILS').map(r => r.tool).join(', ') + '.' : ''}`,
      facts: [{ label: 'Works', value: c('Works'), text: String(c('Works')), tone: 'good' }, { label: 'No data yet', value: c('No data / not ready'), text: String(c('No data / not ready')) }, { label: 'Partial', value: c('Partial'), text: String(c('Partial')) }, { label: 'Crashed', value: c('FAILS'), text: String(c('FAILS')), tone: c('FAILS') ? 'bad' : 'good' }],
      table: { columns: [{ key: 'tool', label: 'Tool' }, { key: 'status', label: 'Status' }, { key: 'note', label: 'Note' }], rows: rows.sort((a, b) => order[a.status] - order[b.status]) },
      sources: [], warnings: ['Tools that need a name (product, customer, supplier, account) are skipped here.'], numbers: [c('Works'), c('No data / not ready'), c('Partial'), c('FAILS'), rows.length],
    };
  },
};

export const TOOLS: ToolDef[] = [...DISCOUNT_TOOLS, ...SHOP_TOOLS, ...BOOKS_TOOLS, ...MODULE_TOOLS, ...ENTITY_TOOLS, ...INSIGHT_TOOLS, ...MORE_TOOLS, ...INDUSTRY_AI_TOOLS, ...BASE_TOOLS, ...PREDICT_TOOLS, ...EXPLORE_TOOLS, selfCheck];
export const TOOL_MAP = new Map(TOOLS.map(t => [t.name, t]));
export { findByName };
