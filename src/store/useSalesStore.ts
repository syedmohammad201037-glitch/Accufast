import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot
} from 'firebase/firestore';
import type { Sale } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { toDate } from '../lib/utils';

interface SalesState {
  sales: Sale[];
  loading: boolean;
  subscribeSales: (tenantId: string) => () => void;
}

export const useSalesStore = create<SalesState>((set) => ({
  sales: [],
  loading: false,

  subscribeSales: (tenantId) => {
    const path = `tenants/${tenantId}/sales`;
    const q = query(collection(db, path));
    set({ loading: true });
    return onSnapshot(q, (snapshot) => {
      const sales = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Sale))
        .filter(s => !s.isDeleted && !s.deleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ sales, loading: false });
    }, (error) => {
      set({ loading: false });
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
}));
