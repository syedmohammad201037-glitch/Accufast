import { describe, it, expect } from 'vitest';
import { newGiftCard, redeemGiftCard, topUpGiftCard, usePackageSession, packageRemaining, boqTotals, ipcCompute, mrp, transferTable, mergeTables, splitCheck } from '../lib/industry-logic';

describe('gift cards', () => {
  it('issues, redeems partially, then fully, and refuses overdraw', () => {
    const g = newGiftCard({ issuedAmount: 5000 }); expect(g.balance).toBe(5000);
    const a = redeemGiftCard({ balance: g.balance, status: 'Active', history: g.history }, 1500); expect(a).toMatchObject({ balance: 3500, status: 'Active' });
    expect(() => redeemGiftCard({ balance: 3500 }, 4000)).toThrow(/Balance is only 3500/);
    expect(redeemGiftCard({ balance: 3500 }, 3500)).toMatchObject({ balance: 0, status: 'Redeemed' });
  });
  it('blocks expired and cancelled cards, and tops up', () => {
    expect(() => redeemGiftCard({ balance: 100, expiryDate: '2020-01-01' }, 10)).toThrow(/expired/);
    expect(() => redeemGiftCard({ balance: 100, status: 'Cancelled' }, 10)).toThrow(/cancelled/);
    expect(topUpGiftCard({ balance: 100, issuedAmount: 100 }, 400)).toMatchObject({ balance: 500, issuedAmount: 500, status: 'Active' });
  });
});
describe('service packages', () => {
  it('counts sessions and completes at zero', () => {
    expect(packageRemaining({ sessionsTotal: 5, sessionsUsed: 2 })).toBe(3);
    expect(usePackageSession({ sessionsTotal: 5, sessionsUsed: 4 })).toMatchObject({ sessionsUsed: 5, sessionsLeft: 0, status: 'Completed' });
    expect(() => usePackageSession({ sessionsTotal: 5, sessionsUsed: 5 })).toThrow(/No sessions left/);
    expect(() => usePackageSession({ sessionsTotal: 5, sessionsUsed: 1, expiryDate: '2020-01-01' })).toThrow(/expired/);
  });
});
describe('construction', () => {
  it('BOQ totals with contingency and tax', () => {
    const t = boqTotals([{ description: 'Brick', qty: 1000, rate: 20 }, { description: 'Cement', qty: 100, rate: 1200 }], 5, 10);
    expect(t.subtotal).toBe(140000); expect(t.contingency).toBe(7000); expect(t.tax).toBe(14700); expect(t.total).toBe(161700);
  });
  it('IPC: this certificate, retention, advance recovery', () => {
    expect(ipcCompute({ workDoneToDate: 1000000, previousCertified: 600000, retentionPercent: 10, advanceRecovery: 20000 })).toMatchObject({ thisCertificate: 400000, retention: 40000, netPayable: 340000 });
    expect(ipcCompute({ workDoneToDate: 500000, previousCertified: 400000, retentionPercent: 5, variationAmount: 50000 }).thisCertificate).toBe(150000);
  });
});
describe('MRP', () => {
  const boms = [{ id: 'b1', finishedProductName: 'Chair', outputQty: 2, items: [{ materialId: 'w', materialName: 'Wood', quantity: 4, unit: 'kg', unitCost: 10 }, { materialId: 's', materialName: 'Screws', quantity: 10, unit: 'pc', unitCost: 1 }] }];
  const orders = [{ id: 'o1', bomId: 'b1', targetQty: 10, completedQty: 2, status: 'in progress' }, { id: 'o2', bomId: 'b1', targetQty: 100, status: 'completed' }];
  it('explodes only open orders and shows shortages', () => {
    const r = mrp(boms, orders, [{ id: 'w', name: 'Wood', stockLevel: 10, cost: 12 }, { id: 's', name: 'Screws', stockLevel: 500 }]);
    expect(r.openOrders).toBe(1);
    const wood = r.rows.find(x => x.material === 'Wood')!; expect(wood).toMatchObject({ required: 16, inStock: 10, shortage: 6, buyCost: 72 });
    expect(r.short.map(x => x.material)).toEqual(['Wood']);
  });
});
describe('restaurant tables', () => {
  const A = { id: 'a', name: 'T1', status: 'occupied', guestCount: 3, currentTotal: 1200 }, B = { id: 'b', name: 'T2', status: 'vacant' }, C = { id: 'c', name: 'T3', status: 'occupied', guestCount: 2, currentTotal: 800 };
  it('transfers a check to a free table', () => { const r = transferTable(A, B); expect(r.to).toMatchObject({ status: 'occupied', currentTotal: 1200, guestCount: 3 }); expect(r.from.status).toBe('vacant'); expect(() => transferTable(A, C)).toThrow(/not free/); });
  it('merges two checks', () => { const r = mergeTables(A, C); expect(r.into).toMatchObject({ currentTotal: 2000, guestCount: 5, mergedFrom: ['T1'] }); expect(() => mergeTables(A, B)).toThrow(/open check/); });
  it('splits a check so the parts add up exactly', () => { const s = splitCheck(1000, 3); expect(s.parts.reduce((a, b) => a + b, 0)).toBeCloseTo(1000, 2); expect(s.parts.length).toBe(3); expect(() => splitCheck(100, 1)).toThrow(); });
});
