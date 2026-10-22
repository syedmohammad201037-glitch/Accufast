import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';

/**
 * Horizontal scroller that uses ARROW BUTTONS instead of a scrollbar/slider.
 *
 *  - variant="edge"  (tab bars, pill rows): arrows sit on the left/right edges, vertically centred.
 *  - variant="strip" (wide tables):         a small ‹ › pair sits above the content, right-aligned.
 *
 * Arrows only appear when there is something to scroll in that direction. Touch / trackpad swipes still
 * work, but the visible scrollbar is hidden. Works in RTL layouts (Urdu / Arabic).
 */
interface ScrollArrowsProps {
  children: React.ReactNode;
  /** classes for the scrolling element itself (flex, gap, padding, borders…) */
  className?: string;
  /** classes for the outer wrapper (width, margins, shrink…) */
  wrapperClassName?: string;
  variant?: 'edge' | 'strip';
  /** how far one click scrolls, as a fraction of the visible width */
  step?: number;
}

const BTN =
  'tap-auto grid place-items-center rounded-full border border-border-subtle bg-bg-card text-text-main ' +
  'shadow-sm transition-all duration-200 ease-in-out hover:bg-bg-alt active:scale-95 shrink-0';

export default function ScrollArrows({
  children,
  className,
  wrapperClassName,
  variant = 'edge',
  step = 0.75,
}: ScrollArrowsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [can, setCan] = useState({ left: false, right: false });

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 2) {
      setCan(prev => (prev.left || prev.right ? { left: false, right: false } : prev));
      return;
    }
    const rtl = getComputedStyle(el).direction === 'rtl';
    const left = rtl ? -el.scrollLeft < max - 2 : el.scrollLeft > 2;
    const right = rtl ? el.scrollLeft < -2 : el.scrollLeft < max - 2;
    setCan(prev => (prev.left === left && prev.right === right ? prev : { left, right }));
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    measure();
    el.addEventListener('scroll', schedule, { passive: true });
    const ro = new ResizeObserver(schedule);
    ro.observe(el);
    (Array.from(el.children) as Element[]).forEach(c => ro.observe(c));
    const mo = new MutationObserver(() => {
      (Array.from(el.children) as Element[]).forEach(c => ro.observe(c));
      schedule();
    });
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', schedule);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [measure]);

  const go = (dir: -1 | 1) => {
    const el = ref.current;
    if (!el) return;
    // native smooth scrolling = ease-in / ease-out
    el.scrollBy({ left: dir * Math.max(120, el.clientWidth * step), behavior: 'smooth' });
  };

  const showStrip = variant === 'strip' && (can.left || can.right);

  const arrow = (dir: -1 | 1, enabled: boolean, extra?: string) => (
    <button
      type="button"
      aria-label={dir < 0 ? 'Scroll left' : 'Scroll right'}
      disabled={!enabled}
      onClick={() => go(dir)}
      className={cn(BTN, extra, !enabled && 'opacity-40 cursor-default hover:bg-bg-card active:scale-100')}
    >
      {dir < 0 ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
    </button>
  );

  return (
    <div className={cn('relative min-w-0 max-w-full', wrapperClassName)}>
      {showStrip && (
        <div className="flex items-center justify-end gap-1.5 px-3 pt-2 pb-1.5">
          {arrow(-1, can.left, 'w-7 h-7')}
          {arrow(1, can.right, 'w-7 h-7')}
        </div>
      )}

      <div ref={ref} className={cn('sa-scroller overflow-x-auto', className)}>
        {children}
      </div>

      {variant === 'edge' && (
        <>
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-bg-main to-transparent transition-opacity duration-300 ease-in-out',
              can.left ? 'opacity-100' : 'opacity-0',
            )}
          />
          <div
            aria-hidden
            className={cn(
              'pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-bg-main to-transparent transition-opacity duration-300 ease-in-out',
              can.right ? 'opacity-100' : 'opacity-0',
            )}
          />
          <div
            className={cn(
              'absolute left-0 top-1/2 -translate-y-1/2 z-10 transition-all duration-300 ease-in-out',
              can.left ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none',
            )}
          >
            {arrow(-1, true, 'w-7 h-7')}
          </div>
          <div
            className={cn(
              'absolute right-0 top-1/2 -translate-y-1/2 z-10 transition-all duration-300 ease-in-out',
              can.right ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-2 pointer-events-none',
            )}
          >
            {arrow(1, true, 'w-7 h-7')}
          </div>
        </>
      )}
    </div>
  );
}
