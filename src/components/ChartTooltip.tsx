import React from 'react';
import { formatCurrency } from '../lib/utils';

export interface ModernChartTooltipProps {
  active?: boolean;
  payload?: any[];
  label?: string;
  currency?: string;
  totalLiquidity?: number;
  isLiquidity?: boolean;
  titlePrefix?: string;
}

export function ModernChartTooltip({
  active,
  payload,
  label,
  currency = 'USD',
  totalLiquidity,
  isLiquidity = false,
  titlePrefix
}: ModernChartTooltipProps) {
  if (!active || !payload || !payload.length) {
    return null;
  }

  // Calculate total for percentage computations if applicable
  const currentTotal = totalLiquidity || payload.reduce((sum, p) => sum + (typeof p.value === 'number' ? Math.max(0, p.value) : 0), 0);

  return (
    <div className="bg-bg-card/95 backdrop-blur-md border border-border-subtle shadow-xl rounded-xl p-3 min-w-[190px] max-w-[290px] pointer-events-none transition-all duration-150 ease-out z-50">
      {/* Tooltip Header */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-border-subtle/80">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
          <p className="text-xs font-semibold text-text-main truncate font-display">
            {titlePrefix ? `${titlePrefix}: ` : ''}{label || payload[0]?.name || 'Detail'}
          </p>
        </div>
        {isLiquidity && payload[0]?.payload?.code && (
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-alt text-text-muted border border-border-subtle shrink-0">
            {payload[0].payload.code}
          </span>
        )}
      </div>

      {/* Tooltip Items */}
      <div className="space-y-2">
        {payload.map((entry: any, index: number) => {
          const rawVal = entry.value;
          const isNum = typeof rawVal === 'number';
          const entryColor = entry.color || entry.fill || entry.stroke || '#3b82f6';
          const name = entry.name || entry.dataKey || 'Value';

          // Percentage calculation if valid
          let pctStr = '';
          if (isNum && currentTotal > 0) {
            const pct = Math.min(100, Math.max(0, (rawVal / currentTotal) * 100));
            pctStr = `${pct.toFixed(1)}%`;
          }

          // Value styling
          const isProfit = String(entry.dataKey).toLowerCase().includes('profit');
          const isExpense = String(entry.dataKey).toLowerCase().includes('expense');
          const isRevenue = String(entry.dataKey).toLowerCase().includes('rev');

          return (
            <div key={`tip-item-${index}`} className="space-y-0.5">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-text-muted text-[11.5px]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0 shadow-xs"
                    style={{ backgroundColor: entryColor }}
                  />
                  <span className="truncate max-w-[130px]">{name}</span>
                </span>
                <span
                  className={`font-mono font-bold text-xs ${
                    isProfit
                      ? rawVal >= 0
                        ? 'text-emerald-600'
                        : 'text-rose-600'
                      : isExpense
                      ? 'text-rose-600'
                      : isRevenue
                      ? 'text-blue-600'
                      : 'text-text-main'
                  }`}
                >
                  {isNum ? formatCurrency(rawVal, currency) : rawVal}
                </span>
              </div>

              {/* Optional share pill for liquidity or breakdown */}
              {isLiquidity && pctStr && isNum && rawVal > 0 && (
                <div className="flex items-center justify-between text-[10px] text-text-muted pl-3.5 pt-0.5 font-mono">
                  <span>Share of Total:</span>
                  <span className="font-semibold text-text-main bg-bg-alt px-1.5 py-0.2 rounded border border-border-subtle">
                    {pctStr}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Comparison footer if multiple items exist (e.g. Revenue vs Expense) */}
      {payload.length >= 2 && payload.some((p: any) => p.dataKey === 'revenue') && payload.some((p: any) => p.dataKey === 'expense' || p.dataKey === 'expenses') && (
        <div className="mt-2.5 pt-2 border-t border-border-subtle/80 flex items-center justify-between text-[10.5px]">
          <span className="text-text-muted font-medium">Net Flow:</span>
          {(() => {
            const rev = payload.find((p: any) => p.dataKey === 'revenue')?.value || 0;
            const exp = payload.find((p: any) => p.dataKey === 'expense' || p.dataKey === 'expenses')?.value || 0;
            const net = rev - exp;
            return (
              <span className={`font-mono font-bold ${net >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatCurrency(net, currency)}
              </span>
            );
          })()}
        </div>
      )}
    </div>
  );
}

export default ModernChartTooltip;
