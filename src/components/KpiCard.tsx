import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { GradientAreaChart } from './charts';
import { cn } from '../lib/utils';
import { pctChange } from '../lib/kpi-utils';

export interface KpiCardProps {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Already-formatted value (string or node, e.g. <AnimatedCounter />). */
  value: React.ReactNode;
  /** Small line under the value, e.g. "128 sales". */
  subText?: React.ReactNode;
  /** Sparkline series. Needs real, time-ordered points. */
  data?: { v: number }[];
  /** Hex colour used for the sparkline and icon chip. */
  color: string;
  /** Percent change versus the previous period. null/undefined = not comparable (hidden). */
  delta?: number | null;
  /** For costs, a rise is bad: colours the delta red instead of green. */
  invertDelta?: boolean;
  /** Label next to the delta, e.g. "vs prev. 30d". */
  deltaLabel?: string;
  onClick?: () => void;
  className?: string;
  key?: React.Key;
}

export { pctChange };

const isFlat = (d?: { v: number }[]) => !d || d.length < 2 || d.every(p => p.v === d[0].v);

export default function KpiCard({
  title, icon: Icon, value, subText, data, color, delta, invertDelta, deltaLabel, onClick, className,
}: KpiCardProps) {
  const hasDelta = delta !== null && delta !== undefined && Number.isFinite(delta);
  const up = hasDelta && (delta as number) > 0.05;
  const down = hasDelta && (delta as number) < -0.05;
  const good = invertDelta ? down : up;
  const bad = invertDelta ? up : down;
  const flat = isFlat(data);

  const Wrapper: any = onClick ? 'button' : 'div';
  return (
    <Wrapper
      {...(onClick ? { type: 'button', onClick } : {})}
      className={cn(
        'group relative @container w-full min-w-0 overflow-hidden text-center rounded-2xl border border-border-subtle bg-bg-card p-4 sm:p-5',
        'flex flex-col items-center gap-3 shadow-2xs card-move card-rise',
        onClick && 'cursor-pointer hover:border-text-muted/40 focus-visible:outline-2 focus-visible:outline-brand-primary',
        className,
      )}
    >
      {/* Title row (centered) */}
      <div className="flex items-center justify-center gap-2 min-w-0 max-w-full">
        <span
          className="grid place-items-center w-7 h-7 rounded-lg shrink-0"
          style={{ backgroundColor: `${color}1f`, color }}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
        </span>
        <span className="text-xs font-medium text-text-muted truncate">{title}</span>
      </div>

      {/* Value: always centered (also when the amount is 0), bigger on wider cards */}
      <div className="min-w-0 w-full text-center">
        <div className="w-full text-center text-2xl @[13rem]:text-[1.7rem] @[17rem]:text-3xl font-bold tracking-tight text-text-main font-mono tabular-nums leading-tight truncate">
          {value}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-[11px] text-text-muted min-w-0 text-center">
          {hasDelta && (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums',
                good && 'bg-emerald-500/10 text-emerald-700',
                bad && 'bg-rose-500/10 text-rose-700',
                !good && !bad && 'bg-bg-alt text-text-muted',
              )}
            >
              {up ? <ArrowUpRight className="w-3 h-3 shrink-0" /> : down ? <ArrowDownRight className="w-3 h-3 shrink-0" /> : <Minus className="w-3 h-3 shrink-0" />}
              {Math.abs(delta as number) >= 1000 ? '999+' : Math.abs(delta as number).toFixed(1)}%
            </span>
          )}
          {subText && <span className="truncate max-w-full">{subText}</span>}
          {hasDelta && deltaLabel && <span className="shrink-0 opacity-70 hidden sm:inline">· {deltaLabel}</span>}
        </div>
      </div>

      {/* Clean KPI Mini Chart */}
      {data && data.length > 0 && (
        <div className="w-full h-9 min-w-0 mt-0.5 pointer-events-none">
          <GradientAreaChart
            data={data.length === 1 ? [data[0], data[0]] : data}
            series={[{ key: 'v', color }]}
            compact
            height={36}
          />
        </div>
      )}

    </Wrapper>
  );
}
