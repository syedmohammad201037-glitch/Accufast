import { describe, it, expect, beforeEach } from 'vitest';

const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => (k in store ? store[k] : null),
  setItem: (k: string, v: string) => { store[k] = String(v); },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { Object.keys(store).forEach(k => delete store[k]); },
};

import {
  collection, doc, setDoc, getDoc, getDocs, updateDoc, query, where,
  increment, arrayUnion, writeBatch, runTransaction,
} from '../lib/firestore-proxy';

const db: any = {};

describe('guest-mode firestore proxy', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('is_guest', 'true');
  });

  it('doc(collection) generates a unique id per call (no overwrite)', async () => {
    const col = collection(db, 'tenants/t1/sales');
    const a = doc(col);
    const b = doc(col);
    expect(a.id).not.toBe(b.id);
    await setDoc(a, { total: 1 });
    await setDoc(b, { total: 2 });
    const snap = await getDocs(col);
    expect(snap.docs.length).toBe(2);
  });

  it('increment / arrayUnion produce real values', async () => {
    const ref = doc(db, 'tenants/t1/accounts', 'a1');
    await setDoc(ref, { balance: 100, tags: ['x'] });
    await updateDoc(ref, { balance: increment(25.5), tags: arrayUnion('x', 'y') });
    const d: any = (await getDoc(ref)).data();
    expect(d.balance).toBe(125.5);
    expect(d.tags).toEqual(['x', 'y']);
  });

  it('transaction is atomic: nothing is written when it throws', async () => {
    const ref = doc(db, 'tenants/t1/accounts', 'a1');
    await setDoc(ref, { balance: 10 });
    await expect(runTransaction(db, async (tx: any) => {
      tx.update(ref, { balance: increment(5) });
      throw new Error('boom');
    })).rejects.toThrow('boom');
    expect(((await getDoc(ref)).data() as any).balance).toBe(10);
  });

  it('transaction commits all writes on success', async () => {
    const r1 = doc(db, 'tenants/t1/accounts', 'a1');
    const r2 = doc(db, 'tenants/t1/accounts', 'a2');
    await setDoc(r1, { balance: 0 });
    await setDoc(r2, { balance: 0 });
    await runTransaction(db, async (tx: any) => {
      tx.update(r1, { balance: increment(50) });
      tx.update(r2, { balance: increment(-50) });
    });
    expect(((await getDoc(r1)).data() as any).balance).toBe(50);
    expect(((await getDoc(r2)).data() as any).balance).toBe(-50);
  });

  it('batch rolls back when an update targets a missing doc', async () => {
    const r1 = doc(db, 'tenants/t1/accounts', 'a1');
    await setDoc(r1, { balance: 1 });
    const batch: any = writeBatch(db);
    batch.update(r1, { balance: 99 });
    batch.update(doc(db, 'tenants/t1/accounts', 'missing'), { balance: 1 });
    await expect(batch.commit()).rejects.toThrow();
    expect(((await getDoc(r1)).data() as any).balance).toBe(1);
  });

  it("where 'in' filters correctly", async () => {
    const col = collection(db, 'tenants/t1/items');
    await setDoc(doc(db, 'tenants/t1/items', 'i1'), { k: 'a' });
    await setDoc(doc(db, 'tenants/t1/items', 'i2'), { k: 'b' });
    await setDoc(doc(db, 'tenants/t1/items', 'i3'), { k: 'c' });
    const snap = await getDocs(query(col, where('k', 'in', ['a', 'c'])));
    expect(snap.docs.map((d: any) => d.id).sort()).toEqual(['i1', 'i3']);
  });
});

describe('guest-mode snapshot API parity', () => {
  it('QuerySnapshot exposes empty and size', async () => {
    localStorage.clear();
    localStorage.setItem('is_guest', 'true');
    const col = collection(db, 'tenants/t9/things');
    expect((await getDocs(col) as any).empty).toBe(true);
    await setDoc(doc(db, 'tenants/t9/things', 'x'), { a: 1 });
    const snap: any = await getDocs(col);
    expect(snap.empty).toBe(false);
    expect(snap.size).toBe(1);
  });
});
