import { motion } from 'motion/react';
import { Sparkles } from 'lucide-react';

export default function PageLoader() {
  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300">
      {/* Dynamic crawling loading line at the top */}
      <div className="fixed top-0 left-0 right-0 h-[3px] bg-brand-primary/10 z-50 overflow-hidden">
        <motion.div
          initial={{ x: '-100%' }}
          animate={{ x: '100%' }}
          transition={{
            repeat: Infinity,
            duration: 1.5,
            ease: 'easeInOut',
          }}
          className="h-full w-1/3 bg-brand-primary shadow-[0_0_8px_rgba(var(--brand-primary),0.6)]"
        />
      </div>

      {/* Page Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border-subtle/10">
        <div className="space-y-2.5">
          {/* Breadcrumb skeleton */}
          <div className="flex items-center gap-2">
            <div className="h-3 w-16 bg-text-muted/10 rounded-full animate-pulse" />
            <div className="h-2 w-2 rounded-full bg-text-muted/20" />
            <div className="h-3 w-24 bg-text-muted/15 rounded-full animate-pulse" />
          </div>
          {/* Title skeleton */}
          <div className="h-8 w-48 bg-text-main/10 rounded-xl animate-pulse" />
        </div>
        {/* Actions button skeleton */}
        <div className="h-10 w-32 bg-text-muted/10 rounded-xl animate-pulse self-start sm:self-auto" />
      </div>

      {/* Grid of Metric Cards (3 cards typical) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {[1, 2, 3].map((i) => (
          <div
            key={i}
            className="p-5 rounded-2xl border border-border-subtle bg-bg-card/40 space-y-4"
          >
            <div className="flex justify-between items-start">
              <div className="space-y-2">
                <div className="h-3.5 w-24 bg-text-muted/10 rounded-full animate-pulse" />
                <div className="h-7 w-32 bg-text-main/15 rounded-lg animate-pulse" />
              </div>
              <div className="w-9 h-9 bg-brand-primary/5 rounded-xl flex items-center justify-center animate-pulse" />
            </div>
            <div className="h-3.5 w-40 bg-text-muted/10 rounded-full animate-pulse" />
          </div>
        ))}
      </div>

      {/* Main Section: Chart & Table simulation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Simulated Graph / Larger Section */}
        <div className="lg:col-span-2 p-6 rounded-2xl border border-border-subtle bg-bg-card/40 space-y-5">
          <div className="flex justify-between items-center">
            <div className="space-y-2">
              <div className="h-4 w-36 bg-text-main/10 rounded-full animate-pulse" />
              <div className="h-3 w-48 bg-text-muted/10 rounded-full animate-pulse" />
            </div>
            <div className="flex gap-2">
              <div className="h-7 w-12 bg-text-muted/10 rounded-lg animate-pulse" />
              <div className="h-7 w-12 bg-text-muted/10 rounded-lg animate-pulse" />
            </div>
          </div>
          {/* Simulated chart bars/lines */}
          <div className="h-64 w-full bg-bg-main/30 border border-border-subtle/50 rounded-xl flex items-end p-4 justify-between gap-2.5">
            {[35, 65, 45, 80, 55, 90, 70, 40, 85, 60, 75, 50].map((height, idx) => (
              <motion.div
                key={idx}
                initial={{ height: 0 }}
                animate={{ height: `${height}%` }}
                transition={{ duration: 0.5, delay: idx * 0.03 }}
                className="flex-1 bg-text-muted/10 rounded-t group relative hover:bg-brand-primary/25 transition-colors"
                style={{ maxHeight: '100%' }}
              />
            ))}
          </div>
        </div>

        {/* Simulated Side List / Feed */}
        <div className="p-6 rounded-2xl border border-border-subtle bg-bg-card/40 space-y-5">
          <div className="space-y-2">
            <div className="h-4 w-28 bg-text-main/10 rounded-full animate-pulse" />
            <div className="h-3 w-40 bg-text-muted/10 rounded-full animate-pulse" />
          </div>

          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center justify-between py-1.5 border-b border-border-subtle/50 last:border-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-text-muted/10 animate-pulse" />
                  <div className="space-y-2">
                    <div className="h-3.5 w-20 bg-text-main/10 rounded-full animate-pulse" />
                    <div className="h-2.5 w-16 bg-text-muted/10 rounded-full animate-pulse" />
                  </div>
                </div>
                <div className="h-4.5 w-14 bg-text-muted/15 rounded-lg animate-pulse" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
