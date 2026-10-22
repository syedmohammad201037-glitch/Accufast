import { describe, it, expect, beforeEach } from 'vitest';

const store: Record<string, string> = {};
(globalThis as any).localStorage = {
  getItem: (k: string) => (k in store ? store[k] : null),
  setItem: (k: string, v: string) => { store[k] = String(v); },
  removeItem: (k: string) => { delete store[k]; },
  clear: () => { Object.keys(store).forEach(k => delete store[k]); },
};

import { doc, setDoc, getDoc, getDocs, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { recordSale, recordPayment } from '../lib/accounting-engine';

const T = 't1';
const acct = (id: string, type: string, name: string, balance = 0) =>
  setDoc(doc(db, `tenants/${T}/accounts`, id), { id, code: id, name, type, balance, isActive: true });
const bal = async (id: string) => ((await getDoc(doc(db, `tenants/${T}/accounts`, id))).data() as any).balance;

async function seed() {
  await acct('1001', 'asset', 'Cash', 0);
  await acct('1010', 'asset', 'Bank', 0);
  await acct('1100', 'asset', 'Accounts Receivable', 0);
  await acct('1200', 'asset', 'Inventory', 100);
  await acct('2200', 'liability', 'Sales Tax Payable', 0);
  await acct('4000', 'revenue', 'Sales Revenue', 0);
  await acct('5500', 'expense', 'Cost of Goods Sold', 0);
  await setDoc(doc(db, `tenants/${T}`), { id: T, currency: 'USD' });
  await setDoc(doc(db, `tenants/${T}/contacts`, 'c1'), { id: 'c1', name: 'Ali', type: 'customer', balance: 0 });
  await setDoc(doc(db, `tenants/${T}/products`, 'p1'), {
    id: 'p1', name: 'Widget', stockLevel: 10, cost: 5, price: 10, unit: 'pcs',
  });
}

const accounts = { cash: '1001', sales: '4000', tax: '2200', inventory: '1200', cogs: '5500', receivable: '1100' };
const baseSale = (over: any = {}) => ({
  method: 'cash' as const, total: 10, subtotal: 10, tax: 0, discount: 0,
  items: [{ productId: 'p1', name: 'Widget', quantity: 1, price: 10 }],
  invoiceNumber: 'INV-1', accounts, ...over,
});
const user = { id: 'u1', email: 'a@b.c', role: 'owner' };

describe('accounting engine on guest store (end-to-end)', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('is_guest', 'true');
    await seed();
  });

  it('two sales create two separate records and correct balances', async () => {
    await recordSale(T, baseSale({ invoiceNumber: 'INV-1' }), user);
    await recordSale(T, baseSale({ invoiceNumber: 'INV-2' }), user);
    const sales = await getDocs(collection(db, `tenants/${T}/sales`));
    const journals = await getDocs(collection(db, `tenants/${T}/journalEntries`));
    expect(sales.docs.length).toBe(2);
    expect(journals.docs.length).toBe(2);
    expect(await bal('1001')).toBe(20);
    expect(await bal('4000')).toBe(20);
    expect(await bal('5500')).toBe(10);
    expect(await bal('1200')).toBe(90);
  });

  it('credit sale debits Receivable (never cash) and updates customer balance', async () => {
    await recordSale(T, baseSale({ method: 'credit', amountPaid: 0, customerId: 'c1', customerName: 'Ali' }), user);
    expect(await bal('1100')).toBe(10);
    expect(await bal('1001')).toBe(0);
    expect(((await getDoc(doc(db, `tenants/${T}/contacts`, 'c1'))).data() as any).balance).toBe(10);
  });

  it('credit sale without a receivable account is rejected instead of hitting cash', async () => {
    await expect(recordSale(T, baseSale({
      method: 'credit', amountPaid: 0, customerId: 'c1',
      accounts: { ...accounts, receivable: undefined },
    }), user)).rejects.toThrow(/Receivable/i);
    expect(await bal('1001')).toBe(0);
  });

  it('credit sale without a customer is rejected', async () => {
    await expect(recordSale(T, baseSale({ method: 'credit', amountPaid: 0 }), user)).rejects.toThrow(/customer/i);
  });

  it('bank sale posts to the bank account the cashier selected', async () => {
    await recordSale(T, baseSale({ method: 'bank', accounts: { ...accounts, cash: '1010' } }), user);
    expect(await bal('1010')).toBe(10);
    expect(await bal('1001')).toBe(0);
  });

  it('sale using account codes still updates the balances', async () => {
    await recordSale(T, baseSale({ accounts: { ...accounts, cash: '1001', sales: '4000' } }), user);
    expect(await bal('4000')).toBe(10);
  });

  it('payment: rejects overpayment, accepts exact settlement', async () => {
    await recordSale(T, baseSale({ method: 'credit', amountPaid: 0, customerId: 'c1', customerName: 'Ali' }), user);
    const sale = (await getDocs(collection(db, `tenants/${T}/sales`))).docs[0];
    const pay = (amount: number) => recordPayment(T, {
      targetType: 'sale', targetId: sale.id, amount, date: new Date(),
      paymentAccountId: '1001', receivablePayableAccountId: '1100',
    } as any, user as any);
    await expect(pay(25)).rejects.toThrow(/exceeds/i);
    await pay(10);
    expect(await bal('1100')).toBe(0);
    expect(await bal('1001')).toBe(10);
  });
});
