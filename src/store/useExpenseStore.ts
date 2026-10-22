import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { toDate } from '../lib/utils';

interface Expense {
  id: string;
  description: string;
  amount: number;
  expenseAccountId: string;
  paymentAccountId: string;
  date: any;
  isDeleted?: boolean;
  deletedAt?: any;
}

interface ExpenseState {
  expenses: Expense[];
  subscribeExpenses: (tenantId: string) => () => void;
}

export const useExpenseStore = create<ExpenseState>((set) => ({
  expenses: [],
  subscribeExpenses: (tenantId) => {
    const path = `tenants/${tenantId}/expenses`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const expenses = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as any))
        .filter(exp => !exp.isDeleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ expenses });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
}));
