import type { PeriodSpec } from './types';

const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const MON3 = MONTHS.map(m => m.slice(0, 3));

const sod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const eod = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const fmtShort = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function monthRange(y: number, m: number): PeriodSpec {
  const start = new Date(y, m, 1);
  const end = eod(new Date(y, m + 1, 0));
  return { start, end, label: start.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) };
}

export function previousPeriod(p: PeriodSpec): PeriodSpec {
  const sameMonth = p.start.getDate() === 1 && p.start.getFullYear() === p.end.getFullYear() && p.start.getMonth() === p.end.getMonth();
  if (sameMonth) {
    // Full month or month-to-date -> the previous calendar month, cut at the same day for month-to-date
    const py = p.start.getFullYear(), pm = p.start.getMonth() - 1;
    const lastDay = new Date(py, pm + 1, 0).getDate();
    const fullMonth = p.end.getDate() === new Date(p.start.getFullYear(), p.start.getMonth() + 1, 0).getDate();
    if (fullMonth) return monthRange(py, pm);
    const day = Math.min(p.end.getDate(), lastDay);
    const start = new Date(py, pm, 1), end = eod(new Date(py, pm, day));
    return { start, end, label: `1–${day} ${start.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}` };
  }
  const ms = p.end.getTime() - p.start.getTime();
  const end = new Date(p.start.getTime() - 1);
  const start = new Date(end.getTime() - ms);
  return { start, end, label: `${fmtShort(start)} – ${fmtShort(end)}` };
}

/**
 * Parses an English / Roman-Urdu period phrase. Returns null if no period was mentioned.
 */
export function parsePeriod(text: string, now = new Date()): PeriodSpec | null {
  const t = ' ' + text.toLowerCase().replace(/[?!.,]/g, ' ') + ' ';
  const y = now.getFullYear(), m = now.getMonth();

  if (/\b(all time|overall|since beginning|lifetime|tamam|sab time|shuru se)\b/.test(t))
    return { start: new Date(2000, 0, 1), end: eod(now), label: 'All time', allTime: true };

  let r = /\blast (\d{1,3}) (day|days|week|weeks|month|months)\b|\bpichle (\d{1,3}) (din|hafte|mahine)\b/.exec(t);
  if (r) {
    const n = parseInt(r[1] || r[3], 10);
    const unit = r[2] || r[4];
    const days = /week|hafte/.test(unit) ? n * 7 : /month|mahine/.test(unit) ? n * 30 : n;
    const start = sod(addDays(now, -(days - 1)));
    return { start, end: eod(now), label: `Last ${n} ${unit}` };
  }

  if (/\btoday\b|\baaj\b/.test(t)) return { start: sod(now), end: eod(now), label: 'Today' };
  if (/\byesterday\b|\bkal\b/.test(t)) { const d = addDays(now, -1); return { start: sod(d), end: eod(d), label: 'Yesterday' }; }

  if (/\blast week\b|\bpichle hafte\b|\bguzishta hafte\b/.test(t)) {
    const dow = (now.getDay() + 6) % 7;
    const mon = addDays(sod(now), -dow - 7);
    return { start: mon, end: eod(addDays(mon, 6)), label: 'Last week' };
  }
  if (/\bthis week\b|\bis hafte\b|\biss hafte\b/.test(t)) {
    const dow = (now.getDay() + 6) % 7;
    return { start: addDays(sod(now), -dow), end: eod(now), label: 'This week' };
  }
  if (/\blast month\b|\bpichle mahine\b|\bpichlay mahine\b|\bguzishta mahine\b|\bprevious month\b/.test(t)) return monthRange(y, m - 1);
  if (/\bthis month\b|\bis mahine\b|\biss mahine\b|\bcurrent month\b|\bmonth to date\b|\bmtd\b/.test(t)) return { ...monthRange(y, m), end: eod(now) };

  if (/\blast quarter\b|\bpichli quarter\b/.test(t)) {
    const q = Math.floor(m / 3) - 1;
    const yy = q < 0 ? y - 1 : y; const qq = (q + 4) % 4;
    return { start: new Date(yy, qq * 3, 1), end: eod(new Date(yy, qq * 3 + 3, 0)), label: `Q${qq + 1} ${yy}` };
  }
  if (/\bthis quarter\b|\bis quarter\b/.test(t)) {
    const qq = Math.floor(m / 3);
    return { start: new Date(y, qq * 3, 1), end: eod(now), label: `Q${qq + 1} ${y}` };
  }
  if (/\blast year\b|\bpichle saal\b|\bpichle sal\b|\bprevious year\b/.test(t))
    return { start: new Date(y - 1, 0, 1), end: eod(new Date(y - 1, 11, 31)), label: String(y - 1) };
  if (/\bthis year\b|\bytd\b|\byear to date\b|\bis saal\b|\biss saal\b|\bis sal\b/.test(t))
    return { start: new Date(y, 0, 1), end: eod(now), label: `${y} (year to date)` };

  // "in august", "august 2026", "aug"
  const mm = new RegExp(`\\b(${MONTHS.join('|')}|${MON3.join('|')})\\b(?:\\s+(20\\d\\d))?`).exec(t);
  if (mm) {
    const word = mm[1];
    const ambiguous = word === 'may' && !/\b(in|of|for|during)\s+may\b|\bmay\s+20\d\d\b/.test(t);
    if (!ambiguous) {
      const full = MONTHS.indexOf(word);
      const idx = full >= 0 ? full : MON3.indexOf(word);
      let yy = mm[2] ? parseInt(mm[2], 10) : y;
      if (!mm[2] && idx > m) yy = y - 1; // a future month name means the most recent past one
      return monthRange(yy, idx);
    }
  }
  const yr = /\b(20\d\d)\b/.exec(t);
  if (yr) { const yy = parseInt(yr[1], 10); return { start: new Date(yy, 0, 1), end: eod(new Date(yy, 11, 31)), label: String(yy) }; }
  return null;
}

export function defaultPeriod(now = new Date()): PeriodSpec {
  return { ...monthRange(now.getFullYear(), now.getMonth()), end: eod(now), assumed: true };
}

export function inPeriod(date: Date, p: PeriodSpec): boolean {
  const t = date.getTime();
  return t >= p.start.getTime() && t <= p.end.getTime();
}

/** Extracts "top 5" / "top 10" / "5 sab se zyada" style limits */
export function parseLimit(text: string): number | null {
  const r = /\btop\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:best|top|biggest|largest)\b|\bfirst\s+(\d{1,2})\b/i.exec(text);
  if (!r) return null;
  const n = parseInt(r[1] || r[2] || r[3], 10);
  return n >= 1 && n <= 50 ? n : null;
}

/** "next 3 months", "next quarter", "agle 2 hafte" -> forecast horizon */
export function parseHorizon(text: string): { unit: 'month' | 'week'; n: number } | null {
  const t = text.toLowerCase();
  let r = /\bnext (\d{1,2}) (month|months|week|weeks|quarter|quarters|year|years)\b|\bagle (\d{1,2}) (mahine|hafte)\b/.exec(t);
  if (r) {
    const n = parseInt(r[1] || r[3], 10), u = r[2] || r[4];
    if (/week|hafte/.test(u)) return { unit: 'week', n: Math.min(n, 26) };
    if (/quarter/.test(u)) return { unit: 'month', n: Math.min(n * 3, 12) };
    if (/year/.test(u)) return { unit: 'month', n: Math.min(n * 12, 12) };
    return { unit: 'month', n: Math.min(n, 12) };
  }
  if (/\bnext quarter\b/.test(t)) return { unit: 'month', n: 3 };
  if (/\bnext year\b|\bagle saal\b/.test(t)) return { unit: 'month', n: 12 };
  if (/\bnext week\b|\bagle hafte\b/.test(t)) return { unit: 'week', n: 1 };
  if (/\bnext month\b|\bagle mahine\b|\bnext months\b/.test(t)) return { unit: 'month', n: 1 };
  return null;
}

export const isPredictive = (text: string) =>
  /\b(forecast|forecasts|predict|prediction|projection|project(?:ed)?|expected|estimate for|will (?:be|have|run)|going to|outlook|runway|run out|stock ?out|andaza|peshgoi|agle|anay wale|aane wale|kab khatam)\b/i.test(text) || /\bnext (\d{1,2} )?(day|days|week|weeks|month|months|quarter|year)\b/i.test(text);
