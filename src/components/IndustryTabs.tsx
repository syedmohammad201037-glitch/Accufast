import React, { useState } from 'react';
import { cn } from '../lib/utils';
import ScrollArrows from './ScrollArrows';

export interface IndustryTab { id: string; label: string; node: React.ReactNode }
/** Tab bar (arrow-scrolled, no slider) for pages that combine several lists. Only the open tab is mounted. */
export default function IndustryTabs({ tabs, title, subtitle, icon: Icon }: { tabs: IndustryTab[]; title: string; subtitle?: string; icon: React.ElementType }) {
  const [active, setActive] = useState(tabs[0].id);
  const current = tabs.find(t => t.id === active) || tabs[0];
  return (
    <div className="space-y-4 p-2 sm:p-4 animate-fade-in">
      <div className="flex items-center gap-3 bg-bg-card border border-border-subtle p-4 sm:p-5 rounded-3xl">
        <div className="p-2.5 bg-brand-primary/10 rounded-2xl text-brand-primary shrink-0"><Icon className="w-6 h-6" /></div>
        <div className="min-w-0"><h1 className="text-lg sm:text-xl font-bold text-text-main font-display">{title}</h1>{subtitle && <p className="text-xs text-text-muted mt-0.5">{subtitle}</p>}</div>
      </div>
      <ScrollArrows variant="edge" className="flex items-center gap-2 pb-1">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActive(t.id)} className={cn('px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors cursor-pointer', t.id === current.id ? 'bg-brand-primary text-white border-brand-primary' : 'bg-bg-card text-text-main border-border-subtle hover:bg-bg-alt')}>{t.label}</button>
        ))}
      </ScrollArrows>
      <div key={current.id}>{current.node}</div>
    </div>
  );
}
