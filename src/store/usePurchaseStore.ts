import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { toDate } from '../lib/utils';

export interface PurchaseOrderItem {
  productId: string;
  name: string;
  quantity: number;
  cost: number;
  subtotal: number;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  date: any;
  supplierId: string;
  status: 'draft' | 'sent' | 'billed' | 'cancelled';
  items: PurchaseOrderItem[];
  totalAmount: number;
  notes?: string;
}

interface PurchaseState {
  purchaseOrders: PurchaseOrder[];
  purchases: any[];
  subscribePurchaseOrders: (tenantId: string) => () => void;
  subscribePurchases: (tenantId: string) => () => void;
}

export const usePurchaseStore = create<PurchaseState>((set) => ({
  purchaseOrders: [],
  purchases: [],
  subscribePurchaseOrders: (tenantId) => {
    const path = `tenants/${tenantId}/purchaseOrders`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const purchaseOrders = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as any))
        .filter(po => !po.isDeleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ purchaseOrders });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
  subscribePurchases: (tenantId) => {
    const path = `tenants/${tenantId}/purchases`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const purchases = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as any))
        .filter(p => !p.isDeleted)
        .sort((a, b) => toDate(b.date).getTime() - toDate(a.date).getTime());
      set({ purchases });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
}));
