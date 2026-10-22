/**
 * Smooth, eased scrolling (ease-in → ease-out) for the whole app.
 *
 * Mouse-wheel / trackpad scrolling is driven by a critically-damped spring ("smooth damp"):
 * it starts gently, speeds up, then glides to a stop — and keeps its momentum if more wheel
 * ticks arrive, so it never stutters. It works on window scrolling (landing page) and on any
 * nested scroll container (the app's main content area, modals, lists…).
 *
 * Programmatic scrolls (anchor links, smoothScrollTo) use an ease-in-out-cubic tween.
 *
 * Opt out per element with  data-no-smooth.  It is disabled automatically for
 * prefers-reduced-motion and when the "Graphics Optimizer → no animations" mode is on.
 */

type Key = HTMLElement | Window;

interface Anim {
  key: Key;
  pos: number;
  target: number;
  vel: number;
  lastSet: number;
  raf: number;
  last: number;
  mode: 'wheel' | 'tween';
  // tween only
  from?: number;
  to?: number;
  t0?: number;
  dur?: number;
}

const SMOOTH_TIME = 0.34; // seconds — higher = floatier
const anims = new Map<Key, Anim>();

const docEl = () => (document.scrollingElement || document.documentElement) as HTMLElement;
const isWindow = (k: Key): k is Window => k === window;
const getPos = (k: Key) => (isWindow(k) ? docEl().scrollTop : (k as HTMLElement).scrollTop);
const setPos = (k: Key, y: number) => {
  if (isWindow(k)) docEl().scrollTop = y;
  else (k as HTMLElement).scrollTop = y;
};
const maxPos = (k: Key) => {
  const el = isWindow(k) ? docEl() : (k as HTMLElement);
  return Math.max(0, el.scrollHeight - el.clientHeight);
};

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

const motionDisabled = () =>
  document.documentElement.classList.contains('perf-no-animations') ||
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function smoothDamp(current: number, target: number, vel: number, smoothTime: number, dt: number) {
  const omega = 2 / smoothTime;
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = current - target;
  const temp = (vel + omega * change) * dt;
  const newVel = (vel - omega * temp) * exp;
  const out = target + (change + temp) * exp;
  return { pos: out, vel: newVel };
}

function stop(key: Key) {
  const a = anims.get(key);
  if (a) {
    cancelAnimationFrame(a.raf);
    anims.delete(key);
  }
}

function tick(a: Anim, now: number) {
  const max = maxPos(a.key);
  // someone else moved the scroll position (scrollbar drag, keyboard, native scroll) → yield
  if (Math.abs(getPos(a.key) - a.lastSet) > 2.5) {
    anims.delete(a.key);
    return;
  }

  if (a.mode === 'tween') {
    const p = Math.min(1, (now - a.t0!) / a.dur!);
    const y = a.from! + (a.to! - a.from!) * easeInOutCubic(p);
    setPos(a.key, y);
    a.lastSet = getPos(a.key);
    if (p >= 1) {
      anims.delete(a.key);
      return;
    }
  } else {
    const dt = Math.min(0.05, Math.max(0.001, (now - a.last) / 1000));
    a.last = now;
    a.target = Math.min(max, Math.max(0, a.target));
    const r = smoothDamp(a.pos, a.target, a.vel, SMOOTH_TIME, dt);
    a.pos = r.pos;
    a.vel = r.vel;
    if (Math.abs(a.target - a.pos) < 0.4 && Math.abs(a.vel) < 4) {
      setPos(a.key, a.target);
      anims.delete(a.key);
      return;
    }
    setPos(a.key, a.pos);
    a.lastSet = getPos(a.key);
  }
  a.raf = requestAnimationFrame(t => tick(a, t));
}

/** Nearest ancestor (or the window) that can actually scroll vertically in the wheel direction. */
function findScroller(start: EventTarget | null, dy: number): Key | null {
  let el = start instanceof HTMLElement ? start : (start as Node | null)?.parentElement ?? null;
  while (el && el !== document.body && el !== document.documentElement) {
    const cs = getComputedStyle(el);
    if (/(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 1) {
      const max = el.scrollHeight - el.clientHeight;
      if (dy > 0 ? el.scrollTop < max - 1 : el.scrollTop > 0) return el;
    }
    el = el.parentElement;
  }
  const de = docEl();
  const lock = (n: HTMLElement) => getComputedStyle(n).overflowY === 'hidden';
  if (lock(document.documentElement) || lock(document.body)) return null; // page is locked (modal open)
  const max = de.scrollHeight - de.clientHeight;
  if (max > 1 && (dy > 0 ? de.scrollTop < max - 1 : de.scrollTop > 0)) return window;
  return null;
}

function onWheel(e: WheelEvent) {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // horizontal gesture → native
  if (e.deltaY === 0 || motionDisabled()) return;

  const t = e.target as HTMLElement | null;
  if (t?.closest?.('[data-no-smooth], textarea, select, input[type="number"]')) return;

  const key = findScroller(e.target, e.deltaY);
  if (!key) return;

  let dy = e.deltaY;
  if (e.deltaMode === 1) dy *= 40; // lines → px
  else if (e.deltaMode === 2) dy *= isWindow(key) ? window.innerHeight : (key as HTMLElement).clientHeight;
  dy = Math.max(-1400, Math.min(1400, dy));

  e.preventDefault();

  let a = anims.get(key);
  if (!a || a.mode !== 'wheel') {
    stop(key);
    const p = getPos(key);
    a = { key, pos: p, target: p, vel: 0, lastSet: p, raf: 0, last: performance.now(), mode: 'wheel' };
    anims.set(key, a);
    a.target = Math.min(maxPos(key), Math.max(0, a.target + dy));
    a.raf = requestAnimationFrame(t2 => tick(a!, t2));
  } else {
    a.target = Math.min(maxPos(key), Math.max(0, a.target + dy));
  }
}

/** Ease-in-out scroll to a y offset (or element) inside a container (default: the page). */
export function smoothScrollTo(
  to: number | HTMLElement,
  opts: { container?: HTMLElement | null; duration?: number; offset?: number } = {},
) {
  const key: Key = opts.container ?? window;
  let y: number;
  if (typeof to === 'number') y = to;
  else {
    const cr = isWindow(key) ? { top: 0 } : (key as HTMLElement).getBoundingClientRect();
    y = getPos(key) + to.getBoundingClientRect().top - cr.top;
  }
  y = Math.min(maxPos(key), Math.max(0, y - (opts.offset ?? 0)));
  stop(key);
  if (motionDisabled()) {
    setPos(key, y);
    return;
  }
  const from = getPos(key);
  const dist = Math.abs(y - from);
  const dur = opts.duration ?? Math.min(1100, Math.max(450, 350 + dist * 0.35));
  const a: Anim = {
    key, pos: from, target: y, vel: 0, lastSet: from, raf: 0, last: performance.now(),
    mode: 'tween', from, to: y, t0: performance.now(), dur,
  };
  anims.set(key, a);
  a.raf = requestAnimationFrame(t => tick(a, t));
}

function onAnchorClick(e: MouseEvent) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as HTMLElement | null)?.closest?.('a[href^="#"]') as HTMLAnchorElement | null;
  if (!a) return;
  const hash = a.getAttribute('href') || '';
  if (hash.length < 2) return;
  let id = hash.slice(1);
  try { id = decodeURIComponent(id); } catch { /* keep raw */ }
  const target = document.getElementById(id);
  if (!target) return;
  e.preventDefault();
  const cs = getComputedStyle(target);
  const margin = parseFloat(cs.scrollMarginTop) || 0;
  // find the scroll container of the target (nearest scrollable ancestor) or the window
  let container: HTMLElement | null = target.parentElement;
  while (container && container !== document.body) {
    const o = getComputedStyle(container).overflowY;
    if (/(auto|scroll)/.test(o) && container.scrollHeight > container.clientHeight + 1) break;
    container = container.parentElement;
  }
  if (container === document.body) container = null;
  smoothScrollTo(target, { container, offset: margin + 8 });
  try { history.pushState(null, '', hash); } catch { /* ignore */ }
}

let started = false;
export function initSmoothScroll() {
  if (started || typeof window === 'undefined') return;
  started = true;
  window.addEventListener('wheel', onWheel, { passive: false });
  document.addEventListener('click', onAnchorClick);
}
