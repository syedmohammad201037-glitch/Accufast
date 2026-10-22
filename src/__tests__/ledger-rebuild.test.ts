import { describe, it, expect } from 'vitest';
import { computeRebuild, findDrift } from '../lib/ledger-rebuild';

const d = (m: number, day: number) => new Date(2026, m - 1, day, 10).toISOString();
const accounts = () => [
  { id: 'cash', code: '1001', name: 'Cash in Hand', type: 'asset', balance: 0 },
  { id: 'ar', code: '1100', name: 'Accounts Receivable', type: 'asset', balance: 0, openingBalance: 1000 },
  { id: 'inv', code: '1200', name: 'Inventory', type: 'asset', balance: 0 },
  { id: 'ap', code: '2000', name: 'Accounts Payable', type: 'liability', balance: 0 },
  { id: 'sales', code: '4000', name: 'Sales', type: 'income', balance: 0 },
  { id: 'rent', code: '5000', name: 'Rent Expense', type: 'expense', balance: 0 },
  { id: 'cogs', code: '5500', name: 'Cost of Goods Sold', type: 'expense', balance: 0 },
];
const contacts = () => [
  { id: 'c1', name: 'Customer One', type: 'customer', openingBalance: 1000, balance: 0 },
  { id: 's1', name: 'Supplier One', type: 'supplier', openingBalance: 0, balance: 0 },
];
const E = (id: string, lines: any[], extra: any = {}) => ({ id, status: 'posted', date: d(10, 1), description: 'x', lines, ...extra });

// credit sale 500 (200 paid at once) + standalone receipt 300 + purchase 400 (100 paid) + standalone supplier payment 150
const entries = () => [
  E('e1', [{ accountId: 'ar', debit: 300, credit: 0 }, { accountId: 'cash', debit: 200, credit: 0 }, { accountId: 'sales', debit: 0, credit: 500 }]),
  E('e2', [{ accountId: 'cash', debit: 300, credit: 0 }, { accountId: 'ar', debit: 0, credit: 300 }], { description: 'Customer Receipt' }),
  E('e3', [{ accountId: 'inv', debit: 400, credit: 0 }, { accountId: 'cash', debit: 0, credit: 100 }, { accountId: 'ap', debit: 0, credit: 300 }]),
  E('e4', [{ accountId: 'ap', debit: 150, credit: 0 }, { accountId: 'cash', debit: 0, credit: 150 }], { description: 'Supplier Payment' }),
];
const sales = () => [{ id: 'sa1', customerId: 'c1', totalAmount: 500, amountPaid: 200 }];
const purchases = () => [{ id: 'pu1', supplierId: 's1', totalAmount: 400, amountPaid: 100 }];
const payments = () => [
  { id: 'p1', type: 'receipt', targetType: 'customer', contactId: 'c1', amount: 300 },       // standalone receipt
  { id: 'p2', type: 'payment', targetType: 'supplier', contactId: 's1', amount: 150 },       // standalone supplier payment
  { id: 'p3', targetType: 'sale', targetId: 'sa1', contactId: 'c1', amount: 200 },           // invoice-linked (already in amountPaid)
];

describe('computeRebuild', () => {
  it('account balances come from posted entries plus opening balance', () => {
    const r = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: payments() });
    expect(r.balances.ar).toBe(1000 + 300 - 300);
    expect(r.balances.cash).toBe(200 + 300 - 100 - 150);
    expect(r.balances.ap).toBe(300 - 150);
  });

  it('contact balances subtract standalone receipts/payments, so they equal the AR/AP ledger', () => {
    const r = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: payments() });
    expect(r.contactBalances.c1).toBe(1000 + (500 - 200) - 300);   // 1,000 = AR ledger
    expect(r.contactBalances.s1).toBe((400 - 100) - 150);          // 150 = AP ledger
    expect(r.contactBalances.c1).toBe(r.balances.ar);
    expect(r.contactBalances.s1).toBe(r.balances.ap);
  });

  it('regression: ignoring the payments collection inflates customers (the old behaviour)', () => {
    const r = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: [] });
    expect(r.contactBalances.c1).toBe(1300); // 300 too high vs ledger AR (1,000)
  });

  it('voided and invoice-linked payments are not subtracted, and the side must match the contact type', () => {
    const p = [...payments(), { id: 'v', type: 'receipt', targetType: 'customer', contactId: 'c1', amount: 999, isVoided: true }, { id: 'wrong', type: 'receipt', targetType: 'customer', contactId: 's1', amount: 77 }];
    const r = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: p });
    expect(r.contactBalances.c1).toBe(1000);
    expect(r.contactBalances.s1).toBe(150);
  });

  it('skips drafts, rejected and voided entries', () => {
    const ent = [...entries(), E('d', [{ accountId: 'cash', debit: 5000, credit: 0 }, { accountId: 'sales', debit: 0, credit: 5000 }], { status: 'draft' }),
      E('v', [{ accountId: 'cash', debit: 7000, credit: 0 }, { accountId: 'sales', debit: 0, credit: 7000 }], { isVoided: true })];
    const r = computeRebuild({ accounts: accounts(), entries: ent, contacts: contacts(), sales: sales(), purchases: purchases(), payments: payments() });
    expect(r.balances.sales).toBe(500);
  });

  it('keeps the COGS re-routing: a COGS line posted to Rent moves to the COGS account', () => {
    const ent = [E('m', [{ accountId: 'rent', debit: 80, credit: 0, description: 'Cost of goods sold for INV-1' }, { accountId: 'inv', debit: 0, credit: 80 }])];
    const cogsAcc = accounts().find(a => a.id === 'cogs');
    const r = computeRebuild({ accounts: accounts(), entries: ent, contacts: [], sales: [], purchases: [], payments: [], cogsAcc });
    expect(r.balances.cogs).toBe(80); expect(r.balances.rent).toBe(0);
    expect(r.modifiedEntries[0].lines[0].accountId).toBe('cogs');
  });

  it('opening balances are not double counted when an OB journal entry exists', () => {
    const ob = E('ob', [{ accountId: 'ar', debit: 1000, credit: 0 }, { accountId: 'cash', debit: 0, credit: 1000 }], { reference: 'OB-0001' });
    const r = computeRebuild({ accounts: accounts(), entries: [ob], contacts: [], sales: [], purchases: [], payments: [] });
    expect(r.balances.ar).toBe(1000);
  });
});

describe('findDrift', () => {
  it('reports nothing when stored balances already match', () => {
    const r = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: payments() });
    const acc = accounts().map(a => ({ ...a, balance: r.balances[a.id] || 0 })), con = contacts().map(c => ({ ...c, balance: r.contactBalances[c.id] || 0 }));
    const dr = findDrift({ accounts: acc, entries: entries(), contacts: con, sales: sales(), purchases: purchases(), payments: payments() });
    expect(dr.accounts).toEqual([]); expect(dr.contacts).toEqual([]);
  });
  it('lists exactly the stored values that are wrong', () => {
    const ok = computeRebuild({ accounts: accounts(), entries: entries(), contacts: contacts(), sales: sales(), purchases: purchases(), payments: payments() });
    const acc = accounts().map(a => ({ ...a, balance: a.id === 'ar' ? 1300 : (ok.balances[a.id] || 0) }));
    const con = contacts().map(c => ({ ...c, balance: c.id === 'c1' ? 1300 : (ok.contactBalances[c.id] || 0) }));
    const dr = findDrift({ accounts: acc, entries: entries(), contacts: con, sales: sales(), purchases: purchases(), payments: payments() });
    expect(dr.accounts.map(a => a.id).sort()).toEqual(['ar']);        // cash stored 450 = ledger 450 → fine
    expect(dr.accounts[0]).toMatchObject({ stored: 1300, computed: 1000, diff: 300 });
    expect(dr.contacts.map(c => c.id)).toEqual(['c1']);
  });
});
