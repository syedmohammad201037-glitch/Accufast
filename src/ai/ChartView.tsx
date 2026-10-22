import React from 'react';
import { GroupedBarChart, GradientAreaChart, DoughnutChart, HorizontalBarChart, WaterfallChart, ChartCard } from '../components/charts';
import { makeCurrencyFmt } from '../lib/utils';
import type { ChartSpec } from './types';

const plain = (n: number) => (Math.abs(n) >= 1000 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n) : String(Math.round(n * 10) / 10));
const full = (n: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(n);
function makeUnitFmt(unit: NonNullable<ChartSpec['unit']>) {
  const axis = unit === 'percent' ? (n: number) => `${plain(n)}%` : plain;
  const tip = unit === 'days' ? (n: number) => `${full(n)} day${n === 1 ? '' : 's'}` : unit === 'percent' ? (n: number) => `${full(n)}%` : full;
  return Object.assign((n: number) => axis(n), { full: tip });
}

export default function ChartView({ spec, currency }: { spec: ChartSpec; currency: string }) {
  const fmt = !spec.unit || spec.unit === 'money' ? makeCurrencyFmt(currency) : makeUnitFmt(spec.unit);
  const series = spec.series || [{ key: 'value', name: spec.title }];
  let body: React.ReactNode;
  switch (spec.type) {
    case 'hbar': body = <HorizontalBarChart data={spec.data} fmt={fmt} maxRows={10} />; break;
    case 'donut': body = <DoughnutChart data={spec.data} fmt={fmt} />; break;
    case 'waterfall': body = <WaterfallChart data={spec.data} fmt={fmt} />; break;
    case 'area':
    case 'line': body = <GradientAreaChart data={spec.data} series={series} fmt={fmt} />; break;
    default: body = <GroupedBarChart data={spec.data} series={series} fmt={fmt} legend={series.length > 1} />;
  }
  return <ChartCard title={spec.title} h={240}>{body}</ChartCard>;
}
