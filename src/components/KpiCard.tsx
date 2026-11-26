import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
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
  /** Solid coloured card (DreamsPOS hero style) instead of the white stat card. */
  solid?: boolean;
  onClick?: () => void;
  className?: string;
  key?: React.Key;
}

export { pctChange };

export default function KpiCard({
  title, icon: Icon, value, subText, color, delta, invertDelta, deltaLabel, solid, onClick, className,
}: KpiCardProps) {
  const hasDelta = delta !== null && delta !== undefined && Number.isFinite(delta);
  const up = hasDelta && (delta as number) > 0.05;
  const down = hasDelta && (delta as number) < -0.05;
  const good = invertDelta ? down : up;
  const bad = invertDelta ? up : down;

  const Wrapper: any = onClick ? 'button' : 'div';
  const pct = hasDelta
    ? `${up ? '+' : down ? '-' : ''}${Math.abs(delta as number) >= 1000 ? '999+' : Math.abs(delta as number).toFixed(0)}%`
    : null;
  const DeltaIcon = up ? ArrowUpRight : down ? ArrowDownRight : Minus;

  if (solid) {
    return (
      <Wrapper
        {...(onClick ? { type: 'button', onClick } : {})}
        style={{ backgroundColor: color }}
        className={cn(
          '@container w-full min-w-0 overflow-hidden text-left rounded-lg p-4 text-white',
          'flex items-center gap-3 transition-opacity',
          onClick && 'cursor-pointer hover:opacity-95',
          className,
        )}
      >
        <span className="grid place-items-center w-12 h-12 rounded-lg bg-white shrink-0" style={{ color }}>
          <Icon className="w-6 h-6" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] text-white/90 truncate">{title}</div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[20px] @[14rem]:text-[22px] font-bold tabular-nums leading-tight truncate">{value}</span>
            {pct && (
              <span className={cn('inline-flex items-center gap-0.5 shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold bg-white', good ? 'text-emerald-600' : bad ? 'text-rose-600' : 'text-slate-500')}>
                <DeltaIcon className="w-3 h-3" />{pct}
              </span>
            )}
          </div>
          {subText && <div className="text-xs text-white/80 truncate mt-0.5">{subText}</div>}
        </div>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      {...(onClick ? { type: 'button', onClick } : {})}
      className={cn(
        '@container w-full min-w-0 overflow-hidden text-left rounded-lg border border-border-subtle bg-bg-card p-4',
        'flex flex-col gap-3 transition-shadow',
        onClick && 'cursor-pointer hover:shadow-sm',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <div className="text-[20px] @[14rem]:text-[22px] font-bold text-text-main tabular-nums leading-tight truncate">{value}</div>
          <div className="text-[14px] text-text-muted truncate mt-0.5">{title}</div>
        </div>
        <span className="grid place-items-center w-12 h-12 rounded-lg shrink-0" style={{ backgroundColor: `${color}1f`, color }}>
          <Icon className="w-6 h-6" />
        </span>
      </div>
      {(pct || subText) && (
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-border-subtle text-[13px] min-w-0">
          <span className="truncate min-w-0">
            {pct && <span className={cn('font-semibold', good && 'text-emerald-600', bad && 'text-rose-600', !good && !bad && 'text-text-muted')}>{pct}</span>}
            {pct && deltaLabel && <span className="text-text-muted"> {deltaLabel}</span>}
            {!pct && subText && <span className="text-text-muted">{subText}</span>}
          </span>
        </div>
      )}
    </Wrapper>
  );
}
