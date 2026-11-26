import React from 'react';
import { Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';

/** Basic, clear palette used by every chart in the app */
export const PALETTE = [
  '#FE9F43', // orange
  '#092C4C', // navy
  '#0F9385', // teal
  '#165EF0', // blue
  '#E04F16', // deep orange
  '#FFC107', // amber
  '#7539FF', // violet
  '#06AED4', // cyan
];
export const C = {
  indigo: '#FE9F43', emerald: '#3EB780', amber: '#FFC107', rose: '#E04F16',
  sky: '#06AED4', violet: '#7539FF', teal: '#0F9385', orange: '#FE9F43',
};

export type Fmt = (v: number) => string;
export const defaultFmt: Fmt = (v) => {
  if (v === undefined || v === null || isNaN(Number(v))) return '0';
  const num = Number(v);
  if (Math.abs(num) >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (Math.abs(num) >= 1e3) return `${(num / 1e3).toFixed(1)}k`;
  return `${Math.round(num * 100) / 100}`;
};

export interface Series { key: string; name?: string; color?: string; }

export const tick = { fill: 'var(--text-muted)', fontSize: 11, fontWeight: 400 };

/** Shortens long labels (product / customer names) so axes and legends stay clean. Full text stays in tooltips. */
export const short = (v: any, n = 12): string => {
  const t = String(v ?? '').trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};

/** Category-axis tick: truncated name, full name on hover (native <title>). */
export function CategoryTick({ x, y, payload, max = 13 }: any) {
  const full = String(payload?.value ?? '');
  return (
    <g transform={`translate(${x},${y})`}>
      <title>{full}</title>
      <text x={-4} y={0} dy={4} textAnchor="end" fill="var(--text-muted)" fontSize={11} fontWeight={400}>{short(full, max)}</text>
    </g>
  );
}

export function MinimalTip({ active, payload, label, fmt: fmtProp = defaultFmt }: any) {
  if (!active || !payload?.length) return null;
  // Tooltips show the full amount when the formatter provides one (axes stay compact)
  const fmt: Fmt = (fmtProp as any)?.full || fmtProp;
  return (
    <div
      className="rounded-xl border border-border-subtle bg-bg-card shadow-lg px-3 py-2 text-xs pointer-events-none z-50 text-text-main"
      style={{ minWidth: 135 }}
    >
      {(label ?? payload[0]?.payload?.name) !== undefined && (
        <p className="font-medium text-text-main mb-1">{String(label ?? payload[0]?.payload?.name)}</p>
      )}
      {payload.filter((p: any) => p.type !== 'none' && !String(p.dataKey).startsWith('_') && p.value !== null && p.value !== undefined).map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-3 py-0.5">
          <span className="flex items-center gap-1.5 text-text-muted font-medium">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: p.color || p.fill || p.stroke }} />
            {p.name ?? p.dataKey}
          </span>
          <span className="font-semibold tabular-nums text-text-main">
            {typeof p.value === 'number' ? fmt(p.value) : Array.isArray(p.value) ? `${fmt(p.value[0])} – ${fmt(p.value[1])}` : String(p.value ?? '0')}
          </span>
        </div>
      ))}
    </div>
  );
}

export function tip(fmt?: Fmt) {
  return <Tooltip content={<MinimalTip fmt={fmt} />} cursor={{ fill: 'var(--bg-alt)', opacity: 0.7 }} />;
}

export function Grid({ vertical = false }: { vertical?: boolean }) {
  return <CartesianGrid strokeDasharray="0" stroke="var(--border-subtle)" opacity={0.7} vertical={vertical} horizontal={!vertical || true} />;
}

export function XA({ dataKey = 'name', ...rest }: any) {
  return <XAxis dataKey={dataKey} tick={tick} axisLine={false} tickLine={false} dy={4} minTickGap={10} interval="preserveStartEnd" tickFormatter={(v: any) => short(v, 12)} {...rest} />;
}
export function YA({ fmt = defaultFmt, width = 64, ...rest }: any) {
  return <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} width={width} {...rest} />;
}

export const legendStyle = { fontSize: 12, color: 'var(--text-muted)', paddingTop: 8, fontWeight: 400 } as const;

export const colorOf = (s: Series, i: number) => s.color || PALETTE[i % PALETTE.length];

export function Empty({ h = '100%' }: { h?: number | string }) {
  return (
    <div
      style={{ height: h ?? '100%', minHeight: typeof h === 'number' ? h : 160 }}
      className="flex items-center justify-center text-xs text-text-muted w-full"
    >
      No data
    </div>
  );
}

/** Keeps the same array reference while the content is unchanged, so live store updates don't restart chart animations. */
export function useStable<T>(value: T): T {
  const ref = React.useRef<{ key: string; value: T } | null>(null);
  let key = '';
  try { key = JSON.stringify(value); } catch { key = String(Math.random()); }
  if (!ref.current || ref.current.key !== key) ref.current = { key, value };
  return ref.current.value;
}

let _uid = 0;
export function useUid(prefix = 'g') {
  const ref = React.useRef<string>('');
  if (!ref.current) ref.current = `${prefix}${++_uid}`;
  return ref.current;
}
