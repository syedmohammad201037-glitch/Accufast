import { 
  collection, 
  doc, 
  serverTimestamp,
  increment,
  addDoc
} from 'firebase/firestore';
import { db } from './firebase';
import type { StockMovement, Product, Tenant, Account } from '../types';

/**
 * Record a stock movement with associated accounting entry if needed.
 * This is meant to be called WITHIN a transaction.
 * IMPORTANT: To avoid "read after write" errors in transactions, 
 * you MUST provide 'productData' if this is called after any other write in the transaction.
 */
export async function recordStockMovement(
  transaction: any,
  tenantId: string,
  params: {
    productId: string,
    type: StockMovement['type'],
    quantity: number, // Positive for in, negative for out (in base units)
    unitCost: number,
    referenceId: string,
    reason?: string,
    journalEntryId?: string,
    userId: string,
    unit?: string,
    previousStock?: number,
    newStock?: number,
    skipProductStockUpdate?: boolean // Set to true if caller atomically updated product doc with stockLevel/cost
  },
  productData?: Product // Optional: Provide to avoid extra read
) {
  const productRef = doc(db, `tenants/${tenantId}/products`, params.productId);
  
  let product: Product | null = null;
  let previousStock = 0;
  let newStock = 0;

  if (params.previousStock !== undefined && params.newStock !== undefined) {
    previousStock = params.previousStock;
    newStock = params.newStock;
  } else if (productData) {
    product = productData;
    if (params.skipProductStockUpdate) {
      newStock = product.stockLevel || 0;
      previousStock = newStock - params.quantity;
    } else {
      previousStock = product.stockLevel || 0;
      newStock = previousStock + params.quantity;
    }
  } else {
    const productSnap = await transaction.get(productRef);
    if (!productSnap.exists()) throw new Error('Product not found');
    product = productSnap.data() as Product;
    previousStock = product.stockLevel || 0;
    newStock = previousStock + params.quantity;
  }
  
  const totalValue = params.unitCost * params.quantity;

  // Security: Prevent stock deficits for sales if not skipProductStockUpdate
  if (params.type === 'sale' && newStock < 0 && !params.skipProductStockUpdate) {
    const pName = product?.name || params.productId;
    throw new Error(`Inventory Insufficiency: ${pName} (Available: ${previousStock}, Requested: ${Math.abs(params.quantity)})`);
  }

  // 1. Update Product Stock Level (only if caller has not already updated it)
  if (!params.skipProductStockUpdate) {
    transaction.update(productRef, {
      stockLevel: newStock,
      updatedAt: serverTimestamp()
    });
  }

  // 2. Create Movement Record
  const movementRef = doc(collection(db, `tenants/${tenantId}/stockMovements`));
  transaction.set(movementRef, {
    productId: params.productId,
    type: params.type,
    quantity: params.quantity,
    previousStock,
    newStock,
    unitCost: params.unitCost,
    totalValue,
    referenceId: params.referenceId,
    journalEntryId: params.journalEntryId || null,
    reason: params.reason || '',
    userId: params.userId,
    unit: params.unit || null,
    date: serverTimestamp()
  });

  return movementRef.id;
}

/**
 * Handle Stock Adjustment (Damage, Loss, Initial)
 * Routes directly to the canonical atomic accounting engine to ensure
 * atomic FIFO/WAC depletion, stock updates, GL journal posting, and audit logging.
 */
export async function processStockAdjustment(
  tenantId: string,
  adjustment: {
    productId: string,
    quantity: number, // positive for found, negative for lost/damaged
    reason: string,
    adjustmentAccountId: string, // Income or Expense account for the adjustment
    inventoryAccountId: string
  },
  user: { id: string, email: string, role?: string }
) {
  const { recordStockAdjustment } = await import('./accounting-engine');
  return await recordStockAdjustment(tenantId, adjustment, user);
}
