import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, onSnapshot, orderBy, limit } from 'firebase/firestore';
import type { Product, SaleItem, StockMovement } from '../types';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';

interface InventoryState {
  products: Product[];
  movements: StockMovement[];
  subscribeProducts: (tenantId: string) => () => void;
  subscribeMovements: (tenantId: string) => () => void;
}

export const useInventoryStore = create<InventoryState>((set) => ({
  products: [],
  movements: [],
  subscribeProducts: (tenantId) => {
    const path = `tenants/${tenantId}/products`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const products = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Product))
        .filter(p => !p.isDeleted);
      set({ products });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  },
  subscribeMovements: (tenantId) => {
    const path = `tenants/${tenantId}/stockMovements`;
    const q = query(collection(db, path));
    return onSnapshot(q, (snapshot) => {
      const movements = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as StockMovement))
        .sort((a, b) => {
          const dA = a.date ? new Date((a.date as any).iso || (a.date as any).seconds * 1000 || a.date).getTime() : 0;
          const dB = b.date ? new Date((b.date as any).iso || (b.date as any).seconds * 1000 || b.date).getTime() : 0;
          return dB - dA;
        });
      set({ movements });
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    });
  }
}));

interface POSState {
  cart: SaleItem[];
  addToCart: (product: Product, selectedUnit?: string, unitMultiplier?: number, unitPrice?: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, qty: number) => void;
  updateItemUnit: (productId: string, unit: string, unitMultiplier: number, price: number) => void;
  clearCart: () => void;
}

export const usePOSStore = create<POSState>((set) => ({
  cart: [],
  addToCart: (product, selectedUnit, unitMultiplier = 1, unitPrice) => set((state) => {
    const unit = selectedUnit || product.unit || 'pc';
    const price = unitPrice !== undefined ? unitPrice : product.price;
    const existingIndex = state.cart.findIndex(item => item.productId === product.id && (item.unit || 'pc') === unit);
    
    if (existingIndex >= 0) {
      const updatedCart = [...state.cart];
      const existing = updatedCart[existingIndex];
      const newQty = Number((existing.quantity + 1).toFixed(3));
      const subtotal = Number((newQty * existing.price).toFixed(2));
      const baseQty = Number((newQty * (existing.unitMultiplier || 1)).toFixed(3));
      
      updatedCart[existingIndex] = {
        ...existing,
        quantity: newQty,
        subtotal,
        baseQuantity: baseQty
      };
      return { cart: updatedCart };
    }

    const baseQuantity = Number((1 * unitMultiplier).toFixed(3));
    return {
      cart: [
        ...state.cart,
        {
          productId: product.id,
          name: product.name,
          quantity: 1,
          price,
          subtotal: price,
          unit,
          unitMultiplier,
          baseQuantity
        }
      ]
    };
  }),
  removeFromCart: (productId) => set((state) => ({
    cart: state.cart.filter(item => item.productId !== productId)
  })),
  updateQuantity: (productId, qty) => set((state) => ({
    cart: state.cart.map(item => {
      if (item.productId === productId) {
        const safeQty = Math.max(0.001, Number(qty) || 0);
        const mult = item.unitMultiplier || 1;
        return {
          ...item,
          quantity: safeQty,
          subtotal: Number((safeQty * item.price).toFixed(2)),
          baseQuantity: Number((safeQty * mult).toFixed(3))
        };
      }
      return item;
    })
  })),
  updateItemUnit: (productId, unit, unitMultiplier, price) => set((state) => ({
    cart: state.cart.map(item => {
      if (item.productId === productId) {
        const mult = unitMultiplier || 1;
        const newPrice = price;
        const subtotal = Number((item.quantity * newPrice).toFixed(2));
        const baseQuantity = Number((item.quantity * mult).toFixed(3));
        return {
          ...item,
          unit,
          unitMultiplier: mult,
          price: newPrice,
          subtotal,
          baseQuantity
        };
      }
      return item;
    })
  })),
  clearCart: () => set({ cart: [] })
}));
