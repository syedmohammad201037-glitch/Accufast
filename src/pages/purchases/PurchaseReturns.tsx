import React, { useState, useEffect, useMemo } from 'react';
import {
  RotateCcw,
  Plus,
  Search,
  Truck,
  DollarSign,
  Package,
  Trash2,
  ScanBarcode,
  Eye,
  X,
  CreditCard,
  Building2,
  FileCheck
} from 'lucide-react';
import { collection, doc, serverTimestamp, runTransaction } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { recordStockMovement } from '../../lib/inventory-engine';
import { useAuthStore } from '../../store/useAuthStore';
import { useReturnStore } from '../../store/useReturnStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useContactStore } from '../../store/useContactStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { recordPurchaseReturn, recordStandalonePurchaseReturn } from '../../lib/accounting-engine';
import { deduplicateAccounts, isLiquidPaymentAccount, getCashAccounts, getBankAccounts } from '../../lib/account-utils';
import type { PurchaseReturn, ReturnItem, Product } from '../../types';
import { formatCurrency, toDate } from '../../lib/utils';
import { ChartCard, GroupedBarChart, PieChart as PieViz, HorizontalBarChart, monthlySeries, sumBy, C } from '../../components/charts';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';

import ScrollArrows from '../../components/ScrollArrows';
export default function PurchaseReturns() {
  const { tenant, user } = useAuthStore();
  const { purchaseReturns, subscribePurchaseReturns } = useReturnStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [selectedReturn, setSelectedReturn] = useState<PurchaseReturn | null>(null);

  // Form State
  const [supplierId, setSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [billNumber, setBillNumber] = useState('');
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [refundMethod, setRefundMethod] = useState<'cash' | 'bank' | 'vendor_credit' | 'payable_deduction'>('payable_deduction');
  const [refundAccountId, setRefundAccountId] = useState('');
  const [deductInventory, setDeductInventory] = useState(true);
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!tenant?.id) return;
    const u1 = subscribePurchaseReturns(tenant.id);
    const u2 = subscribeProducts(tenant.id);
    const u3 = subscribeContacts(tenant.id);
    const u4 = subscribePurchases(tenant.id);
    const u5 = subscribeAccounts(tenant.id);
    return () => { u1(); u2(); u3(); u4(); u5(); };
  }, [tenant?.id, subscribePurchaseReturns, subscribeProducts, subscribeContacts, subscribePurchases, subscribeAccounts]);

  const suppliersList = contacts.filter((c) => c.type === 'supplier');

  const handleAddItem = (prod: Product) => {
    const existingIndex = returnItems.findIndex((item) => item.productId === prod.id);
    if (existingIndex > -1) {
      const updated = [...returnItems];
      updated[existingIndex].quantity += 1;
      updated[existingIndex].subtotal = updated[existingIndex].quantity * updated[existingIndex].unitPrice;
      setReturnItems(updated);
    } else {
      const cost = prod.cost || 0;
      if (cost <= 0) {
        addToast(`Warning: Product '${prod.name}' has no recorded purchase cost. Purchase returns require an actual recorded unit cost.`, 'error');
      }
      setReturnItems([
        ...returnItems,
        {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          barcode: prod.barcode,
          quantity: 1,
          unitPrice: cost,
          costPrice: cost,
          subtotal: cost,
          reason: 'defective',
          condition: 'damaged_scrap'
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

  const removeItem = (index: number) => {
    setReturnItems(returnItems.filter((_, i) => i !== index));
  };

  const totalRefundAmount = returnItems.reduce((sum, it) => sum + it.subtotal, 0);

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || returnItems.length === 0) return;

    setIsSubmitting(true);
    try {
      const debitNoteNumber = `DN-${Date.now().toString().slice(-6)}`;
      const matchedPurchase = billNumber.trim()
        ? purchases.find(p => !p.isVoided && !p.isDeleted && p.billNumber?.toLowerCase() === billNumber.trim().toLowerCase())
        : undefined;

      const channelAccs = refundMethod === 'cash' ? getCashAccounts(accounts) : getBankAccounts(accounts);
      const chosenAccId = refundAccountId || channelAccs[0]?.id;

      if (matchedPurchase) {
        await recordPurchaseReturn(
          tenant.id,
          matchedPurchase.id,
          notes || 'Vendor purchase return',
          { id: user.uid, email: user.email || '' },
          {
            debitNoteNumber,
            refundAccountId: chosenAccId,
            refundMethod: refundMethod === 'cash' || refundMethod === 'bank' ? refundMethod : 'supplier_balance',
            returnItems: returnItems.map(it => ({
              productId: it.productId,
              quantity: it.quantity,
              cost: it.unitPrice
            }))
          }
        );
      } else {
        await recordStandalonePurchaseReturn(
          tenant.id,
          {
            debitNoteNumber,
            supplierId: supplierId || undefined,
            supplierName: supplierName || 'General Vendor',
            originalBillNumber: billNumber.trim() || undefined,
            items: returnItems,
            refundMethod,
            refundAccountId: chosenAccId,
            deductInventory,
            notes: notes || undefined
          },
          { id: user.uid, email: user.email || '' }
        );
      }

      addToast(`Debit Note ${debitNoteNumber} recorded and posted to ledger.`, 'success');
      setModalOpen(false);
      setReturnItems([]);
      setSupplierId('');
      setSupplierName('');
      setBillNumber('');
      setRefundAccountId('');
      setNotes('');
    } catch (err: any) {
      addToast(err?.message || 'Failed to submit purchase return.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredReturns = purchaseReturns.filter((r) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const docNo = (r.debitNoteNumber || r.returnNumber || '').toLowerCase();
    return (
      docNo.includes(q) ||
      (r.supplierName && r.supplierName.toLowerCase().includes(q)) ||
      (r.originalBillNumber && r.originalBillNumber.toLowerCase().includes(q))
    );
  });

  const totalDebitNotesSum = purchaseReturns.reduce((sum, r) => sum + (r.totalRefundAmount || 0), 0);
  const totalUnitsReturned = purchaseReturns.reduce(
    (sum, r) => sum + (r.items?.reduce((itemSum, i) => itemSum + (i.quantity || 0), 0) || 0),
    0
  );

  const prCharts = useMemo(() => {
    const live = purchaseReturns.filter((r: any) => !r.isDeleted);
    return {
      trend: monthlySeries(live, (r: any) => toDate(r.date), (r: any) => ({ Returned: r.totalRefundAmount })),
      method: sumBy(live, (r: any) => String(r.refundMethod || 'other').replace(/_/g, ' '), (r: any) => r.totalRefundAmount, 5),
      suppliers: sumBy(live, (r: any) => r.supplierName || 'Unknown', (r: any) => r.totalRefundAmount, 6),
    };
  }, [purchaseReturns]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-8 py-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-normal text-text-main tracking-tight">
            Purchase Returns &amp; Debit Notes
          </h1>

        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setModalOpen(true)}
            className="px-4 py-2 bg-brand-primary text-white rounded-lg text-xs font-semibold transition-all flex items-center gap-2 shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>New Vendor Return</span>
          </button>
        </div>
      </div>

      {prCharts.trend.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Returns by Month" subtitle="Value sent back to suppliers" badge="Bars">
            <GroupedBarChart data={prCharts.trend} legend={false} series={[{ key: 'Returned', color: C.orange }]} />
          </ChartCard>
          <ChartCard title="Settlement Method" subtitle="How returns are settled" badge="Pie">
            <PieViz data={prCharts.method} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Suppliers Returned To" subtitle="By value" badge="Ranked">
            <HorizontalBarChart data={prCharts.suppliers} yWidth={100} />
          </ChartCard>
        </div>
      )}

      {/* Summary KPI Boxes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal text-text-muted">
            Total Debit Notes Value
          </span>
          <p className="text-2xl font-normal text-text-main font-mono mt-1">
            {formatCurrency(totalDebitNotesSum, tenant?.currency || 'PKR')}
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Across {purchaseReturns.length} supplier return vouchers
          </span>
        </div>

        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal text-text-muted">
            Vendor Units Dispatched
          </span>
          <p className="text-2xl font-normal text-text-main font-mono mt-1">
            {totalUnitsReturned} Units
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Stock removed from inventory
          </span>
        </div>

        <div className="p-5 rounded-xl bg-bg-card border border-border-subtle shadow-xs">
          <span className="text-[11px] font-normal text-text-muted">
            Payables Adjustment
          </span>
          <p className="text-2xl font-normal text-text-main mt-1">
            Synchronized
          </p>
          <span className="text-[11px] text-text-muted mt-1 block">
            Automatically deducted from vendor balances
          </span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle shadow-xs flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search debit note #, vendor name, bill ref..."
            className="w-full pl-10 pr-4 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary transition-colors"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt/50 border-b border-border-subtle text-[11px] text-text-muted font-semibold">
              <tr>
                <th className="p-4">Debit Note #</th>
                <th className="p-4">Date</th>
                <th className="p-4">Supplier / Vendor</th>
                <th className="p-4">Original Bill</th>
                <th className="p-4">Items</th>
                <th className="p-4">Settlement</th>
                <th className="p-4 text-right">Credit Value</th>
                <th className="p-4 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredReturns.length > 0 ? (
                filteredReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-bg-alt/40 transition-colors">
                    <td className="p-4 font-mono font-semibold text-text-main">
                      {ret.debitNoteNumber || ret.returnNumber}
                    </td>
                    <td className="p-4 text-text-muted font-mono">
                      {toDate(ret.date).toLocaleDateString()}
                    </td>
                    <td className="p-4 font-semibold text-text-main">
                      {ret.supplierName || 'General Supplier'}
                    </td>
                    <td className="p-4 font-mono text-text-muted">
                      {ret.originalBillNumber || 'Direct Return'}
                    </td>
                    <td className="p-4 text-text-muted">
                      {ret.items?.length || 0} items
                    </td>
                    <td className="p-4">
                      <span className="capitalize px-2 py-0.5 rounded-full text-[10px] font-semibold bg-bg-alt text-text-main border border-border-subtle">
                        {ret.refundMethod.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-4 text-right font-mono font-semibold text-text-main">
                      {formatCurrency(ret.totalRefundAmount, tenant?.currency || 'PKR')}
                    </td>
                    <td className="p-4 text-center">
                      <button
                        onClick={() => setSelectedReturn(ret)}
                        className="p-1.5 rounded-lg hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors"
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
                    No purchase returns found. Click "New Vendor Return" to issue a debit note.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* New Purchase Return Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm">
          <div className="relative w-full max-w-2xl bg-bg-card rounded-2xl border border-border-subtle shadow-sm overflow-hidden flex flex-col max-h-[90vh]">

            <div className="px-6 py-4 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                  <RotateCcw className="w-5 h-5 stroke-[2.5]" />
                </div>
                <div>
                  <h3 className="text-lg font-medium text-text-main">
                    Issue Vendor Return / Debit Note
                  </h3>
                  <p className="text-xs text-text-muted">Return items to vendor and claim credit</p>
                </div>
              </div>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-text-muted hover:text-text-main hover:bg-bg-alt"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReturn} className="p-6 space-y-5 overflow-y-auto flex-1">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-text-main mb-1.5 block ">
                    Supplier / Vendor
                  </label>
                  <select
                    value={supplierId}
                    onChange={(e) => {
                      setSupplierId(e.target.value);
                      const s = suppliersList.find((sup) => sup.id === e.target.value);
                      if (s) setSupplierName(s.name);
                    }}
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main focus:border-brand-primary"
                  >
                    <option value="">Select Vendor...</option>
                    {suppliersList.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.companyName || 'Direct'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-text-main mb-1.5 block ">
                    Original Bill #
                  </label>
                  <select
                    value={billNumber}
                    onChange={(e) => {
                      const bNo = e.target.value;
                      setBillNumber(bNo);
                      const matched = purchases.find(p => p.billNumber === bNo);
                      if (matched) {
                        if (matched.supplierId) setSupplierId(matched.supplierId);
                        if (matched.supplierName) setSupplierName(matched.supplierName);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary"
                  >
                    <option value="">Direct Return (No Bill)</option>
                    {purchases.filter(p => !p.isVoided && !p.isDeleted).slice(0, 50).map(p => (
                      <option key={p.id} value={p.billNumber}>
                        {p.billNumber} — {p.supplierName || 'Vendor'} ({formatCurrency(p.totalAmount || 0, tenant?.currency || 'USD')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Items */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-text-main ">
                    Items Being Returned to Vendor
                  </label>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="px-3 py-1.5 bg-brand-primary text-white rounded-xl text-xs font-semibold hover:bg-brand-primary/90 flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <ScanBarcode className="w-3.5 h-3.5" />
                    <span>Scan Item Barcode</span>
                  </button>
                </div>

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
                    Select product to return from warehouse inventory...
                  </option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — Current Cost: {formatCurrency(p.cost || 0, tenant?.currency || 'PKR')}
                    </option>
                  ))}
                </select>

                <div className="border border-border-subtle rounded-2xl overflow-hidden divide-y divide-border-subtle bg-bg-card">
                  {returnItems.length > 0 ? (
                    returnItems.map((item, idx) => (
                      <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-text-main">{item.name}</p>
                          <p className="text-[11px] font-mono text-text-muted">
                            Cost: {formatCurrency(item.unitPrice, tenant?.currency || 'PKR')}
                          </p>
                        </div>

                        <div className="flex items-center gap-3">
                          <div className="flex items-center gap-1.5 bg-bg-alt rounded-lg p-1 border border-border-subtle">
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, -1)}
                              className="w-6 h-6 rounded bg-bg-card flex items-center justify-center font-semibold"
                            >
                              -
                            </button>
                            <span className="w-6 text-center font-mono font-semibold text-xs">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateItemQty(idx, 1)}
                              className="w-6 h-6 rounded bg-bg-card flex items-center justify-center font-semibold"
                            >
                              +
                            </button>
                          </div>

                          <span className="w-20 text-right font-mono font-semibold text-xs text-text-main">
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
                      No items added yet.</div>
                  )}
                </div>
              </div>

              {/* Settlement Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div>
                  <label className="text-xs font-semibold text-text-main mb-1.5 block ">
                    Settlement Method
                  </label>
                  <select
                    value={refundMethod}
                    onChange={(e) => { setRefundMethod(e.target.value as any); setRefundAccountId(''); }}
                    className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main"
                  >
                    <option value="payable_deduction">Deduct from Accounts Payable</option>
                    <option value="vendor_credit">Vendor Credit Note Balance</option>
                    <option value="cash">Direct Cash Refund Received</option>
                    <option value="bank">Direct Bank Transfer Refund</option>
                  </select>
                </div>

                {(refundMethod === 'cash' || refundMethod === 'bank') && (() => {
                  const list = refundMethod === 'cash' ? getCashAccounts(accounts) : getBankAccounts(accounts);
                  const opts = list.length > 0 ? list : deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);
                  return (
                    <div>
                      <label className="text-xs font-semibold text-text-main mb-1.5 block">
                        Deposit Account
                      </label>
                      <select
                        value={refundAccountId}
                        onChange={(e) => setRefundAccountId(e.target.value)}
                        className="w-full px-3.5 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main"
                      >
                        <option value="">Default ({refundMethod === 'cash' ? 'Cash' : 'Bank'}) Account</option>
                        {opts.map(a => (
                          <option key={a.id} value={a.id}>
                            [{a.code}] {a.name} ({formatCurrency(a.balance || 0, tenant?.currency || 'USD')})
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })()}

                <div className="flex items-center gap-3 pt-2 sm:col-span-2">
                  <input
                    type="checkbox"
                    id="deductCheck"
                    checked={deductInventory}
                    onChange={(e) => setDeductInventory(e.target.checked)}
                    className="w-4 h-4 rounded text-brand-primary"
                  />
                  <label htmlFor="deductCheck" className="text-xs font-semibold text-text-main cursor-pointer">
                    Deduct items from Warehouse Stock
                  </label>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-text-main mb-1.5 block ">
                  Audit / Vendor Notes
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Reason for return to supplier..."
                  rows={2}
                  className="w-full px-3.5 py-2 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs text-text-main"
                />
              </div>

              <div className="pt-4 border-t border-border-subtle flex items-center justify-between">
                <div>
                  <span className="text-xs text-text-muted">Debit Note Value: </span>
                  <span className="text-base font-normal font-mono text-text-main ml-1">
                    {formatCurrency(totalRefundAmount, tenant?.currency || 'PKR')}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-border-subtle text-xs font-semibold hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || returnItems.length === 0}
                    className="px-6 py-2.5 bg-brand-primary text-white rounded-xl text-xs font-semibold hover:bg-brand-primary/90 transition-colors disabled:opacity-40"
                  >
                    {isSubmitting ? 'Processing...' : 'Issue Debit Note'}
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
        title="Scan Vendor Return Item"
        subtitle="Point camera at product barcode to add to debit note list"
        allowContinuous={true}
      />
    </div>
  );
}
