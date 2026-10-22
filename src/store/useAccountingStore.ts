import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  where,
  setDoc,
  doc,
  writeBatch,
  serverTimestamp,
  getDocs
} from 'firebase/firestore';
import { AccountType } from '../types';
import type { Account, JournalEntry } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { deduplicateAccounts } from '../lib/account-utils';

interface AccountingState {
  accounts: Account[];
  entries: JournalEntry[];
  loading: boolean;
  subscribeAccounts: (tenantId: string) => () => void;
  subscribeEntries: (tenantId: string) => () => void;
  setupDefaultAccounts: (tenantId: string) => Promise<void>;
  ensureMandatoryAccounts: (tenantId: string) => Promise<void>;
}

export const useAccountingStore = create<AccountingState>((set, get) => ({
  accounts: [],
  entries: [],
  loading: false,

  subscribeAccounts: (tenantId) => {
    const path = `tenants/${tenantId}/accounts`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const rawAccounts = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Account))
        .filter(a => !a.isDeleted && !(a as any).deleted);
      const accounts = deduplicateAccounts(rawAccounts);
      set({ accounts });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },

  subscribeEntries: (tenantId) => {
    const path = `tenants/${tenantId}/journalEntries`;
    const q = query(collection(db, path), where("isDeleted", "==", false));
    return onSnapshot(collection(db, path), (snapshot) => {
      // We process locally to handle older records without the isDeleted flag
      const entries = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as JournalEntry))
        .filter(e => !e.isDeleted);
      set({ entries });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },

  ensureMandatoryAccounts: async (tenantId) => {
    if (!tenantId) return;
    try {
      let currentAccounts = get().accounts;
      if (!currentAccounts || currentAccounts.length === 0) {
        const snap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
        currentAccounts = snap.docs
          .map(d => ({ id: d.id, ...d.data() } as Account))
          .filter(a => !a.isDeleted && !(a as any).deleted);
      }

      const batch = writeBatch(db);
      let hasChanges = false;

      const mandatory = [
        { code: '1001', name: 'Cash in Hand', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1100', name: 'Accounts Receivable', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1200', name: 'Inventory', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1210', name: 'Opening Inventory', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true, description: 'Baseline Opening Stock Value' },
        { code: '2000', name: 'Accounts Payable', type: AccountType.LIABILITY, balance: 0, isSystem: true },
        { code: '3000', name: 'Owner Capital', type: AccountType.EQUITY, balance: 0, isSystem: true },
        { code: '3010', name: 'Opening Balance Equity', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Opening Balance Offset & Reconciliation' },
        { code: '3020', name: 'Additional Capital', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Additional Owner Capital Injections' },
        { code: '3100', name: 'Drawings', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Owner Personal Withdrawals' },
        { code: '3200', name: 'Retained Earnings', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Prior Years Accumulated Profits' },
        { code: '4000', name: 'Sales', type: AccountType.INCOME, balance: 0, isSystem: true },
        { code: '5000', name: 'Rent Expense', type: AccountType.EXPENSE, balance: 0 },
        { code: '5500', name: 'Cost of Goods Sold', type: AccountType.EXPENSE, balance: 0, isSystem: true },
        { code: '5600', name: 'Foreign Exchange Gain/Loss', type: AccountType.EXPENSE, balance: 0, isSystem: true },
      ];

      mandatory.forEach(m => {
        const exists = currentAccounts.find(a => 
          a.code === m.code || 
          a.name.toLowerCase().trim() === m.name.toLowerCase().trim()
        );
        if (!exists) {
          const accRef = doc(db, 'tenants', tenantId, 'accounts', m.code);
          batch.set(accRef, { ...m, id: m.code, tenantId, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
          hasChanges = true;
        }
      });

      if (hasChanges) {
        await batch.commit();
      }
    } catch (error) {
      console.warn("Failed to ensure mandatory accounts:", error);
    }
  },

  setupDefaultAccounts: async (tenantId) => {
    if (!tenantId) return;
    try {
      // Guard: If accounts already exist, do NOT inject or duplicate default accounts!
      const existingSnap = await getDocs(collection(db, `tenants/${tenantId}/accounts`));
      if (!existingSnap.empty) {
        return;
      }

      // Initializing with "Real Hierarchy (Production Level)" only if empty
      const batch = writeBatch(db);
      const defaults = [
        // ASSETS
        { code: '1001', name: 'Cash in Hand', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1010', name: 'Main Bank Account', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0 },
        { code: '1100', name: 'Accounts Receivable', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1200', name: 'Inventory', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true },
        { code: '1210', name: 'Opening Inventory', type: AccountType.ASSET, assetClass: 'current' as const, balance: 0, isSystem: true, description: 'Baseline Opening Stock Value' },
        { code: '1500', name: 'Fixed Assets', type: AccountType.ASSET, assetClass: 'other' as const, balance: 0, isSystem: true },
        { code: '1510', name: 'Accumulated Depreciation', type: AccountType.ASSET, assetClass: 'other' as const, balance: 0, isSystem: true, description: 'Contra-Asset: Accumulated Depreciation' },

        // LIABILITIES
        { code: '2000', name: 'Accounts Payable', type: AccountType.LIABILITY, balance: 0, isSystem: true },
        { code: '2100', name: 'Loans', type: AccountType.LIABILITY, balance: 0 },
        { code: '2150', name: 'Payroll Taxes & Deductions Payable', type: AccountType.LIABILITY, balance: 0, isSystem: true, description: 'Employee Tax and Benefit Deductions' },
        { code: '2200', name: 'Taxes Payable', type: AccountType.LIABILITY, balance: 0 },

        // EQUITY
        { code: '3000', name: 'Owner Capital', type: AccountType.EQUITY, balance: 0, isSystem: true },
        { code: '3010', name: 'Opening Balance Equity', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Opening Balance Offset & Reconciliation' },
        { code: '3020', name: 'Additional Capital', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Additional Owner Capital Injections' },
        { code: '3100', name: 'Drawings', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Owner Personal Withdrawals' },
        { code: '3200', name: 'Retained Earnings', type: AccountType.EQUITY, balance: 0, isSystem: true, description: 'Prior Years Accumulated Profits' },

        // INCOME
        { code: '4000', name: 'Sales', type: AccountType.INCOME, balance: 0, isSystem: true },
        { code: '4100', name: 'Service Income', type: AccountType.INCOME, balance: 0 },

        // EXPENSES
        { code: '5000', name: 'Rent', type: AccountType.EXPENSE, balance: 0 },
        { code: '5100', name: 'Salary', type: AccountType.EXPENSE, balance: 0 },
        { code: '5150', name: 'Depreciation Expense', type: AccountType.EXPENSE, balance: 0, isSystem: true, description: 'Fixed Asset Depreciation' },
        { code: '5200', name: 'Electricity', type: AccountType.EXPENSE, balance: 0 },
        { code: '5300', name: 'Internet', type: AccountType.EXPENSE, balance: 0 },
        { code: '5500', name: 'Cost of Goods Sold', type: AccountType.EXPENSE, balance: 0, isSystem: true },
        { code: '5600', name: 'Foreign Exchange Gain/Loss', type: AccountType.EXPENSE, balance: 0, isSystem: true },
        { code: '5700', name: 'Gain/Loss on Asset Disposal', type: AccountType.EXPENSE, balance: 0, isSystem: true, description: 'Net Gain or Loss on Fixed Asset Disposal' },
      ];

      defaults.forEach(acc => {
        const accRef = doc(db, 'tenants', tenantId, 'accounts', acc.code);
        batch.set(accRef, { ...acc, id: acc.code, tenantId, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }, { merge: true });
      });

      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}/accounts (batch)`);
    }
  }
}));
