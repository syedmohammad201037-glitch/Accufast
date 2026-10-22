import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { useAuthStore } from '../store/useAuthStore';
import { parseLocalDate } from './date-utils';
export { localDateStr, parseLocalDate } from './date-utils';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number, currency?: string, customSymbol?: string) {
  const num = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  let activeCurrency = currency || '';
  let symbol = customSymbol || '';

  if (!activeCurrency || !symbol) {
    try {
      const state = useAuthStore.getState();
      if (!activeCurrency && state.tenant?.currency) {
        activeCurrency = state.tenant.currency;
      }
      if (!symbol && state.tenant?.currencySymbol) {
        symbol = state.tenant.currencySymbol;
      }
    } catch (e) {
      // ignore
    }
  }

  if (!activeCurrency) {
    activeCurrency = 'USD';
  }

  // If a custom symbol is provided
  if (symbol) {
    return `${symbol} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: activeCurrency,
    }).format(num);
  } catch (e) {
    const displaySym = symbol || activeCurrency;
    return `${displaySym} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

/** Resolves the symbol/code shown before amounts (tenant symbol -> Intl symbol -> ISO code). */
export function resolveCurrencySymbol(currency?: string, customSymbol?: string): string {
  let activeCurrency = currency || '';
  let symbol = customSymbol || '';
  if (!activeCurrency || !symbol) {
    try {
      const state = useAuthStore.getState();
      if (!activeCurrency && state.tenant?.currency) activeCurrency = state.tenant.currency;
      if (!symbol && state.tenant?.currencySymbol) symbol = state.tenant.currencySymbol;
    } catch (e) {
      // ignore
    }
  }
  if (symbol) return symbol;
  if (!activeCurrency) activeCurrency = 'USD';
  try {
    const part = new Intl.NumberFormat('en-US', { style: 'currency', currency: activeCurrency })
      .formatToParts(0)
      .find(p => p.type === 'currency');
    return part?.value || activeCurrency;
  } catch (e) {
    return activeCurrency;
  }
}

/** 1250 -> "1.3k", 2_400_000 -> "2.4M". Never drops digits by splitting on "." */
export function compactNumber(value: number): string {
  const n = typeof value === 'number' && !isNaN(value) ? value : 0;
  const sign = n < 0 ? '-' : '';
  const a = Math.abs(n);
  const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'k']];
  for (let i = 0; i < units.length; i++) {
    const [size, suffix] = units[i];
    if (a >= size) {
      let v = Math.round((a / size) * 10) / 10;
      // 999.96k rounds to 1000k -> promote to the next unit
      if (v >= 1000 && i > 0) return `${sign}${Math.round((a / units[i - 1][0]) * 10) / 10}${units[i - 1][1]}`;
      return `${sign}${v}${suffix}`;
    }
  }
  return `${sign}${Math.round(a * 100) / 100}`;
}

/**
 * Short money label for chart axes / small cards: symbol + compact number ("Rs. 12.5k").
 * Always keeps the number - safe for symbols that contain a dot such as "Rs.".
 */
export function formatCurrencyCompact(amount: number, currency?: string, customSymbol?: string): string {
  const num = typeof amount === 'number' && !isNaN(amount) ? amount : 0;
  const symbol = resolveCurrencySymbol(currency, customSymbol);
  const sep = symbol.length > 1 ? ' ' : '';
  return `${num < 0 ? '-' : ''}${symbol}${sep}${compactNumber(Math.abs(num))}`;
}

/**
 * Formatter for charts: compact on the axis, full amount in tooltips (via `.full`).
 */
export function makeCurrencyFmt(currency?: string): ((v: number) => string) & { full: (v: number) => string } {
  const compact = (v: number) => formatCurrencyCompact(v, currency);
  const full = (v: number) => formatCurrency(v, currency);
  return Object.assign(compact, { full });
}


export function toDate(date: any): Date {
  if (!date) return new Date();
  if (date instanceof Date) {
    return isNaN(date.getTime()) ? new Date() : date;
  }
  if (typeof date === 'object') {
    if (typeof date.toDate === 'function') {
      try {
        const d = date.toDate();
        return isNaN(d.getTime()) ? new Date() : d;
      } catch {
        return new Date();
      }
    }
    if (date._type === 'timestamp' && date.iso) {
      const d = new Date(date.iso);
      return isNaN(d.getTime()) ? new Date() : d;
    }
    if (typeof date.seconds === 'number') {
      return new Date(date.seconds * 1000);
    }
    if (Object.keys(date).length === 0) {
      return new Date();
    }
  }
  const parsed = parseLocalDate(date);
  return isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function generateSecureId(prefixOrLength?: string | number, length = 12): string {
  let prefix = '';
  let len = length;
  if (typeof prefixOrLength === 'number') {
    len = prefixOrLength;
    prefix = '';
  } else if (typeof prefixOrLength === 'string') {
    prefix = prefixOrLength;
  }
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : (typeof window !== 'undefined' ? (window as any).crypto : undefined);
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function' && len >= 16 && !prefix) {
    return cryptoObj.randomUUID();
  }
  const array = new Uint8Array(Math.ceil(len / 2));
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(array);
  } else {
    throw new Error('Cryptographically secure random number generator is required but unavailable in this runtime.');
  }
  const hex = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, len);
  return prefix ? `${prefix}_${hex}` : hex;
}

export function generateSecureCode(prefixOrLength: string | number = 6, length = 6): string {
  let prefix = '';
  let len = length;
  if (typeof prefixOrLength === 'number') {
    len = prefixOrLength;
    prefix = '';
  } else if (typeof prefixOrLength === 'string') {
    prefix = prefixOrLength;
  }
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const array = new Uint8Array(len);
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : (typeof window !== 'undefined' ? (window as any).crypto : undefined);
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    cryptoObj.getRandomValues(array);
  } else {
    throw new Error('Cryptographically secure random number generator is required but unavailable in this runtime.');
  }
  let result = '';
  for (let i = 0; i < len; i++) {
    result += chars[array[i] % chars.length];
  }
  return prefix ? `${prefix}-${result}` : result;
}
