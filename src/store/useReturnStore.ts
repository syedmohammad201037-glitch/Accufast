import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot 
} from 'firebase/firestore';
import type { SalesReturn, PurchaseReturn } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { toDate } from '../lib/utils';

interface ReturnState {
  salesReturns: SalesReturn[];
  purchaseReturns: PurchaseReturn[];
  loadingSalesReturns: boolean;
  loadingPurchaseReturns: boolean;
  subscribeSalesReturns: (tenantId: string) => () => void;
  subscribePurchaseReturns: (tenantId: string) => () => void;
}

export const useReturnStore = create<ReturnState>((set) => ({
  salesReturns: [],
  purchaseReturns: [],
  loadingSalesReturns: false,
  loadingPurchaseReturns: false,

  subscribeSalesReturns: (tenantId) => {
    const path = `tenants/${tenantId}/salesReturns`;
    const q = query(collection(db, path));
    set({ loadingSalesReturns: true });
    return onSnapshot(q, (snapshot) => {
      const salesReturns = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as SalesReturn))
        .filter(sr => !sr.isDeleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ salesReturns, loadingSalesReturns: false });
    }, (error) => {
      set({ loadingSalesReturns: false });
      handleFirestoreError(error, OperationType.GET, path);
    });
  },

  subscribePurchaseReturns: (tenantId) => {
    const path = `tenants/${tenantId}/purchaseReturns`;
    const q = query(collection(db, path));
    set({ loadingPurchaseReturns: true });
    return onSnapshot(q, (snapshot) => {
      const purchaseReturns = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as PurchaseReturn))
        .filter(pr => !pr.isDeleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ purchaseReturns, loadingPurchaseReturns: false });
    }, (error) => {
      set({ loadingPurchaseReturns: false });
      handleFirestoreError(error, OperationType.GET, path);
    });
  }
}));
