import { describe, it, expect } from 'vitest';
import { getPaymentBlocker, hasFunds } from '../lib/account-utils';
import { localDateStr, parseLocalDate } from '../lib/date-utils';
import { assertPositiveAmount } from '../lib/accounting-engine';
import { pctChange } from '../lib/kpi-utils';

describe('payment guards', () => {
  it('rejects 0, negative, NaN and sub-cent amounts', () => {
    for (const bad of [0, '0', -5, NaN, '', 0.001]) {
      expect(getPaymentBlocker({ amount: bad as any })).toBeTruthy();
      expect(() => assertPositiveAmount(bad)).toThrow();
    }
  });
  it('accepts a normal amount for incoming money', () => {
    expect(getPaymentBlocker({ amount: 100 })).toBeNull();
    expect(() => assertPositiveAmount(0.01)).not.toThrow();
  });
  it('blocks outgoing payment from an account with zero or insufficient balance', () => {
    expect(getPaymentBlocker({ amount: 10, outgoing: true, account: { name: 'Cash', balance: 0 } })).toMatch(/no balance/);
    expect(getPaymentBlocker({ amount: 500, outgoing: true, account: { name: 'Cash', balance: 100 } })).toMatch(/Not enough/);
    expect(getPaymentBlocker({ amount: 50, outgoing: true, account: { name: 'Cash', balance: 100 } })).toBeNull();
    expect(hasFunds({ balance: 0 })).toBe(false);
    expect(hasFunds({ balance: 1 })).toBe(true);
  });
});

describe('local dates', () => {
  it('parses date-only strings as local midnight, same calendar day', () => {
    const d = parseLocalDate('2026-10-04');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 9, 4, 0]);
  });
  it('round-trips through localDateStr without shifting the day', () => {
    expect(localDateStr(parseLocalDate('2026-01-01'))).toBe('2026-01-01');
    expect(localDateStr(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});

describe('pctChange', () => {
  it('computes change and handles missing baselines', () => {
    expect(pctChange(150, 100)).toBe(50);
    expect(pctChange(50, 100)).toBe(-50);
    expect(pctChange(10, 0)).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
    expect(pctChange(10, null)).toBeNull();
  });
});
