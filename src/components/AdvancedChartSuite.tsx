import React, { useMemo } from 'react';
import {
  ResponsiveContainer, CartesianGrid, XAxis, YAxis, Tooltip, Legend,
  BarChart, Bar, LineChart, Line, AreaChart, Area, ComposedChart,
  PieChart, Pie, Cell, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  PolarRadiusAxis, RadialBarChart, RadialBar, ScatterChart, Scatter, ZAxis,
} from 'recharts';

export interface AdvancedChartSuiteProps {
  revenueTrend: Array<{ name: string; revenue: number; profit: number; cogs?: number }>;
  cashFlow: Array<{ name: string; Inflows: number; Outflows: number }>;
  inventory: Array<{ name: string; Stocks: number; 'Min Alert'?: number; Valuation: number }>;
  categories: Array<{ name: string; value: number }>;
  receivables?: Array<{ range: string; amount: number }>;
  health?: Array<{ subject: string; indexScore: number; fullMark?: number }>;
  currency?: string;
}

const palette = ['#6366f1', '#06b6d4', '#22c55e', '#f59e0b', '#f43f5e', '#8b5cf6', '#14b8a6', '#ec4899'];
const money = (v: number, currency = 'USD') => {
  try { return new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1, style: 'currency', currency }).format(v || 0); }
  catch { return `${currency} ${Math.round(v || 0).toLocaleString()}`; }
};

const Axis = (props: any) => <CartesianGrid {...props} stroke="var(--chart-grid)" strokeDasharray="2 6" vertical={false} />;
const Tip = ({ active, payload, label, currency, percent = false }: any) => active && payload?.length ? (
  <div className="chart-tip">
    <div className="chart-tip-label">{label}</div>
    {payload.map((p: any, i: number) => <div key={i} className="chart-tip-row">
      <span className="chart-tip-name"><i style={{ background: p.color }} />{p.name}</span>
      <b>{percent ? `${Number(p.value).toFixed(1)}%` : typeof p.value === 'number' ? money(p.value, currency) : p.value}</b>
    </div>)}
  </div>
) : null;

function Card({ title, subtitle, children, accent = '#6366f1', className = '', tag }: { title: string; subtitle: string; children: React.ReactNode; accent?: string; className?: string; tag?: string }) {
  return <article className={`modern-chart-card ${className}`} style={{ '--chart-accent': accent } as React.CSSProperties}>
    <div className="chart-card-head">
      <div className="chart-title-wrap">
        <span className="chart-accent-dot" />
        <div><h3>{title}</h3><p>{subtitle}</p></div>
      </div>
      {tag && <span className="chart-tag">{tag}</span>}
    </div>
    <div className="chart-canvas">{children}</div>
  </article>;
}

const common = { margin: { top: 12, right: 8, left: 0, bottom: 0 } };
const axisTick = { fill: 'var(--chart-muted)', fontSize: 10 };
const axisLine = { stroke: 'transparent' };

export default function AdvancedChartSuite({ revenueTrend, cashFlow, inventory, categories, receivables = [], health = [], currency = 'USD' }: AdvancedChartSuiteProps) {
  const marginTrend = useMemo(() => revenueTrend.map(d => ({ ...d, margin: d.revenue ? (d.profit / d.revenue) * 100 : 0 })), [revenueTrend]);
  const cumulative = useMemo(() => { let total = 0; return revenueTrend.map(d => { total += d.profit; return { name: d.name, total }; }); }, [revenueTrend]);
  const waterfall = useMemo(() => {
    let running = 0;
    return revenueTrend.map((d, i) => { const change = i === 0 ? d.revenue : d.profit; const start = running; running += change; return { name: d.name, start, change, end: running, positive: change >= 0 ? change : 0, negative: change < 0 ? Math.abs(change) : 0 }; });
  }, [revenueTrend]);
  const bubble = inventory.map((d, i) => ({ name: d.name, stock: d.Stocks, value: d.Valuation, size: Math.max(35, d.Valuation || 1), index: i + 1 }));
  const range = inventory.slice(0, 8).map(d => ({ name: d.name, base: Math.max(0, d['Min Alert'] || 0), range: Math.max(0, d.Stocks - (d['Min Alert'] || 0)), stock: d.Stocks }));
  const gauge = Math.max(0, Math.min(100, health[0]?.indexScore ?? (revenueTrend.length ? Math.round((revenueTrend.at(-1)?.profit || 0) / Math.max(1, revenueTrend.at(-1)?.revenue || 1) * 100) : 0)));
  const polar = categories.slice(0, 6).map((d, i) => ({ ...d, fill: palette[i % palette.length] }));
  const pie = categories.slice(0, 6).map((d, i) => ({ ...d, fill: palette[i % palette.length] }));
  const latest = revenueTrend.at(-1);
  const previous = revenueTrend.at(-2);
  const delta = previous?.revenue ? ((latest!.revenue - previous.revenue) / previous.revenue) * 100 : 0;
  const latestMargin = latest?.revenue ? ((latest.profit / latest.revenue) * 100) : 0;

  return <section className="modern-analytics-suite">
    <div className="analytics-hero">
      <div>
        <div className="analytics-eyebrow"><span /> Visual analytics</div>
        <h2>Business at a glance</h2>
        <p>20 focused views for revenue, cash, margin, inventory and financial health.</p>
      </div>
      <div className="analytics-live"><span /> Live data</div>
    </div>

    <div className="analytics-kpis">
      <div className="mini-kpi"><span className="kpi-icon purple">↗</span><div><small>Revenue</small><strong>{money(latest?.revenue || 0, currency)}</strong><em className={delta >= 0 ? 'up' : 'down'}>{delta >= 0 ? '+' : ''}{delta.toFixed(1)}%</em></div></div>
      <div className="mini-kpi"><span className="kpi-icon green">✓</span><div><small>Profit</small><strong>{money(latest?.profit || 0, currency)}</strong><em className={latest?.profit && latest.profit >= 0 ? 'up' : 'down'}>{latest?.profit && latest.profit >= 0 ? 'Positive' : 'Review'}</em></div></div>
      <div className="mini-kpi"><span className="kpi-icon orange">%</span><div><small>Margin</small><strong>{latestMargin.toFixed(1)}%</strong><em>Current period</em></div></div>
      <div className="mini-kpi"><span className="kpi-icon cyan">◎</span><div><small>Health</small><strong>{gauge}%</strong><em>Operating index</em></div></div>
    </div>

    <div className="chart-grid">
      <Card title="Revenue + profit" subtitle="Revenue scale with profit overlay" accent="#6366f1" className="span-2" tag="Combo">
        <ResponsiveContainer><ComposedChart data={revenueTrend} {...common}><defs><linearGradient id="comboBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6366f1"/><stop offset="1" stopColor="#8b5cf6"/></linearGradient></defs><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="revenue" name="Revenue" fill="url(#comboBar)" radius={[7,7,2,2]} barSize={24}/><Line dataKey="profit" name="Profit" stroke="#22c55e" strokeWidth={3} dot={false}/></ComposedChart></ResponsiveContainer>
      </Card>
      <Card title="Cash movement" subtitle="Inflow and outflow comparison" accent="#06b6d4" tag="Grouped">
        <ResponsiveContainer><BarChart data={cashFlow} {...common} barGap={7}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="Inflows" fill="#22c55e" radius={[6,6,2,2]} barSize={14}/><Bar dataKey="Outflows" fill="#f43f5e" radius={[6,6,2,2]} barSize={14}/></BarChart></ResponsiveContainer>
      </Card>
      <Card title="Cash composition" subtitle="Movement by period" accent="#f59e0b" tag="Stacked">
        <ResponsiveContainer><BarChart data={cashFlow} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="Inflows" stackId="cash" fill="#22c55e" radius={[6,6,0,0]}/><Bar dataKey="Outflows" stackId="cash" fill="#f59e0b" radius={[0,0,2,2]}/></BarChart></ResponsiveContainer>
      </Card>
      <Card title="Performance trend" subtitle="Revenue, profit and cost" accent="#8b5cf6" className="span-2" tag="Multi-line">
        <ResponsiveContainer><LineChart data={revenueTrend} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Legend iconType="circle" wrapperStyle={{fontSize:11,color:'var(--chart-muted)'}}/><Line dataKey="revenue" name="Revenue" stroke="#6366f1" strokeWidth={3} dot={false}/><Line dataKey="profit" name="Profit" stroke="#22c55e" strokeWidth={3} dot={false}/><Line dataKey="cogs" name="Cost" stroke="#f59e0b" strokeWidth={2.5} dot={false}/></LineChart></ResponsiveContainer>
      </Card>
      <Card title="Revenue intensity" subtitle="Smooth volume trend" accent="#6366f1" tag="Gradient area">
        <ResponsiveContainer><AreaChart data={revenueTrend} {...common}><defs><linearGradient id="revenueGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#6366f1" stopOpacity=".38"/><stop offset=".65" stopColor="#8b5cf6" stopOpacity=".12"/><stop offset="1" stopColor="#8b5cf6" stopOpacity="0"/></linearGradient></defs><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Area type="monotone" dataKey="revenue" stroke="#6366f1" fill="url(#revenueGlow)" strokeWidth={3}/></AreaChart></ResponsiveContainer>
      </Card>
      <Card title="Cost layers" subtitle="Cost and profit contribution" accent="#14b8a6" tag="Stacked area">
        <ResponsiveContainer><AreaChart data={revenueTrend} {...common}><defs><linearGradient id="cogsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#f59e0b" stopOpacity=".3"/><stop offset="1" stopColor="#f59e0b" stopOpacity="0"/></linearGradient><linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#22c55e" stopOpacity=".3"/><stop offset="1" stopColor="#22c55e" stopOpacity="0"/></linearGradient></defs><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Area dataKey="cogs" name="Cost" stackId="1" stroke="#f59e0b" fill="url(#cogsFill)" strokeWidth={2}/><Area dataKey="profit" name="Profit" stackId="1" stroke="#22c55e" fill="url(#profitFill)" strokeWidth={2}/></AreaChart></ResponsiveContainer>
      </Card>
      <Card title="Inventory value" subtitle="Highest-value items" accent="#8b5cf6" tag="Horizontal bar">
        <ResponsiveContainer><BarChart data={inventory.slice(0,8)} layout="vertical" {...common}><XAxis type="number" tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><YAxis type="category" dataKey="name" width={82} tick={axisTick} axisLine={axisLine} tickLine={false}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="Valuation" fill="#8b5cf6" radius={[0,8,8,0]} barSize={14}/></BarChart></ResponsiveContainer>
      </Card>
      <Card title="Cash pulse" subtitle="Inflow progression" accent="#06b6d4" tag="Step line">
        <ResponsiveContainer><LineChart data={cashFlow} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Line type="stepAfter" dataKey="Inflows" name="Inflows" stroke="#06b6d4" strokeWidth={3} dot={false}/></LineChart></ResponsiveContainer>
      </Card>
      <Card title="Margin trend" subtitle="Profitability over time" accent="#ec4899" tag="Margin %">
        <ResponsiveContainer><LineChart data={marginTrend} {...common}><defs><linearGradient id="marginStroke" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#ec4899"/><stop offset="1" stopColor="#8b5cf6"/></linearGradient></defs><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} unit="%"/><Tooltip content={<Tip percent/>}/><Line dataKey="margin" name="Margin" stroke="url(#marginStroke)" strokeWidth={3.5} dot={false}/></LineChart></ResponsiveContainer>
      </Card>
      <Card title="Profit bridge" subtitle="How periods move the total" accent="#f59e0b" className="span-2" tag="Waterfall">
        <ResponsiveContainer><BarChart data={waterfall} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Bar dataKey="start" stackId="wf" fill="transparent"/><Bar dataKey="positive" stackId="wf" fill="#22c55e" radius={[6,6,2,2]}/><Bar dataKey="negative" stackId="wf" fill="#f43f5e" radius={[2,2,6,6]}/></BarChart></ResponsiveContainer>
      </Card>
      <Card title="Category mix" subtitle="Share of current categories" accent="#6366f1" tag="Doughnut">
        <ResponsiveContainer><PieChart><Pie data={pie} dataKey="value" nameKey="name" innerRadius="61%" outerRadius="82%" paddingAngle={4} stroke="none">{pie.map((d,i)=><Cell key={i} fill={d.fill}/>)}</Pie><Tooltip formatter={(v:any)=>money(v,currency)}/><Legend iconType="circle" wrapperStyle={{fontSize:10}}/></PieChart></ResponsiveContainer>
      </Card>
      <Card title="Receivables mix" subtitle="Aging distribution" accent="#f43f5e" tag="Pie">
        <ResponsiveContainer><PieChart><Pie data={receivables} dataKey="amount" nameKey="range" outerRadius="78%" stroke="var(--bg-card)" strokeWidth={3}>{receivables.map((_,i)=><Cell key={i} fill={palette[i%palette.length]}/>)}</Pie><Tooltip formatter={(v:any)=>money(v,currency)}/></PieChart></ResponsiveContainer>
      </Card>
      <Card title="Category magnitude" subtitle="Relative category weight" accent="#14b8a6" tag="Polar area">
        <ResponsiveContainer><RadialBarChart innerRadius="18%" outerRadius="88%" data={polar} startAngle={90} endAngle={-270}><RadialBar dataKey="value" background={{fill:'var(--chart-track)'}} cornerRadius={7}>{polar.map((d,i)=><Cell key={i} fill={d.fill}/>)}</RadialBar><Legend iconType="circle" wrapperStyle={{fontSize:10}}/></RadialBarChart></ResponsiveContainer>
      </Card>
      <Card title="Business health" subtitle="Operational dimensions" accent="#8b5cf6" tag="Radar">
        <ResponsiveContainer><RadarChart data={health}><PolarGrid stroke="var(--chart-grid)"/><PolarAngleAxis dataKey="subject" tick={axisTick}/><PolarRadiusAxis domain={[0,100]} tick={false} axisLine={false}/><Radar dataKey="indexScore" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={.2} strokeWidth={2}/></RadarChart></ResponsiveContainer>
      </Card>
      <Card title="Stock vs value" subtitle="Inventory relationship" accent="#f59e0b" tag="Scatter">
        <ResponsiveContainer><ScatterChart {...common}><CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 6"/><XAxis dataKey="stock" name="Stock" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis dataKey="value" name="Value" tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip cursor={{stroke:'var(--chart-accent)',strokeDasharray:'3 3'}} content={<Tip currency={currency}/>}/><Scatter data={bubble} fill="#f59e0b" fillOpacity={.75}/></ScatterChart></ResponsiveContainer>
      </Card>
      <Card title="Inventory bubble map" subtitle="Stock, value and scale" accent="#06b6d4" tag="Bubble">
        <ResponsiveContainer><ScatterChart {...common}><CartesianGrid stroke="var(--chart-grid)" strokeDasharray="2 6"/><XAxis dataKey="index" type="number" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis dataKey="stock" name="Stock" tick={axisTick} axisLine={axisLine} tickLine={false}/><ZAxis dataKey="size" range={[70,850]}/><Tooltip cursor={{stroke:'var(--chart-accent)',strokeDasharray:'3 3'}}/><Scatter data={bubble} fill="#06b6d4" fillOpacity={.62}/></ScatterChart></ResponsiveContainer>
      </Card>
      <Card title="Health index" subtitle="Current operating score" accent="#22c55e" tag="Gauge">
        <div className="gauge-wrap"><ResponsiveContainer><RadialBarChart innerRadius="70%" outerRadius="100%" startAngle={220} endAngle={-40} data={[{name:'Health',value:gauge}]}><RadialBar dataKey="value" cornerRadius={14} background={{fill:'var(--chart-track)'}} fill="#22c55e"/><text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="gauge-value">{gauge}%</text><text x="50%" y="66%" textAnchor="middle" dominantBaseline="middle" className="gauge-label">health</text></RadialBarChart></ResponsiveContainer></div>
      </Card>
      <Card title="Stock range" subtitle="Alert level vs actual stock" accent="#84cc16" tag="Floating range">
        <ResponsiveContainer><BarChart data={range} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false}/><Tooltip content={<Tip/>}/><Bar dataKey="base" stackId="range" fill="transparent"/><Bar dataKey="range" stackId="range" fill="#84cc16" radius={[7,7,2,2]}/></BarChart></ResponsiveContainer>
      </Card>
      <Card title="Cumulative profit" subtitle="Running total through time" accent="#8b5cf6" className="span-2" tag="Cumulative">
        <ResponsiveContainer><AreaChart data={cumulative} {...common}><defs><linearGradient id="cumFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8b5cf6" stopOpacity=".3"/><stop offset="1" stopColor="#8b5cf6" stopOpacity="0"/></linearGradient></defs><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><Tooltip content={<Tip currency={currency}/>}/><Area dataKey="total" name="Cumulative profit" stroke="#8b5cf6" fill="url(#cumFill)" strokeWidth={3}/></AreaChart></ResponsiveContainer>
      </Card>
      <Card title="Revenue + margin" subtitle="Volume and profitability together" accent="#ec4899" className="span-2" tag="Dual-axis">
        <ResponsiveContainer><ComposedChart data={marginTrend} {...common}><Axis/><XAxis dataKey="name" tick={axisTick} axisLine={axisLine} tickLine={false}/><YAxis yAxisId="money" tick={axisTick} axisLine={axisLine} tickLine={false} tickFormatter={v=>money(v,currency)}/><YAxis yAxisId="pct" orientation="right" tick={axisTick} axisLine={axisLine} tickLine={false} unit="%"/><Tooltip content={<Tip currency={currency}/>}/><Legend iconType="circle" wrapperStyle={{fontSize:11}}/><Bar yAxisId="money" dataKey="revenue" name="Revenue" fill="#6366f1" radius={[7,7,2,2]} barSize={24}/><Line yAxisId="pct" dataKey="margin" name="Margin" stroke="#ec4899" strokeWidth={3.5} dot={false}/></ComposedChart></ResponsiveContainer>
      </Card>
    </div>
  </section>;
}
