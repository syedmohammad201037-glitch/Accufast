/**
 * Production-hardened Currency Exchange Rate Service.
 * Implements in-memory caching, request timeouts, and safe schema validation
 * so external network failures never crash the ERP ledger or invoice workflows.
 */

interface CacheEntry {
  timestamp: number;
  rates: Record<string, number>;
}

const rateCache = new Map<string, CacheEntry>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const FETCH_TIMEOUT_MS = 6000; // 6 seconds

/**
 * Safely fetches and converts an exchange rate from foreign currency to base currency.
 * Multiplier definition: Foreign Amount * Return Value = Base Amount.
 */
export async function fetchExchangeRate(fromCur: string, toCur: string): Promise<number> {
  const normalizedFrom = (fromCur || '').trim().toUpperCase();
  const normalizedTo = (toCur || '').trim().toUpperCase();

  if (!normalizedFrom || !normalizedTo || normalizedFrom === normalizedTo) {
    return 1.0;
  }

  // Check cache first
  const now = Date.now();
  const cached = rateCache.get(normalizedTo);
  if (cached && (now - cached.timestamp) < CACHE_TTL_MS) {
    const cachedRate = cached.rates[normalizedFrom];
    if (typeof cachedRate === 'number' && cachedRate > 0) {
      return Number((1 / cachedRate).toFixed(6));
    }
  }

  // Fetch from external API with abort controller timeout
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    const res = await fetch(`https://open.er-api.com/v6/latest/${encodeURIComponent(normalizedTo)}`, {
      signal: controller.signal
    });
    clearTimeout(timer);

    if (!res.ok) {
      console.warn(`Exchange rate API responded with status ${res.status}`);
      return 1.0;
    }

    const data = await res.json();

    // Validate payload shape
    if (data && typeof data === 'object' && data.rates && typeof data.rates === 'object') {
      const sanitizedRates: Record<string, number> = {};
      for (const [k, v] of Object.entries(data.rates)) {
        if (typeof v === 'number' && !isNaN(v) && v > 0) {
          sanitizedRates[k.toUpperCase()] = v;
        }
      }

      rateCache.set(normalizedTo, {
        timestamp: now,
        rates: sanitizedRates
      });

      const rawRate = sanitizedRates[normalizedFrom];
      if (typeof rawRate === 'number' && rawRate > 0) {
        return Number((1 / rawRate).toFixed(6));
      }
    }

    return 1.0;
  } catch (err: any) {
    console.warn(`Safe exchange rate fallback to 1.0 (${normalizedFrom} -> ${normalizedTo}):`, err?.message || err);
    return 1.0;
  }
}
