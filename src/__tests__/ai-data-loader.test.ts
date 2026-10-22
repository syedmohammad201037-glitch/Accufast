import { describe, it, expect, vi, beforeEach } from 'vitest';

const store: Record<string, any[] | Error> = {};
vi.mock('../lib/firebase', () => ({ db: {} }));
vi.mock('firebase/firestore', () => ({
  collection: (_db: any, path: string) => ({ path }),
  getDocs: async (ref: { path: string }) => {
    const v = store[ref.path];
    if (v instanceof Error) throw v;
    return { docs: (v || []).map((x: any) => ({ id: x.id, data: () => { const { id, ...rest } = x; return rest; } })) };
  },
}));
import { loadTenantData, invalidateTenantData, getRows } from '../ai/data';

const T = 'tenants/t1';
beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; invalidateTenantData(); });

describe('loadTenantData', () => {
  it('loads the standard set and puts typed collections in their fields', async () => {
    store[`${T}/accounts`] = [{ id: 'a', name: 'Cash' }]; store[`${T}/sales`] = [{ id: 's' }, { id: 'gone', isDeleted: true }];
    const s = await loadTenantData('t1');
    expect(s.accounts.length).toBe(1); expect(s.sales.length).toBe(1);          // deleted rows dropped
    expect(s.loaded).toEqual(expect.arrayContaining(['accounts', 'sales', 'payroll_runs']));
    expect(s.loaded).not.toContain('auditLogs');                                 // not loaded unless asked
  });
  it('opens other collections only on request', async () => {
    store[`${T}/auditLogs`] = [{ id: 'l1' }, { id: 'l2' }]; store[`${T}/projects`] = [{ id: 'p1' }]; store[`${T}/warehouse_transfers`] = [{ id: 'w1' }];
    const s = await loadTenantData('t1', false, ['auditLogs', 'projects', 'warehouse_transfers', 'not_a_real_collection', 'api_keys']);
    expect(getRows(s, 'auditLogs').length).toBe(2);                              // typed field
    expect(s.extra.projects.length).toBe(1); expect(s.extra.warehouse_transfers.length).toBe(1);
    expect(Object.keys(s.extra)).not.toContain('api_keys');                      // excluded & unknown names are never read
    expect(s.loaded).not.toContain('not_a_real_collection');
  });
  it('merges legacy names (payroll_runs + payrollRuns) and flags unreadable collections', async () => {
    store[`${T}/payroll_runs`] = [{ id: 'r1' }]; store[`${T}/payrollRuns`] = [{ id: 'r2' }]; store[`${T}/budgets`] = new Error('permission-denied');
    const s = await loadTenantData('t1');
    expect(s.payroll.length).toBe(2);
    expect(s.unavailable).toContain('budgets');
    expect(s.loaded).not.toContain('budgets');
  });
  it('caches per collection and refreshes when invalidated', async () => {
    store[`${T}/contacts`] = [{ id: 'c1' }];
    await loadTenantData('t1'); store[`${T}/contacts`] = [{ id: 'c1' }, { id: 'c2' }];
    expect((await loadTenantData('t1')).contacts.length).toBe(1);                // served from cache
    invalidateTenantData('t1');
    expect((await loadTenantData('t1')).contacts.length).toBe(2);
  });
});
