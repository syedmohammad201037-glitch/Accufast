import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  Calendar,
  DollarSign,
  Package,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Printer,
  Trash2,
  ScanBarcode,
  ArrowRight,
  Filter,
  Eye,
  X,
  CreditCard,
  Building2,
  Users
} from 'lucide-react';
import { collection, doc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { recordStockMovement } from '../../lib/inventory-engine';
import { useAuthStore } from '../../store/useAuthStore';
import { useReturnStore } from '../../store/useReturnStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useContactStore } from '../../store/useContactStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import type { SalesReturn, ReturnItem, Product } from '../../types';
import { formatCurrency, toDate } from '../../lib/utils';
import { ChartCard, GroupedBarChart, DoughnutChart, HorizontalBarChart, monthlySeries, sumBy, C } from '../../components/charts';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';

import ScrollArrows from '../../components/ScrollArrows';
export default function SalesReturns() {
  const { tenant, user } = useAuthStore();
  const { salesReturns, subscribeSalesReturns, loadingSalesReturns } = useReturnStore();
  const { products } = useInventoryStore();
  const { contacts } = useContactStore();
  const { sales } = useSalesStore();
  const { accounts } = useAccountingStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState<SalesReturn | null>(null);

  // Form State for New Return
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [refundMethod, setRefundMethod] = useState<'cash' | 'bank' | 'store_credit' | 'customer_balance'>('cash');
  const [restockInventory, setRestockInventory] = useState(true);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      const unsub = subscribeSalesReturns(tenant.id);
      return () => unsub();
    }
  }, [tenant?.id, subscribeSalesReturns]);

  // Add Item to Return list
  const handleAddItem = (prod: Product) => {
    const existingIndex = returnItems.findIndex((item) => item.productId === prod.id);
    if (existingIndex > -1) {
      const updated = [...returnItems];
      updated[existingIndex].quantity += 1;
      updated[existingIndex].subtotal = updated[existingIndex].quantity * updated[existingIndex].unitPrice;
      setReturnItems(updated);
    } else {
      const price = prod.price || 0;
      setReturnItems([
        ...returnItems,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          barcode: prod.barcode,
          quantity: 1,
          unitPrice: price,
          costPrice: prod.cost || 0,
          subtotal: price,
          reason: 'customer_changed_mind',
          condition: 'good_restock'
        }
      ]);
    }
  };

  const updateItemQty = (index: number, delta: number) => {
    const updated = [...returnItems];
    const newQty = Math.max(1, updated[index].quantity + delta);
    updated[index].quantity = newQty;
    updated[index].subtotal = newQty * updated[index].unitPrice;
    setReturnItems(updated);
  };

  const updateItemReason = (index: number, reason: any) => {
    const updated = [...returnItems];
    updated[index].reason = reason;
    setReturnItems(updated);
  };

  const removeItem = (index: number) => {
    setReturnItems(returnItems.filter((_, i) => i !== index));
  };

  const totalRefundAmount = returnItems.reduce((sum, it) => sum + it.subtotal, 0);

  // Submit New Sales Return
  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || returnItems.length === 0) return;

    setIsSubmitting(true);
    try {
      const returnNumber = `SR-${Date.now().toString().slice(-6)}`;
      const newReturn: Omit<SalesReturn, 'id'> = {
        returnNumber,
        date: new Date(),
        customerId: customerId || undefined,
        customerName: customerName || 'Walk-in Customer',
        originalInvoiceNumber: invoiceNumber || undefined,
        items: returnItems,
        subtotal: totalRefundAmount,
        taxAmount: 0,
        totalRefundAmount,
        refundMethod,
        refundStatus: 'completed',
        restockInventory,
        notes: notes || undefined,
        createdAt: serverTimestamp()
      };

      // Atomic transaction: Save Return document, update product stock, and record stock movement
      await runTransaction(db, async (transaction) => {
        const returnDocRef = doc(collection(db, `tenants/${tenant.id}/salesReturns`));
        
        // 1. Reads
        const productSnapshots: Record<string, { ref: any; data: Product }> = {};
        if (restockInventory) {
          for (const it of returnItems) {
            if (it.productId && it.condition !== 'damaged_scrap' && !productSnapshots[it.productId]) {
              const prodRef = doc(db, `tenants/${tenant.id}/products`, it.productId);
              const prodSnap = await transaction.get(prodRef);
              if (prodSnap.exists()) {
                productSnapshots[it.productId] = { ref: prodRef, data: prodSnap.data() as Product };
              }
            }
          }
        }

        // 2. Writes
        transaction.set(returnDocRef, {
          ...newReturn,
          id: returnDocRef.id
        });

        if (restockInventory) {
          for (const it of returnItems) {
            if (it.productId && it.condition !== 'damaged_scrap') {
              const prod = productSnapshots[it.productId];
              if (prod) {
                const prodData = prod.data;
                const multiplier = (it as any).unitMultiplier || (prodData as any).unitMultiplier || 1;
                const baseQty = (it as any).baseQuantity !== undefined 
                  ? Number((it as any).baseQuantity) 
                  : Number((it.quantity * multiplier).toFixed(4));
                const currentStock = prodData.stockLevel || 0;
                const newStock = currentStock + baseQty;

                transaction.update(prod.ref, {
                  stockLevel: newStock,
                  updatedAt: serverTimestamp()
                });

                await recordStockMovement(transaction, tenant.id, {
                  productId: it.productId,
                  type: 'return',
                  quantity: baseQty,
                  unitCost: it.costPrice || prodData.cost || 0,
                  referenceId: returnDocRef.id,
                  reason: `Sales Return: ${it.reason || 'Restock'}`,
                  userId: user?.uid || 'system',
                  previousStock: currentStock,
                  newStock,
                  skipProductStockUpdate: true
                }, { ...prodData, stockLevel: newStock });
              }
            }
          }
        }
      });

      // Reset form
      setModalOpen(false);
      setReturnItems([]);
      setCustomerId('');
      setCustomerName('');
      setInvoiceNumber('');
      setNotes('');
    } catch (err) {
      console.error('Failed to process sales return:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReturns = salesReturns.filter((r) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      r.returnNumber.toLowerCase().includes(q) ||
      (r.customerName && r.customerName.toLowerCase().includes(q)) ||
      (r.originalInvoiceNumber && r.originalInvoiceNumber.toLowerCase().includes(q))
    );
  });

  const totalReturnsSum = salesReturns.reduce((sum, r) => sum + (r.totalRefundAmount || 0), 0);
  const totalItemsReturned = salesReturns.reduce(
    (sum, r) => sum + (r.items?.reduce((itemSum, i) => itemSum + (i.quantity || 0), 0) || 0),
    0
  );

  const srCharts = useMemo(() => {
    const live = salesReturns.filter((r: any) => !r.isDeleted);
    return {
      trend: monthlySeries(live, (r: any) => toDate(r.date), (r: any) => ({ Refunds: r.totalRefundAmount })),
      method: sumBy(live, (r: any) => String(r.refundMethod || 'other').replace('_', ' '), (r: any) => r.totalRefundAmount, 5),
      customers: sumBy(live, (r: any) => r.customerName || 'Walk-in', (r: any) => r.totalRefundAmount, 6),
    };
  }, [salesReturns]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-8 py-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-normal text-text-main tracking-tight">
            Sales Returns &amp; Credit Notes
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Process customer returns, issue refunds, adjust inventory stock, and log audit notes
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 bg-text-main text-bg-main rounded-lg text-xs font-bold transition-all flex items-center gap-2 shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Item Return</span>
          </button>
        </div>
      </div>

      {srCharts.trend.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Refunds by Month" subtitle="Sales returns value" badge="Bars">
            <GroupedBarChart data={srCharts.trend} legend={false} series={[{ key: 'Refunds', color: C.rose }]} />
          </ChartCard>
          <ChartCard title="Refund Method" subtitle="How customers are refunded" badge="Doughnut">
            <DoughnutChart data={srCharts.method} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Top Returning Customers" subtitle="By refund value" badge="Ranked">
            <HorizontalBarChart data={srCharts.customers} yWidth={100} />
          </ChartCard>
        </div>
      )}

      {/* Summary KPI Boxes (Soft Tints) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal uppercase tracking-wider text-text-muted">
            Total Refunded Value
          </span>
          <p className="text-2xl font-normal text-text-main font-mono mt-1">
            {formatCurrency(totalReturnsSum, tenant?.currency || 'PKR')}
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Across {salesReturns.length} return receipts
          </span>
        </div>

        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal uppercase tracking-wider text-text-muted">
            Items Returned
          </span>
          <p className="text-2xl font-normal text-text-main font-mono mt-1">
            {totalItemsReturned} Units
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Restocked or audited
          </span>
        </div>

        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal uppercase tracking-wider text-text-muted">
            Inventory Sync Status
          </span>
          <p className="text-2xl font-normal text-text-main mt-1">
            Real-Time
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Automatic stock increment on approved returns
          </span>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search return #, customer name, invoice..."
            className="w-full pl-10 pr-4 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary transition-colors"
          />
        </div>
      </div>

      {/* Returns List Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt/50 border-b border-border-subtle text-[11px] uppercase tracking-wider text-text-muted font-bold">
              <tr>
                <th className="p-4">Return #</th>
                <th className="p-4">Date</th>
                <th className="p-4">Customer</th>
                <th className="p-4">Invoice Ref</th>
                <th className="p-4">Items</th>
                <th className="p-4">Refund Method</th>
                <th className="p-4 text-right">Amount</th>
                <th className="p-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredReturns.length > 0 ? (
                filteredReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="p-4 font-mono font-bold text-text-main">
                      {ret.returnNumber}
                    </td>
                    <td className="p-4 text-text-muted font-mono">
                      {toDate(ret.date).toLocaleDateString()}
                    </td>
                    <td className="p-4 font-bold text-text-main">
                      {ret.customerName || 'Walk-in Customer'}
                    </td>
                    <td className="p-4 font-mono text-text-muted">
                      {ret.originalInvoiceNumber || 'Direct Return'}
                    </td>
                    <td className="p-4 text-text-muted">
                      {ret.items?.length || 0} items
                    </td>
                    <td className="p-4">
                      <span className="capitalize px-2 py-0.5 rounded-full text-[10px] font-bold bg-bg-alt text-text-main border border-border-subtle">
                        {ret.refundMethod.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-4 text-right font-mono font-bold text-text-main">
                      {formatCurrency(ret.totalRefundAmount, tenant?.currency || 'PKR')}
                    </td>
                    <td className="p-4 text-center">
                      <button
                        onClick={() => setSelectedReturn(ret)}
                        className="p-1.5 rounded-lg hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors cursor-pointer"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-text-muted">
                    No sales returns found. Click "New Item Return" to process a return.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* New Sales Return Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-bg-card rounded-3xl border border-border-subtle shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center">
                  <RotateCcw className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-lg font-medium text-text-main">
                    Process Item Return &amp; Refund
                  </h3>
                  <p className="text-xs text-text-muted">Issue customer credit and restore stock</p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-bg-alt"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleSubmitReturn} className="p-6 space-y-5 overflow-y-auto flex-1">
              
              {/* Customer & Invoice Inputs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-text-main mb-1.5 block uppercase tracking-wider">
                    Customer Name / Contact
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Walk-in or customer name..."
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main focus:border-brand-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-text-main mb-1.5 block uppercase tracking-wider">
                    Original Invoice # (Optional)
                  </label>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    placeholder="e.g. INV-2026-001"
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary"
                  />
                </div>
              </div>

              {/* Item Selector & Barcode Scan trigger */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-text-main uppercase tracking-wider">
                    Items Being Returned
                  </label>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="px-3 py-1.5 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <ScanBarcode className="w-3.5 h-3.5" />
                    <span>Scan Item Barcode</span>
                  </button>
                </div>

                {/* Quick Add Product Dropdown */}
                <select
                  onChange={(e) => {
                    const prod = products.find((p) => p.id === e.target.value);
                    if (prod) handleAddItem(prod);
                    e.target.value = '';
                  }}
                  defaultValue=""
                  className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main focus:border-brand-primary"
                >
                  <option value="" disabled>
                    Select product to return from catalog...
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatCurrency(p.price || 0, tenant?.currency || 'PKR')} (Barcode: {p.barcode || 'N/A'})
                    </option>
                  ))}
                </select>

                {/* Return Items List */}
                <div className="border border-border-subtle rounded-2xl overflow-hidden divide-y divide-border-subtle bg-bg-card">
                  {returnItems.length > 0 ? (
                    returnItems.map((item, idx) => (
                      <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-text-main">{item.name}</p>
                          <p className="text-[11px] font-mono text-text-muted">
                            Rate: {formatCurrency(item.unitPrice, tenant?.currency || 'PKR')}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Reason */}
                          <select
                            value={item.reason}
                            onChange={(e) => updateItemReason(idx, e.target.value)}
                            className="text-[11px] bg-bg-alt border border-border-subtle rounded-lg px-2 py-1 text-text-main"
                          >
                            <option value="customer_changed_mind">Changed Mind</option>
                            <option value="defective">Defective</option>
                            <option value="damaged">Damaged</option>
                            <option value="wrong_item">Wrong Item</option>
                            <option value="expired">Expired</option>
                          </select>

                          {/* Qty controls */}
                          <div className="flex items-center gap-1.5 bg-bg-alt rounded-lg p-1 border border-border-subtle">
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, -1)}
                              className="w-6 h-6 rounded bg-bg-card flex items-center justify-center text-text-main font-bold"
                            >
                              -
                            </button>
                            <span className="w-6 text-center font-mono font-bold text-xs">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, 1)}
                              className="w-6 h-6 rounded bg-bg-card flex items-center justify-center text-text-main font-bold"
                            >
                              +
                            </button>
                          </div>

                          <span className="w-20 text-right font-mono font-bold text-xs text-text-main">
                            {formatCurrency(item.subtotal, tenant?.currency || 'PKR')}
                          </span>

                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center text-xs text-text-muted">
                      No items added yet. Click "Scan Item Barcode" or select from catalog above.
                    </div>
                  )}
                </div>
              </div>

              {/* Refund Method & Restock Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="text-xs font-bold text-text-main mb-1.5 block uppercase tracking-wider">
                    Refund Payout Method
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as any)}
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main"
                  >
                    <option value="cash">Cash Out of Register</option>
                    <option value="bank">Bank Transfer</option>
                    <option value="store_credit">Store Credit Voucher</option>
                    <option value="customer_balance">Deduct Customer Balance</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 pt-6">
                  <input
                    type="checkbox"
                    id="restockCheck"
                    checked={restockInventory}
                    onChange={(e) => setRestockInventory(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-primary"
                  />
                  <label htmlFor="restockCheck" className="text-xs font-bold text-text-main cursor-pointer">
                    Restock units into Inventory
                  </label>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs font-bold text-text-main mb-1.5 block uppercase tracking-wider">
                  Audit / Reason Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional details regarding the return..."
                  rows={2}
                  className="w-full px-3.5 py-2 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>

              {/* Submit Buttons */}
              <div className="pt-4 border-t border-border-subtle flex items-center justify-between">
                <div>
                  <span className="text-xs text-text-muted">Total Refund: </span>
                  <span className="text-base font-normal font-mono text-text-main ml-1">
                    {formatCurrency(totalRefundAmount, tenant?.currency || 'PKR')}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-border-subtle text-xs font-bold hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || returnItems.length === 0}
                    className="px-6 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-bold hover:bg-brand-primary/90 transition-colors disabled:opacity-40"
                  >
                    {isSubmitting ? 'Processing...' : 'Complete Return'}
                  </button>
                </div>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* Barcode Scanner Modal Integration */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={(code, prod) => {
          if (prod) {
            handleAddItem(prod);
          }
        }}
        title="Scan Return Item"
        subtitle="Point camera at product barcode to add to return list"
        allowContinuous={true}
      />
    </div>
  );
}
