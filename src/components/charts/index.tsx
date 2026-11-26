import React, { useMemo } from 'react';
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, LineChart, Line, AreaChart, Area,
  PieChart as RPie, Pie, Cell, RadarChart as RRadar, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  ScatterChart as RScatter, Scatter, ZAxis, XAxis, YAxis, Legend, ReferenceLine, LabelList, Tooltip,
} from 'recharts';
import {
  PALETTE, C, Fmt, defaultFmt, Series, tip, Grid, XA, YA, legendStyle, colorOf, Empty, useUid, useStable, tick, MinimalTip, short, CategoryTick,
} from './shared';

export { PALETTE, C } from './shared';
export type { Series, Fmt } from './shared';

interface Base {
  data: any[];
  series?: Series[];
  xKey?: string;
  height?: number | string;
  fmt?: Fmt;
  legend?: boolean;
  compact?: boolean; // hides axes (for small KPI cards)
}

const wrap = (h: number | string = '100%', children: React.ReactElement) => (
  <div style={{ width: '100%', height: h ?? '100%', minHeight: typeof h === 'number' ? h : 220, position: 'relative' }}>
    <ResponsiveContainer width="100%" height="100%" minHeight={typeof h === 'number' ? h : 220}>{children}</ResponsiveContainer>
  </div>
);
const M = { top: 8, right: 8, left: 0, bottom: 0 };
const has = (d: any[]) => Array.isArray(d) && d.length > 0;
const leg = (on = true) => (on ? <Legend iconType="circle" iconSize={7} wrapperStyle={legendStyle} formatter={(v: any) => short(v, 16)} /> : null);

/* 1 ─ Combo: bars + line */
function ComboChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base & { lineKeys?: string[] }) {
  if (!has(data)) return <Empty h={height} />;
  const bars = series.filter((s: any) => s.type !== 'line');
  const lines = series.filter((s: any) => s.type === 'line');
  return wrap(height,
    <ComposedChart data={data} margin={M}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {bars.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.name} fill={colorOf(s, i)} radius={[6, 6, 0, 0]} maxBarSize={26} />)}
      {lines.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s, bars.length + i)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />)}
    </ComposedChart>);
}

/* 2 ─ Grouped bar */
function GroupedBarChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true, pointColors }: Base & { pointColors?: string[] }) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <BarChart data={data} margin={M} barGap={3}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => (
        <Bar key={s.key} dataKey={s.key} name={s.name} fill={colorOf(s, i)} radius={[6, 6, 0, 0]} maxBarSize={series.length === 1 ? 38 : 22}>
          {pointColors && series.length === 1 ? data.map((_: any, j: number) => <Cell key={j} fill={pointColors[j % pointColors.length]} />) : null}
        </Bar>
      ))}
    </BarChart>);
}

/* 3 ─ Stacked bar */
function StackedBarChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <BarChart data={data} margin={M}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => (
        <Bar key={s.key} dataKey={s.key} name={s.name} stackId="a" fill={colorOf(s, i)} maxBarSize={34}
          radius={i === series.length - 1 ? [5, 5, 0, 0] : 0} />
      ))}
    </BarChart>);
}

/* 4 ─ Multi-line trend */
function MultiLineChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <LineChart data={data} margin={M}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => <Line key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s, i)} strokeWidth={2} connectNulls
        dot={data.length <= 14 ? { r: 2.5, strokeWidth: 0 } : false} activeDot={{ r: 4, strokeWidth: 2, fill: '#fff' }} />)}
    </LineChart>);
}

/* 5 ─ Gradient area (single or multi). `compact` = KPI sparkline: fills its parent exactly, auto-zooms the Y range. */
function GradientAreaChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = false, compact = false }: Base) {
  const uid = useUid('ga');
  if (!has(data)) return <Empty h={height} />;

  if (compact) {
    const key = series[0]?.key || 'v';
    const color = colorOf(series[0] || { key }, 0);
    const vals = data.map((d: any) => Number(d[key]) || 0);
    const min = Math.min(...vals), max = Math.max(...vals);
    const isAllZero = vals.every(v => v === 0);
    const isFlat = min === max;

    // Domain calculation:
    // If all zero or flat positive, start baseline at 0 so area fills from bottom instead of drawing a cut through the middle
    let domain: [number, number];
    if (isAllZero) {
      domain = [0, 10];
    } else if (isFlat) {
      domain = [0, max > 0 ? max * 1.25 : 10];
    } else if (min >= 0) {
      domain = [0, max * 1.15];
    } else {
      const pad = (max - min) * 0.15;
      domain = [min - pad, max + pad];
    }

    const last = data.length - 1;
    return (
      <div style={{ width: '100%', height: '100%', position: 'relative' }}>
        <ResponsiveContainer width="100%" height="100%" minHeight={0} minWidth={0}>
          <AreaChart data={data} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
            <defs>
              <linearGradient id={`${uid}-0`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={isAllZero ? 0.05 : 0.2} />
                <stop offset="100%" stopColor={color} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <YAxis hide domain={domain} />
            <Area 
              type="monotone" 
              dataKey={key} 
              stroke={color} 
              strokeWidth={isAllZero ? 1 : 2} 
              strokeOpacity={isAllZero ? 0.3 : 1}
              strokeDasharray={isAllZero ? '3 3' : undefined}
              fill={`url(#${uid}-0)`} 
              isAnimationActive={false}
              dot={(p: any) => (!isAllZero && p.index === last)
                ? <circle key="last" cx={p.cx} cy={p.cy} r={3.5} fill={color} stroke="var(--bg-card)" strokeWidth={2} />
                : <g key={p.index} />} 
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    );
  }

  return wrap(height,
    <AreaChart data={data} margin={M}>
      <defs>
        {series.map((s, i) => (
          <linearGradient key={s.key} id={`${uid}-${i}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={colorOf(s, i)} stopOpacity={0.22} />
            <stop offset="100%" stopColor={colorOf(s, i)} stopOpacity={0.02} />
          </linearGradient>
        ))}
      </defs>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s, i)} strokeWidth={2}
        fill={`url(#${uid}-${i})`} />)}
    </AreaChart>);
}

/* 6 ─ Stacked area */
function StackedAreaChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <AreaChart data={data} margin={M}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => <Area key={s.key} type="monotone" stackId="1" dataKey={s.key} name={s.name} stroke={colorOf(s, i)}
        strokeWidth={1.5} fill={colorOf(s, i)} fillOpacity={0.45} />)}
    </AreaChart>);
}

/* 7 ─ Horizontal bar (ranked). Each row gets its own color. */
function HorizontalBarChartBase({ data, series, xKey = 'name', height, fmt = defaultFmt, valueKey = 'value', yWidth = 90, maxRows = 5 }:
  Base & { valueKey?: string; yWidth?: number; maxRows?: number }) {
  if (!has(data)) return <Empty h={height} />;
  const key = series?.[0]?.key || valueKey;
  data = data.slice(0, maxRows); // ranked charts stay readable: top rows only
  return wrap(height,
    <BarChart data={data} layout="vertical" margin={{ top: 4, right: 36, left: 0, bottom: 0 }}>
      <Grid vertical />
      <XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} />
      <YAxis type="category" dataKey={xKey} tick={<CategoryTick max={13} />} axisLine={false} tickLine={false} width={Math.min(yWidth, 92)} interval={0} />
      {tip(fmt)}
      <Bar dataKey={key} name={series?.[0]?.name} radius={[0, 6, 6, 0]} maxBarSize={14}>
        {data.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
        <LabelList dataKey={key} position="right" formatter={(v: any) => fmt(Number(v))} style={{ fill: 'var(--text-muted)', fontSize: 10, fontWeight: 500 }} />
      </Bar>
    </BarChart>);
}

/* 8 ─ Step line */
function StepLineChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <LineChart data={data} margin={M}>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend)}
      {series.map((s, i) => <Line key={s.key} type="stepAfter" dataKey={s.key} name={s.name} stroke={colorOf(s, i)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />)}
    </LineChart>);
}

/* 9 ─ Margin % trend (rows must carry a percentage key) */
function MarginTrendChartBase({ data, xKey = 'name', height, dataKey = 'margin', name = 'Margin %', color = C.violet, target }:
  Base & { dataKey?: string; name?: string; color?: string; target?: number }) {
  const uid = useUid('mt');
  if (!has(data)) return <Empty h={height} />;
  const pf: Fmt = (v) => `${Math.round(v * 10) / 10}%`;
  return wrap(height,
    <AreaChart data={data} margin={M}>
      <defs>
        <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.16} /><stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <Grid /><XA dataKey={xKey} /><YA fmt={pf} />{tip(pf)}
      {target !== undefined && <ReferenceLine y={target} stroke={C.amber} strokeDasharray="4 4" label={{ value: `Target ${target}%`, fill: C.amber, fontSize: 10, position: 'insideTopRight' }} />}
      <ReferenceLine y={0} stroke="var(--border-subtle)" />
      <Area type="monotone" dataKey={dataKey} name={name} stroke={color} strokeWidth={2} fill={`url(#${uid})`} dot={{ r: 3, fill: color, strokeWidth: 0 }} />
    </AreaChart>);
}

/* 10 ─ Waterfall. items: {name, value, total?:true}. 'total' bars show the running sum. Uses floating [start,end] bars so negatives work. */
function WaterfallChartBase({ data, height, fmt = defaultFmt }: Base) {
  const rows = useMemo(() => {
    let run = 0;
    return (data || []).map((d: any) => {
      if (d.total) return { name: d.name, range: [Math.min(0, run), Math.max(0, run)], delta: run, kind: 'total' };
      const start = run; run += Number(d.value) || 0;
      return { name: d.name, range: [Math.min(start, run), Math.max(start, run)], delta: Number(d.value) || 0, kind: (Number(d.value) || 0) >= 0 ? 'up' : 'down' };
    });
  }, [data]);
  if (!has(rows)) return <Empty h={height} />;
  const col = (k: string) => (k === 'total' ? C.indigo : k === 'up' ? C.emerald : C.rose);
  return wrap(height,
    <BarChart data={rows} margin={M}>
      <Grid /><XA /><YA fmt={fmt} />
      <ReferenceLine y={0} stroke="var(--border-subtle)" />
      <Tooltip cursor={{ fill: 'var(--border-subtle)', opacity: 0.18 }} content={({ active, payload }: any) =>
        active && payload?.length ? <MinimalTip active label={payload[0].payload.name} payload={[{ name: payload[0].payload.kind === 'total' ? 'Total' : 'Change', value: payload[0].payload.delta, color: col(payload[0].payload.kind) }]} fmt={fmt} /> : null} />
      <Bar dataKey="range" radius={4} maxBarSize={34}>
        {rows.map((r: any, i: number) => <Cell key={i} fill={col(r.kind)} />)}
      </Bar>
    </BarChart>);
}

/* 11 ─ Doughnut / 12 ─ Pie */
function PieBase({ data, height, fmt = defaultFmt, inner, centerLabel, centerValue, legend = true }:
  Base & { inner: number; centerLabel?: string; centerValue?: string }) {
  const rows = (data || []).filter((d: any) => Number(d.value) > 0);
  if (!rows.length) return <Empty h={height} />;
  return (
    <div style={{ width: '100%', height: height ?? '100%', position: 'relative' }}>
      <ResponsiveContainer width="100%" height="100%">
        <RPie>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius={`${inner}%`} outerRadius="82%" paddingAngle={inner ? 2 : 1}
            cornerRadius={inner ? 5 : 3} stroke="var(--bg-card)" strokeWidth={inner ? 0 : 2}>
            {rows.map((r: any, i: number) => <Cell key={i} fill={r.color || PALETTE[i % PALETTE.length]} />)}
          </Pie>
          {tip(fmt)}{leg(legend)}
        </RPie>
      </ResponsiveContainer>
      {inner > 0 && (centerLabel || centerValue) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none" style={{ paddingBottom: legend ? 26 : 0 }}>
          <span className="text-xs text-text-muted">{centerLabel}</span>
          <span className="text-base font-semibold text-text-main tabular-nums">{centerValue}</span>
        </div>
      )}
    </div>
  );
}
const DoughnutBase = (p: Base & { centerLabel?: string; centerValue?: string }) => <PieBase {...p} inner={52} />;
const PieChartBase = (p: Base) => <PieBase {...p} inner={0} />;

/* 13 ─ Polar area (hand-drawn SVG: equal angles, radius = value) */
function PolarAreaChartBase({ data, height = 260, fmt = defaultFmt }: Base) {
  const rows = (data || []).filter((d: any) => Number(d.value) > 0);
  if (!rows.length) return <Empty h={height} />;
  const max = Math.max(...rows.map((r: any) => Number(r.value) || 0));
  const safeMax = max > 0 ? max : 1;
  const cx = 150, cy = 140, R = 110, n = rows.length, step = (Math.PI * 2) / n;
  const pt = (a: number, r: number) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
  return (
    <div style={{ width: '100%', height }} className="flex flex-col items-center">
      <svg viewBox="0 0 300 270" className="w-full" style={{ maxHeight: typeof height === 'number' ? height - 26 : undefined }}>
        {[0.25, 0.5, 0.75, 1].map((k) => <circle key={k} cx={cx} cy={cy} r={R * k} fill="none" stroke="var(--border-subtle)" strokeDasharray="3 3" />)}
        {rows.map((r: any, i: number) => {
          const a0 = i * step, a1 = (i + 1) * step - 0.03, rr = Math.max(8, ((Number(r.value) || 0) / safeMax) * R);
          const [x0, y0] = pt(a0, rr), [x1, y1] = pt(a1, rr);
          const col = r.color || PALETTE[i % PALETTE.length];
          const [lx, ly] = pt((a0 + a1) / 2, Math.min(R + 12, rr + 10));
          return (
            <g key={i}>
              <path d={`M${cx},${cy} L${x0},${y0} A${rr},${rr} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1},${y1} Z`} fill={col} fillOpacity={0.78} stroke="var(--bg-card)" strokeWidth={1.5}>
                <title>{`${r.name}: ${fmt(r.value)}`}</title>
              </path>
              {n <= 8 && <text x={lx} y={ly} fontSize="8.5" textAnchor="middle" fill="var(--text-muted)">{String(r.name).slice(0, 10)}</text>}
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-text-muted">
        {rows.slice(0, 6).map((r: any, i: number) => (
          <span key={i} className="flex items-center gap-1"><span className="w-2 h-2 rounded-full" style={{ background: r.color || PALETTE[i % PALETTE.length] }} />{short(r.name, 14)}</span>
        ))}
      </div>
    </div>
  );
}

/* 14 ─ Radar. data rows: {name, <seriesKey>: number} */
function RadarChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  if (!has(data)) return <Empty h={height} />;
  return wrap(height,
    <RRadar cx="50%" cy="50%" outerRadius="72%" data={data}>
      <PolarGrid stroke="var(--border-subtle)" />
      <PolarAngleAxis dataKey={xKey} tick={tick} />
      <PolarRadiusAxis tick={false} axisLine={false} />
      {series.map((s, i) => <Radar key={s.key} dataKey={s.key} name={s.name} stroke={colorOf(s, i)} fill={colorOf(s, i)} fillOpacity={0.25} strokeWidth={2} />)}
      {tip(fmt)}{leg(legend && series.length > 1)}
    </RRadar>);
}

/* 15 ─ Scatter. data rows: {x, y, name?} */
function ScatterPlotBase({ data, height, xName = 'X', yName = 'Y', xFmt = defaultFmt, yFmt = defaultFmt, color = C.sky }:
  Base & { xName?: string; yName?: string; xFmt?: Fmt; yFmt?: Fmt; color?: string }) {
  const safeData = useMemo(() => {
    return (data || []).map((d: any) => ({
      ...d,
      name: d.name || 'Product',
      x: Number(d.x) || 0,
      y: Number(d.y) || 0,
    }));
  }, [data]);
  if (!safeData.length) return <Empty h={height} />;
  return wrap(height,
    <RScatter margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
      <Grid vertical />
      <XAxis type="number" dataKey="x" name={xName} tick={tick} axisLine={false} tickLine={false} tickFormatter={xFmt} />
      <YAxis type="number" dataKey="y" name={yName} tick={tick} axisLine={false} tickLine={false} tickFormatter={yFmt} width={64} />
      <ZAxis range={[60, 60]} />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ active, payload }: any) => active && payload?.length ? (
        <MinimalTip active label={payload[0].payload.name} payload={[
          { name: xName, value: ((xFmt as any).full || xFmt)(payload[0].payload.x), color }, { name: yName, value: ((yFmt as any).full || yFmt)(payload[0].payload.y), color }]} />) : null} />
      <Scatter data={safeData} fill={color} fillOpacity={0.75} />
    </RScatter>);
}

/* 16 ─ Bubble. data rows: {x, y, z, name?} */
function BubbleChartBase({ data, height, xName = 'X', yName = 'Y', zName = 'Size', xFmt = defaultFmt, yFmt = defaultFmt, color = C.rose }:
  Base & { xName?: string; yName?: string; zName?: string; xFmt?: Fmt; yFmt?: Fmt; color?: string }) {
  const safeData = useMemo(() => {
    return (data || []).map((d: any) => ({
      ...d,
      name: d.name || 'Product',
      x: Number(d.x) || 0,
      y: Number(d.y) || 0,
      z: Math.max(10, Number(d.z) || 10),
    }));
  }, [data]);
  if (!safeData.length) return <Empty h={height} />;
  return wrap(height,
    <RScatter margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
      <Grid vertical />
      <XAxis type="number" dataKey="x" name={xName} tick={tick} axisLine={false} tickLine={false} tickFormatter={xFmt} />
      <YAxis type="number" dataKey="y" name={yName} tick={tick} axisLine={false} tickLine={false} tickFormatter={yFmt} width={64} />
      <ZAxis type="number" dataKey="z" range={[70, 700]} name={zName} />
      <Tooltip cursor={{ strokeDasharray: '3 3' }} content={({ active, payload }: any) => active && payload?.length ? (
        <MinimalTip active label={payload[0].payload.name} payload={[
          { name: xName, value: ((xFmt as any).full || xFmt)(payload[0].payload.x), color }, { name: yName, value: ((yFmt as any).full || yFmt)(payload[0].payload.y), color }, { name: zName, value: payload[0].payload.z, color }]} fmt={(v: number) => defaultFmt(v)} />) : null} />
      <Scatter data={safeData} fill={color} fillOpacity={0.55} stroke={color} />
    </RScatter>);
}

/* 17 ─ Gauge (semicircle) */
export function GaugeChart({ value, max = 100, label, suffix = '%', color, height = 150, thresholds = [0.4, 0.75] }:
  { value: number; max?: number; label?: string; suffix?: string; color?: string; height?: number; thresholds?: [number, number] | number[] }) {
  const safeVal = (typeof value === 'number' && !isNaN(value)) ? value : 0;
  const safeMax = (typeof max === 'number' && !isNaN(max) && max > 0) ? max : 100;
  const pct = Math.max(0, Math.min(1, safeVal / safeMax));
  const col = color || (pct < thresholds[0] ? C.rose : pct < thresholds[1] ? C.amber : C.emerald);
  const r = 70, cx = 90, cy = 88, len = Math.PI * r;
  const arc = `M ${cx - r},${cy} A ${r},${r} 0 0 1 ${cx + r},${cy}`;
  return (
    <div style={{ width: '100%', height }} className="flex flex-col items-center justify-center">
      <svg viewBox="0 0 180 104" className="w-full" style={{ maxHeight: height - (label ? 18 : 0) }}>
        <path d={arc} fill="none" stroke="var(--border-subtle)" strokeWidth={13} strokeLinecap="round" />
        <path d={arc} fill="none" stroke={col} strokeWidth={13} strokeLinecap="round" strokeDasharray={`${len * pct} ${len}`} style={{ transition: 'stroke-dasharray .6s ease' }} />
        <text x={cx} y={cy - 8} textAnchor="middle" fontSize="22" fontWeight="700" fill="var(--text-main)" fontFamily="monospace">{Math.round(pct * safeMax * 10) / 10}{suffix}</text>
        <text x={cx - r} y={cy + 13} textAnchor="middle" fontSize="8" fill="var(--text-muted)">0</text>
        <text x={cx + r} y={cy + 13} textAnchor="middle" fontSize="8" fill="var(--text-muted)">{safeMax}{suffix}</text>
      </svg>
      {label && <span className="text-[10.5px] text-text-muted -mt-1">{label}</span>}
    </div>
  );
}

/* 18 ─ Floating range: rows {name, min, max} → bars floating between min and max */
function FloatingRangeChartBase({ data, height, fmt = defaultFmt, minKey = 'min', maxKey = 'max', name = 'Range' }:
  Base & { minKey?: string; maxKey?: string; name?: string }) {
  const rows = useMemo(() => (data || []).map((d: any) => ({ ...d, range: [Number(d[minKey]) || 0, Number(d[maxKey]) || 0] })), [data, minKey, maxKey]);
  if (!has(rows)) return <Empty h={height} />;
  return wrap(height,
    <BarChart data={rows} margin={M}>
      <Grid /><XA /><YA fmt={fmt} />{tip(fmt)}
      <Bar dataKey="range" name={name} radius={6} maxBarSize={22}>
        {rows.map((_: any, i: number) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} fillOpacity={0.85} />)}
      </Bar>
    </BarChart>);
}

/* 19 ─ Cumulative totals: converts each series to running totals */
function CumulativeChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, legend = true }: Base) {
  const uid = useUid('cu');
  const rows = useMemo(() => {
    const run: Record<string, number> = {};
    return (data || []).map((d: any) => {
      const o: any = { [xKey]: d[xKey] };
      series.forEach((s) => { run[s.key] = (run[s.key] || 0) + (Number(d[s.key]) || 0); o[s.key] = Math.round(run[s.key] * 100) / 100; });
      return o;
    });
  }, [data, series, xKey]);
  if (!has(rows)) return <Empty h={height} />;
  return wrap(height,
    <AreaChart data={rows} margin={M}>
      <defs>{series.map((s, i) => (
        <linearGradient key={s.key} id={`${uid}-${i}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colorOf(s, i)} stopOpacity={0.18} /><stop offset="100%" stopColor={colorOf(s, i)} stopOpacity={0} />
        </linearGradient>))}
      </defs>
      <Grid /><XA dataKey={xKey} /><YA fmt={fmt} />{tip(fmt)}{leg(legend && series.length > 1)}
      {series.map((s, i) => <Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s, i)} strokeWidth={2} fill={`url(#${uid}-${i})`} />)}
    </AreaChart>);
}

/* 20 ─ Dual-axis: left series (bars) vs right series (line, own scale) */
function DualAxisChartBase({ data, series = [], xKey = 'name', height, fmt = defaultFmt, rightFmt = defaultFmt, legend = true }:
  Base & { rightFmt?: Fmt }) {
  if (!has(data)) return <Empty h={height} />;
  const left = series.filter((s: any) => s.axis !== 'right');
  const right = series.filter((s: any) => s.axis === 'right');
  return wrap(height,
    <ComposedChart data={data} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
      <Grid /><XA dataKey={xKey} />
      <YAxis yAxisId="l" tick={tick} axisLine={false} tickLine={false} tickFormatter={fmt} width={64} />
      <YAxis yAxisId="r" orientation="right" tick={tick} axisLine={false} tickLine={false} tickFormatter={rightFmt} width={45} />
      {tip(fmt)}{leg(legend)}
      {left.map((s, i) => <Bar key={s.key} yAxisId="l" dataKey={s.key} name={s.name} fill={colorOf(s, i)} radius={[6, 6, 0, 0]} maxBarSize={24} fillOpacity={0.9} />)}
      {right.map((s, i) => <Line key={s.key} yAxisId="r" type="monotone" dataKey={s.key} name={s.name} stroke={colorOf(s, left.length + i)} strokeWidth={2} dot={false} activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }} />)}
    </ComposedChart>);
}

/* ─ Reusable titled card so every page looks consistent ─ */
export function ChartCard({ title, subtitle, children, className = '', h = 260, icon: Icon, action }:
  { title: string; subtitle?: string; badge?: string; children: React.ReactNode; className?: string; h?: number; icon?: React.ComponentType<{ className?: string }>; action?: React.ReactNode }) {
  return (
    <div className={`bg-bg-card border border-border-subtle rounded-lg card-rise ${className}`}>
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-border-subtle min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-brand-primary/10 text-brand-primary shrink-0">
            {Icon ? <Icon className="w-4 h-4" /> : <span className="w-2.5 h-2.5 rounded-sm bg-brand-primary" />}
          </span>
          <div className="min-w-0">
            <h3 className="font-bold text-[16px] text-text-main truncate leading-tight">{title}</h3>
            {subtitle && <p className="text-xs text-text-muted truncate">{subtitle}</p>}
          </div>
        </div>
        {action}
      </div>
      <div className="p-4"><div style={{ height: h }} className="w-full">{children}</div></div>
    </div>
  );
}


/* ─ Every data chart is wrapped so unchanged data keeps a stable reference (no animation restarts / flicker) ─ */
function stable<P extends { data?: any }>(Comp: React.ComponentType<P>): React.FC<P> {
  const W: React.FC<P> = (props) => <Comp {...props} data={useStable(props.data)} />;
  return W;
}
export const ComboChart = stable(ComboChartBase as React.ComponentType<any>) as React.FC<any>;
export const GroupedBarChart = stable(GroupedBarChartBase as React.ComponentType<any>) as React.FC<any>;
export const StackedBarChart = stable(StackedBarChartBase as React.ComponentType<any>) as React.FC<any>;
export const MultiLineChart = stable(MultiLineChartBase as React.ComponentType<any>) as React.FC<any>;
export const GradientAreaChart = stable(GradientAreaChartBase as React.ComponentType<any>) as React.FC<any>;
export const StackedAreaChart = stable(StackedAreaChartBase as React.ComponentType<any>) as React.FC<any>;
export const HorizontalBarChart = stable(HorizontalBarChartBase as React.ComponentType<any>) as React.FC<any>;
export const StepLineChart = stable(StepLineChartBase as React.ComponentType<any>) as React.FC<any>;
export const MarginTrendChart = stable(MarginTrendChartBase as React.ComponentType<any>) as React.FC<any>;
export const WaterfallChart = stable(WaterfallChartBase as React.ComponentType<any>) as React.FC<any>;
export const PolarAreaChart = stable(PolarAreaChartBase as React.ComponentType<any>) as React.FC<any>;
export const RadarChart = stable(RadarChartBase as React.ComponentType<any>) as React.FC<any>;
export const ScatterPlot = stable(ScatterPlotBase as React.ComponentType<any>) as React.FC<any>;
export const BubbleChart = stable(BubbleChartBase as React.ComponentType<any>) as React.FC<any>;
export const FloatingRangeChart = stable(FloatingRangeChartBase as React.ComponentType<any>) as React.FC<any>;
export const CumulativeChart = stable(CumulativeChartBase as React.ComponentType<any>) as React.FC<any>;
export const DualAxisChart = stable(DualAxisChartBase as React.ComponentType<any>) as React.FC<any>;
export const DoughnutChart = stable(DoughnutBase as React.ComponentType<any>) as React.FC<any>;
export const PieChart = stable(PieChartBase as React.ComponentType<any>) as React.FC<any>;

/* ─ Data helpers shared by pages ─ */
export function monthlySeries<T>(rows: T[], getDate: (r: T) => any, getVals: (r: T) => Record<string, number>, last = 6) {
  const m: Record<string, any> = {};
  const now = new Date();

  // Pre-seed continuous monthly timeline so every chart displays smooth continuous data
  for (let i = last - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const name = d.toLocaleString('default', { month: 'short', year: '2-digit' });
    m[k] = { _k: k, name };
  }

  const knownKeys = new Set<string>();

  (rows || []).forEach((r) => {
    let rawDate: any = getDate(r);
    if (!rawDate) return;
    if (typeof rawDate?.toDate === 'function') rawDate = rawDate.toDate();
    const d = rawDate instanceof Date ? rawDate : new Date(rawDate);
    if (isNaN(d.getTime())) return;
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (!m[k]) {
      m[k] = { _k: k, name: d.toLocaleString('default', { month: 'short', year: '2-digit' }) };
    }
    const vals = getVals(r) || {};
    Object.entries(vals).forEach(([key, v]) => {
      knownKeys.add(key);
      const num = Number(v);
      m[k][key] = (m[k][key] || 0) + (isNaN(num) ? 0 : num);
    });
  });

  // Ensure all known keys are initialized to 0 across all timeline months
  Object.values(m).forEach((monthObj: any) => {
    knownKeys.forEach((key) => {
      if (monthObj[key] === undefined) {
        monthObj[key] = 0;
      } else {
        monthObj[key] = Math.round(monthObj[key] * 100) / 100;
      }
    });
  });

  return Object.values(m).sort((a: any, b: any) => a._k.localeCompare(b._k)).slice(-last).map(({ _k, ...rest }: any) => rest);
}
export function sumBy<T>(rows: T[], keyFn: (r: T) => string, valFn: (r: T) => number, top = 8) {
  const m: Record<string, number> = {};
  (rows || []).forEach((r) => {
    const k = keyFn(r) || 'General';
    const num = Number(valFn(r));
    m[k] = (m[k] || 0) + (isNaN(num) ? 0 : num);
  });
  return Object.entries(m)
    .map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }))
    .filter((x) => x.value !== 0)
    .sort((a, b) => b.value - a.value)
    .slice(0, top);
}
