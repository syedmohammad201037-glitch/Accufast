import React from 'react';
import { Tooltip, XAxis, YAxis, CartesianGrid } from 'recharts';

/** Colorful-but-minimal palette used by every chart in the app */
export const PALETTE = [
  '#6366f1', // indigo
  '#10b981', // emerald
  '#f59e0b', // amber
  '#f43f5e', // rose
  '#0ea5e9', // sky
  '#8b5cf6', // violet
  '#14b8a6', // teal
  '#f97316', // orange
];
export const C = {
  indigo: PALETTE[0], emerald: PALETTE[1], amber: PALETTE[2], rose: PALETTE[3],
  sky: PALETTE[4], violet: PALETTE[5], teal: PALETTE[6], orange: PALETTE[7],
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

export const tick = { fill: 'var(--text-muted)', fontSize: 11, fontWeight: 500 };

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
      <text x={-4} y={0} dy={4} textAnchor="end" fill="var(--text-muted)" fontSize={11} fontWeight={500}>{short(full, max)}</text>
    </g>
  );
}

export function MinimalTip({ active, payload, label, fmt: fmtProp = defaultFmt }: any) {
  if (!active || !payload?.length) return null;
  // Tooltips show the full amount when the formatter provides one (axes stay compact)
  const fmt: Fmt = (fmtProp as any)?.full || fmtProp;
  return (
    <div
      className="rounded-xl border border-border-subtle bg-bg-card/95 backdrop-blur-md shadow-xl px-3 py-2 text-[11px] pointer-events-none z-50 text-text-main"
      style={{ minWidth: 135 }}
    >
      {(label ?? payload[0]?.payload?.name) !== undefined && (
        <p className="font-bold text-text-main mb-1 tracking-tight">{String(label ?? payload[0]?.payload?.name)}</p>
      )}
      {payload.filter((p: any) => p.type !== 'none' && !String(p.dataKey).startsWith('_') && p.value !== null && p.value !== undefined).map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-3 py-0.5">
          <span className="flex items-center gap-1.5 text-text-muted font-medium">
            <span className="w-2 h-2 rounded-full shrink-0 shadow-xs" style={{ background: p.color || p.fill || p.stroke }} />
            {p.name ?? p.dataKey}
          </span>
          <span className="font-mono font-bold text-text-main">
            {typeof p.value === 'number' ? fmt(p.value) : Array.isArray(p.value) ? `${fmt(p.value[0])} – ${fmt(p.value[1])}` : String(p.value ?? '0')}
          </span>
        </div>
      ))}
    </div>
  );
}

export function tip(fmt?: Fmt) {
  return <Tooltip content={<MinimalTip fmt={fmt} />} cursor={{ fill: 'var(--border-subtle)', opacity: 0.18 }} />;
}

export function Grid({ vertical = false }: { vertical?: boolean }) {
  return <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" opacity={0.5} vertical={vertical} horizontal={!vertical || true} />;
}

export function XA({ dataKey = 'name', ...rest }: any) {
  return <XAxis dataKey={dataKey} tick={tick} axisLine={false} tickLine={false} dy={4} minTickGap={10} interval="preserveStartEnd" tickFormatter={(v: any) => short(v, 12)} {...rest} />;
}
export function YA({ fmt = defaultFmt, width = 64, ...rest }: any) {
  return <YAxis tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} width={width} {...rest} />;
}

export const legendStyle = { fontSize: 11, color: 'var(--text-muted)', paddingTop: 6, fontWeight: 400 } as const;

export const colorOf = (s: Series, i: number) => s.color || PALETTE[i % PALETTE.length];

export function Empty({ h = '100%' }: { h?: number | string }) {
  return (
    <div
      style={{ height: h ?? '100%', minHeight: typeof h === 'number' ? h : 160 }}
      className="flex flex-col items-center justify-center text-xs font-medium text-text-muted gap-1.5 w-full bg-bg-alt/25 rounded-xl border border-dashed border-border-subtle/60"
    >
      <div className="w-6 h-6 rounded-full bg-bg-alt flex items-center justify-center text-text-muted text-[10px] font-bold">∅</div>
      <span>No data available for this timeframe</span>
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
