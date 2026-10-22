import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { TenantSnapshot } from './types';
import { COLLECTION_MAP, STANDARD_COLLECTIONS } from './collections';

const TTL_MS = 45_000;
type Entry = { at: number; rows: any[]; ok: boolean };
const cache = new Map<string, Entry>();

/** snapshot fields that are typed arrays; every other collection goes to snap.extra[name] */
const TYPED = new Set(['accounts', 'journalEntries', 'sales', 'purchases', 'expenses', 'contacts', 'products', 'payments', 'budgets', 'employees', 'fixedAssets', 'salesReturns', 'purchaseReturns', 'stockMovements', 'warehouses', 'branches', 'departments', 'attendance', 'auditLogs', 'estimates', 'recurringInvoices', 'purchaseOrders']);
const FIELD_OF = (name: string) => (name === 'payroll_runs' ? 'payroll' : name);

export function emptySnapshot(tenantId: string): TenantSnapshot {
  return {
    tenantId, loadedAt: Date.now(), unavailable: [], loaded: [], extra: {},
    accounts: [], journalEntries: [], sales: [], purchases: [], expenses: [], contacts: [], products: [],
    payments: [], budgets: [], employees: [], payroll: [], fixedAssets: [], salesReturns: [], purchaseReturns: [],
    stockMovements: [], warehouses: [], branches: [], departments: [], attendance: [], auditLogs: [], estimates: [], recurringInvoices: [], purchaseOrders: [],
  };
}

/** Rows of any collection from a snapshot (typed field or on-demand extra). */
export function getRows(snap: TenantSnapshot, name: string): any[] {
  return ((snap as any)[FIELD_OF(name)] ?? snap.extra[name] ?? []) as any[];
}

async function readName(tenantId: string, name: string): Promise<any[]> {
  const res = await getDocs(collection(db, `tenants/${tenantId}/${name}`));
  return res.docs.map((d: any) => ({ id: d.id, ...d.data() })).filter((x: any) => !x.isDeleted && !x.deleted);
}

async function readCollection(tenantId: string, name: string, force: boolean): Promise<Entry> {
  const key = `${tenantId}:${name}`;
  const hit = cache.get(key);
  if (!force && hit && Date.now() - hit.at < TTL_MS) return hit;
  const info = COLLECTION_MAP.get(name)!;
  let entry: Entry;
  try {
    let rows = await readName(tenantId, info.name);
    for (const alt of info.alsoRead || []) { try { rows = rows.concat(await readName(tenantId, alt)); } catch { /* legacy name may be unreadable or absent */ } }
    entry = { at: Date.now(), rows, ok: true };
  } catch {
    entry = { at: Date.now(), rows: [], ok: false };
  }
  cache.set(key, entry);
  return entry;
}

/**
 * READ-ONLY loader. Always loads the standard accounting set; other collections only when a tool asks for them.
 * Reads the tenant's own data straight from the database (real Firestore or the guest/demo proxy).
 * Nothing in src/ai ever writes to the database.
 */
export async function loadTenantData(tenantId: string, force = false, extra: string[] = []): Promise<TenantSnapshot> {
  const names = [...new Set([...STANDARD_COLLECTIONS, ...extra])].filter(n => COLLECTION_MAP.has(n));
  const snap = emptySnapshot(tenantId);
  const entries = await Promise.all(names.map(async n => [n, await readCollection(tenantId, n, force)] as const));
  for (const [name, e] of entries) {
    if (!e.ok) { snap.unavailable.push(name); if (name === 'payroll_runs') snap.unavailable.push('payroll'); continue; }
    snap.loaded.push(name);
    if (TYPED.has(name) || name === 'payroll_runs') (snap as any)[FIELD_OF(name)] = e.rows; else snap.extra[name] = e.rows;
  }
  return snap;
}

export function invalidateTenantData(tenantId?: string) {
  if (!tenantId) { cache.clear(); return; }
  [...cache.keys()].filter(k => k.startsWith(tenantId + ':')).forEach(k => cache.delete(k));
}
