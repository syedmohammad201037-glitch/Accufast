import { computeRebuild } from './ledger-rebuild';
import { 
  collection, 
  doc, 
  runTransaction, 
  serverTimestamp,
  increment,
  addDoc,
  getDocs,
  getDoc,
  setDoc,
  writeBatch,
  query,
  where,
  limit
} from 'firebase/firestore';
import { db } from './firebase';
import { AccountType } from '../types';
import type { Account, JournalLine, JournalEntry, Sale, Product, Purchase, FixedAsset, DepreciationMethod, PayrollRun, Contact } from '../types';
import { recordStockMovement } from './inventory-engine';
import { isInventoryAccount } from './account-utils';
import { parseLocalDate } from './date-utils';

/**
 * Audit Logger
 */
async function logAuditAction(
  transaction: any,
  tenantId: string,
  user: { id: string, email: string, role?: string } | null,
  action: string,
  details: any
) {
  const auditRef = doc(collection(db, `tenants/${tenantId}/auditLogs`));
  transaction.set(auditRef, {
    action,
    details,
    userId: user?.id || 'system',
    userEmail: user?.email || 'System Engine',
    userRole: user?.role || 'system',
    timestamp: serverTimestamp(),
  });
}

/**
 * Strict Amount Check: every payment / outflow / transfer must move a real, positive amount.
 * Rejects 0, negatives, NaN and amounts that round to 0.00.
 */
export function assertPositiveAmount(amount: unknown, label = 'Payment amount') {
  const n = Number(amount);
  if (!Number.isFinite(n) || Number(n.toFixed(2)) <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
}

/**
 * Strict Balance Check: Prevents payment or cash/bank outflow if account has insufficient funds.
 */
export function assertSufficientFunds(
  account: { name?: string; balance?: number; type?: string; code?: string } | null | undefined,
  amount: number
) {
  if (!account) return;
  const payAmount = Number(amount ?? 0);
  if (payAmount <= 0) return;

  // Asset accounts (Cash, Bank, Petty Cash, Till Registers)
  const isAsset = !account.type || account.type === 'asset' || ['1000', '1001', '1010', '1020', '1030'].includes(account.code || '');
  if (isAsset) {
    const currentBalance = Number(account.balance ?? 0);
    // Allow up to a 0.001 epsilon for floating point calculations
    if (currentBalance + 0.001 < payAmount) {
      throw new Error(
        `Insufficient funds in account "${account.name || 'Account'}". Available: ${currentBalance.toFixed(2)}, Required: ${payAmount.toFixed(2)}. Transaction cannot be processed.`
      );
    }
  }
}

/**
 * Security: Period Lock Check
 */
async function verifyPeriodLock(transaction: any, tenantId: string, date: any) {
  const tenantRef = doc(db, `tenants/${tenantId}`);
  const tenantSnap = await transaction.get(tenantRef);
  if (tenantSnap.exists()) {
    const tenant = tenantSnap.data();
    if (tenant.lockedUntil) {
      const lockDate = tenant.lockedUntil.toDate();
      const actionDate = date instanceof Date ? date : (date?.toDate ? date.toDate() : new Date());
      if (actionDate <= lockDate) {
        throw new Error(`Accounting Period Locked: Transactions before ${lockDate.toLocaleDateString()} are frozen.`);
      }
    }
  }
}

/**
 * Security: Duplicate Voucher Prevention
 */
async function verifyDuplicateReference(transaction: any, tenantId: string, reference: string, collectionName: string) {
  if (!reference) return null;
  const uniquenessRef = doc(db, `tenants/${tenantId}/uniqueness`, `${collectionName}_${reference}`);
  const uniquenessSnap = await transaction.get(uniquenessRef);
  if (uniquenessSnap.exists()) {
    throw new Error(`Duplicate Transaction: Reference "${reference}" already exists in ${collectionName}.`);
  }
  return uniquenessRef;
}

/**
 * Resolves account by document ID or account code with in-transaction caching
 */
export async function resolveAccountDoc(
  transaction: any,
  tenantId: string,
  idOrCode: string
): Promise<{ ref: any, data: Account }> {
  if (!idOrCode) throw new Error('Account identifier is missing');
  
  // 1. Direct ID lookup
  const directRef = doc(db, `tenants/${tenantId}/accounts`, idOrCode);
  const directSnap = await transaction.get(directRef);
  if (directSnap.exists()) {
    return { ref: directRef, data: { ...directSnap.data(), id: directSnap.id } as Account };
  }

  // 2. Query by code
  const q = query(collection(db, `tenants/${tenantId}/accounts`), where("code", "==", String(idOrCode)), limit(1));
  const snap = await getDocs(q);
  if (!snap.empty) {
    const docFound = snap.docs[0];
    const foundRef = doc(db, `tenants/${tenantId}/accounts`, docFound.id);
    const inTxSnap = await transaction.get(foundRef);
    return { ref: foundRef, data: { ...(inTxSnap.exists() ? inTxSnap.data() : docFound.data()), id: docFound.id } as Account };
  }

  // 3. Fallback: match by code or name from all accounts
  const allAccountsSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const matched = allAccountsSnap.docs.find(d => {
    const data = d.data();
    return data.code === String(idOrCode) || data.name?.toLowerCase() === String(idOrCode).toLowerCase();
  });
  if (matched) {
    const foundRef = doc(db, `tenants/${tenantId}/accounts`, matched.id);
    const inTxSnap = await transaction.get(foundRef);
    return { ref: foundRef, data: { ...(inTxSnap.exists() ? inTxSnap.data() : matched.data()), id: matched.id } as Account };
  }

  throw new Error(`Integrity Failure: Account with identifier or code '${idOrCode}' does not exist.`);
}

/**
 * Double-Entry Accounting Core Logic
 */
/**
 * Resolves every distinct account identifier used by the journal lines (ID, code or name),
 * rewrites each line to the canonical document ID and returns the snapshots keyed by that
 * canonical ID. This guarantees that later balance updates always find their account.
 */
async function prefetchAccountSnapshots(
  transaction: any,
  tenantId: string,
  lines: Array<{ accountId: string }>
): Promise<Record<string, any>> {
  const byIdentifier: Record<string, any> = {};
  const snapshots: Record<string, any> = {};
  for (const line of lines) {
    const identifier = line.accountId;
    if (!identifier) throw new Error('Journal line is missing an account.');
    if (!byIdentifier[identifier]) {
      byIdentifier[identifier] = await resolveAccountDoc(transaction, tenantId, identifier);
    }
    const resolved = byIdentifier[identifier];
    line.accountId = resolved.data.id;
    snapshots[resolved.data.id] = resolved;
  }
  return snapshots;
}

/** Aborts the whole transaction instead of silently skipping a balance update. */
function assertAccountLoaded(acc: any, accountId: string) {
  if (!acc) {
    throw new Error(`Account "${accountId}" could not be loaded. Transaction aborted to protect ledger integrity.`);
  }
}

/**
 * Finds the Cost-of-Goods-Sold account without ever falling back to Rent (5000)
 * or to an account that merely happens to carry a hard-coded code.
 */
async function resolveCogsAccountId(tenantId: string, tenantData?: any, preferred?: string): Promise<string> {
  const isRent = (a: any) =>
    a?.code === '5000' || /rent|kiraya/i.test(a?.name || '');
  const candidates = [preferred, tenantData?.posCogsAccountId].filter(
    (x): x is string => !!x && x !== '5000'
  );
  if (candidates.length > 0) return candidates[0];

  const snap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const accounts = snap.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
  const match =
    accounts.find(a => a.type === 'expense' && !isRent(a) && /cost of goods|cogs|cost of sales|direct cost/i.test(a.name || '')) ||
    accounts.find(a => a.code === '5500' && a.type === 'expense' && !isRent(a));
  if (!match) {
    throw new Error('No Cost of Goods Sold account found. Please create one (or set it in POS settings) before selling stock items.');
  }
  return match.id;
}

export async function postJournalEntry(
  tenantId: string,
  entryData: Omit<JournalEntry, 'id' | 'status' | 'createdAt'>,
  user?: { id: string, email: string, uid?: string, role?: string }
) {
  // 1. Validation (Double Entry Check)
  const totalDebit = Number(entryData.lines.reduce((sum, line) => sum + line.debit, 0).toFixed(2));
  const totalCredit = Number(entryData.lines.reduce((sum, line) => sum + line.credit, 0).toFixed(2));

  if (Math.abs(totalDebit - totalCredit) > 0.0001) {
    throw new Error(`Accounting Violation: Total Debit (${totalDebit}) must equal Total Credit (${totalCredit})`);
  }

  return await runTransaction(db, async (transaction) => {
    // 2. Security Checks (READS)
    await verifyPeriodLock(transaction, tenantId, entryData.date || new Date());
    const uniquenessRef = entryData.reference 
      ? await verifyDuplicateReference(transaction, tenantId, entryData.reference, 'journalEntries')
      : null;

    const isAdmin = user?.role === 'admin' || user?.role === 'owner' || user?.role === 'accountant';
    const initialStatus = isAdmin ? 'posted' : 'draft';
    const initialApproval = isAdmin ? 'approved' : 'pending';

    // 3. Pre-fetch Account Balances (READS)
    const accountSnapshots: Record<string, any> =
      initialStatus === 'posted'
        ? await prefetchAccountSnapshots(transaction, tenantId, entryData.lines)
        : {};

    // 4. Perform Writes
    if (uniquenessRef) {
      transaction.set(uniquenessRef, {
        reference: entryData.reference,
        collection: 'journalEntries',
        userId: user?.id || 'system',
        createdAt: serverTimestamp()
      });
    }

    if (initialStatus === 'posted') {
      for (const line of entryData.lines) {
        const { ref, data: account } = accountSnapshots[line.accountId];
        let balanceChange = 0;
        const debitIncrease = ['asset', 'expense'].includes(account.type);
        
        if (debitIncrease) {
          balanceChange = Number((line.debit - line.credit).toFixed(2));
        } else {
          balanceChange = Number((line.credit - line.debit).toFixed(2));
        }

        transaction.update(ref, {
          balance: increment(balanceChange),
          updatedAt: serverTimestamp()
        });
      }
    }

    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    transaction.set(newEntryRef, {
      ...entryData,
      id: newEntryRef.id,
      status: initialStatus,
      approvalStatus: initialApproval,
      approverId: isAdmin ? (user?.id || 'system') : null,
      createdBy: user?.id || 'system',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user || null, isAdmin ? 'POST_JOURNAL_ENTRY' : 'CREATE_DRAFT_ENTRY', { 
      reference: entryData.reference, 
      amount: totalDebit,
      status: initialStatus
    });

    return newEntryRef.id;
  });
}

/**
 * Inventory Valuation Helper: Calculate COGS and update stock layers
 */
export function calculateCOGSAndDepleteLayers(
  product: Product, 
  quantityToSell: number, 
  valuationDate: any
): { totalCogs: number, updatedProduct: Product } {
  let totalCogs = 0;
  const updatedProduct = { ...product };
  
  // Non-inventory / service items have zero inventory COGS
  if ((product as any).type === 'service' || (product as any).trackInventory === false) {
    return { totalCogs: 0, updatedProduct };
  }

  if (product.valuationMethod === 'FIFO') {
    let remainingToSell = quantityToSell;
    const layers = [...(product.costLayers || [])].sort((a, b) => {
      const dateA = a.date instanceof Date ? a.date : (a.date?.toDate ? a.date.toDate() : new Date(0));
      const dateB = b.date instanceof Date ? b.date : (b.date?.toDate ? b.date.toDate() : new Date(0));
      return dateA.getTime() - dateB.getTime();
    });

    for (const layer of layers) {
      if (remainingToSell <= 0) break;
      if (layer.unitCost === undefined || layer.unitCost === null || isNaN(layer.unitCost) || layer.unitCost < 0) {
        throw new Error(`Inventory Valuation Error: Layer for product '${product.name}' is missing an actual unit cost.`);
      }
      const taken = Math.min(layer.remainingQuantity, remainingToSell);
      totalCogs += taken * layer.unitCost;
      layer.remainingQuantity -= taken;
      remainingToSell -= taken;
    }

    if (remainingToSell > 0) {
      // Stockout scenario: use the last layer's cost or product.cost
      const lastCost = layers.length > 0 ? layers[layers.length - 1].unitCost : product.cost;
      if (lastCost === undefined || lastCost === null || isNaN(lastCost) || lastCost < 0) {
        throw new Error(`Inventory Valuation Error: Product '${product.name}' has no recorded purchase cost or FIFO cost layer. An actual inventory cost is required for COGS valuation.`);
      }
      totalCogs += remainingToSell * lastCost;
    }

    updatedProduct.costLayers = layers.filter(l => l.remainingQuantity > 0);
    // Update WAC as well for secondary reporting
    const currentStock = (product.stockLevel !== undefined && product.stockLevel !== null) ? Number(product.stockLevel) : 0;
    const remainingStock = currentStock - quantityToSell;
    const remainingValue = updatedProduct.costLayers.reduce((sum, l) => sum + (l.remainingQuantity * l.unitCost), 0);
    const layersTotalQty = updatedProduct.costLayers.reduce((sum, l) => sum + l.remainingQuantity, 0);
    updatedProduct.cost = layersTotalQty > 0 ? Number((remainingValue / layersTotalQty).toFixed(4)) : (product.cost || 0);
    updatedProduct.stockLevel = remainingStock;
  } else {
    // Weighted Average Cost (WAC)
    if (product.cost === undefined || product.cost === null || isNaN(product.cost) || product.cost < 0) {
      throw new Error(`Inventory Valuation Error: Product '${product.name}' has no recorded purchase cost. An actual inventory cost is required for COGS valuation.`);
    }
    totalCogs = Number(((product.cost || 0) * quantityToSell).toFixed(2));
    const currentStock = (product.stockLevel !== undefined && product.stockLevel !== null) ? Number(product.stockLevel) : 0;
    updatedProduct.stockLevel = currentStock - quantityToSell;
  }

  return { totalCogs: Number(totalCogs.toFixed(2)), updatedProduct };
}

/**
 * POS Sale to Journal Entry Bridge with Atomic Inventory Reduction, Tax, and COGS
 */
export async function recordSale(
  tenantId: string, 
  saleData: {
    method: 'cash' | 'bank' | 'credit' | 'partial',
    total: number,
    subtotal: number,
    tax: number,
    discount?: number,
    amountPaid?: number,
    amountDue?: number,
    items: any[],
    invoiceNumber: string,
    customerId?: string,
    customerName?: string,
    cashierName?: string,
    excludeFromAccounting?: boolean,
    notes?: string,
    accounts: { 
      cash: string, 
      sales: string, 
      tax: string,
      inventory: string,
      cogs: string,
      receivable?: string
    },
    currency?: string,
    exchangeRate?: number,
    date?: any
  },
  user?: { id: string, email: string, name?: string, role?: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const saleDateVal = saleData.date ? parseLocalDate(saleData.date) : new Date();
    await verifyPeriodLock(transaction, tenantId, saleDateVal);
    const uniquenessRef = await verifyDuplicateReference(transaction, tenantId, saleData.invoiceNumber, 'sales');
    
    // Pre-fetch products
    const productSnapshots: Record<string, any> = {};
    for (const item of saleData.items) {
      if (!productSnapshots[item.productId]) {
        const productRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const productSnap = await transaction.get(productRef);
        if (productSnap.exists()) {
          productSnapshots[item.productId] = { ref: productRef, data: productSnap.data() as Product };
        }
      }
    }

    // Calculations
    let totalCogs = 0;
    let calculatedSubtotal = 0;
    for (const item of saleData.items) {
      const lineExpected = Number((item.quantity * item.price).toFixed(2));
      calculatedSubtotal += lineExpected;
    }
    calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));

    if (saleData.subtotal !== undefined && saleData.subtotal !== null) {
      if (Math.abs(Number(saleData.subtotal) - calculatedSubtotal) > 0.05) {
        throw new Error(`Invoice validation error: Subtotal ${saleData.subtotal} does not match sum of item subtotals (${calculatedSubtotal})`);
      }
    }

    const discount = saleData.discount || 0;
    const tax = saleData.tax || 0;
    const expectedTotal = Number((calculatedSubtotal - discount + tax).toFixed(2));
    if (saleData.total !== undefined && saleData.total !== null) {
      if (Math.abs(Number(saleData.total) - expectedTotal) > 0.05) {
        throw new Error(`Invoice validation error: Total ${saleData.total} does not match subtotal (${calculatedSubtotal}) - discount (${discount}) + tax (${tax}) = ${expectedTotal}`);
      }
    }

    const itemsProcessed = saleData.items.map(item => {
      const prod = productSnapshots[item.productId]?.data;
      if (!prod) throw new Error(`Product ${item.productId} not found`);
      
      const effectiveBaseQty = item.baseQuantity !== undefined 
        ? item.baseQuantity 
        : Number((item.quantity * (item.unitMultiplier || 1)).toFixed(4));
      
      if (saleData.excludeFromAccounting) {
        return { 
          ...item, 
          effectiveBaseQty,
          itemCogs: (prod.cost || 0) * effectiveBaseQty, 
          updatedProduct: prod, 
          productRef: productSnapshots[item.productId].ref 
        };
      }
      
      const { totalCogs: itemCogs, updatedProduct } = calculateCOGSAndDepleteLayers(prod, effectiveBaseQty, new Date());
      totalCogs += itemCogs;
      
      return { ...item, effectiveBaseQty, itemCogs, updatedProduct, productRef: productSnapshots[item.productId].ref };
    });

    const tenantRef = doc(db, `tenants/${tenantId}`);
    const tenantSnap = await transaction.get(tenantRef);
    const tenantData = tenantSnap.data();
    const docCurrency = tenantData?.currency || saleData.currency || 'USD';
    const docRate = 1.0;

    const totalPaid = saleData.amountPaid !== undefined ? saleData.amountPaid : (saleData.method === 'credit' ? 0 : saleData.total);
    const totalDue = Number((saleData.total - totalPaid).toFixed(2));

    // Convert values to base currency for general ledger
    const totalBase = Number((saleData.total * docRate).toFixed(2));
    const subtotalBase = Number((saleData.subtotal * docRate).toFixed(2));
    const taxBase = Number((saleData.tax * docRate).toFixed(2));
    const discountBase = Number((discount * docRate).toFixed(2));
    const totalPaidBase = Number((totalPaid * docRate).toFixed(2));
    const totalDueBase = Number((totalBase - totalPaidBase).toFixed(2));

    const lines = [];

    // Resolve sanitized payment account: if method is bank, NEVER allow Cash account (1001)
    // The account the cashier actually picked always wins. The tenant-level default bank account
    // is only a fallback when none was supplied; it must never silently override the selection.
    let paymentAccountId = saleData.accounts.cash;
    if (!paymentAccountId && saleData.method === 'bank') {
      paymentAccountId = tenantData?.posBankAccountId;
    }
    if (totalPaidBase > 0 && !saleData.excludeFromAccounting) {
      if (!paymentAccountId) {
        throw new Error(saleData.method === 'bank'
          ? 'No bank account selected for this bank sale.'
          : 'No cash account configured for this sale.');
      }
    }
    if (totalDueBase > 0 && !saleData.excludeFromAccounting && !saleData.customerId) {
      throw new Error('A customer is required for credit or partially paid sales.');
    }

    // 1. Debit cash/bank account for the paid portion
    if (totalPaidBase > 0) {
      lines.push({ 
        accountId: paymentAccountId, 
        debit: totalPaidBase, 
        credit: 0, 
        description: `Sale payment received in ${docCurrency} (${saleData.method === 'partial' ? 'Partial Cash/Bank' : saleData.method.toUpperCase()}) @ rate ${docRate}` 
      });
    }

    // 2. Debit Accounts Receivable for the credit/due portion
    if (totalDueBase > 0) {
      // Never park unpaid amounts in the cash/bank account.
      const arAccountId = saleData.accounts.receivable;
      if (!arAccountId) {
        throw new Error('Accounts Receivable account is not configured. Cannot record a credit sale.');
      }
      lines.push({ 
        accountId: arAccountId, 
        debit: totalDueBase, 
        credit: 0, 
        description: `Sale on Credit (Accounts Receivable) in ${docCurrency} @ rate ${docRate}` 
      });
    }

    // 3. Credit Revenue (Sales) Account
    lines.push({ 
      accountId: saleData.accounts.sales, 
      debit: 0, 
      credit: Number((subtotalBase - discountBase).toFixed(2)), 
      description: discountBase > 0 ? `Retail Sale (Discount of ${discountBase} applied, converted from ${docCurrency})` : `Retail Sale (converted from ${docCurrency})` 
    });

    if (taxBase > 0) lines.push({ accountId: saleData.accounts.tax, debit: 0, credit: taxBase, description: 'Sales Tax Liability' });

    // 4. Cost of Goods Sold & Inventory Reduction
    // Strict Guard: COGS must NEVER be mapped to Rent (5000)!
    if (totalCogs > 0) {
      const effectiveCogsAccId = await resolveCogsAccountId(tenantId, tenantData, saleData.accounts.cogs);

      lines.push({ accountId: effectiveCogsAccId, debit: totalCogs, credit: 0, description: 'Cost of Goods Sold (Inventory Valuation)' });
      lines.push({ accountId: saleData.accounts.inventory, debit: 0, credit: totalCogs, description: 'Inventory Reduction (Asset)' });
    }

    // Double-entry validation: sum(debit) === sum(credit)
    if (!saleData.excludeFromAccounting) {
      const sum = (key: 'debit' | 'credit') =>
        Number(lines.reduce((s, l) => s + (Number(l[key]) || 0), 0).toFixed(2));
      let sumDebits = sum('debit');
      let sumCredits = sum('credit');
      let drift = Number((sumDebits - sumCredits).toFixed(2));
      if (Math.abs(drift) > 0.05) {
        throw new Error(`Double-entry balance mismatch: Debits (${sumDebits}) must equal Credits (${sumCredits})`);
      }
      if (drift !== 0) {
        // Pure rounding drift (<= 5 cents): absorb it in the revenue line so the entry balances exactly
        // instead of leaving the trial balance permanently off.
        const revenueLine = lines.find(l => l.accountId === saleData.accounts.sales && Number(l.credit) > 0);
        if (!revenueLine) {
          throw new Error(`Double-entry balance mismatch: Debits (${sumDebits}) must equal Credits (${sumCredits})`);
        }
        revenueLine.credit = Number((Number(revenueLine.credit) + drift).toFixed(2));
        sumDebits = sum('debit');
        sumCredits = sum('credit');
      }
      if (Math.abs(sumDebits - sumCredits) > 0.0001) {
        throw new Error(`Double-entry balance mismatch: Debits (${sumDebits}) must equal Credits (${sumCredits})`);
      }
    }

    // Pre-fetch account snapshots
    const accountSnapshots: Record<string, any> =
      !saleData.excludeFromAccounting
        ? await prefetchAccountSnapshots(transaction, tenantId, lines)
        : {};

    // 2. WRITES
    if (uniquenessRef) {
      transaction.set(uniquenessRef, { reference: saleData.invoiceNumber, collection: 'sales', createdAt: serverTimestamp() });
    }

    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    const saleRef = doc(collection(db, `tenants/${tenantId}/sales`));

    // Inventory Updates
    if (!saleData.excludeFromAccounting) {
      for (const item of itemsProcessed) {
        const originalStock = productSnapshots[item.productId]?.data?.stockLevel || 0;
        transaction.update(item.productRef, {
          stockLevel: item.updatedProduct.stockLevel,
          cost: item.updatedProduct.cost,
          costLayers: item.updatedProduct.costLayers || [],
          updatedAt: serverTimestamp()
        });

        await recordStockMovement(transaction, tenantId, {
          productId: item.productId,
          type: 'sale',
          quantity: -item.effectiveBaseQty,
          unitCost: item.effectiveBaseQty > 0 ? item.itemCogs / item.effectiveBaseQty : item.updatedProduct.cost,
          referenceId: saleRef.id,
          journalEntryId: newEntryRef.id,
          userId: user?.id || 'system',
          unit: item.unit ? `${item.quantity} ${item.unit}` : undefined,
          previousStock: originalStock,
          newStock: item.updatedProduct.stockLevel,
          skipProductStockUpdate: true
        }, item.updatedProduct);
      }

      // Account Updates
      for (const line of lines) {
         const acc = accountSnapshots[line.accountId];
         assertAccountLoaded(acc, line.accountId);
         if (acc) {
           const debitInc = ['asset', 'expense'].includes(acc.data.type);
           const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
           transaction.update(acc.ref, { 
             balance: increment(Number(change.toFixed(2))), 
             updatedAt: serverTimestamp() 
           });
         }
      }

      // Customer Balance Update for Credit/Partial Sales
      if (totalDueBase > 0 && saleData.customerId) {
        const contactRef = doc(db, `tenants/${tenantId}/contacts`, saleData.customerId);
        transaction.update(contactRef, {
          balance: increment(Number(totalDueBase.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }

      transaction.set(newEntryRef, {
        date: saleData.date ? saleDateVal : serverTimestamp(),
        description: `POS Sale - ${saleData.invoiceNumber}`,
        reference: saleData.invoiceNumber,
        lines,
        id: newEntryRef.id,
        status: 'posted',
        createdAt: serverTimestamp()
      });
    }

    const finalSaleData: any = {
      date: saleData.date ? saleDateVal : serverTimestamp(),
      invoiceNumber: saleData.invoiceNumber,
      customerId: saleData.customerId || null,
      customerName: saleData.customerName || null,
      cashierId: user?.id || null,
      cashierName: saleData.cashierName || user?.name || user?.email || null,
      
      // Base currency values (GL aligned)
      totalAmount: totalBase,
      subtotal: subtotalBase,
      taxAmount: taxBase,
      discountAmount: discountBase,
      cogsAmount: saleData.excludeFromAccounting ? 0 : totalCogs,
      totalPaid: totalPaidBase,
      amountPaid: totalPaidBase,
      amountDue: totalDueBase,

      // Multi-currency details
      currency: docCurrency,
      exchangeRate: docRate,
      foreignTotalAmount: saleData.total,
      foreignSubtotal: saleData.subtotal,
      foreignTax: saleData.tax,
      foreignDiscount: discount,
      foreignTotalPaid: totalPaid,
      foreignAmountPaid: totalPaid,
      foreignAmountDue: totalDue,

      paymentMethod: saleData.method,
      paymentStatus: totalDue <= 0 ? 'paid' : (totalPaid > 0 ? 'partial' : 'unpaid'),
      items: itemsProcessed.map(i => ({
        productId: i.productId,
        name: i.name,
        quantity: i.quantity,
        price: i.price,
        subtotal: i.subtotal || (i.price * i.quantity),
        itemCogs: saleData.excludeFromAccounting ? 0 : i.itemCogs
      })),
      notes: saleData.notes || null,
      createdAt: serverTimestamp()
    };

    if (saleData.excludeFromAccounting) {
      finalSaleData.excludeFromAccounting = true;
    } else {
      finalSaleData.journalEntryId = newEntryRef.id;
    }

    transaction.set(saleRef, finalSaleData);

    await logAuditAction(transaction, tenantId, user || null, 'RECORD_SALE', {
      invoiceNumber: saleData.invoiceNumber,
      total: saleData.total,
      cogs: saleData.excludeFromAccounting ? 0 : totalCogs,
      excludeFromAccounting: !!saleData.excludeFromAccounting
    });

    return { journalId: saleData.excludeFromAccounting ? null : newEntryRef.id, saleId: saleRef.id };
  });
}

export async function recordPurchase(
  tenantId: string,
  purchaseData: {
    supplierId: string,
    total: number,
    subtotal?: number,
    tax?: number,
    items: { productId: string, quantity: number, cost: number, unit?: string, unitMultiplier?: number, baseQuantity?: number }[],
    billNumber: string,
    method?: 'cash' | 'bank' | 'credit',
    accounts: { inventory: string, tax?: string, payment: string },
    currency?: string,
    exchangeRate?: number
  },
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    await verifyPeriodLock(transaction, tenantId, new Date());
    const uniquenessRef = await verifyDuplicateReference(transaction, tenantId, purchaseData.billNumber, 'purchases');
    
    // Pre-fetch product snapshots
    const productSnapshots: Record<string, any> = {};
    for (const item of purchaseData.items) {
      if (!productSnapshots[item.productId]) {
        const productRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const productSnap = await transaction.get(productRef);
        if (productSnap.exists()) {
          productSnapshots[item.productId] = { ref: productRef, data: productSnap.data() as Product };
        }
      }
    }

    // Line subtotal and bill validation
    let calculatedSubtotal = 0;
    for (const item of purchaseData.items) {
      const lineExpected = Number((item.quantity * item.cost).toFixed(2));
      calculatedSubtotal += lineExpected;
    }
    calculatedSubtotal = Number(calculatedSubtotal.toFixed(2));

    if (purchaseData.subtotal !== undefined && purchaseData.subtotal !== null) {
      if (Math.abs(Number(purchaseData.subtotal) - calculatedSubtotal) > 0.05) {
        throw new Error(`Bill validation error: Subtotal ${purchaseData.subtotal} does not match sum of item subtotals (${calculatedSubtotal})`);
      }
    }

    const billTax = purchaseData.tax || 0;
    const expectedBillTotal = Number((calculatedSubtotal + billTax).toFixed(2));
    if (purchaseData.total !== undefined && purchaseData.total !== null) {
      if (Math.abs(Number(purchaseData.total) - expectedBillTotal) > 0.05) {
        throw new Error(`Bill validation error: Total ${purchaseData.total} does not match subtotal (${calculatedSubtotal}) + tax (${billTax}) = ${expectedBillTotal}`);
      }
    }

    const tenantRef = doc(db, `tenants/${tenantId}`);
    const tenantSnap = await transaction.get(tenantRef);
    const tenantData = tenantSnap.data();
    const docCurrency = tenantData?.currency || purchaseData.currency || 'USD';
    const docRate = 1.0;

    const subtotalBase = Number(((purchaseData.subtotal || purchaseData.total) * docRate).toFixed(2));
    const totalBase = Number((purchaseData.total * docRate).toFixed(2));
    const taxBase = purchaseData.tax ? Number((purchaseData.tax * docRate).toFixed(2)) : 0;
    const paymentAccountId = (purchaseData.method === 'credit')
      ? (purchaseData.accounts.payment || '2000')
      : (purchaseData.accounts.payment || '1001');

    const lines = [
      { accountId: purchaseData.accounts.inventory, debit: subtotalBase, credit: 0, description: `Inventory Purchase in ${docCurrency} @ rate ${docRate}` },
      { accountId: paymentAccountId, debit: 0, credit: totalBase, description: purchaseData.method === 'credit' ? `Vendor Credit Liability (Accounts Payable)` : `Payment Settled in ${docCurrency} @ rate ${docRate}` }
    ];
    if (taxBase && purchaseData.accounts.tax) {
      lines.push({ accountId: purchaseData.accounts.tax, debit: taxBase, credit: 0, description: `Input Tax (converted from ${docCurrency})` });
    }

    // Double-entry validation: sum(debits) === sum(credits)
    {
      const sum = (key: 'debit' | 'credit') =>
        Number(lines.reduce((s, l) => s + (Number(l[key]) || 0), 0).toFixed(2));
      const drift = Number((sum('debit') - sum('credit')).toFixed(2));
      if (Math.abs(drift) > 0.05) {
        throw new Error(`Double-entry balance mismatch: Debits (${sum('debit')}) must equal Credits (${sum('credit')})`);
      }
      if (drift !== 0) {
        // Absorb pure rounding drift in the inventory debit so the entry balances exactly.
        lines[0].debit = Number((Number(lines[0].debit) - drift).toFixed(2));
      }
      if (Math.abs(sum('debit') - sum('credit')) > 0.0001) {
        throw new Error(`Double-entry balance mismatch: Debits (${sum('debit')}) must equal Credits (${sum('credit')})`);
      }
    }

    // Pre-fetch account snapshots
    const accountSnapshots: Record<string, any> = await prefetchAccountSnapshots(transaction, tenantId, lines);

    // Verify sufficient funds for immediate cash/bank purchases
    if (purchaseData.method !== 'credit') {
      const payAcc = (accountSnapshots[paymentAccountId] || accountSnapshots[lines[1].accountId])?.data;
      if (payAcc) {
        assertSufficientFunds(payAcc, totalBase);
      }
    }

    // 2. WRITES
    if (uniquenessRef) {
      transaction.set(uniquenessRef, { reference: purchaseData.billNumber, collection: 'purchases', createdAt: serverTimestamp() });
    }

    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    const purchaseRef = doc(collection(db, `tenants/${tenantId}/purchases`));

    // Inventory & Valuation Update
    for (const item of purchaseData.items) {
      const prod = productSnapshots[item.productId];
      if (!prod) continue;

      const updatedProduct = { ...prod.data };
      const baseQty = item.baseQuantity !== undefined 
        ? item.baseQuantity 
        : Number((item.quantity * (item.unitMultiplier || 1)).toFixed(4));
      const currentStock = updatedProduct.stockLevel || 0;
      const currentCost = updatedProduct.cost || 0;
      const newTotalStock = currentStock + baseQty;
      
      // Cost per base unit
      const unitCostBase = (item.cost / (item.unitMultiplier || 1)) * docRate;
      
      // Update WAC (Weighted Average Cost in Base Currency)
      updatedProduct.cost = newTotalStock > 0 ? ((currentStock * currentCost) + (baseQty * unitCostBase)) / newTotalStock : unitCostBase;
      updatedProduct.stockLevel = newTotalStock;

      // Handle FIFO Layers
      if (!updatedProduct.costLayers) updatedProduct.costLayers = [];
      updatedProduct.costLayers.push({
        purchaseId: purchaseRef.id,
        quantity: baseQty,
        remainingQuantity: baseQty,
        unitCost: unitCostBase,
        date: new Date()
      });

      transaction.update(prod.ref, { 
        cost: updatedProduct.cost, 
        stockLevel: updatedProduct.stockLevel,
        costLayers: updatedProduct.costLayers,
        updatedAt: serverTimestamp() 
      });

      await recordStockMovement(transaction, tenantId, {
        productId: item.productId,
        type: 'purchase',
        quantity: baseQty,
        unitCost: unitCostBase,
        referenceId: purchaseRef.id,
        journalEntryId: newEntryRef.id,
        userId: user.id,
        unit: item.unit ? `${item.quantity} ${item.unit}` : undefined,
        previousStock: currentStock,
        newStock: updatedProduct.stockLevel,
        skipProductStockUpdate: true
      }, updatedProduct);
    }

    // Account Updates
    for (const line of lines) {
       const acc = accountSnapshots[line.accountId];
       assertAccountLoaded(acc, line.accountId);
       if (acc) {
         const debitInc = ['asset', 'expense'].includes(acc.data.type);
         const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
         transaction.update(acc.ref, { 
           balance: increment(Number(change.toFixed(2))), 
           updatedAt: serverTimestamp() 
         });
       }
    }

    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: `Purchase - bill ${purchaseData.billNumber}`,
      reference: purchaseData.billNumber,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    transaction.set(purchaseRef, {
      date: serverTimestamp(),
      billNumber: purchaseData.billNumber,
      supplierId: purchaseData.supplierId,
      
      // Base currency values
      totalAmount: totalBase,
      subtotal: subtotalBase,
      tax: taxBase,
      totalPaid: purchaseData.method === 'credit' ? 0 : totalBase,
      amountPaid: purchaseData.method === 'credit' ? 0 : totalBase,
      amountDue: purchaseData.method === 'credit' ? totalBase : 0,

      // Multi-currency details
      currency: docCurrency,
      exchangeRate: docRate,
      foreignTotalAmount: purchaseData.total,
      foreignSubtotal: purchaseData.subtotal || purchaseData.total,
      foreignTax: purchaseData.tax || 0,
      foreignTotalPaid: purchaseData.method === 'credit' ? 0 : purchaseData.total,
      foreignAmountDue: purchaseData.method === 'credit' ? purchaseData.total : 0,

      paymentMethod: purchaseData.method || 'cash',
      paymentStatus: purchaseData.method === 'credit' ? 'unpaid' : 'paid',
      items: purchaseData.items,
      journalEntryId: newEntryRef.id,
      createdAt: serverTimestamp()
    });

    // Supplier Balance Update for Credit Purchases
    if (purchaseData.method === 'credit' && purchaseData.supplierId) {
      const contactRef = doc(db, `tenants/${tenantId}/contacts`, purchaseData.supplierId);
      transaction.update(contactRef, {
        balance: increment(Number(totalBase.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, user, 'PURCHASE_RECORDED', { billNumber: purchaseData.billNumber });
    return { journalId: newEntryRef.id, purchaseId: purchaseRef.id };
  });
}

export async function recordStockAdjustment(
  tenantId: string,
  adjustmentData: {
    productId: string,
    quantity: number, // positive for found, negative for lost/damaged
    reason: string,
    adjustmentAccountId: string,
    inventoryAccountId: string
  },
  user: { id: string, email: string, role?: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    await verifyPeriodLock(transaction, tenantId, new Date());

    const productRef = doc(db, `tenants/${tenantId}/products`, adjustmentData.productId);
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists()) throw new Error('Product not found');
    const product = productSnap.data() as Product;

    // Accounts
    let invAccountId = adjustmentData.inventoryAccountId;
    let adjAccountId = adjustmentData.adjustmentAccountId;
    if (!invAccountId || !adjAccountId) {
      const tenantSnap = await transaction.get(doc(db, `tenants/${tenantId}`));
      const tenantData = tenantSnap.data();
      if (!invAccountId) invAccountId = tenantData?.posInventoryAccountId || '1200';
      if (!adjAccountId) adjAccountId = tenantData?.posInventoryAdjustmentAccountId || '5100';
    }

    const { ref: accRef1, data: acc1 } = await resolveAccountDoc(transaction, tenantId, invAccountId);
    const { ref: accRef2, data: acc2 } = await resolveAccountDoc(transaction, tenantId, adjAccountId);

    let adjustmentValue = 0;
    let updatedProduct = { ...product };

    if (adjustmentData.quantity > 0) {
      // Gain: Use current cost as the basis for the gain
      adjustmentValue = adjustmentData.quantity * product.cost;
      updatedProduct.stockLevel = (product.stockLevel || 0) + adjustmentData.quantity;
      
      // If FIFO, add a new layer for the "found" stock
      if (product.valuationMethod === 'FIFO') {
        if (!updatedProduct.costLayers) updatedProduct.costLayers = [];
        updatedProduct.costLayers.push({
          purchaseId: 'ADJUSTMENT',
          quantity: adjustmentData.quantity,
          remainingQuantity: adjustmentData.quantity,
          unitCost: product.cost,
          date: new Date()
        });
      }
    } else {
      // Loss: Use calculateCOGSAndDepleteLayers to get accurate value of lost items
      const { totalCogs, updatedProduct: newProd } = calculateCOGSAndDepleteLayers(product, Math.abs(adjustmentData.quantity), new Date());
      adjustmentValue = totalCogs;
      updatedProduct = newProd;
    }

    const isGain = adjustmentData.quantity > 0;

    const lines = isGain ? [
      { accountId: acc1.id, debit: adjustmentValue, credit: 0, description: `Stock Gain: ${adjustmentData.reason}` },
      { accountId: acc2.id, debit: 0, credit: adjustmentValue, description: 'Inventory Adjustment' }
    ] : [
      { accountId: acc2.id, debit: adjustmentValue, credit: 0, description: `Stock Loss: ${adjustmentData.reason}` },
      { accountId: acc1.id, debit: 0, credit: adjustmentValue, description: 'Inventory Adjustment' }
    ];

    // 2. WRITES
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    
    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: `Stock Adjustment: ${product.name} (${adjustmentData.reason})`,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    transaction.update(productRef, {
      stockLevel: updatedProduct.stockLevel,
      cost: updatedProduct.cost,
      costLayers: updatedProduct.costLayers || [],
      updatedAt: serverTimestamp()
    });

    await recordStockMovement(transaction, tenantId, {
      productId: adjustmentData.productId,
      type: 'adjustment',
      quantity: adjustmentData.quantity,
      unitCost: adjustmentValue / Math.abs(adjustmentData.quantity || 1),
      referenceId: newEntryRef.id,
      journalEntryId: newEntryRef.id,
      reason: adjustmentData.reason,
      userId: user.id,
      previousStock: product.stockLevel || 0,
      newStock: updatedProduct.stockLevel,
      skipProductStockUpdate: true
    }, updatedProduct);

    // Update Account Balances
    [acc1, acc2].forEach((acc, i) => {
      const line = lines[i];
      const ref = i === 0 ? accRef1 : accRef2;
      const debitInc = ['asset', 'expense'].includes(acc.type);
      const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
      transaction.update(ref, { 
        balance: increment(Number(change.toFixed(2))), 
        updatedAt: serverTimestamp() 
      });
    });

    await logAuditAction(transaction, tenantId, user, 'STOCK_ADJUSTMENT', {
      product: product.name,
      quantity: adjustmentData.quantity,
      value: adjustmentValue
    });

    return { journalId: newEntryRef.id };
  });
}

/**
 * Initial Stock Accounting & FIFO Opening Layer Creation
 * Atomically creates opening balance equity entry, establishes GENESIS FIFO layer,
 * updates inventory GL account balance, and posts initial stock movement.
 */
export async function recordInitialStock(
  tenantId: string,
  data: {
    productId: string,
    quantity: number,
    unitCost: number,
    inventoryAccountId?: string,
    equityAccountId?: string,
    reason?: string
  },
  user: { id: string, email: string, role?: string }
) {
  if (data.quantity <= 0) return { journalId: '' };

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());
    const productRef = doc(db, `tenants/${tenantId}/products`, data.productId);
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists()) throw new Error('Product not found');
    const product = productSnap.data() as Product;

    const totalValue = Number((data.quantity * data.unitCost).toFixed(2));
    
    // Resolve Inventory Account
    let invAccount = data.inventoryAccountId;
    if (!invAccount) {
      const tenantSnap = await transaction.get(doc(db, `tenants/${tenantId}`));
      invAccount = tenantSnap.data()?.posInventoryAccountId || '1200';
    }
    const { ref: invAccRef, data: invAcc } = await resolveAccountDoc(transaction, tenantId, invAccount);

    // Resolve Equity/Opening Balance Account (3010, 3000, 3999, etc.)
    let equityAccount = data.equityAccountId || '3010';
    let eqAccRef: any;
    let eqAcc: Account;
    try {
      const resolvedEq = await resolveAccountDoc(transaction, tenantId, equityAccount);
      eqAccRef = resolvedEq.ref;
      eqAcc = resolvedEq.data;
    } catch {
      try {
        const resolvedEq = await resolveAccountDoc(transaction, tenantId, '3000');
        eqAccRef = resolvedEq.ref;
        eqAcc = resolvedEq.data;
      } catch {
        const resolvedEq = await resolveAccountDoc(transaction, tenantId, '3999');
        eqAccRef = resolvedEq.ref;
        eqAcc = resolvedEq.data;
      }
    }

    const lines: JournalLine[] = [
      { accountId: invAcc.id, debit: totalValue, credit: 0, description: `Initial Stock: ${product.name}` },
      { accountId: eqAcc.id, debit: 0, credit: totalValue, description: 'Opening Balance Equity' }
    ];

    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: `Initial Stock - ${product.name} (${data.quantity} units @ ${data.unitCost})`,
      reference: `INIT-STK-${data.productId.slice(0, 6)}`,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      sourceModule: 'inventory',
      sourceId: data.productId,
      createdAt: serverTimestamp()
    });

    const genesisLayer = {
      purchaseId: 'OPENING_STOCK',
      quantity: data.quantity,
      remainingQuantity: data.quantity,
      unitCost: data.unitCost,
      date: new Date()
    };

    transaction.update(productRef, {
      stockLevel: data.quantity,
      cost: data.unitCost,
      costLayers: [genesisLayer],
      updatedAt: serverTimestamp()
    });

    // Update GL Balances
    const invDebitInc = ['asset', 'expense'].includes(invAcc.type);
    transaction.update(invAccRef, {
      balance: increment(invDebitInc ? totalValue : -totalValue),
      updatedAt: serverTimestamp()
    });

    const eqDebitInc = ['asset', 'expense'].includes(eqAcc.type);
    transaction.update(eqAccRef, {
      balance: increment(eqDebitInc ? -totalValue : totalValue),
      updatedAt: serverTimestamp()
    });

    await recordStockMovement(transaction, tenantId, {
      productId: data.productId,
      type: 'initial',
      quantity: data.quantity,
      unitCost: data.unitCost,
      referenceId: newEntryRef.id,
      journalEntryId: newEntryRef.id,
      reason: data.reason || 'Initial Stock Setup',
      userId: user.id,
      previousStock: 0,
      newStock: data.quantity,
      skipProductStockUpdate: true
    }, { ...product, stockLevel: data.quantity, cost: data.unitCost, costLayers: [genesisLayer] });

    await logAuditAction(transaction, tenantId, user, 'INITIAL_STOCK_RECORDED', {
      product: product.name,
      quantity: data.quantity,
      totalValue
    });

    return { journalId: newEntryRef.id };
  });
}

/**
 * Expense Module Logic
 * Debit → Selected Expense Account
 * Credit → Cash/Bank Account
 */
export async function recordExpense(
  tenantId: string,
  expenseData: {
    description: string,
    amount: number,
    expenseAccountId: string,
    paymentAccountId: string,
    customDate?: string | Date
  },
  user: { id: string, email: string }
) {
  assertPositiveAmount(expenseData.amount, 'Expense amount');
  const entryDate = expenseData.customDate
    ? (expenseData.customDate instanceof Date ? expenseData.customDate : parseLocalDate(expenseData.customDate))
    : new Date();

  return await runTransaction(db, async (transaction) => {
    // 1. READS
    await verifyPeriodLock(transaction, tenantId, entryDate);
    
    // Pre-fetch accounts
    const { ref: expRef, data: expAccount } = await resolveAccountDoc(transaction, tenantId, expenseData.expenseAccountId);
    const { ref: payRef, data: payAccount } = await resolveAccountDoc(transaction, tenantId, expenseData.paymentAccountId);

    // Verify sufficient funds in payment account
    assertSufficientFunds(payAccount, expenseData.amount);

    // 2. WRITES
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    
    transaction.set(newEntryRef, {
      date: entryDate,
      description: expenseData.description,
      lines: [
        { accountId: expAccount.id, debit: expenseData.amount, credit: 0, description: 'Business Expense' },
        { accountId: payAccount.id, debit: 0, credit: expenseData.amount, description: 'Expense Payment' }
      ],
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    // Update Balances
    transaction.update(expRef, { balance: increment(Number(expenseData.amount.toFixed(2))), updatedAt: serverTimestamp() });
    const rawBalanceChange = (['asset', 'expense'].includes(payAccount.type)) ? -expenseData.amount : expenseData.amount;
    transaction.update(payRef, { balance: increment(Number(rawBalanceChange.toFixed(2))), updatedAt: serverTimestamp() });

    const expenseRef = doc(collection(db, `tenants/${tenantId}/expenses`));
    transaction.set(expenseRef, {
      date: entryDate,
      description: expenseData.description,
      amount: expenseData.amount,
      accountId: expAccount.id,
      paymentAccountId: payAccount.id,
      journalEntryId: newEntryRef.id,
      createdAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'EXPENSE_RECORDED', {
      description: expenseData.description,
      amount: expenseData.amount
    });

    return { journalId: newEntryRef.id, expenseId: expenseRef.id };
  });
}

/**
 * Bank Transfer Module Logic
 */
export async function recordTransfer(
  tenantId: string,
  transferData: {
    amount: number,
    fromAccountId: string,
    toAccountId: string,
    memo?: string
  },
  user: { id: string, email: string }
) {
  assertPositiveAmount(transferData.amount, 'Transfer amount');
  if (transferData.fromAccountId === transferData.toAccountId) {
    throw new Error('Source and destination accounts must be different.');
  }
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    await verifyPeriodLock(transaction, tenantId, new Date());
    const { ref: fromRef, data: fromAcc } = await resolveAccountDoc(transaction, tenantId, transferData.fromAccountId);
    const { ref: toRef, data: toAcc } = await resolveAccountDoc(transaction, tenantId, transferData.toAccountId);

    // Verify sufficient funds in source account
    assertSufficientFunds(fromAcc, transferData.amount);

    // 2. WRITES
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    
    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: transferData.memo || `Transfer from ${fromAcc?.name} to ${toAcc?.name}`,
      lines: [
        { accountId: toAcc.id, debit: transferData.amount, credit: 0, description: 'Transfer In' },
        { accountId: fromAcc.id, debit: 0, credit: transferData.amount, description: 'Transfer Out' }
      ],
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    // Update balances
    const fromBalChange = (['asset', 'expense'].includes(fromAcc.type)) ? -transferData.amount : transferData.amount;
    const toBalChange = (['asset', 'expense'].includes(toAcc.type)) ? transferData.amount : -transferData.amount;

    transaction.update(fromRef, { balance: increment(Number(fromBalChange.toFixed(2))), updatedAt: serverTimestamp() });
    transaction.update(toRef, { balance: increment(Number(toBalChange.toFixed(2))), updatedAt: serverTimestamp() });

    await logAuditAction(transaction, tenantId, user, 'TRANSFER_RECORDED', {
      amount: transferData.amount,
      from: transferData.fromAccountId,
      to: transferData.toAccountId
    });

    return { journalId: newEntryRef.id };
  });
}

/**
 * Record Payment against Invoice/Bill (Partial Payment Support)
 */
export async function recordPayment(
  tenantId: string,
  paymentData: {
    targetType: 'sale' | 'purchase',
    targetId: string,
    amount: number,
    paymentAccountId: string,
    receivablePayableAccountId: string,
    date: Date,
    memo?: string,
    paymentExchangeRate?: number,
    forexAccountId?: string
  },
  user: { id: string, email: string }
) {
  assertPositiveAmount(paymentData.amount, 'Payment amount');
  let resolvedForexAccountId = paymentData.forexAccountId;
  if (!resolvedForexAccountId) {
    const q = query(collection(db, `tenants/${tenantId}/accounts`), where("code", "==", "5600"));
    const snap = await getDocs(q);
    if (!snap.empty) {
      resolvedForexAccountId = snap.docs[0].id;
    }
  }

  return await runTransaction(db, async (transaction) => {
    // 1. READS (All gets executed strictly first)
    await verifyPeriodLock(transaction, tenantId, paymentData.date);

    const targetRef = doc(db, `tenants/${tenantId}/${paymentData.targetType}s`, paymentData.targetId);
    const targetSnap = await transaction.get(targetRef);
    if (!targetSnap.exists()) throw new Error('Document not found');
    const docData = targetSnap.data();

    // Accounts Sequentialized to guarantee strict ordering
    const accRef1 = doc(db, `tenants/${tenantId}/accounts`, paymentData.paymentAccountId);
    const accSnap1 = await transaction.get(accRef1);
    const acc1 = accSnap1.data() as Account;

    const accRef2 = doc(db, `tenants/${tenantId}/accounts`, paymentData.receivablePayableAccountId);
    const accSnap2 = await transaction.get(accRef2);
    const acc2 = accSnap2.data() as Account;

    if (!accSnap1.exists()) throw new Error('Payment account not found.');
    if (!accSnap2.exists()) throw new Error('Receivable/Payable account not found.');
    if (paymentData.paymentAccountId === paymentData.receivablePayableAccountId) {
      throw new Error('Payment account and receivable/payable account must be different.');
    }
    if (docData.excludeFromAccounting) {
      throw new Error('This document is excluded from accounting, so a ledger payment cannot be posted against it.');
    }
    if (typeof docData.totalAmount === 'number') {
      const outstanding = Number((docData.totalAmount - (docData.totalPaid || 0)).toFixed(2));
      if (paymentData.amount > outstanding + 0.005) {
        throw new Error(`Payment (${paymentData.amount}) exceeds the outstanding balance (${outstanding}).`);
      }
    }

    // Multi-currency Calculations (Forced to false as multi-currency is removed)
    const isForeign = false;
    const forexRate = 1.0;
    const payRate = 1.0;

    const foreignAmount = paymentData.amount;
    const basePaidAmount = paymentData.amount;
    const baseInvoiceReduction = paymentData.amount;
    const forexDiff = 0;

    // Verify sufficient funds when paying vendor bills
    if (paymentData.targetType === 'purchase') {
      assertSufficientFunds(acc1, basePaidAmount);
    }

    const currentPaid = docData.totalPaid || 0;
    const newTotalPaid = currentPaid + paymentData.amount;
    let newStatus: 'paid' | 'partial' | 'unpaid' = 'partial';
    
    if (newTotalPaid >= docData.totalAmount) {
      newStatus = 'paid';
    } else if (newTotalPaid > 0) {
      newStatus = 'partial';
    }

    let lines: JournalLine[] = [];
    if (paymentData.targetType === 'sale') {
      lines = [
        { accountId: paymentData.paymentAccountId, debit: paymentData.amount, credit: 0, description: 'Customer Payment Received' },
        { accountId: paymentData.receivablePayableAccountId, debit: 0, credit: paymentData.amount, description: 'AR Reduction' }
      ];
    } else {
      lines = [
        { accountId: paymentData.receivablePayableAccountId, debit: paymentData.amount, credit: 0, description: 'AP Reduction' },
        { accountId: paymentData.paymentAccountId, debit: 0, credit: paymentData.amount, description: 'Supplier Payment' }
      ];
    }

    // 2. WRITES
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    transaction.set(newEntryRef, {
      date: paymentData.date,
      description: paymentData.memo || `Payment for ${docData.invoiceNumber || docData.billNumber}`,
      reference: docData.invoiceNumber || docData.billNumber,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    // Update Account Balances for all lines (using already fetched accSnap1 and accSnap2 to avoid read-after-write errors)
    for (const line of lines) {
      const isAcc1 = line.accountId === paymentData.paymentAccountId;
      const acc = isAcc1 ? acc1 : acc2;
      const ref = isAcc1 ? accRef1 : accRef2;
      assertAccountLoaded(acc, line.accountId);
      if (acc) {
        const debitInc = ['asset', 'expense'].includes(acc.type);
        const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
        transaction.update(ref, { 
          balance: increment(Number(change.toFixed(2))), 
          updatedAt: serverTimestamp() 
        });
      }
    }

    // Update Target Record
    const updatePayload: any = {
      updatedAt: serverTimestamp()
    };

    if (isForeign) {
      const currentForeignPaid = docData.foreignTotalPaid || docData.totalPaid || 0;
      const newForeignPaid = currentForeignPaid + paymentData.amount;
      const currentPaidBase = docData.totalPaid || 0;
      const newPaidBase = currentPaidBase + baseInvoiceReduction;

      updatePayload.foreignTotalPaid = newForeignPaid;
      updatePayload.foreignAmountPaid = newForeignPaid;
      updatePayload.foreignAmountDue = Number((docData.foreignTotalAmount - newForeignPaid).toFixed(2));
      
      updatePayload.totalPaid = newPaidBase;
      updatePayload.amountPaid = newPaidBase;
      updatePayload.amountDue = Number((docData.totalAmount - newPaidBase).toFixed(2));

      if (newForeignPaid >= docData.foreignTotalAmount) {
        updatePayload.paymentStatus = 'paid';
      } else if (newForeignPaid > 0) {
        updatePayload.paymentStatus = 'partial';
      } else {
        updatePayload.paymentStatus = 'unpaid';
      }
    } else {
      updatePayload.totalPaid = newTotalPaid;
      updatePayload.amountPaid = newTotalPaid;
      updatePayload.amountDue = Number((docData.totalAmount - newTotalPaid).toFixed(2));
      updatePayload.paymentStatus = newStatus;
    }

    transaction.update(targetRef, updatePayload);

    // Update Contact Outstanding Balance on Payment Receipt
    if (paymentData.targetType === 'sale' && docData.customerId) {
      const contactRef = doc(db, `tenants/${tenantId}/contacts`, docData.customerId);
      const reduction = isForeign ? baseInvoiceReduction : paymentData.amount;
      transaction.update(contactRef, {
        balance: increment(Number((-reduction).toFixed(2))),
        updatedAt: serverTimestamp()
      });
    } else if (paymentData.targetType === 'purchase' && docData.supplierId) {
      const contactRef = doc(db, `tenants/${tenantId}/contacts`, docData.supplierId);
      const reduction = isForeign ? baseInvoiceReduction : paymentData.amount;
      transaction.update(contactRef, {
        balance: increment(Number((-reduction).toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    // Persist Payment document atomically
    const paymentDocRef = doc(collection(db, `tenants/${tenantId}/payments`));
    transaction.set(paymentDocRef, {
      id: paymentDocRef.id,
      targetType: paymentData.targetType,
      targetId: paymentData.targetId,
      reference: docData.invoiceNumber || docData.billNumber || '',
      amount: paymentData.amount,
      paymentAccountId: paymentData.paymentAccountId,
      receivablePayableAccountId: paymentData.receivablePayableAccountId,
      date: paymentData.date,
      memo: paymentData.memo || null,
      journalEntryId: newEntryRef.id,
      contactId: paymentData.targetType === 'sale' ? (docData.customerId || null) : (docData.supplierId || null),
      contactName: paymentData.targetType === 'sale' ? (docData.customerName || null) : (docData.supplierName || null),
      createdAt: serverTimestamp(),
      createdBy: user?.id || 'system'
    });

    await logAuditAction(transaction, tenantId, user, 'PAYMENT_RECORDED', { 
      targetId: paymentData.targetId, 
      paymentId: paymentDocRef.id, 
      amount: paymentData.amount 
    });

    return { journalId: newEntryRef.id, paymentId: paymentDocRef.id };
  });
}

/**
 * Year-End Closing Process
 * Zeros out Income/Expense accounts and moves Net Profit/Loss to Retained Earnings
 */
export async function performYearEndClosing(
  tenantId: string,
  closingData: {
    retainedEarningsAccountId: string,
    closingDate: Date,
    description: string
  },
  user: { id: string, email: string }
) {
  // 1. Get all Income and Expense accounts (collection read is not supported in transaction)
  const accountsRef = collection(db, `tenants/${tenantId}/accounts`);
  const accountsSnap = await getDocs(accountsRef);
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, closingData.closingDate);
    
    const nominalAccounts = accounts.filter(a => a.type === 'income' || a.type === 'expense');
    
    const lines: JournalLine[] = [];
    let netEffect = 0; // Cumulative effect on equity

    for (const acc of nominalAccounts) {
      if (acc.balance === 0) continue;

      if (acc.type === 'income') {
        // Income has credit balance. To zero it: Debit Account, Credit Retained Earnings
        lines.push({ accountId: acc.id, debit: acc.balance, credit: 0, description: 'Year-End Closing' });
        netEffect += acc.balance;
      } else {
        // Expense has debit balance. To zero it: Credit Account, Debit Retained Earnings
        lines.push({ accountId: acc.id, debit: 0, credit: acc.balance, description: 'Year-End Closing' });
        netEffect -= acc.balance;
      }

      transaction.update(doc(db, `tenants/${tenantId}/accounts`, acc.id), {
        balance: 0,
        updatedAt: serverTimestamp()
      });
    }

    if (lines.length === 0) throw new Error("No non-zero nominal accounts found for closing.");

    // Final line: Adjust Retained Earnings
    if (netEffect !== 0) {
      lines.push({
        accountId: closingData.retainedEarningsAccountId,
        debit: netEffect < 0 ? Math.abs(netEffect) : 0,
        credit: netEffect > 0 ? netEffect : 0,
        description: 'Net Profit/Loss Transfer'
      });

      const reRef = doc(db, `tenants/${tenantId}/accounts`, closingData.retainedEarningsAccountId);
      transaction.update(reRef, {
        balance: increment(netEffect),
        updatedAt: serverTimestamp()
      });
    }

    // Create Journal Entry
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    
    transaction.set(newEntryRef, {
      date: closingData.closingDate,
      description: closingData.description,
      lines,
      id: newEntryRef.id,
      createdAt: serverTimestamp()
    });

    logAuditAction(transaction, tenantId, user, 'YEAR_END_CLOSING', { date: closingData.closingDate });

    return newEntryRef.id;
  });
}

/**
 * Fixed Asset Module: Record Asset Acquisition
 * Debit  → Fixed Asset Account (1500)
 * Credit → Payment/Clearing/AP Account (Cash/Bank 1000/1010, AP 2000, or Equity 3000 for existing/opening)
 */
export async function recordFixedAssetAcquisition(
  tenantId: string,
  assetData: {
    name: string;
    code?: string;
    category: string;
    acquisitionCost: number;
    acquisitionDate: string; // YYYY-MM-DD
    usefulYears: number;
    depreciationMethod: DepreciationMethod;
    residualValue?: number;
    serialNumber?: string;
    location?: string;
    description?: string;
    paymentAccountId?: string;
    assetAccountId?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  if (assetData.acquisitionCost <= 0) {
    throw new Error("Asset acquisition cost must be greater than zero.");
  }

  const accountsSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));

  const assetAcc = (assetData.assetAccountId 
    ? accounts.find(a => a.id === assetData.assetAccountId) 
    : accounts.find(a => a.code === '1500' || (a.type === 'asset' && a.name.toLowerCase().includes('fixed'))))
    || accounts.find(a => a.type === 'asset');

  if (!assetAcc) throw new Error("Fixed Asset account (1500) not found in Chart of Accounts.");

  const paymentAcc = (assetData.paymentAccountId 
    ? accounts.find(a => a.id === assetData.paymentAccountId)
    : accounts.find(a => a.code === '1010' || a.code === '1000' || (a.type === 'asset' && a.assetClass === 'current')))
    || accounts.find(a => a.type === 'asset' && a.id !== assetAcc.id)
    || accounts.find(a => a.type === 'equity');

  if (!paymentAcc) throw new Error("Payment / Offset account not found in Chart of Accounts.");

  return await runTransaction(db, async (transaction) => {
    const acqDate = parseLocalDate(assetData.acquisitionDate);
    await verifyPeriodLock(transaction, tenantId, acqDate);

    // Verify sufficient funds in payment account
    const payRef = doc(db, `tenants/${tenantId}/accounts`, paymentAcc.id);
    const paySnap = await transaction.get(payRef);
    const payData = paySnap.exists() ? (paySnap.data() as Account) : paymentAcc;
    assertSufficientFunds(payData, assetData.acquisitionCost);

    const assetRef = doc(collection(db, `tenants/${tenantId}/fixedAssets`));
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));

    const lines: JournalLine[] = [
      {
        accountId: assetAcc.id,
        accountName: assetAcc.name,
        accountCode: assetAcc.code || '1500',
        debit: assetData.acquisitionCost,
        credit: 0,
        description: `Acquisition of ${assetData.name}`
      },
      {
        accountId: paymentAcc.id,
        accountName: paymentAcc.name,
        accountCode: paymentAcc.code || '1010',
        debit: 0,
        credit: assetData.acquisitionCost,
        description: `Payment / Offset for ${assetData.name}`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: acqDate,
      entryNumber: `FA-${Date.now().toString().slice(-6)}`,
      reference: assetData.code || assetData.name,
      description: `Fixed Asset Acquisition: ${assetData.name}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'fixed_assets',
      sourceId: assetRef.id,
      isDeleted: false,
      createdAt: serverTimestamp()
    });

    const newAsset: FixedAsset = {
      id: assetRef.id,
      name: assetData.name,
      code: assetData.code || `FA-${Date.now().toString().slice(-4)}`,
      category: assetData.category,
      acquisitionCost: assetData.acquisitionCost,
      acquisitionDate: assetData.acquisitionDate,
      usefulYears: assetData.usefulYears,
      depreciationMethod: assetData.depreciationMethod,
      residualValue: assetData.residualValue || 0,
      accumulatedDepreciation: 0,
      currentBookValue: assetData.acquisitionCost,
      serialNumber: assetData.serialNumber || '',
      location: assetData.location || '',
      description: assetData.description || '',
      status: 'active',
      linkedAccountId: assetAcc.id,
      journalEntryId: journalRef.id,
      tenantId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    transaction.set(assetRef, newAsset);

    // Update GL account balances
    const assetAccRef = doc(db, `tenants/${tenantId}/accounts`, assetAcc.id);
    const assetDebitInc = ['asset', 'expense'].includes(assetAcc.type);
    transaction.update(assetAccRef, {
      balance: increment(assetDebitInc ? assetData.acquisitionCost : -assetData.acquisitionCost),
      updatedAt: serverTimestamp()
    });

    const payAccRef = doc(db, `tenants/${tenantId}/accounts`, paymentAcc.id);
    const payDebitInc = ['asset', 'expense'].includes(paymentAcc.type);
    transaction.update(payAccRef, {
      balance: increment(payDebitInc ? -assetData.acquisitionCost : assetData.acquisitionCost),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'FIXED_ASSET_ACQUIRED', {
      assetId: assetRef.id,
      name: assetData.name,
      cost: assetData.acquisitionCost
    });

    return { assetId: assetRef.id, journalId: journalRef.id };
  });
}

/**
 * Fixed Asset Module: Record Asset Depreciation
 * Debit  → Depreciation Expense (5150)
 * Credit → Accumulated Depreciation (1510) (contra-asset)
 */
export async function recordFixedAssetDepreciation(
  tenantId: string,
  depreciationData: {
    assetId: string;
    amount: number;
    date: string; // YYYY-MM-DD
    notes?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  if (depreciationData.amount <= 0) {
    throw new Error("Depreciation amount must be greater than zero.");
  }

  const accountsSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));

  const depExpAcc = accounts.find(a => a.code === '5150' || (a.type === 'expense' && a.name.toLowerCase().includes('depreciation')))
    || accounts.find(a => a.type === 'expense');

  const accumDepAcc = accounts.find(a => a.code === '1510' || (a.type === 'asset' && a.name.toLowerCase().includes('accumulated')))
    || accounts.find(a => a.code === '1500');

  if (!depExpAcc) throw new Error("Depreciation Expense account (5150) not found in Chart of Accounts.");
  if (!accumDepAcc) throw new Error("Accumulated Depreciation account (1510) not found in Chart of Accounts.");

  return await runTransaction(db, async (transaction) => {
    const depDate = typeof depreciationData.date === 'string' ? parseLocalDate(depreciationData.date) : new Date(depreciationData.date);
    await verifyPeriodLock(transaction, tenantId, depDate);

    const assetRef = doc(db, `tenants/${tenantId}/fixedAssets`, depreciationData.assetId);
    const assetSnap = await transaction.get(assetRef);
    if (!assetSnap.exists()) throw new Error("Fixed asset record not found.");

    const asset = assetSnap.data() as FixedAsset;
    const currentAccum = asset.accumulatedDepreciation || 0;
    const residual = asset.residualValue || 0;
    const maxDepreciable = Math.max(0, asset.acquisitionCost - residual - currentAccum);

    const actualAmount = Math.min(depreciationData.amount, maxDepreciable);
    if (actualAmount <= 0) {
      throw new Error("Asset is already fully depreciated down to its residual scrap value.");
    }

    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    const lines: JournalLine[] = [
      {
        accountId: depExpAcc.id,
        accountName: depExpAcc.name,
        accountCode: depExpAcc.code || '5150',
        debit: actualAmount,
        credit: 0,
        description: `Depreciation Expense - ${asset.name}`
      },
      {
        accountId: accumDepAcc.id,
        accountName: accumDepAcc.name,
        accountCode: accumDepAcc.code || '1510',
        debit: 0,
        credit: actualAmount,
        description: `Accumulated Depreciation - ${asset.name}`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: depDate,
      entryNumber: `DEP-${Date.now().toString().slice(-6)}`,
      reference: asset.code || asset.name,
      description: `Depreciation: ${asset.name} (${depreciationData.notes || depreciationData.date})`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'depreciation',
      sourceId: asset.id,
      isDeleted: false,
      createdAt: serverTimestamp()
    });

    const newAccum = Number((currentAccum + actualAmount).toFixed(2));
    const newBookValue = Math.max(residual, Number((asset.acquisitionCost - newAccum).toFixed(2)));
    const newStatus = newBookValue <= residual ? 'fully_depreciated' : 'active';

    transaction.update(assetRef, {
      accumulatedDepreciation: newAccum,
      currentBookValue: newBookValue,
      lastDepreciationDate: depreciationData.date,
      status: newStatus,
      updatedAt: serverTimestamp()
    });

    const depExpRef = doc(db, `tenants/${tenantId}/accounts`, depExpAcc.id);
    transaction.update(depExpRef, {
      balance: increment(actualAmount),
      updatedAt: serverTimestamp()
    });

    const accumRef = doc(db, `tenants/${tenantId}/accounts`, accumDepAcc.id);
    const accumDebitInc = ['asset', 'expense'].includes(accumDepAcc.type);
    transaction.update(accumRef, {
      balance: increment(accumDebitInc ? -actualAmount : actualAmount),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'FIXED_ASSET_DEPRECIATED', {
      assetId: asset.id,
      name: asset.name,
      amount: actualAmount,
      newBookValue
    });

    return { journalId: journalRef.id, newBookValue, newAccum };
  });
}

/**
 * Fixed Asset Module: Record Asset Disposal / Sale
 * Debit  → Cash/Bank (Proceeds)
 * Debit  → Accumulated Depreciation (zero out accumulated depreciation)
 * Credit → Fixed Assets Account (zero out original asset cost)
 * Debit/Credit → Gain/Loss on Asset Disposal (5700)
 */
export async function recordFixedAssetDisposal(
  tenantId: string,
  disposalData: {
    assetId: string;
    disposalDate: string; // YYYY-MM-DD
    proceeds: number; // Sale price / salvage proceeds
    paymentAccountId?: string; // Cash/Bank
    notes?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  const accountsSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));

  const assetAcc = accounts.find(a => a.code === '1500' || (a.type === 'asset' && a.name.toLowerCase().includes('fixed')))
    || accounts.find(a => a.type === 'asset');
  const accumDepAcc = accounts.find(a => a.code === '1510' || (a.type === 'asset' && a.name.toLowerCase().includes('accumulated')))
    || assetAcc;
  const gainLossAcc = accounts.find(a => a.code === '5700' || a.name.toLowerCase().includes('disposal') || a.type === 'expense' || a.type === 'income')
    || accounts.find(a => a.type === 'expense');
  const paymentAcc = (disposalData.paymentAccountId 
    ? accounts.find(a => a.id === disposalData.paymentAccountId)
    : accounts.find(a => a.code === '1010' || a.code === '1000')) 
    || accounts.find(a => a.type === 'asset');

  if (!assetAcc || !gainLossAcc || !paymentAcc) {
    throw new Error("Required GL accounts for asset disposal not found in Chart of Accounts.");
  }

  return await runTransaction(db, async (transaction) => {
    const dispDate = new Date(disposalData.disposalDate);
    await verifyPeriodLock(transaction, tenantId, dispDate);

    const assetRef = doc(db, `tenants/${tenantId}/fixedAssets`, disposalData.assetId);
    const assetSnap = await transaction.get(assetRef);
    if (!assetSnap.exists()) throw new Error("Fixed asset not found.");

    const asset = assetSnap.data() as FixedAsset;
    if (asset.status === 'disposed') throw new Error("This asset has already been disposed.");

    const cost = asset.acquisitionCost || 0;
    const accum = asset.accumulatedDepreciation || 0;
    const bookValue = Number((cost - accum).toFixed(2));
    const proceeds = Number(disposalData.proceeds || 0);
    const gainLoss = Number((proceeds - bookValue).toFixed(2));

    const lines: JournalLine[] = [];

    // 1. Cash / Bank Proceeds (Debit)
    if (proceeds > 0) {
      lines.push({
        accountId: paymentAcc.id,
        accountName: paymentAcc.name,
        accountCode: paymentAcc.code || '1010',
        debit: proceeds,
        credit: 0,
        description: `Disposal Proceeds for ${asset.name}`
      });
    }

    // 2. Remove Accumulated Depreciation (Debit)
    if (accum > 0) {
      lines.push({
        accountId: accumDepAcc!.id,
        accountName: accumDepAcc!.name,
        accountCode: accumDepAcc!.code || '1510',
        debit: accum,
        credit: 0,
        description: `Derecognition of Accumulated Depreciation - ${asset.name}`
      });
    }

    // 3. Remove Original Cost from Fixed Assets (Credit)
    lines.push({
      accountId: assetAcc.id,
      accountName: assetAcc.name,
      accountCode: assetAcc.code || '1500',
      debit: 0,
      credit: cost,
      description: `Derecognition of Fixed Asset - ${asset.name}`
    });

    // 4. Gain or Loss on Disposal
    if (gainLoss > 0) {
      lines.push({
        accountId: gainLossAcc.id,
        accountName: gainLossAcc.name,
        accountCode: gainLossAcc.code || '5700',
        debit: 0,
        credit: gainLoss,
        description: `Gain on Disposal of ${asset.name}`
      });
    } else if (gainLoss < 0) {
      lines.push({
        accountId: gainLossAcc.id,
        accountName: gainLossAcc.name,
        accountCode: gainLossAcc.code || '5700',
        debit: Math.abs(gainLoss),
        credit: 0,
        description: `Loss on Disposal of ${asset.name}`
      });
    }

    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    transaction.set(journalRef, {
      id: journalRef.id,
      date: dispDate,
      entryNumber: `DISP-${Date.now().toString().slice(-6)}`,
      reference: asset.code || asset.name,
      description: `Asset Disposal: ${asset.name} (${gainLoss >= 0 ? 'Gain: ' : 'Loss: '}${Math.abs(gainLoss)})`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'disposal',
      sourceId: asset.id,
      isDeleted: false,
      createdAt: serverTimestamp()
    });

    transaction.update(assetRef, {
      status: 'disposed',
      disposalDate: disposalData.disposalDate,
      disposalProceeds: proceeds,
      disposalGainLoss: gainLoss,
      disposalJournalEntryId: journalRef.id,
      currentBookValue: 0,
      updatedAt: serverTimestamp()
    });

    for (const line of lines) {
      const acc = accounts.find(a => a.id === line.accountId);
      if (!acc) continue;
      const ref = doc(db, `tenants/${tenantId}/accounts`, acc.id);
      const isDebitInc = ['asset', 'expense'].includes(acc.type);
      const delta = isDebitInc ? (line.debit - line.credit) : (line.credit - line.debit);
      transaction.update(ref, {
        balance: increment(Number(delta.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, user, 'FIXED_ASSET_DISPOSED', {
      assetId: asset.id,
      name: asset.name,
      proceeds,
      gainLoss
    });

    return { journalId: journalRef.id, gainLoss };
  });
}

/**
 * Payroll Module: Post Payroll Run to Accounting
 * Debit  → Salaries & Wages Expense (5100) (Gross Salary + Allowances)
 * Credit → Payroll Taxes & Deductions Payable (2150) (Deductions + Taxes withheld)
 * Credit → Cash / Bank (1000/1010) (Net Salary paid)
 */
export async function recordPayrollRun(
  tenantId: string,
  payrollData: {
    payrollRunId: string;
    payrollNumber: string;
    month: string;
    date: Date | string;
    totalGross: number;
    totalAllowances: number;
    totalDeductions: number;
    totalTaxWithheld: number;
    totalNetPayable: number;
    paymentAccountId: string;
  },
  user: { id: string; email: string; role?: string }
) {
  assertPositiveAmount(payrollData.totalNetPayable, 'Net payable');
  const accountsSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));

  const salaryExpAcc = accounts.find(a => a.code === '5100' || (a.type === 'expense' && (a.name.toLowerCase().includes('salar') || a.name.toLowerCase().includes('payroll'))))
    || accounts.find(a => a.type === 'expense');

  const taxLiabilityAcc = accounts.find(a => a.code === '2150' || (a.type === 'liability' && (a.name.toLowerCase().includes('payroll') || a.name.toLowerCase().includes('withhold'))))
    || accounts.find(a => a.code === '2000' || a.type === 'liability');

  const paymentAcc = accounts.find(a => a.id === payrollData.paymentAccountId)
    || accounts.find(a => a.code === '1010' || a.code === '1000')
    || accounts.find(a => a.type === 'asset');

  if (!salaryExpAcc) throw new Error("Salary Expense account (5100) not found in Chart of Accounts.");
  if (!paymentAcc) throw new Error("Cash/Bank disbursement account not found in Chart of Accounts.");

  return await runTransaction(db, async (transaction) => {
    const payDate = payrollData.date instanceof Date ? payrollData.date : parseLocalDate(payrollData.date);
    await verifyPeriodLock(transaction, tenantId, payDate);

    const payrollRef = doc(db, `tenants/${tenantId}/payroll_runs`, payrollData.payrollRunId);
    const payrollSnap = await transaction.get(payrollRef);
    if (!payrollSnap.exists()) throw new Error("Payroll run not found.");

    const existingPayroll = payrollSnap.data();
    if (existingPayroll.status === 'paid') throw new Error("This payroll run has already been paid and posted to the ledger.");

    const totalExpense = Number((payrollData.totalGross + payrollData.totalAllowances).toFixed(2));
    const totalDeductions = Number((payrollData.totalDeductions + payrollData.totalTaxWithheld).toFixed(2));
    const netPayable = Number(payrollData.totalNetPayable.toFixed(2));

    // Verify sufficient funds in payroll disbursement account
    const payAccRef = doc(db, `tenants/${tenantId}/accounts`, paymentAcc.id);
    const payAccSnap = await transaction.get(payAccRef);
    const currentPayAcc = payAccSnap.exists() ? (payAccSnap.data() as Account) : paymentAcc;
    assertSufficientFunds(currentPayAcc, netPayable);

    const lines: JournalLine[] = [
      {
        accountId: salaryExpAcc.id,
        accountName: salaryExpAcc.name,
        accountCode: salaryExpAcc.code || '5100',
        debit: totalExpense,
        credit: 0,
        description: `Staff Gross Compensation - ${payrollData.month} (${payrollData.payrollNumber})`
      }
    ];

    if (totalDeductions > 0 && taxLiabilityAcc) {
      lines.push({
        accountId: taxLiabilityAcc.id,
        accountName: taxLiabilityAcc.name,
        accountCode: taxLiabilityAcc.code || '2150',
        debit: 0,
        credit: totalDeductions,
        description: `Payroll Tax & Deductions Withheld - ${payrollData.month}`
      });
    }

    lines.push({
      accountId: paymentAcc.id,
      accountName: paymentAcc.name,
      accountCode: paymentAcc.code || '1010',
      debit: 0,
      credit: netPayable,
      description: `Net Salary Disbursement - ${payrollData.month}`
    });

    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    transaction.set(journalRef, {
      id: journalRef.id,
      date: payDate,
      entryNumber: `PR-${payrollData.payrollNumber}`,
      reference: payrollData.payrollNumber,
      description: `Payroll Disbursement: ${payrollData.month}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'payroll',
      sourceId: payrollData.payrollRunId,
      isDeleted: false,
      createdAt: serverTimestamp()
    });

    transaction.update(payrollRef, {
      status: 'paid',
      journalEntryId: journalRef.id,
      paidAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    for (const line of lines) {
      const acc = accounts.find(a => a.id === line.accountId);
      if (!acc) continue;
      const ref = doc(db, `tenants/${tenantId}/accounts`, acc.id);
      const isDebitInc = ['asset', 'expense'].includes(acc.type);
      const delta = isDebitInc ? (line.debit - line.credit) : (line.credit - line.debit);
      transaction.update(ref, {
        balance: increment(Number(delta.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, user, 'PAYROLL_POSTED', {
      payrollNumber: payrollData.payrollNumber,
      month: payrollData.month,
      gross: totalExpense,
      net: netPayable
    });

    return { journalId: journalRef.id };
  });
}
/**
 * Security: Soft Delete (Logical Deletion)
 * Prevents direct deletion of posted financial transactions. Only drafts/unposted records may be deleted.
 */
export async function softDeleteDocument(
  tenantId: string,
  collectionName: string,
  docId: string,
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    const docRef = doc(db, `tenants/${tenantId}/${collectionName}`, docId);
    const snap = await transaction.get(docRef);
    if (!snap.exists()) throw new Error("Document not found");
    const data = snap.data();

    // Rule 4: Never simply isDeleted=true on a posted journal or posted transaction
    if (collectionName === 'journalEntries') {
      if (data.status !== 'draft' && data.status !== 'unposted') {
        throw new Error("Posted journal entries cannot be deleted directly. Only draft/unposted journal entries can be deleted to maintain the immutable audit trail.");
      }
    } else if (collectionName === 'sales') {
      if (data.status !== 'draft' && data.paymentStatus !== 'draft') {
        throw new Error("Posted sales invoices cannot be deleted directly. Please void the sale to reverse inventory, customer balances, and ledger postings.");
      }
    } else if (collectionName === 'purchases') {
      if (data.status !== 'draft' && data.paymentStatus !== 'draft') {
        throw new Error("Posted purchase bills cannot be deleted directly. Please void the bill to reverse inventory, supplier balances, and ledger postings.");
      }
    } else if (collectionName === 'payments') {
      throw new Error("Posted payments cannot be deleted directly. Please void the payment to reverse ledger entries and contact balances.");
    }

    transaction.update(docRef, {
      isDeleted: true,
      deletedAt: serverTimestamp(),
      deletedBy: user.id
    });

    await logAuditAction(transaction, tenantId, user, 'SOFT_DELETE', { collection: collectionName, docId });
  });
}

export interface SaleReturnItemOptions {
  productId: string;
  quantity: number;
  unitPrice?: number;
  costPrice?: number;
  condition?: string;
  reason?: string;
}

export interface SaleReturnOptions {
  returnItems?: SaleReturnItemOptions[];
  refundMethod?: 'cash' | 'bank' | 'customer_balance' | 'store_credit';
  refundAccountId?: string;
  restockInventory?: boolean;
  returnNumber?: string;
}

/**
 * 1. SALE RETURNS
 * Fix return accounting for discounts, tax, revenue, inventory, COGS, AR and refunds.
 * Support cash, bank, AR and MIXED/PARTIAL payments.
 * Never search for a payment account only by matching the full invoice total.
 * Every return journal must balance: Debits = Credits.
 */
export async function recordSaleReturn(
  tenantId: string,
  saleId: string,
  reason: string,
  user: { id: string, email: string },
  optionsOrFallbackPaymentAccountId?: string | SaleReturnOptions
) {
  const options: SaleReturnOptions = typeof optionsOrFallbackPaymentAccountId === 'string'
    ? { refundAccountId: optionsOrFallbackPaymentAccountId }
    : (optionsOrFallbackPaymentAccountId || {});

  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const saleRef = doc(db, `tenants/${tenantId}/sales`, saleId);
    const saleSnap = await transaction.get(saleRef);
    if (!saleSnap.exists()) throw new Error('Sale not found');
    const sale = saleSnap.data() as Sale;

    if (sale.isVoided) throw new Error('Sale already voided/returned');
    await verifyPeriodLock(transaction, tenantId, sale.date);

    // Identify items to return
    const isPartialReturn = Array.isArray(options.returnItems) && options.returnItems.length > 0;
    const itemsToProcess = isPartialReturn 
      ? options.returnItems! 
      : (sale.items || []).map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          unitPrice: i.price,
          costPrice: i.cost,
          condition: 'good',
          reason
        }));

    // Pre-fetch products
    const productSnapshots: Record<string, any> = {};
    for (const item of itemsToProcess) {
      if (!productSnapshots[item.productId]) {
        const productRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const productSnap = await transaction.get(productRef);
        if (productSnap.exists()) {
          productSnapshots[item.productId] = { ref: productRef, data: productSnap.data() as Product };
        }
      }
    }

    const tenantRef = doc(db, `tenants/${tenantId}`);
    const tenantSnap = await transaction.get(tenantRef);
    const tenant = tenantSnap.data();

    // Verify accounting mapping
    const posSalesAccountId = tenant?.posSalesAccountId || '4000';
    const posSalesTaxAccountId = tenant?.posSalesTaxAccountId || '2200';
    const posInventoryAccountId = tenant?.posInventoryAccountId || '1200';
    const posCogsAccountId = await resolveCogsAccountId(tenantId, tenant);
    const posReceivableAccountId = tenant?.posReceivableAccountId || '1100';
    const posCashAccountId = tenant?.posCashAccountId || options.refundAccountId || '1001';
    const posBankAccountId = tenant?.posBankAccountId || '1010';

    // Calculate returned subtotal, discount, net revenue, and tax
    let returnedSubtotal = 0;
    if (isPartialReturn) {
      returnedSubtotal = Number(itemsToProcess.reduce((sum, it) => sum + (it.quantity * (it.unitPrice || 0)), 0).toFixed(2));
    } else {
      returnedSubtotal = Number((sale.subtotal || sale.totalAmount).toFixed(2));
    }

    const originalSubtotal = Number((sale.subtotal || 1).toFixed(2));
    const originalDiscount = Number((sale.discountAmount || (sale as any).discount || 0).toFixed(2));
    const proportionalDiscount = originalSubtotal > 0
      ? Number(((originalDiscount * (returnedSubtotal / originalSubtotal))).toFixed(2))
      : 0;

    const netReturnedRevenue = Number((returnedSubtotal - proportionalDiscount).toFixed(2));

    const originalTax = Number((sale.taxAmount || 0).toFixed(2));
    const netOriginalRevenue = Number((originalSubtotal - originalDiscount).toFixed(2));
    const proportionalTax = netOriginalRevenue > 0
      ? Number(((originalTax * (netReturnedRevenue / netOriginalRevenue))).toFixed(2))
      : 0;

    const totalRefundAmount = Number((netReturnedRevenue + proportionalTax).toFixed(2));

    // Handle settlement: Cash, Bank, AR, and Mixed/Partial Payments
    // Check if there is an unpaid balance on this sale
    const amountDue = sale.amountDue !== undefined
      ? Number(sale.amountDue)
      : (sale.paymentStatus !== 'paid' ? Number(sale.totalAmount) : 0);

    let arCredit = 0;
    let cashRefund = 0;

    if (amountDue > 0) {
      // Customer still owes for this sale; reduce AR first up to the unpaid balance
      arCredit = Math.min(amountDue, totalRefundAmount);
      cashRefund = Number((totalRefundAmount - arCredit).toFixed(2));
    } else {
      // Fully paid sale; entire amount is refunded to liquid account or customer balance
      cashRefund = totalRefundAmount;
    }

    // Determine the liquid refund account (do NOT match only by full invoice total)
    let liquidAccountId = options.refundAccountId;
    if (!liquidAccountId) {
      if (options.refundMethod === 'bank' || sale.paymentMethod === 'bank') {
        liquidAccountId = posBankAccountId;
      } else if (options.refundMethod === 'customer_balance') {
        liquidAccountId = posReceivableAccountId;
      } else {
        liquidAccountId = posCashAccountId;
      }
    }

    const lines: JournalLine[] = [];

    // 1. Debit: Sales Revenue Reversal
    lines.push({
      accountId: posSalesAccountId,
      debit: netReturnedRevenue,
      credit: 0,
      description: proportionalDiscount > 0
        ? `Sales Revenue Reversal (Net of ${proportionalDiscount} discount)`
        : 'Sales Revenue Reversal'
    });

    // 2. Debit: Sales Tax Reversal (if applicable)
    if (proportionalTax > 0) {
      lines.push({
        accountId: posSalesTaxAccountId,
        debit: proportionalTax,
        credit: 0,
        description: 'Sales Tax Reversal'
      });
    }

    // 3. Credit: Customer AR (if sale was on credit or partially unpaid)
    if (arCredit > 0) {
      lines.push({
        accountId: posReceivableAccountId,
        debit: 0,
        credit: arCredit,
        description: `Customer AR Credit (${sale.customerName || 'Customer'})`
      });
    }

    // 4. Credit: Cash / Bank Refund (if customer had paid)
    if (cashRefund > 0) {
      lines.push({
        accountId: liquidAccountId,
        debit: 0,
        credit: cashRefund,
        description: `Sales Refund Disbursement (${options.refundMethod || 'Cash/Bank'})`
      });
    }

    // 5. Inventory & COGS Reversal
    let totalReturnedCogs = 0;
    const restock = options.restockInventory !== false;

    for (const item of itemsToProcess) {
      if (item.condition === 'damaged_scrap') continue;
      const prod = productSnapshots[item.productId];
      if (prod) {
        const prodData = prod.data as Product;
        const multiplier = (prodData as any).unitMultiplier || 1;
        const baseQty = Number((item.quantity * multiplier).toFixed(4));
        
        let unitCost = item.costPrice !== undefined && item.costPrice !== null
          ? item.costPrice
          : prodData.cost;

        if (unitCost === undefined || unitCost === null || isNaN(unitCost) || unitCost < 0) {
          throw new Error(`Inventory Valuation Error: Product '${prodData.name}' has no recorded purchase cost. Selling price must never be used as inventory cost.`);
        }

        const itemCogs = Number((baseQty * unitCost).toFixed(2));
        totalReturnedCogs = Number((totalReturnedCogs + itemCogs).toFixed(2));
      }
    }

    if (totalReturnedCogs > 0 && restock) {
      lines.push({
        accountId: posInventoryAccountId,
        debit: totalReturnedCogs,
        credit: 0,
        description: 'Inventory Asset Restoration'
      });
      lines.push({
        accountId: posCogsAccountId,
        debit: 0,
        credit: totalReturnedCogs,
        description: 'Cost of Goods Sold (COGS) Reversal'
      });
    }

    // Pre-fetch all accounts in lines
    const accountSnapshots: Record<string, any> = {};
    for (const line of lines) {
      if (line.accountId && !accountSnapshots[line.accountId]) {
        const accRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
        const accSnap = await transaction.get(accRef);
        if (accSnap.exists()) {
          accountSnapshots[line.accountId] = { ref: accRef, data: accSnap.data() as Account };
        }
      }
    }

    // Verify sufficient funds for cash refunds
    if (cashRefund > 0 && liquidAccountId) {
      const refundAcc = accountSnapshots[liquidAccountId]?.data;
      if (refundAcc) {
        assertSufficientFunds(refundAcc, cashRefund);
      }
    }

    // Pre-fetch customer contact if applicable
    let customerRef: any = null;
    let customerSnap: any = null;
    if (sale.customerId) {
      customerRef = doc(db, `tenants/${tenantId}/contacts`, sale.customerId);
      customerSnap = await transaction.get(customerRef);
    }

    // Verify Debits = Credits strictly
    let sumDebits = Number(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0).toFixed(2));
    let sumCredits = Number(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0).toFixed(2));
    const diff = Number((sumDebits - sumCredits).toFixed(2));
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.05) {
      const targetCreditLine = lines.find(l => l.credit > 0 && l.accountId !== posCogsAccountId);
      if (targetCreditLine) {
        targetCreditLine.credit = Number((targetCreditLine.credit + diff).toFixed(2));
      }
    }

    sumDebits = Number(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0).toFixed(2));
    sumCredits = Number(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0).toFixed(2));
    if (Math.abs(sumDebits - sumCredits) > 0.01) {
      throw new Error(`Double-entry balance mismatch in Sales Return: Debits (${sumDebits}) must equal Credits (${sumCredits})`);
    }

    // 2. WRITES
    // Restore inventory exactly once
    if (restock) {
      for (const item of itemsToProcess) {
        if (item.condition === 'damaged_scrap') continue;
        const prod = productSnapshots[item.productId];
        if (prod) {
          const updatedProduct = { ...prod.data };
          const multiplier = (updatedProduct as any).unitMultiplier || 1;
          const baseQty = Number((item.quantity * multiplier).toFixed(4));
          const originalStock = prod.data.stockLevel || 0;
          updatedProduct.stockLevel = originalStock + baseQty;

          const unitCost = item.costPrice !== undefined && item.costPrice !== null
            ? item.costPrice
            : (prod.data.cost || 0);

          if (updatedProduct.valuationMethod === 'FIFO') {
            if (!updatedProduct.costLayers) updatedProduct.costLayers = [];
            updatedProduct.costLayers.push({
              purchaseId: `RETURN_${saleId}`,
              quantity: baseQty,
              remainingQuantity: baseQty,
              unitCost,
              date: new Date()
            });
          }

          // Recalculate WAC
          const currentTotalValue = originalStock * (prod.data.cost || 0);
          const newTotalValue = currentTotalValue + (baseQty * unitCost);
          updatedProduct.cost = updatedProduct.stockLevel > 0
            ? Number((newTotalValue / updatedProduct.stockLevel).toFixed(4))
            : unitCost;

          transaction.update(prod.ref, {
            stockLevel: updatedProduct.stockLevel,
            cost: updatedProduct.cost,
            costLayers: updatedProduct.costLayers || [],
            updatedAt: serverTimestamp()
          });

          await recordStockMovement(transaction, tenantId, {
            productId: item.productId,
            type: 'return',
            quantity: baseQty,
            unitCost,
            referenceId: saleId,
            reason: `Sale Return: ${item.reason || reason}`,
            userId: user.id,
            previousStock: originalStock,
            newStock: updatedProduct.stockLevel,
            skipProductStockUpdate: true
          }, updatedProduct);
        }
      }
    }

    // Post Double-Entry Journal Entry
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: `Sales Return - ${sale.invoiceNumber} (${reason})`,
      reference: sale.invoiceNumber,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    // Update Account Balances
    for (const line of lines) {
      if (!line.accountId) continue;
      const acc = accountSnapshots[line.accountId];
      if (acc) {
        const debitInc = ['asset', 'expense'].includes(acc.data.type);
        const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
        transaction.update(acc.ref, {
          balance: increment(Number(change.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }
    }

    // Update Customer AR Balance (Customer positive = customer owes us)
    if (customerSnap && customerSnap.exists() && arCredit > 0) {
      transaction.update(customerRef, {
        balance: increment(-Number(arCredit.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    // Record in salesReturns collection
    const returnNumber = options.returnNumber || `SR-${Date.now().toString().slice(-6)}`;
    const returnDocRef = doc(collection(db, `tenants/${tenantId}/salesReturns`));
    transaction.set(returnDocRef, {
      id: returnDocRef.id,
      returnNumber,
      date: new Date(),
      saleId,
      customerId: sale.customerId || null,
      customerName: sale.customerName || 'Walk-in Customer',
      originalInvoiceNumber: sale.invoiceNumber,
      items: itemsToProcess,
      subtotal: returnedSubtotal,
      discount: proportionalDiscount,
      taxAmount: proportionalTax,
      totalRefundAmount,
      refundMethod: options.refundMethod || (cashRefund > 0 ? (arCredit > 0 ? 'mixed' : 'cash') : 'ar'),
      refundStatus: 'completed',
      restockInventory: restock,
      journalEntryId: newEntryRef.id,
      notes: reason,
      createdBy: user.id,
      createdAt: serverTimestamp()
    });

    // Update original Sale record
    if (isPartialReturn) {
      const remainingAmountDue = Math.max(0, Number((amountDue - arCredit).toFixed(2)));
      const remainingTotalAmount = Math.max(0, Number(((sale.totalAmount || 0) - totalRefundAmount).toFixed(2)));
      transaction.update(saleRef, {
        amountDue: remainingAmountDue,
        totalAmount: remainingTotalAmount,
        updatedAt: serverTimestamp()
      });
    } else {
      transaction.update(saleRef, {
        isVoided: true,
        status: 'returned',
        returnReason: reason,
        returnJournalEntryId: newEntryRef.id,
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, user, 'SALE_RETURN_RECORDED', {
      invoiceNumber: sale.invoiceNumber,
      totalRefund: totalRefundAmount,
      returnNumber
    });

    return { journalId: newEntryRef.id, returnId: returnDocRef.id };
  });
}

export interface PurchaseReturnItemOptions {
  productId: string;
  quantity: number;
  cost?: number;
  taxRate?: number;
}

export interface PurchaseReturnOptions {
  returnItems?: PurchaseReturnItemOptions[];
  refundMethod?: 'cash' | 'bank' | 'supplier_balance';
  refundAccountId?: string;
  debitNoteNumber?: string;
  deductInventory?: boolean;
}

/**
 * 2. PURCHASE RETURNS + FIFO
 * For partial returns, reduce the existing FIFO cost layer.
 * Example: purchased 100, returned 20 → layer must remain 80.
 * Do NOT delete the entire purchase layer for a partial return.
 * Correctly reverse inventory value, AP/cash and input tax.
 * Every return journal must balance: Debits = Credits.
 */
export async function recordPurchaseReturn(
  tenantId: string,
  purchaseId: string,
  reason: string,
  user: { id: string, email: string },
  returnOptions?: PurchaseReturnOptions
) {
  return await runTransaction(db, async (transaction) => {
    const purchaseRef = doc(db, `tenants/${tenantId}/purchases`, purchaseId);
    const purchaseSnap = await transaction.get(purchaseRef);
    if (!purchaseSnap.exists()) throw new Error('Purchase not found');
    const purchase = purchaseSnap.data() as Purchase;

    if (purchase.isVoided) throw new Error('Purchase already voided/returned');
    await verifyPeriodLock(transaction, tenantId, purchase.date);

    // Identify items to return
    const isPartialReturn = Array.isArray(returnOptions?.returnItems) && returnOptions.returnItems.length > 0;
    const itemsToProcess = isPartialReturn
      ? returnOptions!.returnItems!
      : (purchase.items || []).map(i => ({
          productId: i.productId,
          quantity: i.quantity,
          cost: i.cost,
          taxRate: (i as any).taxRate || 0
        }));

    // Pre-fetch products
    const productSnapshots: Record<string, any> = {};
    for (const item of itemsToProcess) {
      if (!productSnapshots[item.productId]) {
        const productRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const productSnap = await transaction.get(productRef);
        if (productSnap.exists()) {
          productSnapshots[item.productId] = { ref: productRef, data: productSnap.data() as Product };
        }
      }
    }

    const tenantRef = doc(db, `tenants/${tenantId}`);
    const tenantSnap = await transaction.get(tenantRef);
    const tenant = tenantSnap.data();

    const inventoryAccountId = tenant?.posInventoryAccountId || '1200';
    const apAccountId = tenant?.posApAccountId || '2000';
    const cashAccountId = tenant?.posCashAccountId || returnOptions?.refundAccountId || '1001';
    const bankAccountId = tenant?.posBankAccountId || '1010';
    const purchaseTaxAccountId = tenant?.posPurchaseTaxAccountId || '2200';

    // Calculate returned subtotal and input tax
    let returnedSubtotal = 0;
    for (const item of itemsToProcess) {
      const prod = productSnapshots[item.productId];
      const unitCost = item.cost !== undefined && item.cost !== null
        ? item.cost
        : (prod ? prod.data.cost : 0);
      returnedSubtotal = Number((returnedSubtotal + (item.quantity * unitCost)).toFixed(2));
    }

    const originalSubtotal = Number((purchase.subtotal || purchase.totalAmount || 1).toFixed(2));
    const originalTax = Number((purchase.taxAmount || purchase.tax || 0).toFixed(2));
    const proportionalTax = originalSubtotal > 0
      ? Number(((originalTax * (returnedSubtotal / originalSubtotal))).toFixed(2))
      : 0;

    const totalReturnAmount = Number((returnedSubtotal + proportionalTax).toFixed(2));

    // Settlement: AP vs Cash/Bank refund
    const amountDue = purchase.amountDue !== undefined
      ? Number(purchase.amountDue)
      : (purchase.paymentStatus !== 'paid' ? Number(purchase.totalAmount) : 0);

    let apReduction = 0;
    let cashRefund = 0;

    if (amountDue > 0) {
      apReduction = Math.min(amountDue, totalReturnAmount);
      cashRefund = Number((totalReturnAmount - apReduction).toFixed(2));
    } else {
      cashRefund = totalReturnAmount;
    }

    let liquidAccId = returnOptions?.refundAccountId;
    if (!liquidAccId) {
      liquidAccId = (returnOptions?.refundMethod === 'bank' || purchase.paymentMethod === 'bank')
        ? bankAccountId
        : cashAccountId;
    }

    const lines: JournalLine[] = [];

    // Debits:
    if (apReduction > 0) {
      lines.push({
        accountId: apAccountId,
        debit: apReduction,
        credit: 0,
        description: `Supplier AP Reduction (${purchase.supplierName || 'Supplier'})`
      });
    }

    if (cashRefund > 0) {
      lines.push({
        accountId: liquidAccId,
        debit: cashRefund,
        credit: 0,
        description: `Supplier Return Refund Received (${returnOptions?.refundMethod || 'Cash/Bank'})`
      });
    }

    // Credits:
    lines.push({
      accountId: inventoryAccountId,
      debit: 0,
      credit: returnedSubtotal,
      description: 'Inventory Value Reduction (Return to Vendor)'
    });

    if (proportionalTax > 0) {
      lines.push({
        accountId: purchaseTaxAccountId,
        debit: 0,
        credit: proportionalTax,
        description: 'Input Tax Reversal'
      });
    }

    // Pre-fetch accounts
    const accountSnapshots: Record<string, any> = {};
    for (const line of lines) {
      if (line.accountId && !accountSnapshots[line.accountId]) {
        const accRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
        const accSnap = await transaction.get(accRef);
        if (accSnap.exists()) {
          accountSnapshots[line.accountId] = { ref: accRef, data: accSnap.data() as Account };
        }
      }
    }

    // Pre-fetch supplier contact (Supplier positive = we owe supplier)
    let supplierRef: any = null;
    let supplierSnap: any = null;
    if (purchase.supplierId) {
      supplierRef = doc(db, `tenants/${tenantId}/contacts`, purchase.supplierId);
      supplierSnap = await transaction.get(supplierRef);
    }

    // Verify Debits = Credits strictly
    let sumDebits = Number(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0).toFixed(2));
    let sumCredits = Number(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0).toFixed(2));
    const diff = Number((sumDebits - sumCredits).toFixed(2));
    if (Math.abs(diff) > 0 && Math.abs(diff) <= 0.05) {
      const targetCreditLine = lines.find(l => l.credit > 0);
      if (targetCreditLine) {
        targetCreditLine.credit = Number((targetCreditLine.credit + diff).toFixed(2));
      }
    }

    sumDebits = Number(lines.reduce((s, l) => s + (Number(l.debit) || 0), 0).toFixed(2));
    sumCredits = Number(lines.reduce((s, l) => s + (Number(l.credit) || 0), 0).toFixed(2));
    if (Math.abs(sumDebits - sumCredits) > 0.01) {
      throw new Error(`Double-entry balance mismatch in Purchase Return: Debits (${sumDebits}) must equal Credits (${sumCredits})`);
    }

    // FIFO Layer Reduction & Stock Update (Requirement 2):
    // Purchase 100 units, return 20 → FIFO layer must remain 80.
    // Never delete the entire purchase layer for a partial return.
    for (const item of itemsToProcess) {
      const prod = productSnapshots[item.productId];
      if (prod) {
        const updatedProduct = { ...prod.data };
        const multiplier = (prod.data as any).unitMultiplier || 1;
        const baseQty = Number((item.quantity * multiplier).toFixed(4));
        const originalStock = prod.data.stockLevel || 0;
        updatedProduct.stockLevel = Math.max(0, originalStock - baseQty);

        const itemCost = item.cost !== undefined && item.cost !== null ? item.cost : (prod.data.cost || 0);

        if (updatedProduct.valuationMethod === 'FIFO' && updatedProduct.costLayers) {
          let qtyToDeduct = baseQty;
          const layers = [...updatedProduct.costLayers];

          // Target this specific purchase layer first
          for (const layer of layers) {
            if (qtyToDeduct <= 0) break;
            if (layer.purchaseId === purchaseId) {
              if (layer.remainingQuantity > qtyToDeduct) {
                // Partial return: Layer remaining quantity is reduced, NEVER deleted!
                layer.remainingQuantity = Number((layer.remainingQuantity - qtyToDeduct).toFixed(4));
                layer.quantity = Number((layer.quantity - qtyToDeduct).toFixed(4));
                qtyToDeduct = 0;
              } else {
                qtyToDeduct = Number((qtyToDeduct - layer.remainingQuantity).toFixed(4));
                layer.remainingQuantity = 0;
                layer.quantity = 0;
              }
            }
          }

          // If return quantity exceeds this layer, deplete from other layers
          if (qtyToDeduct > 0) {
            for (const layer of layers) {
              if (qtyToDeduct <= 0) break;
              if (layer.remainingQuantity > 0) {
                if (layer.remainingQuantity > qtyToDeduct) {
                  layer.remainingQuantity = Number((layer.remainingQuantity - qtyToDeduct).toFixed(4));
                  layer.quantity = Number((layer.quantity - qtyToDeduct).toFixed(4));
                  qtyToDeduct = 0;
                } else {
                  qtyToDeduct = Number((qtyToDeduct - layer.remainingQuantity).toFixed(4));
                  layer.remainingQuantity = 0;
                  layer.quantity = 0;
                }
              }
            }
          }

          updatedProduct.costLayers = layers.filter(l => l.remainingQuantity > 0);
        }

        // Recalculate WAC
        const currentStockValue = originalStock * (prod.data.cost || 0);
        const reducedValue = Math.max(0, currentStockValue - (baseQty * itemCost));
        updatedProduct.cost = updatedProduct.stockLevel > 0
          ? Number((reducedValue / updatedProduct.stockLevel).toFixed(4))
          : (prod.data.cost || 0);

        transaction.update(prod.ref, {
          stockLevel: updatedProduct.stockLevel,
          cost: updatedProduct.cost,
          costLayers: updatedProduct.costLayers || [],
          updatedAt: serverTimestamp()
        });

        await recordStockMovement(transaction, tenantId, {
          productId: item.productId,
          type: 'return',
          quantity: -baseQty,
          unitCost: itemCost,
          referenceId: purchaseId,
          reason: `Purchase Return: ${reason}`,
          userId: user.id,
          previousStock: originalStock,
          newStock: updatedProduct.stockLevel,
          skipProductStockUpdate: true
        }, updatedProduct);
      }
    }

    // Journal Entry
    const journalCollection = collection(db, `tenants/${tenantId}/journalEntries`);
    const newEntryRef = doc(journalCollection);
    transaction.set(newEntryRef, {
      date: serverTimestamp(),
      description: `Purchase Return - ${purchase.billNumber} (${reason})`,
      reference: purchase.billNumber,
      lines,
      id: newEntryRef.id,
      status: 'posted',
      createdAt: serverTimestamp()
    });

    // Update Account Balances
    for (const line of lines) {
      const acc = accountSnapshots[line.accountId];
      if (acc) {
        const debitInc = ['asset', 'expense'].includes(acc.data.type);
        const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
        transaction.update(acc.ref, {
          balance: increment(Number(change.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }
    }

    // Supplier balance adjustment under standardized convention (Supplier positive = we owe them)
    if (supplierSnap && supplierSnap.exists() && apReduction > 0) {
      transaction.update(supplierRef, {
        balance: increment(-Number(apReduction.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    // Record in purchaseReturns collection
    const debitNoteNumber = returnOptions?.debitNoteNumber || `DN-${Date.now().toString().slice(-6)}`;
    const returnDocRef = doc(collection(db, `tenants/${tenantId}/purchaseReturns`));
    transaction.set(returnDocRef, {
      id: returnDocRef.id,
      debitNoteNumber,
      returnNumber: debitNoteNumber,
      date: new Date(),
      purchaseId,
      supplierId: purchase.supplierId || null,
      supplierName: purchase.supplierName || 'Supplier',
      originalBillNumber: purchase.billNumber,
      items: itemsToProcess,
      subtotal: returnedSubtotal,
      taxAmount: proportionalTax,
      totalRefundAmount: totalReturnAmount,
      refundMethod: returnOptions?.refundMethod || (cashRefund > 0 ? (apReduction > 0 ? 'mixed' : 'cash') : 'ap'),
      journalEntryId: newEntryRef.id,
      notes: reason,
      createdBy: user.id,
      createdAt: serverTimestamp()
    });

    // Update original Purchase record
    if (isPartialReturn) {
      const remainingAmountDue = Math.max(0, Number((amountDue - apReduction).toFixed(2)));
      const remainingTotalAmount = Math.max(0, Number(((purchase.totalAmount || 0) - totalReturnAmount).toFixed(2)));
      transaction.update(purchaseRef, {
        amountDue: remainingAmountDue,
        totalAmount: remainingTotalAmount,
        updatedAt: serverTimestamp()
      });
    } else {
      transaction.update(purchaseRef, {
        isVoided: true,
        status: 'returned',
        returnReason: reason,
        returnJournalEntryId: newEntryRef.id,
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, user, 'PURCHASE_RETURN_RECORDED', {
      billNumber: purchase.billNumber,
      totalReturn: totalReturnAmount,
      debitNoteNumber
    });

    return { journalId: newEntryRef.id, returnId: returnDocRef.id };
  });
}

/**
 * 3. COMPLETE VOID / REVERSAL: Sale
 * Voiding a POSTED sale reverses ALL related effects:
 * journal balances + inventory + COGS + AR + cash/bank.
 */
export async function voidSale(
  tenantId: string,
  saleId: string,
  reason: string,
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const saleRef = doc(db, `tenants/${tenantId}/sales`, saleId);
    const saleSnap = await transaction.get(saleRef);
    if (!saleSnap.exists()) throw new Error('Sale not found');
    const sale = saleSnap.data() as Sale;

    if (sale.isVoided) throw new Error('Sale is already voided');
    await verifyPeriodLock(transaction, tenantId, sale.date);

    // Fetch related journal entry if available
    let origJournalRef: any = null;
    let origJournalSnap: any = null;
    let origJournal: JournalEntry | null = null;
    if (sale.journalEntryId) {
      origJournalRef = doc(db, `tenants/${tenantId}/journalEntries`, sale.journalEntryId);
      origJournalSnap = await transaction.get(origJournalRef);
      if (origJournalSnap.exists() && !origJournalSnap.data().isVoided) {
        origJournal = { id: origJournalSnap.id, ...origJournalSnap.data() } as JournalEntry;
      }
    }

    // Pre-fetch all accounts in original journal entry
    const accountSnapshots: Record<string, any> = {};
    if (origJournal) {
      for (const line of origJournal.lines || []) {
        if (line.accountId && !accountSnapshots[line.accountId]) {
          const accRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
          const accSnap = await transaction.get(accRef);
          if (accSnap.exists()) {
            accountSnapshots[line.accountId] = { ref: accRef, data: accSnap.data() as Account };
          }
        }
      }
    }

    // Pre-fetch products
    const productSnapshots: Record<string, any> = {};
    for (const item of sale.items || []) {
      if (!productSnapshots[item.productId]) {
        const prodRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const prodSnap = await transaction.get(prodRef);
        if (prodSnap.exists()) {
          productSnapshots[item.productId] = { ref: prodRef, data: prodSnap.data() as Product };
        }
      }
    }

    // Pre-fetch customer
    let customerRef: any = null;
    let customerSnap: any = null;
    if (sale.customerId) {
      customerRef = doc(db, `tenants/${tenantId}/contacts`, sale.customerId);
      customerSnap = await transaction.get(customerRef);
    }

    // 2. WRITES
    // Reversal of journal entry balances
    if (origJournal && origJournalRef) {
      for (const line of origJournal.lines || []) {
        const acc = accountSnapshots[line.accountId];
        if (acc) {
          const debitInc = ['asset', 'expense'].includes(acc.data.type);
          const reversalAmount = debitInc ? (line.credit - line.debit) : (line.debit - line.credit);
          transaction.update(acc.ref, {
            balance: increment(Number(reversalAmount.toFixed(2))),
            updatedAt: serverTimestamp()
          });
        }
      }
      transaction.update(origJournalRef, {
        isVoided: true,
        voidReason: reason,
        voidedBy: user.id,
        voidedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    // Restore product inventory and FIFO cost layers
    for (const item of sale.items || []) {
      const prod = productSnapshots[item.productId];
      if (prod) {
        const updatedProduct = { ...prod.data };
        const baseQty = item.baseQuantity !== undefined 
          ? Number(item.baseQuantity) 
          : Number((item.quantity * (item.unitMultiplier || 1)).toFixed(4));
        const originalStock = prod.data.stockLevel || 0;
        updatedProduct.stockLevel = originalStock + baseQty;

        const returnItemCost = (item as any).itemCogs ? ((item as any).itemCogs / (baseQty || 1)) : (prod.data.cost || 0);

        if (updatedProduct.valuationMethod === 'FIFO') {
          if (!updatedProduct.costLayers) updatedProduct.costLayers = [];
          updatedProduct.costLayers.push({
            purchaseId: `VOID_SALE_${saleId}`,
            quantity: baseQty,
            remainingQuantity: baseQty,
            unitCost: returnItemCost,
            date: new Date()
          });
        }

        const currentTotalValue = originalStock * (prod.data.cost || 0);
        const newTotalValue = currentTotalValue + (baseQty * returnItemCost);
        updatedProduct.cost = updatedProduct.stockLevel > 0 ? Number((newTotalValue / updatedProduct.stockLevel).toFixed(4)) : returnItemCost;

        transaction.update(prod.ref, {
          stockLevel: updatedProduct.stockLevel,
          cost: updatedProduct.cost,
          costLayers: updatedProduct.costLayers || [],
          updatedAt: serverTimestamp()
        });

        await recordStockMovement(transaction, tenantId, {
          productId: item.productId,
          type: 'void',
          quantity: baseQty,
          unitCost: returnItemCost,
          referenceId: saleId,
          reason: `Sale Void: ${reason}`,
          userId: user.id,
          unit: item.unit ? `${item.quantity} ${item.unit}` : undefined,
          previousStock: originalStock,
          newStock: updatedProduct.stockLevel,
          skipProductStockUpdate: true
        }, updatedProduct);
      }
    }

    // Reverse customer AR balance
    if (customerSnap && customerSnap.exists()) {
      const due = sale.amountDue !== undefined ? Number(sale.amountDue) : (sale.paymentStatus !== 'paid' ? Number(sale.totalAmount) : 0);
      if (due > 0) {
        transaction.update(customerRef, {
          balance: increment(-Number(due.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }
    }

    // Mark sale voided
    transaction.update(saleRef, {
      isVoided: true,
      status: 'voided',
      voidReason: reason,
      voidedBy: user.id,
      voidedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'SALE_VOIDED', { invoiceNumber: sale.invoiceNumber, total: sale.totalAmount, reason });

    return { success: true, sale, journalEntry: origJournal };
  });
}

/**
 * 3. COMPLETE VOID / REVERSAL: Purchase
 * Voiding a POSTED purchase reverses ALL related effects:
 * journal balances + inventory + AP + cash/bank.
 */
export async function voidPurchase(
  tenantId: string,
  purchaseId: string,
  reason: string,
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const purchaseRef = doc(db, `tenants/${tenantId}/purchases`, purchaseId);
    const purchaseSnap = await transaction.get(purchaseRef);
    if (!purchaseSnap.exists()) throw new Error('Purchase not found');
    const purchase = purchaseSnap.data() as Purchase;

    if (purchase.isVoided) throw new Error('Purchase is already voided');
    await verifyPeriodLock(transaction, tenantId, purchase.date);

    // Fetch related journal entry
    let origJournalRef: any = null;
    let origJournalSnap: any = null;
    let origJournal: JournalEntry | null = null;
    if (purchase.journalEntryId) {
      origJournalRef = doc(db, `tenants/${tenantId}/journalEntries`, purchase.journalEntryId);
      origJournalSnap = await transaction.get(origJournalRef);
      if (origJournalSnap.exists() && !origJournalSnap.data().isVoided) {
        origJournal = { id: origJournalSnap.id, ...origJournalSnap.data() } as JournalEntry;
      }
    }

    // Pre-fetch accounts
    const accountSnapshots: Record<string, any> = {};
    if (origJournal) {
      for (const line of origJournal.lines || []) {
        if (line.accountId && !accountSnapshots[line.accountId]) {
          const accRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
          const accSnap = await transaction.get(accRef);
          if (accSnap.exists()) {
            accountSnapshots[line.accountId] = { ref: accRef, data: accSnap.data() as Account };
          }
        }
      }
    }

    // Pre-fetch products
    const productSnapshots: Record<string, any> = {};
    for (const item of purchase.items || []) {
      if (!productSnapshots[item.productId]) {
        const prodRef = doc(db, `tenants/${tenantId}/products`, item.productId);
        const prodSnap = await transaction.get(prodRef);
        if (prodSnap.exists()) {
          productSnapshots[item.productId] = { ref: prodRef, data: prodSnap.data() as Product };
        }
      }
    }

    // Pre-fetch supplier
    let supplierRef: any = null;
    let supplierSnap: any = null;
    if (purchase.supplierId) {
      supplierRef = doc(db, `tenants/${tenantId}/contacts`, purchase.supplierId);
      supplierSnap = await transaction.get(supplierRef);
    }

    // 2. WRITES
    // Reversal of journal entry balances
    if (origJournal && origJournalRef) {
      for (const line of origJournal.lines || []) {
        const acc = accountSnapshots[line.accountId];
        if (acc) {
          const debitInc = ['asset', 'expense'].includes(acc.data.type);
          const reversalAmount = debitInc ? (line.credit - line.debit) : (line.debit - line.credit);
          transaction.update(acc.ref, {
            balance: increment(Number(reversalAmount.toFixed(2))),
            updatedAt: serverTimestamp()
          });
        }
      }
      transaction.update(origJournalRef, {
        isVoided: true,
        voidReason: reason,
        voidedBy: user.id,
        voidedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    // Deduct stock and reduce FIFO layers
    for (const item of purchase.items || []) {
      const prod = productSnapshots[item.productId];
      if (prod) {
        const updatedProduct = { ...prod.data };
        const baseQty = item.baseQuantity !== undefined 
          ? Number(item.baseQuantity) 
          : Number((item.quantity * (item.unitMultiplier || 1)).toFixed(4));
        const originalStock = prod.data.stockLevel || 0;
        updatedProduct.stockLevel = Math.max(0, originalStock - baseQty);

        if (updatedProduct.valuationMethod === 'FIFO' && updatedProduct.costLayers) {
          let qtyToDeduct = baseQty;
          const layers = [...updatedProduct.costLayers];
          for (const layer of layers) {
            if (qtyToDeduct <= 0) break;
            if (layer.purchaseId === purchaseId) {
              if (layer.remainingQuantity > qtyToDeduct) {
                layer.remainingQuantity = Number((layer.remainingQuantity - qtyToDeduct).toFixed(4));
                layer.quantity = Number((layer.quantity - qtyToDeduct).toFixed(4));
                qtyToDeduct = 0;
              } else {
                qtyToDeduct = Number((qtyToDeduct - layer.remainingQuantity).toFixed(4));
                layer.remainingQuantity = 0;
                layer.quantity = 0;
              }
            }
          }
          if (qtyToDeduct > 0) {
            for (const layer of layers) {
              if (qtyToDeduct <= 0) break;
              if (layer.remainingQuantity > 0) {
                if (layer.remainingQuantity > qtyToDeduct) {
                  layer.remainingQuantity = Number((layer.remainingQuantity - qtyToDeduct).toFixed(4));
                  layer.quantity = Number((layer.quantity - qtyToDeduct).toFixed(4));
                  qtyToDeduct = 0;
                } else {
                  qtyToDeduct = Number((qtyToDeduct - layer.remainingQuantity).toFixed(4));
                  layer.remainingQuantity = 0;
                  layer.quantity = 0;
                }
              }
            }
          }
          updatedProduct.costLayers = layers.filter(l => l.remainingQuantity > 0);
        }

        const currentStockValue = originalStock * (prod.data.cost || 0);
        const reducedValue = Math.max(0, currentStockValue - (baseQty * item.cost));
        updatedProduct.cost = updatedProduct.stockLevel > 0 ? Number((reducedValue / updatedProduct.stockLevel).toFixed(4)) : (prod.data.cost || 0);

        transaction.update(prod.ref, {
          stockLevel: updatedProduct.stockLevel,
          cost: updatedProduct.cost,
          costLayers: updatedProduct.costLayers || [],
          updatedAt: serverTimestamp()
        });

        await recordStockMovement(transaction, tenantId, {
          productId: item.productId,
          type: 'void',
          quantity: -baseQty,
          unitCost: item.cost,
          referenceId: purchaseId,
          reason: `Purchase Bill Void: ${reason}`,
          userId: user.id,
          unit: item.unit ? `${item.quantity} ${item.unit}` : undefined,
          previousStock: originalStock,
          newStock: updatedProduct.stockLevel,
          skipProductStockUpdate: true
        }, updatedProduct);
      }
    }

    // Reverse supplier AP balance
    if (supplierSnap && supplierSnap.exists()) {
      const due = purchase.amountDue !== undefined ? Number(purchase.amountDue) : (purchase.paymentStatus !== 'paid' ? Number(purchase.totalAmount) : 0);
      if (due > 0) {
        transaction.update(supplierRef, {
          balance: increment(-Number(due.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }
    }

    // Mark purchase voided
    transaction.update(purchaseRef, {
      isVoided: true,
      status: 'voided',
      voidReason: reason,
      voidedBy: user.id,
      voidedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'PURCHASE_VOIDED', { billNumber: purchase.billNumber, total: purchase.totalAmount, reason });

    return true;
  });
}

/**
 * Security: Administrative Approval Workflow
 * Transitions a draft entry to posted state, updating financial balances under atomic lock.
 */
export async function approveJournalEntry(tenantId: string, entryId: string, admin: { id: string; email: string }) {
  const entryRef = doc(db, `tenants/${tenantId}/journalEntries`, entryId);
  
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const entrySnap = await transaction.get(entryRef);
    if (!entrySnap.exists()) throw new Error("Entry not found.");
    
    const entry = entrySnap.data() as JournalEntry;
    await verifyPeriodLock(transaction, tenantId, entry.date);
    
    if (entry.status !== 'draft') throw new Error("Only draft entries can be approved.");
    if (entry.isDeleted) throw new Error("Cannot approve deleted entries.");

    // Pre-fetch account snapshots
    const accountSnapshots: Record<string, any> = {};
    for (const line of entry.lines) {
      if (!accountSnapshots[line.accountId]) {
        const accountRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
        const accountSnap = await transaction.get(accountRef);
        if (!accountSnap.exists()) throw new Error(`Account ${line.accountId} not found.`);
        accountSnapshots[line.accountId] = { ref: accountRef, data: accountSnap.data() as Account };
      }
    }

    // 2. WRITES
    for (const line of entry.lines) {
      const acc = accountSnapshots[line.accountId];
      const isDebitNat = ['asset', 'expense'].includes(acc.data.type);
      const balanceChange = isDebitNat ? (line.debit - line.credit) : (line.credit - line.debit);
      
      transaction.update(acc.ref, {
        balance: increment(balanceChange),
        updatedAt: serverTimestamp()
      });
    }

    transaction.update(entryRef, {
      status: 'posted',
      approvalStatus: 'approved',
      approverId: admin.id,
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, admin, 'APPROVE_JOURNAL_ENTRY', {
      entryId,
      reference: entry.reference
    });
  });
}

export async function rejectJournalEntry(tenantId: string, entryId: string, admin: { id: string; email: string }) {
  const entryRef = doc(db, `tenants/${tenantId}/journalEntries`, entryId);
  return await runTransaction(db, async (transaction) => {
    const entrySnap = await transaction.get(entryRef);
    if (!entrySnap.exists()) throw new Error("Entry not found.");
    const entry = entrySnap.data() as JournalEntry;
    if (entry.status !== 'draft') throw new Error("Only draft entries can be rejected.");

    transaction.update(entryRef, {
      approvalStatus: 'rejected',
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, admin, 'REJECT_JOURNAL_ENTRY', { entryId });
  });
}
/**
 * High-performance scan to detect data corruption or unauthorized balance changes.
 */
export async function verifyLedgerIntegrity(tenantId: string) {
  const accountsRef = collection(db, `tenants/${tenantId}/accounts`);
  const entriesRef = collection(db, `tenants/${tenantId}/journalEntries`);
  
  const [accountsSnap, entriesSnap] = await Promise.all([
    getDocs(accountsRef),
    getDocs(entriesRef)
  ]);
  
  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));
  const entries = entriesSnap.docs.map(d => ({ id: d.id, ...d.data() } as JournalEntry)).filter(e => !e.isDeleted);
  
  const errors: string[] = [];
  
  // 1. Check Double-Entry Equality in every entry
  entries.forEach(entry => {
    const d = Number(entry.lines.reduce((sum, l) => sum + l.debit, 0).toFixed(2));
    const c = Number(entry.lines.reduce((sum, l) => sum + l.credit, 0).toFixed(2));
    if (Math.abs(d - c) > 0.01) {
      errors.push(`Entry Integrity Failure: ${entry.id} (${entry.reference}) is out of balance by ${Math.abs(d-c)}`);
    }
  });

  // 2. Cross-verify Account Balances vs Journal Line Sums
  accounts.forEach(acc => {
    const entrySum = entries.reduce((sum, entry) => {
      const accLines = entry.lines.filter(l => l.accountId === acc.id);
      const isDebitNat = ['asset', 'expense'].includes(acc.type);
      const change = accLines.reduce((s, l) => s + (isDebitNat ? (l.debit - l.credit) : (l.credit - l.debit)), 0);
      return sum + change;
    }, 0);
    
    if (Math.abs(acc.balance - entrySum) > 0.01) {
      errors.push(`Balance Mismatch: Account ${acc.code} ${acc.name} expected ${entrySum.toFixed(2)}, found ${acc.balance.toFixed(2)}`);
    }
  });
  
  return {
    ok: errors.length === 0,
    errors,
    timestamp: new Date(),
    summary: {
      accountCount: accounts.length,
      entryCount: entries.length
    }
  };
}
/**
 * Verifies that the sum of physical stock valuation matches the Inventory Asset account balance.
 */
export async function validateInventoryConsistency(tenantId: string) {
  // 1. Get physical inventory total
  const productsRef = collection(db, `tenants/${tenantId}/products`);
  const productsSnap = await getDocs(productsRef);
  const products = productsSnap.docs.map(d => d.data() as Product);
  const totalPhysicalValue = products.reduce((sum, p) => sum + ((p.stockLevel || 0) * (p.cost || 0)), 0);
  
  // 2. Get target inventory account from tenant config
  const tenantRef = doc(db, `tenants/${tenantId}`);
  const tenantSnap = await getDoc(tenantRef);
  const tenantData = tenantSnap.data();
  const inventoryAccountId = tenantData?.posInventoryAccountId;
  
  if (!inventoryAccountId) {
    return { ok: false, error: "Inventory account not mapped in settings" };
  }

  // 3. Get actual ledger balance
  const accountRef = doc(db, `tenants/${tenantId}/accounts`, inventoryAccountId);
  const accountSnap = await getDoc(accountRef);
  const accountBalance = accountSnap.data()?.balance || 0;

  const diff = Math.abs(totalPhysicalValue - accountBalance);
  return {
    ok: diff < 0.01, // Precision check
    physicalValue: totalPhysicalValue,
    ledgerValue: accountBalance,
    difference: diff
  };
}

export async function voidJournalEntry(
  tenantId: string, 
  entryId: string, 
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const entryRef = doc(db, `tenants/${tenantId}/journalEntries`, entryId);
    const entrySnap = await transaction.get(entryRef);
    
    if (!entrySnap.exists()) throw new Error('Entry not found');
    const entry = entrySnap.data() as JournalEntry;
    
    if (entry.date) {
      await verifyPeriodLock(transaction, tenantId, entry.date);
    }

    // Pre-fetch account snapshots
    const accountSnapshots: Record<string, any> = {};
    for (const line of entry.lines) {
      if (!accountSnapshots[line.accountId]) {
        const accountRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
        const accountSnap = await transaction.get(accountRef);
        if (accountSnap.exists()) {
          accountSnapshots[line.accountId] = { ref: accountRef, data: accountSnap.data() as Account };
        }
      }
    }

    // 2. WRITES
    for (const line of entry.lines) {
      const acc = accountSnapshots[line.accountId];
      if (acc) {
        const debitIncrease = ['asset', 'expense'].includes(acc.data.type);
        const reversalAmount = debitIncrease ? (line.credit - line.debit) : (line.debit - line.credit);

        transaction.update(acc.ref, {
          balance: increment(Number(reversalAmount.toFixed(2))),
          updatedAt: serverTimestamp()
        });
      }
    }

    transaction.update(entryRef, {
      isVoided: true,
      voidedBy: user.id,
      voidedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'VOID_JOURNAL_ENTRY', { entryId });

    return true;
  });
}

/**
 * Atomic Payment on Contact Account (Receipt from Customer or Disbursement to Supplier)
 * Guarantees that Payment Document + Contact Balance + Journal Entry succeed or fail together in one transaction.
 */
export async function recordContactPayment(
  tenantId: string,
  paymentData: {
    type: 'receipt' | 'payment',
    contactId: string,
    amount: number,
    paymentAccountId: string,
    arApAccountId: string,
    date: Date | string,
    reference: string,
    description?: string
  },
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    const payDate = paymentData.date instanceof Date ? paymentData.date : parseLocalDate(paymentData.date);
    await verifyPeriodLock(transaction, tenantId, payDate);

    // 1. READS
    const contactRef = doc(db, `tenants/${tenantId}/contacts`, paymentData.contactId);
    const contactSnap = await transaction.get(contactRef);
    if (!contactSnap.exists()) throw new Error('Contact not found');
    const contact = contactSnap.data() as Contact;

    const payAccRef = doc(db, `tenants/${tenantId}/accounts`, paymentData.paymentAccountId);
    const arapAccRef = doc(db, `tenants/${tenantId}/accounts`, paymentData.arApAccountId);
    const [payAccSnap, arapAccSnap] = await Promise.all([
      transaction.get(payAccRef),
      transaction.get(arapAccRef)
    ]);
    if (!payAccSnap.exists()) throw new Error('Payment Cash/Bank account not found');
    if (!arapAccSnap.exists()) throw new Error('Receivable/Payable account not found');

    const payAcc = payAccSnap.data() as Account;
    const arapAcc = arapAccSnap.data() as Account;

    const amt = Number(Number(paymentData.amount).toFixed(2));
    if (amt <= 0) throw new Error('Payment amount must be greater than zero');

    // Verify sufficient funds for supplier payments
    if (paymentData.type === 'payment') {
      assertSufficientFunds(payAcc, amt);
    }

    // 2. Build Balanced Journal Lines
    // Customer Receipt: Debit Cash/Bank, Credit AR
    // Supplier Payment: Debit AP, Credit Cash/Bank
    const lines: JournalLine[] = paymentData.type === 'receipt'
      ? [
          { accountId: payAcc.id, accountName: payAcc.name, debit: amt, credit: 0, description: paymentData.description || `Customer Receipt - ${contact.name}` },
          { accountId: arapAcc.id, accountName: arapAcc.name, debit: 0, credit: amt, description: `AR Reduction - ${contact.name}` }
        ]
      : [
          { accountId: arapAcc.id, accountName: arapAcc.name, debit: amt, credit: 0, description: `AP Reduction - ${contact.name}` },
          { accountId: payAcc.id, accountName: payAcc.name, debit: 0, credit: amt, description: paymentData.description || `Supplier Payment - ${contact.name}` }
        ];

    const sumD = Number(lines.reduce((s, l) => s + l.debit, 0).toFixed(2));
    const sumC = Number(lines.reduce((s, l) => s + l.credit, 0).toFixed(2));
    if (Math.abs(sumD - sumC) > 0.01) {
      throw new Error(`Double-entry balance mismatch: Debits (${sumD}) != Credits (${sumC})`);
    }

    // 3. WRITES
    // Create Journal Entry
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    transaction.set(journalRef, {
      date: payDate,
      reference: paymentData.reference,
      description: paymentData.description || `${paymentData.type === 'receipt' ? 'Customer Receipt' : 'Supplier Disbursement'} - ${contact.name}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      sourceModule: 'payment',
      sourceId: contact.id,
      createdAt: serverTimestamp()
    });

    // Update GL Account Balances
    for (const line of lines) {
      const isPayAcc = line.accountId === payAcc.id;
      const acc = isPayAcc ? payAcc : arapAcc;
      const ref = isPayAcc ? payAccRef : arapAccRef;
      const debitInc = ['asset', 'expense'].includes(acc.type);
      const delta = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
      transaction.update(ref, {
        balance: increment(Number(delta.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    // Standardized sign convention:
    // Customer positive = owes us. When customer pays us, balance decreases: increment(-amt)
    // Supplier positive = we owe supplier. When we pay supplier, debt decreases: increment(-amt)
    transaction.update(contactRef, {
      balance: increment(-amt),
      updatedAt: serverTimestamp()
    });

    // Create Payment record in payments collection
    const paymentDocRef = doc(collection(db, `tenants/${tenantId}/payments`));
    transaction.set(paymentDocRef, {
      id: paymentDocRef.id,
      type: paymentData.type,
      targetType: paymentData.type === 'receipt' ? 'customer' : 'supplier',
      contactId: contact.id,
      contactName: contact.name,
      amount: amt,
      paymentAccountId: payAcc.id,
      receivablePayableAccountId: arapAcc.id,
      journalEntryId: journalRef.id,
      reference: paymentData.reference,
      memo: paymentData.description || null,
      date: payDate,
      createdBy: user.id,
      createdAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, paymentData.type === 'receipt' ? 'RECEIPT_RECORDED' : 'PAYMENT_RECORDED', {
      contactId: contact.id,
      contactName: contact.name,
      amount: amt,
      reference: paymentData.reference,
      journalId: journalRef.id
    });

    return { journalId: journalRef.id, paymentId: paymentDocRef.id };
  });
}

/**
 * Void Payment (Receipt or Disbursement)
 * Fully reverses the Journal Entry, GL Accounts, Target Sale/Purchase (if applicable), and Contact Balance.
 */
export async function voidPayment(
  tenantId: string,
  paymentId: string,
  reason: string,
  user: { id: string, email: string }
) {
  return await runTransaction(db, async (transaction) => {
    // 1. READS
    const paymentRef = doc(db, `tenants/${tenantId}/payments`, paymentId);
    const paymentSnap = await transaction.get(paymentRef);
    if (!paymentSnap.exists()) throw new Error('Payment record not found');
    const payment = paymentSnap.data();

    if (payment.isVoided) throw new Error('Payment is already voided');
    if (payment.date) {
      await verifyPeriodLock(transaction, tenantId, payment.date);
    }

    // Fetch associated journal entry
    let journalRef: any = null;
    let journalSnap: any = null;
    let journal: JournalEntry | null = null;
    if (payment.journalEntryId) {
      journalRef = doc(db, `tenants/${tenantId}/journalEntries`, payment.journalEntryId);
      journalSnap = await transaction.get(journalRef);
      if (journalSnap.exists() && !journalSnap.data().isVoided) {
        journal = { id: journalSnap.id, ...journalSnap.data() } as JournalEntry;
      }
    }

    // Pre-fetch accounts in the journal entry
    const accountSnapshots: Record<string, any> = {};
    if (journal) {
      for (const line of journal.lines || []) {
        if (line.accountId && !accountSnapshots[line.accountId]) {
          const accRef = doc(db, `tenants/${tenantId}/accounts`, line.accountId);
          const accSnap = await transaction.get(accRef);
          if (accSnap.exists()) {
            accountSnapshots[line.accountId] = { ref: accRef, data: accSnap.data() as Account };
          }
        }
      }
    }

    // Fetch target document (Sale or Purchase) if payment was against an invoice/bill
    let targetRef: any = null;
    let targetSnap: any = null;
    let targetData: any = null;
    if (payment.targetType && payment.targetId && ['sale', 'purchase'].includes(payment.targetType)) {
      targetRef = doc(db, `tenants/${tenantId}/${payment.targetType}s`, payment.targetId);
      targetSnap = await transaction.get(targetRef);
      if (targetSnap.exists()) {
        targetData = targetSnap.data();
      }
    }

    // Fetch Contact (Customer or Supplier)
    let contactRef: any = null;
    let contactSnap: any = null;
    const contactId = payment.contactId || (targetData ? (targetData.customerId || targetData.supplierId) : null);
    if (contactId) {
      contactRef = doc(db, `tenants/${tenantId}/contacts`, contactId);
      contactSnap = await transaction.get(contactRef);
    }

    // 2. WRITES
    // A. Reverse Journal Entry account balances
    if (journal && journalRef) {
      for (const line of journal.lines || []) {
        const acc = accountSnapshots[line.accountId];
        if (acc) {
          const debitInc = ['asset', 'expense'].includes(acc.data.type);
          const reversalAmount = debitInc ? (line.credit - line.debit) : (line.debit - line.credit);
          transaction.update(acc.ref, {
            balance: increment(Number(reversalAmount.toFixed(2))),
            updatedAt: serverTimestamp()
          });
        }
      }
      transaction.update(journalRef, {
        isVoided: true,
        voidReason: reason,
        voidedBy: user.id,
        voidedAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }

    // B. Revert Target Invoice / Bill balances
    if (targetRef && targetData) {
      const currentPaid = targetData.totalPaid !== undefined ? Number(targetData.totalPaid) : Number(targetData.amountPaid || 0);
      const newPaid = Math.max(0, Number((currentPaid - payment.amount).toFixed(2)));
      const newDue = Number((Number(targetData.totalAmount || 0) - newPaid).toFixed(2));
      const newStatus = newPaid <= 0 ? 'unpaid' : (newPaid >= Number(targetData.totalAmount || 0) ? 'paid' : 'partial');

      transaction.update(targetRef, {
        totalPaid: newPaid,
        amountPaid: newPaid,
        amountDue: newDue,
        paymentStatus: newStatus,
        updatedAt: serverTimestamp()
      });
    }

    // C. Revert Contact Balance:
    // If it was customer receipt voided: customer owes that money again -> balance INCREMENT (+amount)
    // If it was supplier payment voided: we owe supplier that money again -> balance INCREMENT (+amount)
    if (contactRef && contactSnap && contactSnap.exists()) {
      transaction.update(contactRef, {
        balance: increment(Number(payment.amount.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    // D. Mark payment voided
    transaction.update(paymentRef, {
      isVoided: true,
      voidReason: reason,
      voidedBy: user.id,
      voidedAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'PAYMENT_VOIDED', {
      paymentId,
      amount: payment.amount,
      targetType: payment.targetType,
      targetId: payment.targetId,
      reason
    });

    return true;
  });
}

export async function rebuildAccountBalances(tenantId: string) {
  const accountsRef = collection(db, `tenants/${tenantId}/accounts`);
  const entriesRef = collection(db, `tenants/${tenantId}/journalEntries`);
  const contactsRef = collection(db, `tenants/${tenantId}/contacts`);
  const salesRef = collection(db, `tenants/${tenantId}/sales`);
  const purchasesRef = collection(db, `tenants/${tenantId}/purchases`);
  const paymentsRef = collection(db, `tenants/${tenantId}/payments`);

  const [accountsSnap, entriesSnap, contactsSnap, salesSnap, purchasesSnap, paymentsSnap] = await Promise.all([
    getDocs(accountsRef),
    getDocs(entriesRef),
    getDocs(contactsRef),
    getDocs(salesRef),
    getDocs(purchasesRef),
    getDocs(paymentsRef)
  ]);

  const accounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account));
  const entries = entriesSnap.docs.map(d => ({ id: d.id, ...d.data() } as JournalEntry)).filter(e => !e.isDeleted);
  const contacts = contactsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any));
  const sales = salesSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(s => !s.isDeleted && !s.deleted);
  const purchases = purchasesSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(p => !p.isDeleted);
  const payments = paymentsSnap.docs.map(d => ({ id: d.id, ...d.data() } as any)).filter(p => !p.isDeleted);

  // Fetch registered fixed assets if any
  let registeredFixedAssetsVal = 0;
  try {
    const faSnap = await getDocs(collection(db, `tenants/${tenantId}/fixedAssets`));
    faSnap.docs.forEach(d => {
      const fa = d.data();
      if (!fa.isDeleted && fa.status !== 'disposed') {
        const val = Number(fa.currentBookValue ?? fa.acquisitionCost ?? fa.cost ?? 0);
        registeredFixedAssetsVal += val;
      }
    });
  } catch (err) {
    console.warn('Could not read fixed assets registry during balance rebuild', err);
  }

  // Ensure COGS Account (5500) exists
  let cogsAcc = accounts.find(a => 
    !a.name.toLowerCase().includes('rent') &&
    (a.code === '5500' || a.name.toLowerCase().includes('cost of goods') || a.name.toLowerCase().includes('cogs'))
  );

  if (!cogsAcc) {
    try {
      const cogsRef = doc(collection(db, `tenants/${tenantId}/accounts`));
      const cogsData = {
        id: cogsRef.id,
        code: '5500',
        name: 'Cost of Goods Sold',
        type: AccountType.EXPENSE,
        balance: 0,
        isSystem: true,
        tenantId,
        createdAt: serverTimestamp()
      };
      await setDoc(cogsRef, cogsData);
      cogsAcc = cogsData as any;
      accounts.push(cogsAcc!);
    } catch (err) {
      console.warn('Could not auto-create 5500 COGS account', err);
    }
  }

  // All maths lives in lib/ledger-rebuild.ts (pure, unit-tested). Standalone receipts/payments are included there.
  const { balances, contactBalances, modifiedEntries: modifiedJournalEntries } =
    computeRebuild({ accounts, entries, contacts, sales, purchases, payments, cogsAcc });

  // Write rebuilt balances and updated entries back to the database in safe chunked batches
  const BATCH_CHUNK_SIZE = 400;
  let currentBatch = writeBatch(db);
  let opCount = 0;

  const commitBatchIfNeeded = async (force = false) => {
    if (force ? opCount > 0 : opCount >= BATCH_CHUNK_SIZE) {
      await currentBatch.commit();
      currentBatch = writeBatch(db);
      opCount = 0;
    }
  };

  let changedAccounts = 0, changedContacts = 0;
  for (const acc of accounts) {
    const targetBalance = Number((balances[acc.id] || 0).toFixed(2));
    // Only write what actually changed: fewer writes and a much smaller window for racing with live postings
    if (Math.abs(Number(acc.balance || 0) - targetBalance) < 0.005) continue;
    changedAccounts++;
    const accRef = doc(db, `tenants/${tenantId}/accounts`, acc.id);
    currentBatch.update(accRef, {
      balance: targetBalance,
      updatedAt: serverTimestamp()
    });
    opCount++;
    await commitBatchIfNeeded();
  }

  for (const c of contacts) {
    const targetBalance = Number((contactBalances[c.id] || 0).toFixed(2));
    if (Math.abs(Number(c.balance || 0) - targetBalance) < 0.005) continue;
    changedContacts++;
    const cRef = doc(db, `tenants/${tenantId}/contacts`, c.id);
    currentBatch.update(cRef, {
      balance: targetBalance,
      updatedAt: serverTimestamp()
    });
    opCount++;
    await commitBatchIfNeeded();
  }

  for (const entry of modifiedJournalEntries) {
    const eRef = doc(db, `tenants/${tenantId}/journalEntries`, entry.id);
    currentBatch.update(eRef, {
      lines: entry.lines,
      updatedAt: serverTimestamp()
    });
    opCount++;
    await commitBatchIfNeeded();
  }

  await commitBatchIfNeeded(true);

  return {
    ok: true,
    accountCount: accounts.length,
    entryCount: entries.length,
    contactCount: contacts.length,
    changedAccounts,
    changedContacts,
    fixedAssetsTotal: registeredFixedAssetsVal
  };
}

function salePaid(s: any): number {
  return Number(s.amountPaid ?? s.totalPaid ?? s.paidAmount ?? 0);
}

function billPaid(p: any): number {
  return Number(p.amountPaid ?? p.totalPaid ?? p.paidAmount ?? 0);
}

class SafeBatch {
  private batch = writeBatch(db);
  private count = 0;
  private promises: Promise<void>[] = [];

  addDelete(ref: any) {
    this.batch.delete(ref);
    this.increment();
  }

  addUpdate(ref: any, data: any) {
    this.batch.update(ref, data);
    this.increment();
  }

  private increment() {
    this.count++;
    if (this.count >= 400) {
      const currentBatch = this.batch;
      this.promises.push(currentBatch.commit());
      this.batch = writeBatch(db);
      this.count = 0;
    }
  }

  async commit() {
    if (this.count > 0) {
      this.promises.push(this.batch.commit());
    }
    await Promise.all(this.promises);
  }
}

/**
 * ERP Integration: Warehouse-to-Warehouse Stock Transfer
 * Atomically validates available stock, generates bidirectional stockMovements
 * (transfer_out from source and transfer_in to destination), and audits transaction.
 */
export async function recordWarehouseTransfer(
  tenantId: string,
  transferData: {
    productId: string;
    fromWarehouseId: string;
    toWarehouseId: string;
    fromWarehouseName: string;
    toWarehouseName: string;
    quantity: number;
    notes?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  if (transferData.quantity <= 0) throw new Error('Transfer quantity must be greater than zero');
  if (transferData.fromWarehouseId === transferData.toWarehouseId) {
    throw new Error('Source and destination warehouses cannot be the same');
  }

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const productRef = doc(db, `tenants/${tenantId}/products`, transferData.productId);
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists()) throw new Error('Product not found in catalogue');
    const product = productSnap.data() as Product;

    const availableStock = product.stockLevel ?? (product as any).stock ?? 0;
    if (availableStock < transferData.quantity) {
      throw new Error(`Insufficient stock. Available: ${availableStock}, Requested: ${transferData.quantity}`);
    }

    const transferRef = doc(collection(db, `tenants/${tenantId}/warehouse_transfers`));
    const transferId = transferRef.id;

    // Movement: OUT from source warehouse
    const moveOutRef = doc(collection(db, `tenants/${tenantId}/stockMovements`));
    transaction.set(moveOutRef, {
      id: moveOutRef.id,
      productId: product.id,
      productName: product.name,
      type: 'transfer_out',
      quantity: -transferData.quantity,
      unitCost: product.cost || 0,
      totalValue: transferData.quantity * (product.cost || 0),
      warehouseId: transferData.fromWarehouseId,
      warehouseName: transferData.fromWarehouseName,
      referenceId: transferId,
      date: serverTimestamp(),
      userId: user.id,
      notes: `Transfer to ${transferData.toWarehouseName}: ${transferData.notes || ''}`
    });

    // Movement: IN to destination warehouse
    const moveInRef = doc(collection(db, `tenants/${tenantId}/stockMovements`));
    transaction.set(moveInRef, {
      id: moveInRef.id,
      productId: product.id,
      productName: product.name,
      type: 'transfer_in',
      quantity: transferData.quantity,
      unitCost: product.cost || 0,
      totalValue: transferData.quantity * (product.cost || 0),
      warehouseId: transferData.toWarehouseId,
      warehouseName: transferData.toWarehouseName,
      referenceId: transferId,
      date: serverTimestamp(),
      userId: user.id,
      notes: `Transfer from ${transferData.fromWarehouseName}: ${transferData.notes || ''}`
    });

    // Transfer record
    transaction.set(transferRef, {
      id: transferId,
      productId: product.id,
      productName: product.name,
      fromWarehouseId: transferData.fromWarehouseId,
      fromWarehouseName: transferData.fromWarehouseName,
      toWarehouseId: transferData.toWarehouseId,
      toWarehouseName: transferData.toWarehouseName,
      quantity: transferData.quantity,
      unitCost: product.cost || 0,
      totalCost: transferData.quantity * (product.cost || 0),
      notes: transferData.notes || '',
      date: serverTimestamp(),
      userId: user.id,
      createdAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'WAREHOUSE_TRANSFER', {
      transferId,
      product: product.name,
      from: transferData.fromWarehouseName,
      to: transferData.toWarehouseName,
      quantity: transferData.quantity
    });

    return { transferId };
  });
}

/**
 * ERP Integration: Manufacturing Production Order Completion
 * Atomically consumes raw materials with FIFO layer depletion, calculates true manufacturing cost,
 * increases finished goods inventory with new FIFO layer, posts double-entry GL journal,
 * and synchronizes account balances.
 */
export async function recordManufacturingCompletion(
  tenantId: string,
  productionData: {
    productionOrderId: string;
    bomId: string;
    finishedProductId: string;
    finishedProductName: string;
    completedQty: number;
    rawMaterials: Array<{
      materialId: string;
      materialName: string;
      quantity: number;
      unitCost: number;
    }>;
    overheadLaborCost: number;
    notes?: string;
  },
  user: { id?: string; uid?: string; email: string; role?: string }
) {
  if (productionData.completedQty <= 0) throw new Error('Completed quantity must be greater than zero');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    // 1. Read finished goods product
    const fgRef = doc(db, `tenants/${tenantId}/products`, productionData.finishedProductId);
    const fgSnap = await transaction.get(fgRef);
    if (!fgSnap.exists()) throw new Error(`Finished product "${productionData.finishedProductName}" not found`);
    const fgProduct = fgSnap.data() as Product;

    // 2. Read raw materials and calculate accurate FIFO/WAC depletion
    let totalRawMaterialCost = 0;
    const rawMaterialUpdates: Array<{
      ref: any;
      product: Product;
      consumedQty: number;
      materialCost: number;
      newProduct: Product;
    }> = [];

    for (const rm of productionData.rawMaterials) {
      if (!rm.materialId || rm.quantity <= 0) continue;
      const rmRef = doc(db, `tenants/${tenantId}/products`, rm.materialId);
      const rmSnap = await transaction.get(rmRef);
      if (!rmSnap.exists()) throw new Error(`Raw material "${rm.materialName}" not found`);
      const rmProd = rmSnap.data() as Product;

      const totalNeeded = rm.quantity * productionData.completedQty;
      const currentStock = rmProd.stockLevel ?? (rmProd as any).stock ?? 0;
      if (currentStock < totalNeeded) {
        throw new Error(`Insufficient stock for raw material "${rmProd.name}". Available: ${currentStock}, Required: ${totalNeeded}`);
      }

      const { totalCogs, updatedProduct: newRmProd } = calculateCOGSAndDepleteLayers(rmProd, totalNeeded, new Date());
      totalRawMaterialCost += totalCogs;
      rawMaterialUpdates.push({
        ref: rmRef,
        product: rmProd,
        consumedQty: totalNeeded,
        materialCost: totalCogs,
        newProduct: newRmProd
      });
    }

    const totalBatchCost = totalRawMaterialCost + (productionData.overheadLaborCost || 0);
    const calculatedUnitCost = Number((totalBatchCost / productionData.completedQty).toFixed(2));

    // 3. Resolve accounts for double entry
    const { ref: invAccRef, data: invAcc } = await resolveAccountDoc(transaction, tenantId, '1200');
    
    let rawMatAcc = invAcc;
    let rawMatRef = invAccRef;
    try {
      const res = await resolveAccountDoc(transaction, tenantId, '1210');
      rawMatAcc = res.data;
      rawMatRef = res.ref;
    } catch {
      // fallback to main inventory asset
    }

    let laborAcc = invAcc;
    let laborRef = invAccRef;
    if (productionData.overheadLaborCost > 0) {
      try {
        const res = await resolveAccountDoc(transaction, tenantId, '5300');
        laborAcc = res.data;
        laborRef = res.ref;
      } catch {
        // fallback
      }
    }

    // 4. Update raw materials in Firestore and post stock movements
    for (const update of rawMaterialUpdates) {
      transaction.update(update.ref, {
        stockLevel: update.newProduct.stockLevel,
        stock: update.newProduct.stockLevel,
        costLayers: (update.newProduct.costLayers || []) as any,
        updatedAt: serverTimestamp()
      });

      const moveRef = doc(collection(db, `tenants/${tenantId}/stockMovements`));
      transaction.set(moveRef, {
        id: moveRef.id,
        productId: update.product.id,
        productName: update.product.name,
        type: 'manufacturing_consumption',
        quantity: -update.consumedQty,
        unitCost: update.materialCost / (update.consumedQty || 1),
        totalValue: update.materialCost,
        referenceId: productionData.productionOrderId,
        date: serverTimestamp(),
        userId: user.uid || user.id || 'SYSTEM',
        notes: `Consumed for batch: ${productionData.completedQty}x ${productionData.finishedProductName}`
      });
    }

    // 5. Update finished goods stock and register new FIFO cost layer
    let updatedFg = { ...fgProduct };
    const currentFgStock = updatedFg.stockLevel ?? (updatedFg as any).stock ?? 0;
    updatedFg.stockLevel = currentFgStock + productionData.completedQty;
    (updatedFg as any).stock = updatedFg.stockLevel;
    updatedFg.cost = calculatedUnitCost;

    if (updatedFg.valuationMethod === 'FIFO') {
      if (!updatedFg.costLayers) updatedFg.costLayers = [];
      updatedFg.costLayers.push({
        purchaseId: `PROD_${productionData.productionOrderId}`,
        quantity: productionData.completedQty,
        remainingQuantity: productionData.completedQty,
        unitCost: calculatedUnitCost,
        date: new Date()
      });
    }

    transaction.update(fgRef, {
      stockLevel: updatedFg.stockLevel,
      stock: updatedFg.stockLevel,
      cost: updatedFg.cost,
      costLayers: updatedFg.costLayers || [],
      updatedAt: serverTimestamp()
    });

    const fgMoveRef = doc(collection(db, `tenants/${tenantId}/stockMovements`));
    transaction.set(fgMoveRef, {
      id: fgMoveRef.id,
      productId: updatedFg.id,
      productName: updatedFg.name,
      type: 'manufacturing_output',
      quantity: productionData.completedQty,
      unitCost: calculatedUnitCost,
      totalValue: totalBatchCost,
      referenceId: productionData.productionOrderId,
      date: serverTimestamp(),
      userId: user.id,
      notes: `Batch output for order ${productionData.productionOrderId}`
    });

    // 6. Post double entry journal
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    const lines = [
      {
        accountId: invAcc.id,
        accountCode: invAcc.code || '1200',
        accountName: invAcc.name,
        debit: Number(totalBatchCost.toFixed(2)),
        credit: 0,
        description: `Manufactured FG Inventory: ${productionData.completedQty}x ${productionData.finishedProductName}`
      },
      {
        accountId: rawMatAcc.id,
        accountCode: rawMatAcc.code || '1210',
        accountName: rawMatAcc.name,
        debit: 0,
        credit: Number(totalRawMaterialCost.toFixed(2)),
        description: `Raw materials consumed in Batch ${productionData.productionOrderId}`
      }
    ];

    if (productionData.overheadLaborCost > 0) {
      lines.push({
        accountId: laborAcc.id,
        accountCode: laborAcc.code || '5300',
        accountName: laborAcc.name,
        debit: 0,
        credit: Number(productionData.overheadLaborCost.toFixed(2)),
        description: `Labor & Overhead applied in Batch ${productionData.productionOrderId}`
      });
    }

    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-MFG-${productionData.productionOrderId}`,
      reference: productionData.productionOrderId,
      description: `Production Completion: ${productionData.completedQty}x ${productionData.finishedProductName}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'manufacturing',
      sourceId: productionData.productionOrderId,
      createdAt: serverTimestamp()
    });

    // 7. Update GL account balances
    transaction.update(invAccRef, {
      balance: increment(Number(totalBatchCost.toFixed(2))),
      updatedAt: serverTimestamp()
    });
    transaction.update(rawMatRef, {
      balance: increment(-Number(totalRawMaterialCost.toFixed(2))),
      updatedAt: serverTimestamp()
    });
    if (productionData.overheadLaborCost > 0 && laborRef.id !== invAccRef.id && laborRef.id !== rawMatRef.id) {
      transaction.update(laborRef, {
        balance: increment(-Number(productionData.overheadLaborCost.toFixed(2))),
        updatedAt: serverTimestamp()
      });
    }

    await logAuditAction(transaction, tenantId, {
      id: user.id || user.uid || 'SYSTEM',
      email: user.email || '',
      role: user.role
    }, 'MANUFACTURING_COMPLETED', {
      orderId: productionData.productionOrderId,
      product: productionData.finishedProductName,
      completedQty: productionData.completedQty,
      totalBatchCost
    });

    return { journalId: journalRef.id, totalBatchCost, unitCost: calculatedUnitCost };
  });
}

/**
 * ERP Integration: Real Estate Tenant Rent Invoicing
 * Automatically posts rent invoice and double-entry AR ledger entries.
 */
export async function recordPropertyRentInvoice(
  tenantId: string,
  rentData: {
    unitId: string;
    unitNumber: string;
    propertyName: string;
    tenantName: string;
    rentAmount: number;
    periodMonth?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  if (rentData.rentAmount <= 0) throw new Error('Rent amount must be greater than zero');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const { ref: arRef, data: arAcc } = await resolveAccountDoc(transaction, tenantId, '1100');
    
    let revAcc: any = null;
    let revRef: any = null;
    try {
      const res = await resolveAccountDoc(transaction, tenantId, '4100');
      revAcc = res.data;
      revRef = res.ref;
    } catch {
      const res = await resolveAccountDoc(transaction, tenantId, '4000');
      revAcc = res.data;
      revRef = res.ref;
    }

    const invRef = doc(collection(db, `tenants/${tenantId}/sales`));
    const invId = invRef.id;
    const invNumber = `RENT-${rentData.unitNumber}-${Date.now().toString().slice(-4)}`;
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));

    transaction.set(invRef, {
      id: invId,
      invoiceNumber: invNumber,
      customerName: rentData.tenantName,
      customerId: rentData.unitId,
      date: serverTimestamp(),
      dueDate: serverTimestamp(),
      items: [
        {
          name: `Monthly Rent: Unit ${rentData.unitNumber} (${rentData.propertyName})`,
          quantity: 1,
          price: rentData.rentAmount,
          rate: rentData.rentAmount,
          subtotal: rentData.rentAmount,
          amount: rentData.rentAmount
        }
      ],
      subtotal: rentData.rentAmount,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: rentData.rentAmount,
      total: rentData.rentAmount,
      totalPaid: 0,
      amountPaid: 0,
      paidAmount: 0,
      amountDue: rentData.rentAmount,
      paymentMethod: 'credit',
      paymentStatus: 'unpaid',
      status: 'pending',
      journalEntryId: journalRef.id,
      sourceModule: 'realestate',
      createdAt: serverTimestamp()
    });

    const lines = [
      {
        accountId: arAcc.id,
        accountCode: arAcc.code || '1100',
        accountName: arAcc.name,
        debit: Number(rentData.rentAmount.toFixed(2)),
        credit: 0,
        description: `Rent Receivable: Unit ${rentData.unitNumber} (${rentData.tenantName})`
      },
      {
        accountId: revAcc.id,
        accountCode: revAcc.code || '4100',
        accountName: revAcc.name,
        debit: 0,
        credit: Number(rentData.rentAmount.toFixed(2)),
        description: `Rental Income: Unit ${rentData.unitNumber} (${rentData.propertyName})`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${invNumber}`,
      reference: invNumber,
      description: `Monthly Rental Invoice - Unit ${rentData.unitNumber}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'realestate',
      sourceId: invId,
      createdAt: serverTimestamp()
    });

    transaction.update(arRef, {
      balance: increment(Number(rentData.rentAmount.toFixed(2))),
      updatedAt: serverTimestamp()
    });

    const revInc = ['liability', 'equity', 'income', 'revenue'].includes(revAcc.type) ? rentData.rentAmount : -rentData.rentAmount;
    transaction.update(revRef, {
      balance: increment(Number(revInc.toFixed(2))),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'RENT_INVOICE_GENERATED', {
      unit: rentData.unitNumber,
      tenant: rentData.tenantName,
      amount: rentData.rentAmount
    });

    return { invoiceId: invId, journalId: journalRef.id };
  });
}

/**
 * ERP Integration: Gym / Club Membership Enrollment & Fee Receipt
 * Synchronizes revenue recognition and payment accounts.
 */
export async function recordMembershipInvoice(
  tenantId: string,
  membershipData: {
    memberId: string;
    memberName: string;
    planName: string;
    amount: number;
    paymentMethod: 'cash' | 'bank' | 'card';
    accountId?: string;
  },
  user: { id: string; email: string; role?: string }
) {
  if (membershipData.amount <= 0) throw new Error('Membership fee must be greater than zero');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    let paymentAccRef: any = null;
    let paymentAcc: any = null;
    if (membershipData.accountId) {
      const res = await resolveAccountDoc(transaction, tenantId, membershipData.accountId);
      paymentAccRef = res.ref;
      paymentAcc = res.data;
    } else if (membershipData.paymentMethod === 'cash') {
      try {
        const res = await resolveAccountDoc(transaction, tenantId, '1001');
        paymentAccRef = res.ref;
        paymentAcc = res.data;
      } catch {
        const res = await resolveAccountDoc(transaction, tenantId, '1000');
        paymentAccRef = res.ref;
        paymentAcc = res.data;
      }
    } else {
      try {
        const res = await resolveAccountDoc(transaction, tenantId, '1010');
        paymentAccRef = res.ref;
        paymentAcc = res.data;
      } catch {
        const res = await resolveAccountDoc(transaction, tenantId, '1020');
        paymentAccRef = res.ref;
        paymentAcc = res.data;
      }
    }

    let revAcc: any = null;
    let revRef: any = null;
    try {
      const res = await resolveAccountDoc(transaction, tenantId, '4200');
      revAcc = res.data;
      revRef = res.ref;
    } catch {
      const res = await resolveAccountDoc(transaction, tenantId, '4000');
      revAcc = res.data;
      revRef = res.ref;
    }

    const invRef = doc(collection(db, `tenants/${tenantId}/sales`));
    const invId = invRef.id;
    const invNumber = `MEM-INV-${Date.now().toString().slice(-6)}`;
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));

    transaction.set(invRef, {
      id: invId,
      invoiceNumber: invNumber,
      customerName: membershipData.memberName,
      customerId: membershipData.memberId,
      date: serverTimestamp(),
      dueDate: serverTimestamp(),
      items: [
        {
          name: `Membership: ${membershipData.planName}`,
          quantity: 1,
          price: membershipData.amount,
          rate: membershipData.amount,
          subtotal: membershipData.amount,
          amount: membershipData.amount
        }
      ],
      subtotal: membershipData.amount,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: membershipData.amount,
      total: membershipData.amount,
      totalPaid: membershipData.amount,
      amountPaid: membershipData.amount,
      paidAmount: membershipData.amount,
      amountDue: 0,
      status: 'paid',
      paymentStatus: 'paid',
      paymentMethod: membershipData.paymentMethod === 'cash' ? 'cash' : 'bank',
      journalEntryId: journalRef.id,
      sourceModule: 'memberships',
      createdAt: serverTimestamp()
    });

    const lines = [
      {
        accountId: paymentAcc.id,
        accountCode: paymentAcc.code || (membershipData.paymentMethod === 'cash' ? '1001' : '1010'),
        accountName: paymentAcc.name,
        debit: Number(membershipData.amount.toFixed(2)),
        credit: 0,
        description: `Fee received: ${membershipData.memberName} (${membershipData.planName})`
      },
      {
        accountId: revAcc.id,
        accountCode: revAcc.code || '4200',
        accountName: revAcc.name,
        debit: 0,
        credit: Number(membershipData.amount.toFixed(2)),
        description: `Membership revenue: ${membershipData.planName}`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${invNumber}`,
      reference: invNumber,
      description: `Membership Fee Payment - ${membershipData.memberName}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'memberships',
      sourceId: invId,
      createdAt: serverTimestamp()
    });

    const payInc = ['asset', 'expense'].includes(paymentAcc.type) ? membershipData.amount : -membershipData.amount;
    transaction.update(paymentAccRef, {
      balance: increment(Number(payInc.toFixed(2))),
      updatedAt: serverTimestamp()
    });

    const revInc = ['liability', 'equity', 'income', 'revenue'].includes(revAcc.type) ? membershipData.amount : -membershipData.amount;
    transaction.update(revRef, {
      balance: increment(Number(revInc.toFixed(2))),
      updatedAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'MEMBERSHIP_FEE_RECORDED', {
      member: membershipData.memberName,
      plan: membershipData.planName,
      amount: membershipData.amount
    });

    return { invoiceId: invId, journalId: journalRef.id };
  });
}

/**
 * Atomic standalone Sales Return (when not tied to a single existing sale document, or direct walk-in return).
 * Saves salesReturn, restocks inventory, posts balanced double-entry journal, updates GL & contact balances.
 */
export async function recordStandaloneSaleReturn(
  tenantId: string,
  data: {
    returnNumber: string;
    customerId?: string;
    customerName?: string;
    originalInvoiceNumber?: string;
    items: Array<{
      productId: string;
      name: string;
      sku?: string;
      barcode?: string;
      quantity: number;
      unitPrice: number;
      costPrice?: number;
      subtotal: number;
      reason?: string;
      condition?: string;
      unitMultiplier?: number;
      baseQuantity?: number;
    }>;
    refundMethod: 'cash' | 'bank' | 'store_credit' | 'customer_balance';
    refundAccountId?: string;
    restockInventory: boolean;
    notes?: string;
  },
  user: { id: string; email: string }
) {
  const totalRefundAmount = Number(
    data.items.reduce((sum, it) => sum + Number(it.subtotal || it.quantity * it.unitPrice || 0), 0).toFixed(2)
  );
  if (totalRefundAmount <= 0) throw new Error('Return total must be greater than zero.');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const tenantSnap = await transaction.get(doc(db, `tenants/${tenantId}`));
    const tenant = tenantSnap.data();

    const salesAccRes = await resolveAccountDoc(transaction, tenantId, tenant?.posSalesAccountId || '4000');
    const invAccRes = await resolveAccountDoc(transaction, tenantId, tenant?.posInventoryAccountId || '1200');
    const cogsAccId = await resolveCogsAccountId(tenantId, tenant);
    const cogsAccRes = await resolveAccountDoc(transaction, tenantId, cogsAccId);

    let refundAccRes: { ref: any; data: Account };
    if (data.refundMethod === 'cash') {
      refundAccRes = await resolveAccountDoc(transaction, tenantId, data.refundAccountId || tenant?.posCashAccountId || '1001');
      assertSufficientFunds(refundAccRes.data, totalRefundAmount);
    } else if (data.refundMethod === 'bank') {
      refundAccRes = await resolveAccountDoc(transaction, tenantId, data.refundAccountId || tenant?.posBankAccountId || '1010');
      assertSufficientFunds(refundAccRes.data, totalRefundAmount);
    } else {
      refundAccRes = await resolveAccountDoc(transaction, tenantId, tenant?.posReceivableAccountId || '1100');
    }

    const productSnapshots: Record<string, { ref: any; data: Product }> = {};
    if (data.restockInventory) {
      for (const it of data.items) {
        if (it.productId && it.condition !== 'damaged_scrap' && !productSnapshots[it.productId]) {
          const prodRef = doc(db, `tenants/${tenantId}/products`, it.productId);
          const prodSnap = await transaction.get(prodRef);
          if (prodSnap.exists()) {
            productSnapshots[it.productId] = { ref: prodRef, data: prodSnap.data() as Product };
          }
        }
      }
    }

    let customerRef: any = null;
    let customerSnap: any = null;
    if (data.customerId && (data.refundMethod === 'customer_balance' || data.refundMethod === 'store_credit')) {
      customerRef = doc(db, `tenants/${tenantId}/contacts`, data.customerId);
      customerSnap = await transaction.get(customerRef);
    }

    const lines: JournalLine[] = [
      {
        accountId: salesAccRes.data.id,
        debit: totalRefundAmount,
        credit: 0,
        description: `Sales Return Revenue Reversal (${data.returnNumber})`
      },
      {
        accountId: refundAccRes.data.id,
        debit: 0,
        credit: totalRefundAmount,
        description: `Sales Return Refund (${data.refundMethod.replace('_', ' ')})`
      }
    ];

    let totalReturnedCogs = 0;
    const returnDocRef = doc(collection(db, `tenants/${tenantId}/salesReturns`));

    if (data.restockInventory) {
      for (const it of data.items) {
        if (it.productId && it.condition !== 'damaged_scrap' && productSnapshots[it.productId]) {
          const prod = productSnapshots[it.productId];
          const prodData = prod.data;
          const multiplier = it.unitMultiplier || (prodData as any).unitMultiplier || 1;
          const baseQty = it.baseQuantity !== undefined
            ? Number(it.baseQuantity)
            : Number((it.quantity * multiplier).toFixed(4));
          const unitCost = Number(it.costPrice ?? prodData.cost ?? 0);
          const currentStock = prodData.stockLevel || 0;
          const newStock = currentStock + baseQty;

          const currentTotalValue = currentStock * (prodData.cost || 0);
          const newTotalValue = currentTotalValue + (baseQty * unitCost);
          const updatedCost = newStock > 0 ? Number((newTotalValue / newStock).toFixed(4)) : unitCost;

          totalReturnedCogs = Number((totalReturnedCogs + (baseQty * unitCost)).toFixed(2));

          transaction.update(prod.ref, {
            stockLevel: newStock,
            cost: updatedCost,
            updatedAt: serverTimestamp()
          });

          await recordStockMovement(transaction, tenantId, {
            productId: it.productId,
            type: 'return',
            quantity: baseQty,
            unitCost,
            referenceId: returnDocRef.id,
            reason: `Sales Return: ${it.reason || 'Restock'}`,
            userId: user.id || 'system',
            previousStock: currentStock,
            newStock,
            skipProductStockUpdate: true
          }, { ...prodData, stockLevel: newStock, cost: updatedCost });
        }
      }

      if (totalReturnedCogs > 0) {
        lines.push({
          accountId: invAccRes.data.id,
          debit: totalReturnedCogs,
          credit: 0,
          description: `Inventory Restored (${data.returnNumber})`
        });
        lines.push({
          accountId: cogsAccRes.data.id,
          debit: 0,
          credit: totalReturnedCogs,
          description: `COGS Reversal (${data.returnNumber})`
        });
      }
    }

    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${data.returnNumber}`,
      reference: data.originalInvoiceNumber || data.returnNumber,
      description: `Sales Return - ${data.returnNumber} (${data.customerName || 'Walk-in Customer'})`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'sales_returns',
      sourceId: returnDocRef.id,
      createdAt: serverTimestamp()
    });

    const accResMap: Record<string, { ref: any; data: Account }> = {
      [salesAccRes.data.id]: salesAccRes,
      [refundAccRes.data.id]: refundAccRes,
      [invAccRes.data.id]: invAccRes,
      [cogsAccRes.data.id]: cogsAccRes
    };
    const netDeltaByAcc: Record<string, number> = {};
    for (const line of lines) {
      const acc = accResMap[line.accountId];
      if (!acc) continue;
      const debitInc = ['asset', 'expense'].includes(acc.data.type);
      const change = debitInc ? (line.debit - line.credit) : (line.credit - line.debit);
      netDeltaByAcc[line.accountId] = Number(((netDeltaByAcc[line.accountId] || 0) + change).toFixed(2));
    }
    for (const [accId, delta] of Object.entries(netDeltaByAcc)) {
      if (delta !== 0 && accResMap[accId]) {
        transaction.update(accResMap[accId].ref, {
          balance: increment(delta),
          updatedAt: serverTimestamp()
        });
      }
    }

    if (customerSnap && customerSnap.exists()) {
      transaction.update(customerRef, {
        balance: increment(-totalRefundAmount),
        updatedAt: serverTimestamp()
      });
    }

    transaction.set(returnDocRef, {
      id: returnDocRef.id,
      returnNumber: data.returnNumber,
      date: new Date(),
      customerId: data.customerId || null,
      customerName: data.customerName || 'Walk-in Customer',
      originalInvoiceNumber: data.originalInvoiceNumber || null,
      items: data.items,
      subtotal: totalRefundAmount,
      taxAmount: 0,
      totalRefundAmount,
      refundMethod: data.refundMethod,
      refundStatus: 'completed',
      restockInventory: data.restockInventory,
      journalEntryId: journalRef.id,
      notes: data.notes || null,
      createdBy: user.id,
      createdAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'SALES_RETURN_RECORDED', {
      returnNumber: data.returnNumber,
      totalRefundAmount,
      refundMethod: data.refundMethod
    });

    return { returnId: returnDocRef.id, journalId: journalRef.id };
  });
}

/**
 * Atomic standalone Purchase Return / Debit Note.
 * Saves purchaseReturn, deducts stock, posts balanced double-entry journal, updates GL & supplier balances.
 */
export async function recordStandalonePurchaseReturn(
  tenantId: string,
  data: {
    debitNoteNumber: string;
    supplierId?: string;
    supplierName?: string;
    originalBillNumber?: string;
    items: Array<{
      productId: string;
      name: string;
      sku?: string;
      barcode?: string;
      quantity: number;
      unitPrice: number;
      costPrice?: number;
      subtotal: number;
      unitMultiplier?: number;
      baseQuantity?: number;
    }>;
    refundMethod: 'cash' | 'bank' | 'vendor_credit' | 'payable_deduction';
    refundAccountId?: string;
    deductInventory: boolean;
    notes?: string;
  },
  user: { id: string; email: string }
) {
  const totalReturnAmount = Number(
    data.items.reduce((sum, it) => sum + Number(it.subtotal || it.quantity * it.unitPrice || 0), 0).toFixed(2)
  );
  if (totalReturnAmount <= 0) throw new Error('Debit note value must be greater than zero.');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const tenantSnap = await transaction.get(doc(db, `tenants/${tenantId}`));
    const tenant = tenantSnap.data();

    const invAccRes = await resolveAccountDoc(transaction, tenantId, tenant?.posInventoryAccountId || '1200');
    let settleAccRes: { ref: any; data: Account };
    if (data.refundMethod === 'cash') {
      settleAccRes = await resolveAccountDoc(transaction, tenantId, data.refundAccountId || tenant?.posCashAccountId || '1001');
    } else if (data.refundMethod === 'bank') {
      settleAccRes = await resolveAccountDoc(transaction, tenantId, data.refundAccountId || tenant?.posBankAccountId || '1010');
    } else {
      settleAccRes = await resolveAccountDoc(transaction, tenantId, tenant?.posApAccountId || '2000');
    }

    const productSnapshots: Record<string, { ref: any; data: Product }> = {};
    if (data.deductInventory) {
      for (const it of data.items) {
        if (it.productId && !productSnapshots[it.productId]) {
          const prodRef = doc(db, `tenants/${tenantId}/products`, it.productId);
          const prodSnap = await transaction.get(prodRef);
          if (prodSnap.exists()) {
            productSnapshots[it.productId] = { ref: prodRef, data: prodSnap.data() as Product };
          }
        }
      }
    }

    let supplierRef: any = null;
    let supplierSnap: any = null;
    if (data.supplierId && (data.refundMethod === 'payable_deduction' || data.refundMethod === 'vendor_credit')) {
      supplierRef = doc(db, `tenants/${tenantId}/contacts`, data.supplierId);
      supplierSnap = await transaction.get(supplierRef);
    }

    const returnDocRef = doc(collection(db, `tenants/${tenantId}/purchaseReturns`));

    if (data.deductInventory) {
      for (const it of data.items) {
        if (it.productId && productSnapshots[it.productId]) {
          const prod = productSnapshots[it.productId];
          const prodData = prod.data;
          const multiplier = it.unitMultiplier || (prodData as any).unitMultiplier || 1;
          const baseQty = it.baseQuantity !== undefined
            ? Number(it.baseQuantity)
            : Number((it.quantity * multiplier).toFixed(4));
          const currentStock = prodData.stockLevel || 0;
          const newStock = Math.max(0, currentStock - baseQty);
          const itemCost = Number(it.costPrice ?? it.unitPrice ?? prodData.cost ?? 0);

          const currentStockValue = currentStock * (prodData.cost || 0);
          const reducedValue = Math.max(0, currentStockValue - (baseQty * itemCost));
          const updatedCost = newStock > 0 ? Number((reducedValue / newStock).toFixed(4)) : (prodData.cost || 0);

          transaction.update(prod.ref, {
            stockLevel: newStock,
            cost: updatedCost,
            updatedAt: serverTimestamp()
          });

          await recordStockMovement(transaction, tenantId, {
            productId: it.productId,
            type: 'return',
            quantity: -baseQty,
            unitCost: itemCost,
            referenceId: returnDocRef.id,
            reason: `Purchase Return: Debit Note ${data.debitNoteNumber}`,
            userId: user.id || 'system',
            previousStock: currentStock,
            newStock,
            skipProductStockUpdate: true
          }, { ...prodData, stockLevel: newStock, cost: updatedCost });
        }
      }
    }

    const lines: JournalLine[] = [
      {
        accountId: settleAccRes.data.id,
        debit: totalReturnAmount,
        credit: 0,
        description: `Purchase Return Settlement (${data.refundMethod.replace('_', ' ')})`
      },
      {
        accountId: invAccRes.data.id,
        debit: 0,
        credit: totalReturnAmount,
        description: `Inventory Reduction (${data.debitNoteNumber})`
      }
    ];

    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));
    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${data.debitNoteNumber}`,
      reference: data.originalBillNumber || data.debitNoteNumber,
      description: `Purchase Return - ${data.debitNoteNumber} (${data.supplierName || 'Vendor'})`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'purchase_returns',
      sourceId: returnDocRef.id,
      createdAt: serverTimestamp()
    });

    const settleDebitInc = ['asset', 'expense'].includes(settleAccRes.data.type);
    const settleChange = settleDebitInc ? totalReturnAmount : -totalReturnAmount;
    transaction.update(settleAccRes.ref, {
      balance: increment(Number(settleChange.toFixed(2))),
      updatedAt: serverTimestamp()
    });
    transaction.update(invAccRes.ref, {
      balance: increment(-totalReturnAmount),
      updatedAt: serverTimestamp()
    });

    if (supplierSnap && supplierSnap.exists()) {
      transaction.update(supplierRef, {
        balance: increment(-totalReturnAmount),
        updatedAt: serverTimestamp()
      });
    }

    transaction.set(returnDocRef, {
      id: returnDocRef.id,
      returnNumber: data.debitNoteNumber,
      debitNoteNumber: data.debitNoteNumber,
      date: new Date(),
      supplierId: data.supplierId || null,
      supplierName: data.supplierName || 'General Vendor',
      originalBillNumber: data.originalBillNumber || null,
      items: data.items,
      subtotal: totalReturnAmount,
      taxAmount: 0,
      totalRefundAmount: totalReturnAmount,
      refundMethod: data.refundMethod,
      status: 'completed',
      refundStatus: 'completed',
      deductInventory: data.deductInventory,
      journalEntryId: journalRef.id,
      notes: data.notes || null,
      createdBy: user.id,
      createdAt: serverTimestamp()
    });

    await logAuditAction(transaction, tenantId, user, 'PURCHASE_RETURN_RECORDED', {
      debitNoteNumber: data.debitNoteNumber,
      totalReturnAmount,
      refundMethod: data.refundMethod
    });

    return { returnId: returnDocRef.id, journalId: journalRef.id };
  });
}

/**
 * Records a billable Timesheet invoice into the unified `sales` collection + General Ledger.
 */
export async function recordServiceSaleInvoice(
  tenantId: string,
  data: {
    timesheetId: string;
    invoiceNumber: string;
    clientName: string;
    description: string;
    hours: number;
    hourlyRate: number;
    amount: number;
    notes?: string;
  },
  user: { id: string; email: string }
) {
  const totalAmount = Number(Number(data.amount || 0).toFixed(2));
  if (totalAmount <= 0) throw new Error('Invoice amount must be greater than zero.');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const arRes = await resolveAccountDoc(transaction, tenantId, '1100');
    let revRes: { ref: any; data: Account };
    try {
      revRes = await resolveAccountDoc(transaction, tenantId, '4100');
    } catch {
      revRes = await resolveAccountDoc(transaction, tenantId, '4000');
    }

    const tsRef = doc(db, `tenants/${tenantId}/timesheets`, data.timesheetId);
    const saleRef = doc(collection(db, `tenants/${tenantId}/sales`));
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));

    const lines: JournalLine[] = [
      {
        accountId: arRes.data.id,
        debit: totalAmount,
        credit: 0,
        description: `Accounts Receivable - ${data.clientName}`
      },
      {
        accountId: revRes.data.id,
        debit: 0,
        credit: totalAmount,
        description: `Service Income - ${data.description}`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${data.invoiceNumber}`,
      reference: data.invoiceNumber,
      description: `Service Invoice - ${data.clientName}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'timesheets',
      sourceId: saleRef.id,
      createdAt: serverTimestamp()
    });

    transaction.set(saleRef, {
      id: saleRef.id,
      invoiceNumber: data.invoiceNumber,
      customerName: data.clientName,
      date: serverTimestamp(),
      dueDate: new Date(Date.now() + 14 * 86400000),
      items: [
        {
          name: data.description,
          quantity: data.hours,
          price: data.hourlyRate,
          rate: data.hourlyRate,
          subtotal: totalAmount,
          amount: totalAmount
        }
      ],
      subtotal: totalAmount,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount,
      total: totalAmount,
      totalPaid: 0,
      amountPaid: 0,
      paidAmount: 0,
      amountDue: totalAmount,
      status: 'unpaid',
      paymentStatus: 'unpaid',
      paymentMethod: 'credit',
      journalEntryId: journalRef.id,
      notes: data.notes || '',
      sourceModule: 'timesheets',
      createdAt: serverTimestamp()
    });

    transaction.update(tsRef, {
      status: 'Invoiced',
      invoiceNumber: data.invoiceNumber,
      saleId: saleRef.id,
      updatedAt: serverTimestamp()
    });

    transaction.update(arRes.ref, { balance: increment(totalAmount), updatedAt: serverTimestamp() });
    const revInc = ['liability', 'equity', 'income', 'revenue'].includes(revRes.data.type) ? totalAmount : -totalAmount;
    transaction.update(revRes.ref, { balance: increment(revInc), updatedAt: serverTimestamp() });

    await logAuditAction(transaction, tenantId, user, 'TIMESHEET_INVOICED', {
      invoiceNumber: data.invoiceNumber,
      clientName: data.clientName,
      totalAmount
    });

    return { saleId: saleRef.id, journalId: journalRef.id };
  });
}

/**
 * Records a Subcontractor Progress Bill into the unified `purchases` collection + General Ledger.
 */
export async function recordContractorPurchaseBill(
  tenantId: string,
  data: {
    contractorId: string;
    contractorName: string;
    billNumber: string;
    description: string;
    amount: number;
    notes?: string;
  },
  user: { id: string; email: string }
) {
  const totalAmount = Number(Number(data.amount || 0).toFixed(2));
  if (totalAmount <= 0) throw new Error('Bill amount must be greater than zero.');

  return await runTransaction(db, async (transaction) => {
    await verifyPeriodLock(transaction, tenantId, new Date());

    const apRes = await resolveAccountDoc(transaction, tenantId, '2000');
    let expRes: { ref: any; data: Account };
    try {
      expRes = await resolveAccountDoc(transaction, tenantId, '5500');
    } catch {
      try {
        expRes = await resolveAccountDoc(transaction, tenantId, '5000');
      } catch {
        const expSnap = await getDocs(query(collection(db, `tenants/${tenantId}/accounts`), where('type', '==', 'expense'), limit(1)));
        if (expSnap.empty) throw new Error('No Expense account found in Chart of Accounts.');
        expRes = { ref: expSnap.docs[0].ref, data: { id: expSnap.docs[0].id, ...expSnap.docs[0].data() } as Account };
      }
    }

    const purchaseRef = doc(collection(db, `tenants/${tenantId}/purchases`));
    const journalRef = doc(collection(db, `tenants/${tenantId}/journalEntries`));

    const lines: JournalLine[] = [
      {
        accountId: expRes.data.id,
        debit: totalAmount,
        credit: 0,
        description: `Subcontractor Expense - ${data.contractorName}`
      },
      {
        accountId: apRes.data.id,
        debit: 0,
        credit: totalAmount,
        description: `Accounts Payable - ${data.contractorName}`
      }
    ];

    transaction.set(journalRef, {
      id: journalRef.id,
      date: serverTimestamp(),
      entryNumber: `JV-${data.billNumber}`,
      reference: data.billNumber,
      description: `Subcontractor Bill - ${data.contractorName}`,
      lines,
      status: 'posted',
      approvalStatus: 'approved',
      isAutoGenerated: true,
      sourceModule: 'contractors',
      sourceId: purchaseRef.id,
      createdAt: serverTimestamp()
    });

    transaction.set(purchaseRef, {
      id: purchaseRef.id,
      billNumber: data.billNumber,
      supplierName: data.contractorName,
      supplierId: data.contractorId,
      date: serverTimestamp(),
      dueDate: new Date(Date.now() + 30 * 86400000),
      items: [
        {
          productId: data.contractorId,
          name: data.description,
          quantity: 1,
          cost: totalAmount
        }
      ],
      subtotal: totalAmount,
      taxAmount: 0,
      totalAmount,
      total: totalAmount,
      totalPaid: 0,
      amountPaid: 0,
      amountDue: totalAmount,
      status: 'unpaid',
      paymentStatus: 'unpaid',
      paymentMethod: 'credit',
      journalEntryId: journalRef.id,
      notes: data.notes || '',
      sourceModule: 'contractors',
      createdAt: serverTimestamp()
    });

    const expInc = ['asset', 'expense'].includes(expRes.data.type) ? totalAmount : -totalAmount;
    transaction.update(expRes.ref, { balance: increment(expInc), updatedAt: serverTimestamp() });
    const apInc = ['liability', 'equity', 'income', 'revenue'].includes(apRes.data.type) ? totalAmount : -totalAmount;
    transaction.update(apRes.ref, { balance: increment(apInc), updatedAt: serverTimestamp() });

    await logAuditAction(transaction, tenantId, user, 'CONTRACTOR_BILL_RECORDED', {
      billNumber: data.billNumber,
      contractorName: data.contractorName,
      totalAmount
    });

    return { purchaseId: purchaseRef.id, journalId: journalRef.id };
  });
}

export async function resetTenantData(tenantId: string) {
  const collectionsToDelete = [
    'sales', 
    'purchases', 
    'expenses', 
    'journalEntries', 
    'purchaseOrders', 
    'stockMovements', 
    'auditLogs',
    'uniqueness'
  ];
  
  const safeBatch = new SafeBatch();

  // 1. Delete documents from transient transaction collections
  for (const colName of collectionsToDelete) {
    const colRef = collection(db, `tenants/${tenantId}/${colName}`);
    const snap = await getDocs(colRef);
    snap.docs.forEach(doc => {
      safeBatch.addDelete(doc.ref);
    });
  }

  // 2. Reset account balances to 0
  const accountsRef = collection(db, `tenants/${tenantId}/accounts`);
  const accountsSnap = await getDocs(accountsRef);
  accountsSnap.docs.forEach(doc => {
    safeBatch.addUpdate(doc.ref, {
      balance: 0,
      updatedAt: serverTimestamp()
    });
  });

  // 3. Reset product stock levels, cost, and costLayers is NOT done here
  // to preserve inventory products stock when deleting ledger.

  // 4. Reset contact balances (customers and suppliers) to 0
  const contactsRef = collection(db, `tenants/${tenantId}/contacts`);
  const contactsSnap = await getDocs(contactsRef);
  contactsSnap.docs.forEach(doc => {
    safeBatch.addUpdate(doc.ref, {
      balance: 0,
      updatedAt: serverTimestamp()
    });
  });

  // Commit all chunked batches
  await safeBatch.commit();
  return { ok: true };
}

export const recalculateAccountBalances = rebuildAccountBalances;
