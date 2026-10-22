// Dependency-free date helpers (safe to import from the accounting engine and tests).

/** Local calendar date as YYYY-MM-DD (never shifts a day the way toISOString() does in UTC+ time zones). */
export function localDateStr(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Parses a date value safely as LOCAL calendar date without negative timezone shift. */
export function parseLocalDate(value: any): Date {
  if (value === null || value === undefined || value === '') return new Date(NaN);
  if (value instanceof Date) return isNaN(value.getTime()) ? new Date(NaN) : value;
  if (typeof value === 'object' && typeof value.toDate === 'function') {
    try { return value.toDate(); } catch { return new Date(); }
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    // Matches YYYY-MM-DD or YYYY-MM-DD with midnight time (e.g. T00:00:00 or T00:00:00.000Z)
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T00:00:00(?:\.000)?Z?)?$/.exec(trimmed);
    if (m) {
      return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    }
  }
  return new Date(value);
}
