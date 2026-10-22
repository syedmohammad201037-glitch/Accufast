import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  Boxes, 
  Plus, 
  Search, 
  Filter, 
  Calendar, 
  CheckCircle2, 
  AlertTriangle, 
  FileText, 
  Trash2, 
  Edit, 
  DollarSign, 
  Building2, 
  ShieldCheck, 
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Download
} from 'lucide-react';
import { collection, query, onSnapshot, setDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import type { StockAdjustment, Product } from '../../types';
import { format } from 'date-fns';
import { cn, formatCurrency, toDate } from '../../lib/utils';
import { exportToExcelXLSX } from '../../lib/export-utils';
import { recordStockAdjustment } from '../../lib/accounting-engine';

import ScrollArrows from '../../components/ScrollArrows';
export default function StockAdjustments() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();

  const [adjustments, setAdjustments] = useState<StockAdjustment[]>([]);
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [adjReason, setAdjReason] = useState<StockAdjustment['reason']>('audit_discrepancy');
  const [adjNotes, setAdjNotes] = useState('');
  const [adjItems, setAdjItems] = useState<Array<{
    productId: string;
    productName: string;
    sku: string;
    systemQuantity: number;
    countedQuantity: number;
    difference: number;
    unitCost: number;
    totalCostImpact: number;
  }>>([]);

  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = subscribeProducts(tenant.id);
    const u3 = subscribeAccounts(tenant.id);

    const wQ = query(collection(db, 'tenants', tenant.id, 'warehouses'));
    const unsubW = onSnapshot(wQ, (snap) => {
      const list: { id: string; name: string }[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, name: (d.data() as any).name || 'Warehouse' });
      });
      setWarehouses(list);
    });

    const q = query(collection(db, 'tenants', tenant.id, 'stock_adjustments'));
    const unsub = onSnapshot(q, (snap) => {
      const list: StockAdjustment[] = [];
      snap.forEach((doc) => {
        list.push({ id: doc.id, ...doc.data() } as StockAdjustment);
      });
      setAdjustments(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
    });

    return () => {
      u1?.();
      u3?.();
      unsubW();
      unsub();
    };
  }, [tenant?.id]);

  const handleAddLine = (productId: string) => {
    const product = products.find(p => p.id === productId);
    if (!product) return;
    if (adjItems.some(i => i.productId === productId)) {
      addToast?.('Product already added to list', 'info');
      return;
    }

    const sysQty = product.stockLevel || (product as any).stock || 0;
    const cost = product.cost || (product as any).costPrice || 0;

    setAdjItems(prev => [
      ...prev,
      {
        productId: product.id,
        productName: product.name,
        sku: product.sku || '',
        systemQuantity: sysQty,
        countedQuantity: sysQty,
        difference: 0,
        unitCost: cost,
        totalCostImpact: 0
      }
    ]);
  };

  const handleUpdateItemCount = (index: number, counted: number) => {
    setAdjItems(prev => {
      const next = [...prev];
      const item = next[index];
      const diff = counted - item.systemQuantity;
      const impact = diff * item.unitCost;
      next[index] = {
        ...item,
        countedQuantity: counted,
        difference: diff,
        totalCostImpact: impact
      };
      return next;
    });
  };

  const handleRemoveLine = (index: number) => {
    setAdjItems(prev => prev.filter((_, i) => i !== index));
  };

  const totalCostImpact = useMemo(() => {
    return adjItems.reduce((acc, item) => acc + item.totalCostImpact, 0);
  }, [adjItems]);

  const handleSaveAndPostAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (adjItems.length === 0) {
      addToast?.('Please add at least one product to adjust.', 'error');
      return;
    }

    const wh = warehouses.find(w => w.id === selectedWarehouseId);
    const adjNumber = `ADJ-${Date.now().toString().slice(-6)}`;

    try {
      const inventoryAssetAcc = accounts.find(a => a.type === 'asset' && a.name.toLowerCase().includes('inventory')) || accounts.find(a => a.type === 'asset');
      const shrinkageExpenseAcc = accounts.find(a => a.type === 'expense' && (a.name.toLowerCase().includes('shrink') || a.name.toLowerCase().includes('loss') || a.name.toLowerCase().includes('adjustment') || a.name.toLowerCase().includes('expense'))) || accounts.find(a => a.type === 'expense');

      let lastJournalId: string | undefined;

      // 1. Atomically adjust stock, deplete/add FIFO layers, update ledger accounts via recordStockAdjustment
      for (const item of adjItems) {
        if (item.difference !== 0) {
          const res = await recordStockAdjustment(
            tenant.id,
            {
              productId: item.productId,
              quantity: item.difference,
              reason: `${adjReason}: ${adjNotes || 'Inventory count reconciliation'}`,
              adjustmentAccountId: shrinkageExpenseAcc?.id || '5200',
              inventoryAccountId: inventoryAssetAcc?.id || '1200'
            },
            {
              id: user?.uid || (user as any)?.id || 'admin',
              email: user?.email || '',
              role: user?.role
            }
          );
          if (res?.journalId) {
            lastJournalId = res.journalId;
          }
        }
      }

      // 2. Save Adjustment Audit record with atomic ID
      const adjDocRef = doc(collection(db, 'tenants', tenant.id, 'stock_adjustments'));
      await setDoc(adjDocRef, {
        id: adjDocRef.id,
        adjustmentNumber: adjNumber,
        date: serverTimestamp(),
        warehouseId: selectedWarehouseId || 'main',
        warehouseName: wh?.name || 'Main Warehouse',
        reason: adjReason,
        status: 'posted',
        items: adjItems,
        totalImpactAmount: totalCostImpact,
        journalEntryId: lastJournalId || '',
        notes: adjNotes,
        createdAt: serverTimestamp()
      });

      addToast?.(`Stock adjustment ${adjNumber} posted and ledger synchronized.`, 'success');
      setShowModal(false);
      setAdjItems([]);
      setAdjNotes('');
    } catch (err: any) {
      addToast?.(`Error posting adjustment: ${err.message}`, 'error');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Header */}
      <div className="bg-bg-card border border-border-subtle p-6 rounded-2xl shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-brand-primary/10 text-brand-primary rounded-xl">
            <Boxes className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-base font-medium text-text-main font-display">
              Physical Stock Counting & Inventory Adjustments
            </h1>
            <p className="text-xs text-text-muted mt-0.5">
              Reconcile physical inventory counts against system records with automatic Weighted Average Cost ledger write-offs.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 text-xs font-semibold rounded-xl transition-all shadow-xs cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Stock Adjustment</span>
        </button>
      </div>

      {/* Adjustments Table */}
      <div className="bg-bg-card border border-border-subtle rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-border-subtle flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">
            Stock Adjustment History & Audit Logs
          </h3>
          <span className="text-xs text-text-muted">{adjustments.length} adjustment records</span>
        </div>

        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs text-text-main">
            <thead className="bg-bg-alt/60 text-text-muted text-[11px] uppercase tracking-wider font-semibold border-b border-border-subtle">
              <tr>
                <th className="px-4 py-3">Adjustment #</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3 text-center">Items Count</th>
                <th className="px-4 py-3 font-mono text-right">Cost Impact</th>
                <th className="px-4 py-3 text-center">Ledger Sync</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {adjustments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-text-muted">
                    <Boxes className="w-8 h-8 mx-auto text-text-muted/40 mb-2" />
                    <p className="font-medium text-xs">No stock adjustments recorded</p>
                    <p className="text-[11px] text-text-muted mt-0.5">Click "New Stock Adjustment" to reconcile physical stock discrepancies.</p>
                  </td>
                </tr>
              ) : (
                adjustments.map(adj => (
                  <tr key={adj.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="px-4 py-3 font-mono font-medium text-brand-primary">
                      {adj.adjustmentNumber}
                    </td>
                    <td className="px-4 py-3 text-text-muted">
                      {format(toDate(adj.date || adj.createdAt), 'MMM dd, yyyy HH:mm')}
                    </td>
                    <td className="px-4 py-3 font-medium">{adj.warehouseName || 'Main'}</td>
                    <td className="px-4 py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase bg-bg-alt text-text-muted border border-border-subtle">
                        {adj.reason.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center font-semibold">{adj.items?.length || 0}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold">
                      <span className={adj.totalImpactAmount < 0 ? "text-rose-600" : "text-emerald-600"}>
                        {adj.totalImpactAmount > 0 ? '+' : ''}{formatCurrency(adj.totalImpactAmount, tenant?.currency || 'PKR')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[10px] font-bold">
                        Posted
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-bg-card border border-border-subtle w-full max-w-2xl rounded-2xl p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h2 className="text-base font-semibold text-text-main font-display">New Stock Count / Adjustment</h2>

            <form onSubmit={handleSaveAndPostAdjustment} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Warehouse Location *</label>
                  <select
                    value={selectedWarehouseId}
                    onChange={(e) => setSelectedWarehouseId(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="">Main Warehouse / Store</option>
                    {warehouses.map(w => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Adjustment Reason *</label>
                  <select
                    value={adjReason}
                    onChange={(e) => setAdjReason(e.target.value as any)}
                    className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  >
                    <option value="audit_discrepancy">Physical Count Discrepancy</option>
                    <option value="damage">Damaged / Broken Goods</option>
                    <option value="theft">Inventory Shrinkage / Theft</option>
                    <option value="expired">Expired Shelf Life</option>
                    <option value="other">Other Variance</option>
                  </select>
                </div>
              </div>

              {/* Product Selector */}
              <div>
                <label className="block text-text-muted font-medium mb-1">Add Product to Adjustment</label>
                <select
                  value=""
                  onChange={(e) => { if (e.target.value) handleAddLine(e.target.value); }}
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                >
                  <option value="">Select product to add line...</option>
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} (Current Stock: {p.stockLevel || (p as any).stock || 0}, Cost: {formatCurrency(p.cost || (p as any).costPrice || 0, tenant?.currency || 'PKR')})
                    </option>
                  ))}
                </select>
              </div>

              {/* Line items table */}
              <div className="border border-border-subtle rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-alt/80 text-text-muted text-[10px] uppercase tracking-wider font-semibold border-b border-border-subtle">
                    <tr>
                      <th className="p-2.5">Product</th>
                      <th className="p-2.5 text-center font-mono">System Qty</th>
                      <th className="p-2.5 text-center font-mono">Counted Qty</th>
                      <th className="p-2.5 text-center font-mono">Variance</th>
                      <th className="p-2.5 text-right font-mono">Cost Impact</th>
                      <th className="p-2.5 text-center"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {adjItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-text-muted">
                          Select products from the dropdown above to adjust stock.
                        </td>
                      </tr>
                    ) : (
                      adjItems.map((item, idx) => (
                        <tr key={item.productId} className="hover:bg-bg-alt/30">
                          <td className="p-2.5 font-medium">{item.productName}</td>
                          <td className="p-2.5 text-center font-mono text-text-muted">{item.systemQuantity}</td>
                          <td className="p-2.5 text-center">
                            <input
                              type="number"
                              min={0}
                              value={item.countedQuantity}
                              onChange={(e) => handleUpdateItemCount(idx, Number(e.target.value))}
                              className="w-20 bg-bg-alt border border-border-subtle px-2 py-1 rounded text-center font-mono focus:outline-none focus:border-brand-primary"
                            />
                          </td>
                          <td className="p-2.5 text-center font-mono font-bold">
                            <span className={item.difference < 0 ? "text-rose-600" : item.difference > 0 ? "text-emerald-600" : "text-text-muted"}>
                              {item.difference > 0 ? '+' : ''}{item.difference}
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold">
                            {formatCurrency(item.totalCostImpact, tenant?.currency || 'PKR')}
                          </td>
                          <td className="p-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => handleRemoveLine(idx)}
                              className="text-text-muted hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div>
                <label className="block text-text-muted font-medium mb-1">Notes & Audit Remarks</label>
                <textarea
                  rows={2}
                  value={adjNotes}
                  onChange={(e) => setAdjNotes(e.target.value)}
                  placeholder="Reason for adjustment authorization..."
                  className="w-full bg-bg-alt border border-border-subtle p-2 rounded-lg text-text-main focus:outline-none focus:border-brand-primary"
                />
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-border-subtle">
                <div className="text-xs font-semibold">
                  <span>Net Ledger Impact: </span>
                  <span className={cn("font-mono font-bold text-sm", totalCostImpact < 0 ? "text-rose-600" : "text-emerald-600")}>
                    {formatCurrency(totalCostImpact, tenant?.currency || 'PKR')}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 bg-bg-alt hover:bg-bg-alt/80 text-text-muted hover:text-text-main font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-brand-primary text-white hover:bg-brand-primary/90 font-medium rounded-lg transition-colors shadow-xs cursor-pointer"
                  >
                    Post Adjustment & Sync Ledger
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
