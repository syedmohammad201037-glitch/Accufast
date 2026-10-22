import { isInventoryAccount } from './account-utils';

export interface RebuildInput {
  accounts: any[];
  entries: any[];
  contacts: any[];
  sales: any[];
  purchases: any[];
  /** payments collection: invoice-linked payments AND standalone receipts / supplier payments */
  payments: any[];
  /** account that COGS lines should be re-routed to (from Rent), if known */
  cogsAcc?: any;
}

export interface RebuildResult {
  balances: Record<string, number>;
  contactBalances: Record<string, number>;
  modifiedEntries: { id: string; lines: any[] }[];
}

const num = (v: any) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

/**
 * Pure re-computation of every account and contact balance from the books.
 *
 * accounts:  opening balance (unless an opening-balance journal entry exists) + all posted, non-voided entry lines.
 * contacts:  opening balance + unpaid part of each invoice/bill
 *            − standalone receipts / supplier payments (payments with no invoice attached).
 *
 * Standalone payments (recordContactPayment) lower the AR/AP ledger account and the contact balance but never
 * touch an invoice, so they MUST be subtracted here; otherwise every rebuild inflates what customers owe.
 */
export function computeRebuild({ accounts, entries, contacts, sales, purchases, payments, cogsAcc }: RebuildInput): RebuildResult {
  const hasOpeningEntry = entries.some(e =>
    !e.isVoided && !e.isDeleted &&
    (e.reference === 'OB-0001' || (e.description || '').toLowerCase().includes('opening balance')));

  const balances: Record<string, number> = {};
  accounts.forEach(acc => { balances[acc.id] = hasOpeningEntry ? 0 : num(acc.openingBalance); });

  const modifiedEntries: { id: string; lines: any[] }[] = [];

  entries.forEach(entry => {
    if (entry.isDeleted || entry.status === 'draft' || entry.status === 'rejected' || entry.isVoided) return;
    if (!entry.lines || !Array.isArray(entry.lines)) return;

    const hasInventoryReduction = entry.lines.some((l: any) => {
      const lId = l.accountId || l.account_id || l.accountCode || l.account_code;
      const acc = accounts.find(a => a.id === lId || a.code === lId);
      const isInv = acc?.code === '1200' || isInventoryAccount(acc) || (l.description || '').toLowerCase().includes('inventory');
      return isInv && num(l.credit) > 0;
    });

    let hasMisroutedLine = false;
    const cleanLines = entry.lines.map((line: any) => {
      const lineAccId = line.accountId || line.account_id || line.accountCode || line.account_code;
      const descLower = (line.description || line.memo || entry.description || '').toLowerCase();
      const isCogsLine = descLower.includes('cost of goods sold') || descLower.includes('cogs') || descLower.includes('inventory valuation') || descLower.includes('direct cost');
      const targetAcc = accounts.find(a => a.id === lineAccId || a.code === lineAccId);
      const isRentAcc = lineAccId === '5000' || targetAcc?.code === '5000' || (targetAcc?.name || '').toLowerCase().includes('rent') || (targetAcc?.name || '').toLowerCase().includes('kiraya');
      if ((isCogsLine || (hasInventoryReduction && num(line.debit) > 0)) && isRentAcc && cogsAcc) {
        hasMisroutedLine = true;
        return { ...line, accountId: cogsAcc.id };
      }
      return line;
    });
    if (hasMisroutedLine && entry.id) modifiedEntries.push({ id: entry.id, lines: cleanLines });

    cleanLines.forEach((line: any) => {
      const lineAccId = line.accountId || line.account_id || line.accountCode || line.account_code;
      const acc = accounts.find(a => a.id === lineAccId || a.code === lineAccId);
      if (!acc) return;
      const debit = num(line.debit), credit = num(line.credit);
      const debitIncrease = ['asset', 'expense'].includes(String(acc.type).toLowerCase());
      balances[acc.id] = (balances[acc.id] || 0) + (debitIncrease ? debit - credit : credit - debit);
    });
  });

  const contactBalances: Record<string, number> = {};
  contacts.forEach(c => {
    const isSupplier = c.type === 'supplier';
    contactBalances[c.id] = num(isSupplier ? (c.openingPayable ?? c.openingBalance ?? 0) : (c.openingReceivable ?? c.openingBalance ?? 0));
  });

  const findContact = (id: any, name: any) => {
    let c = contacts.find(x => x.id === id || (id && x.code === id));
    if (!c && name) c = contacts.find(x => x.name?.trim().toLowerCase() === String(name).trim().toLowerCase());
    return c;
  };
  const paidOf = (d: any) => d.amountPaid !== undefined ? num(d.amountPaid) : num(d.totalPaid || d.paidAmount);
  const live = (d: any) => !d.isVoided && !d.isDeleted && !d.deleted;

  sales.forEach(sale => {
    if (!live(sale)) return;
    const cId = sale.customerId || sale.customer_id || sale.contactId;
    const targetId = findContact(cId, sale.customerName)?.id || cId;
    if (!targetId) return;
    const total = num(sale.totalAmount || sale.subtotal || sale.grandTotal);
    contactBalances[targetId] = (contactBalances[targetId] || 0) + Math.max(0, total - paidOf(sale));
  });
  purchases.forEach(p => {
    if (!live(p)) return;
    const sId = p.supplierId || p.supplier_id || p.vendorId || p.vendor_id || p.contactId;
    const targetId = findContact(sId, p.supplierName)?.id || sId;
    if (!targetId) return;
    const total = num(p.totalAmount || p.subtotal || p.grandTotal);
    contactBalances[targetId] = (contactBalances[targetId] || 0) + Math.max(0, total - paidOf(p));
  });

  // Standalone receipts / supplier payments (no invoice attached) also reduce what the contact owes
  payments.forEach(p => {
    if (p.isVoided || p.isDeleted || p.deleted) return;
    if (p.targetId) return; // invoice-linked payments are already inside the invoice's paid amount
    const isReceipt = p.type === 'receipt' || p.targetType === 'customer';
    const isDisbursement = p.type === 'payment' || p.targetType === 'supplier';
    if (!isReceipt && !isDisbursement) return;
    const c = findContact(p.contactId, p.contactName);
    if (!c) return;
    const supplier = c.type === 'supplier';
    if ((isReceipt && supplier) || (isDisbursement && !supplier)) return; // side must match the contact type
    contactBalances[c.id] = (contactBalances[c.id] || 0) - num(p.amount);
  });

  return { balances, contactBalances, modifiedEntries };
}

export interface Drift {
  accounts: { id: string; code?: string; name: string; stored: number; computed: number; diff: number }[];
  contacts: { id: string; name: string; type?: string; stored: number; computed: number; diff: number }[];
}

/** Compares stored balances with the recomputed ones. Differences below 0.005 are ignored. */
export function findDrift(input: RebuildInput): Drift {
  const r = computeRebuild(input);
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  const accounts = input.accounts
    .map(a => ({ id: a.id, code: a.code, name: a.name, stored: r2(num(a.balance)), computed: r2(r.balances[a.id] || 0) }))
    .map(a => ({ ...a, diff: r2(a.stored - a.computed) })).filter(a => Math.abs(a.diff) >= 0.005);
  const contacts = input.contacts
    .map(c => ({ id: c.id, name: c.name, type: c.type, stored: r2(num(c.balance)), computed: r2(r.contactBalances[c.id] || 0) }))
    .map(c => ({ ...c, diff: r2(c.stored - c.computed) })).filter(c => Math.abs(c.diff) >= 0.005);
  return { accounts, contacts };
}
