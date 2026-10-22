import React, { useEffect, useState, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { recordSale } from '../../lib/accounting-engine';
import { getAutoAccounts } from '../../lib/account-utils';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { 
  collection, 
  query, 
  onSnapshot, 
  addDoc, 
  updateDoc, 
  doc, 
  deleteDoc, 
  serverTimestamp, 
  orderBy 
} from 'firebase/firestore';
import { 
  FileCheck, 
  Plus, 
  X, 
  Search, 
  Filter, 
  Check, 
  Clock, 
  Trash2, 
  AlertCircle, 
  Calendar, 
  User, 
  Package, 
  ArrowRightLeft, 
  Coins, 
  FileText, 
  Download 
} from 'lucide-react';
import { formatCurrency, cn, localDateStr } from '../../lib/utils';
import { toDate } from '../../lib/utils';
import { ChartCard, GroupedBarChart, DoughnutChart, GaugeChart, monthlySeries, C } from '../../components/charts';
import { motion, AnimatePresence } from 'motion/react';
import type { Estimate, SaleItem } from '../../types';

import ScrollArrows from '../../components/ScrollArrows';
export default function Estimates() {
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [estimates, setEstimates] = useState<Estimate[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Form state
  const [selectedContact, setSelectedContact] = useState('');
  const [estimateDate, setEstimateDate] = useState(localDateStr(new Date()));
  const [expirationDate, setExpirationDate] = useState(() => {
    const nextMonth = new Date();
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    return localDateStr(nextMonth);
  });
  const [estimateItems, setEstimateItems] = useState<{ productId: string, quantity: number, price: number, name: string }[]>([]);
  const [discountInput, setDiscountInput] = useState('0');
  const [notes, setNotes] = useState('');
  const [productSearch, setProductSearch] = useState('');

  // Selected Estimate detail view modal
  const [selectedEstimate, setSelectedEstimate] = useState<Estimate | null>(null);

  useEffect(() => {
    if (!tenant?.id) return;
    
    // Subscribe to stores
    const unsubContacts = subscribeContacts(tenant.id);
    const unsubProducts = subscribeProducts(tenant.id);
    const unsubAccounts = subscribeAccounts(tenant.id);

    // Subscribe to estimates collection directly
    const path = `tenants/${tenant.id}/estimates`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as Estimate)).filter(e => !e.isDeleted);
      setEstimates(fetched);
      setLoading(false);
    }, (error) => {
      console.error("Error subscribing to estimates:", error);
      setLoading(false);
    });

    return () => {
      unsubContacts();
      unsubProducts();
      unsubAccounts();
      unsubscribe();
    };
  }, [tenant?.id, subscribeContacts, subscribeProducts, subscribeAccounts]);

  const activeCustomers = contacts.filter(c => c.type === 'customer' && !c.isDeleted);

  // Totals calculations for the form
  const formSubtotal = estimateItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const formTax = estimateItems.reduce((sum, item) => {
    const prod = products.find(p => p.id === item.productId);
    const taxRate = prod?.taxRate || 0;
    return sum + ((item.price * item.quantity) * (taxRate / 100));
  }, 0);
  const formDiscount = parseFloat(discountInput) || 0;
  const formTotal = Math.max(0, formSubtotal + formTax - formDiscount);

  const handleAddItem = (productId: string) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    // Check if item already exists in form list
    const existing = estimateItems.find(i => i.productId === productId);
    if (existing) {
      setEstimateItems(estimateItems.map(i => 
        i.productId === productId 
          ? { ...i, quantity: i.quantity + 1 }
          : i
      ));
    } else {
      setEstimateItems([...estimateItems, {
        productId,
        quantity: 1,
        price: prod.price,
        name: prod.name
      }]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setEstimateItems(estimateItems.filter((_, i) => i !== index));
  };

  const handleUpdateItemQty = (index: number, qty: number) => {
    if (qty <= 0) return;
    setEstimateItems(estimateItems.map((item, i) => 
      i === index ? { ...item, quantity: qty } : item
    ));
  };

  const handleUpdateItemPrice = (index: number, price: number) => {
    if (price < 0) return;
    setEstimateItems(estimateItems.map((item, i) => 
      i === index ? { ...item, price: price } : item
    ));
  };

  const handleCreateEstimate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;
    if (!selectedContact) {
      addToast("Please select a Customer.", "error");
      return;
    }
    if (estimateItems.length === 0) {
      addToast("Please add at least one item to the estimate.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      const customer = contacts.find(c => c.id === selectedContact);
      const estimateNum = `EST-${Date.now().toString().slice(-6)}`;
      
      const newEstimate = {
        estimateNumber: estimateNum,
        customerId: selectedContact,
        customerName: customer?.name || 'Unknown Customer',
        date: new Date(estimateDate),
        expirationDate: new Date(expirationDate),
        subtotal: formSubtotal,
        taxAmount: formTax,
        discountAmount: formDiscount,
        totalAmount: formTotal,
        items: estimateItems,
        status: 'draft',
        notes: notes,
        createdAt: serverTimestamp(),
        isDeleted: false
      };

      await addDoc(collection(db, `tenants/${tenant.id}/estimates`), newEstimate);
      addToast(`Estimate ${estimateNum} created successfully.`, 'success');
      
      // Reset form
      setIsAdding(false);
      setSelectedContact('');
      setEstimateItems([]);
      setDiscountInput('0');
      setNotes('');
    } catch (error: any) {
      console.error(error);
      addToast("Error creating estimate: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleUpdateStatus = async (estimateId: string, newStatus: 'draft' | 'sent' | 'accepted' | 'declined') => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/estimates`, estimateId), {
        status: newStatus,
        updatedAt: serverTimestamp()
      });
      addToast(`Estimate status updated to ${newStatus.toUpperCase()}`, 'success');
      if (selectedEstimate && selectedEstimate.id === estimateId) {
        setSelectedEstimate({ ...selectedEstimate, status: newStatus });
      }
    } catch (err: any) {
      addToast("Error updating status: " + err.message, "error");
    }
  };

  const handleDeleteEstimate = async (estimateId: string) => {
    if (!tenant?.id) return;
    if (!await confirmAction("Are you sure you want to delete this estimate?", "Delete Estimate", true)) return;

    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/estimates`, estimateId), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });
      addToast("Estimate deleted", "info");
      setSelectedEstimate(null);
    } catch (err: any) {
      addToast("Error deleting estimate: " + err.message, "error");
    }
  };

  const handleConvertToInvoice = async (est: Estimate) => {
    if (!tenant?.id || !user) return;
    if (est.status === 'invoiced') {
      addToast("This estimate has already been converted to an invoice.", "error");
      return;
    }

    const confirmConvert = await confirmAction(
      `Convert Estimate ${est.estimateNumber} into a sales invoice? This will reduce stock and update customer account balance.`,
      "Convert to Invoice"
    );
    if (!confirmConvert) return;

    setIsProcessing(true);
    try {
      const autoAccs = getAutoAccounts(accounts, tenant);
      const invNum = `INV-EST-${Date.now().toString().slice(-6)}`;

      // Use recordSale from accounting engine
      const saleResult = await recordSale(tenant.id, {
        method: 'credit', // Estimates typically convert to accounts receivable credit term invoices
        total: est.totalAmount,
        subtotal: est.subtotal,
        tax: est.taxAmount,
        discount: est.discountAmount,
        amountPaid: 0,
        amountDue: est.totalAmount,
        items: est.items,
        invoiceNumber: invNum,
        customerId: est.customerId,
        customerName: est.customerName,
        excludeFromAccounting: false,
        notes: `Converted from Estimate ${est.estimateNumber}. ${est.notes || ''}`,
        accounts: {
          cash: autoAccs.cashAccountId,
          sales: autoAccs.salesAccountId,
          tax: autoAccs.taxAccountId,
          inventory: autoAccs.inventoryAccountId,
          cogs: autoAccs.cogsAccountId,
          receivable: autoAccs.arAccountId
        }
      }, { id: user.uid, email: user.email, name: user.name });

      // Update Estimate status in database
      await updateDoc(doc(db, `tenants/${tenant.id}/estimates`, est.id), {
        status: 'invoiced',
        convertedInvoiceId: invNum,
        updatedAt: serverTimestamp()
      });

      addToast(`Estimate ${est.estimateNumber} successfully converted to Invoice ${invNum}!`, 'success');
      setSelectedEstimate(null);
    } catch (error: any) {
      console.error(error);
      addToast("Error converting to invoice: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredEstimates = estimates.filter(est => {
    const matchesSearch = 
      est.estimateNumber.toLowerCase().includes(search.toLowerCase()) ||
      (est.customerName || '').toLowerCase().includes(search.toLowerCase()) ||
      (est.notes || '').toLowerCase().includes(search.toLowerCase());
    
    if (statusFilter === 'all') return matchesSearch;
    return est.status === statusFilter && matchesSearch;
  });

  const getStatusBadgeClass = (status: string) => {
    switch(status) {
      case 'invoiced': return 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20';
      case 'accepted': return 'bg-teal-500/10 text-teal-500 border border-teal-500/20';
      case 'sent': return 'bg-blue-500/10 text-blue-500 border border-blue-500/20';
      case 'declined': return 'bg-rose-500/10 text-rose-500 border border-rose-500/20';
      default: return 'bg-amber-500/10 text-amber-500 border border-amber-500/20';
    }
  };

  const estCharts = useMemo(() => {
    const live = estimates.filter((e: any) => !e.isDeleted);
    const cols: Record<string, string> = { draft: C.amber, sent: C.sky, accepted: C.emerald, declined: C.rose, invoiced: C.violet };
    const status = (['draft', 'sent', 'accepted', 'declined', 'invoiced'] as const).map(st => ({ name: st[0].toUpperCase() + st.slice(1), value: live.filter((e: any) => e.status === st).length, color: cols[st] }));
    const decided = live.filter((e: any) => ['accepted', 'declined', 'invoiced'].includes(e.status)).length;
    const won = live.filter((e: any) => ['accepted', 'invoiced'].includes(e.status)).length;
    return { status, winRate: decided ? (won / decided) * 100 : 0, trend: monthlySeries(live, (e: any) => toDate(e.date), (e: any) => ({ Quoted: e.totalAmount, Won: ['accepted', 'invoiced'].includes(e.status) ? e.totalAmount : 0 })) };
  }, [estimates]);

  return (
    <div className="max-w-7xl mx-auto space-y-6 font-sans">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-blue-500/10 text-blue-600 border border-blue-500/20">
              Quotes & proposals
            </span>
            <span className="text-xs text-text-muted font-medium">• Sales pipeline</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight font-display">
            Estimates & proposals
          </h1>
          <p className="text-xs text-text-muted font-medium">Create client estimates, track approval statuses, and convert accepted quotes to live invoices.</p>
        </div>

        <button
          onClick={() => setIsAdding(!isAdding)}
          className="bg-brand-primary text-white font-bold px-5 py-2.5 rounded-xl hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer shrink-0 whitespace-nowrap"
        >
          {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span className="text-xs uppercase tracking-wider">
            {isAdding ? 'Close Builder' : 'New Estimate'}
          </span>
        </button>
      </div>

      {estimates.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Quote Pipeline" subtitle="Estimates by status" badge="Doughnut">
            <DoughnutChart data={estCharts.status} fmt={(v) => `${v} quotes`} />
          </ChartCard>
          <ChartCard title="Quoted vs Won" subtitle="Monthly value" badge="Grouped">
            <GroupedBarChart data={estCharts.trend} series={[{ key: 'Quoted', color: C.sky }, { key: 'Won', color: C.emerald }]} />
          </ChartCard>
          <ChartCard title="Win Rate" subtitle="Accepted ÷ decided quotes" badge="Gauge" h={190}>
            <GaugeChart value={estCharts.winRate} thresholds={[0.3, 0.6]} label="quotes won" height={180} />
          </ChartCard>
        </div>
      )}

      <AnimatePresence mode="wait">
        {isAdding && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-xl relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-primary" />
            
            <h2 className="text-sm font-bold uppercase tracking-widest text-text-main mb-6 italic flex items-center gap-2">
              <Plus className="w-4 h-4 text-brand-primary" /> New Estimates Proposal
            </h2>

            <form onSubmit={handleCreateEstimate} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Customer */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Select Customer <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedContact}
                    onChange={(e) => setSelectedContact(e.target.value)}
                    required
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3.5 text-xs text-text-main focus:outline-none focus:border-brand-primary cursor-pointer font-sans"
                  >
                    <option value="">-- Choose Active Customer --</option>
                    {activeCustomers.map(cust => (
                      <option key={cust.id} value={cust.id}>
                        {cust.name} {cust.phone ? `(${cust.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Estimate Date */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Proposal Date
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={estimateDate}
                      onChange={(e) => setEstimateDate(e.target.value)}
                      required
                      className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans"
                    />
                    <Calendar className="absolute right-4 top-3.5 w-4 h-4 text-text-muted pointer-events-none" />
                  </div>
                </div>

                {/* Expiration Date */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Expiration Date
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={expirationDate}
                      onChange={(e) => setExpirationDate(e.target.value)}
                      required
                      className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans"
                    />
                    <Calendar className="absolute right-4 top-3.5 w-4 h-4 text-text-muted pointer-events-none" />
                  </div>
                </div>
              </div>

              {/* Items Table Builder */}
              <div className="border border-border-subtle/80 rounded-2xl overflow-hidden bg-bg-main/30">
                <div className="bg-bg-main p-4 border-b border-border-subtle flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono flex items-center gap-2">
                    <Package className="w-4 h-4" /> Line Items
                  </span>
                  <span className="text-xs text-text-muted font-bold font-mono">
                    {estimateItems.length} item(s) listed
                  </span>
                </div>

                {estimateItems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-text-muted italic">
                    Add products below to populate proposal line items
                  </div>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {estimateItems.map((item, idx) => {
                      const prod = products.find(p => p.id === item.productId);
                      const taxRate = prod?.taxRate || 0;
                      return (
                        <div key={idx} className="p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-bg-card">
                          <div className="flex-1">
                            <h4 className="text-xs font-bold text-text-main uppercase tracking-tight">{item.name}</h4>
                            <span className="text-[9px] text-text-muted font-mono uppercase tracking-widest">
                              SKU: {prod?.sku || 'N/A'} • TAX: {taxRate}%
                            </span>
                          </div>
                          
                          <div className="flex items-center gap-3">
                            {/* Quantity */}
                            <div className="flex items-center border border-border-subtle rounded-xl overflow-hidden bg-bg-main">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(idx, item.quantity - 1)}
                                className="px-2.5 py-1 text-xs text-text-muted hover:bg-hover-soft"
                              >
                                -
                              </button>
                              <span className="px-3 py-1 text-xs font-bold font-mono text-text-main min-w-[32px] text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(idx, item.quantity + 1)}
                                className="px-2.5 py-1 text-xs text-text-muted hover:bg-hover-soft"
                              >
                                +
                              </button>
                            </div>

                            {/* Cost/Price Input */}
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] text-text-muted font-mono">{tenant?.currency || 'USD'}</span>
                              <input
                                type="number"
                                step="0.01"
                                value={item.price}
                                onChange={(e) => handleUpdateItemPrice(idx, parseFloat(e.target.value) || 0)}
                                className="w-20 bg-bg-main border border-border-subtle rounded-xl px-2.5 py-1.5 text-xs text-text-main text-right font-mono focus:outline-none focus:border-brand-primary"
                              />
                            </div>

                            {/* Subtotal */}
                            <div className="w-24 text-right font-mono text-xs font-bold text-text-main">
                              {formatCurrency(item.price * item.quantity, tenant?.currency || 'PKR')}
                            </div>

                            {/* Remove */}
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              className="p-1.5 text-text-muted hover:text-rose-500 hover:bg-rose-500/10 rounded-lg transition-colors cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Product Picker */}
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted font-mono">
                    Add Products / Services
                  </label>
                  <input
                    type="text"
                    placeholder="Search products..."
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    className="px-3 py-1.5 bg-bg-main border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary w-full sm:w-48 font-sans"
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-[220px] overflow-y-auto pr-1">
                  {products
                    .filter(p => !p.isDeleted && p.name.toLowerCase().includes(productSearch.toLowerCase()))
                    .map(prod => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleAddItem(prod.id)}
                        className="bg-bg-main hover:bg-hover-soft border border-border-subtle rounded-xl p-3 text-left transition-all active:scale-95 text-xs group flex flex-col justify-between cursor-pointer"
                      >
                        <span className="font-bold text-text-main truncate w-full group-hover:text-brand-primary">
                          {prod.name}
                        </span>
                        <div className="flex justify-between items-center w-full mt-2">
                          <span className="text-[10px] text-text-muted font-mono">
                            {formatCurrency(prod.price, tenant?.currency || 'PKR')}
                          </span>
                          <span className="text-[9px] bg-brand-primary/10 text-brand-primary font-mono px-1.5 py-0.5 rounded uppercase">
                            + Add
                          </span>
                        </div>
                      </button>
                    ))}
                  {products.filter(p => !p.isDeleted && p.name.toLowerCase().includes(productSearch.toLowerCase())).length === 0 && (
                    <div className="col-span-full py-4 text-center text-xs text-text-muted italic">
                      No products found matching "{productSearch}"
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Summary Section */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-border-subtle/60">
                {/* Notes */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Proposal Terms & Notes
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Enter any custom payment terms, delivery terms, or scope description..."
                    rows={4}
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans resize-none"
                  />
                </div>

                {/* Calculation Cards */}
                <div className="bg-bg-main/40 border border-border-subtle/55 rounded-2xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between text-text-muted">
                      <span>Subtotal</span>
                      <span className="font-mono">{formatCurrency(formSubtotal, tenant?.currency || 'PKR')}</span>
                    </div>
                    <div className="flex justify-between text-text-muted">
                      <span>Sales Tax</span>
                      <span className="font-mono">{formatCurrency(formTax, tenant?.currency || 'PKR')}</span>
                    </div>
                    <div className="flex justify-between items-center text-text-muted">
                      <span>Applied Discount ({tenant?.currency || 'USD'})</span>
                      <input
                        type="number"
                        step="0.01"
                        value={discountInput}
                        onChange={(e) => setDiscountInput(e.target.value)}
                        className="w-24 bg-bg-card border border-border-subtle rounded-xl px-2 py-1 text-right text-text-main font-mono text-xs focus:outline-none focus:border-brand-primary"
                      />
                    </div>
                  </div>

                  <div className="border-t border-border-subtle/60 pt-3 flex justify-between items-center">
                    <span className="text-xs font-bold uppercase tracking-wider text-text-main">
                      Estimated Total Proposal
                    </span>
                    <span className="text-lg font-bold font-mono text-brand-primary">
                      {formatCurrency(formTotal, tenant?.currency || 'PKR')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Form buttons */}
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setIsAdding(false)}
                  className="bg-bg-card border border-border-subtle text-text-muted hover:text-text-main px-6 py-3.5 rounded-2xl text-xs uppercase tracking-widest font-bold transition-colors hover:bg-hover-soft active:scale-95 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessing}
                  className="bg-brand-primary text-white px-8 py-3.5 rounded-2xl text-xs uppercase tracking-widest font-bold transition-all hover:opacity-90 active:scale-95 cursor-pointer flex items-center gap-2 shadow-md"
                >
                  {isProcessing ? 'Saving Proposal...' : 'Create Proposal Estimate'}
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter and search bar */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3.5 top-3 w-4 h-4 text-text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search estimates by number, customer, proposal notes..."
            className="w-full bg-bg-main border border-border-subtle rounded-xl pl-10 pr-4 py-2.5 text-xs text-text-main placeholder-text-muted focus:outline-none focus:border-brand-primary font-sans"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-text-muted shrink-0" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-bg-main border border-border-subtle rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wider text-text-main focus:outline-none focus:border-brand-primary cursor-pointer w-full sm:w-48"
          >
            <option value="all">All Estimates</option>
            <option value="draft">Draft Proposals</option>
            <option value="sent">Sent to Clients</option>
            <option value="accepted">Accepted / Approved</option>
            <option value="declined">Declined Proposals</option>
            <option value="invoiced">Converted to Invoices</option>
          </select>
        </div>
      </div>

      {/* Table / List representation */}
      <div className="bg-bg-card border border-border-subtle rounded-3xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-xs text-text-muted italic flex flex-col items-center justify-center gap-2">
            <div className="w-6 h-6 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
            Synchronizing Estimates...
          </div>
        ) : filteredEstimates.length === 0 ? (
          <div className="py-20 text-center text-xs text-text-muted italic">
            No estimates or sales quotes found matching current filter parameters.
          </div>
        ) : (
          <ScrollArrows variant="strip">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main/60 border-b border-border-subtle">
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Proposal No.</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Customer Name</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Date / Expiry</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-right">Estimate Total</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-center">Proposal Status</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {filteredEstimates.map(est => {
                  const estDate = est.date?.toDate ? est.date.toDate() : new Date(est.date);
                  const expDate = est.expirationDate?.toDate ? est.expirationDate.toDate() : (est.expirationDate ? new Date(est.expirationDate) : null);
                  return (
                    <tr 
                      key={est.id} 
                      className="hover:bg-hover-soft/30 transition-colors cursor-pointer group"
                      onClick={() => setSelectedEstimate(est)}
                    >
                      <td className="py-4 px-6">
                        <span className="text-xs font-bold font-mono text-text-main flex items-center gap-1.5">
                          <FileCheck className="w-3.5 h-3.5 text-brand-primary" /> {est.estimateNumber}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-xs font-bold text-text-main uppercase tracking-tight">
                        {est.customerName}
                      </td>
                      <td className="py-4 px-6">
                        <div className="text-xs text-text-main font-mono">
                          {estDate.toLocaleDateString()}
                        </div>
                        {expDate && (
                          <div className="text-[10px] text-text-muted font-mono">
                            Expires: {expDate.toLocaleDateString()}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-xs font-bold text-brand-primary">
                        {formatCurrency(est.totalAmount, tenant?.currency || 'PKR')}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className={cn("inline-block text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full", getStatusBadgeClass(est.status))}>
                          {est.status}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5 opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          {est.status !== 'invoiced' && (
                            <button
                              onClick={() => handleConvertToInvoice(est)}
                              className="bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-bg-main px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                              title="Convert directly to accounts receivable invoice"
                            >
                              Convert to Invoice
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedEstimate(est)}
                            className="bg-bg-main border border-border-subtle text-text-muted hover:text-text-main px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider hover:bg-hover-soft transition-colors cursor-pointer"
                          >
                            Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollArrows>
        )}
      </div>

      {/* Selected Estimate Modal Details */}
      <AnimatePresence>
        {selectedEstimate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-2xl relative overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header Stripe based on status */}
              <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-primary" />
              
              <div className="flex justify-between items-start mb-6">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold font-mono text-brand-primary uppercase tracking-wider bg-brand-primary/10 px-2.5 py-1 rounded border border-brand-primary/20">
                      {selectedEstimate.estimateNumber}
                    </span>
                    <span className={cn("text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full", getStatusBadgeClass(selectedEstimate.status))}>
                      {selectedEstimate.status}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold uppercase font-display italic text-text-main mt-2">
                    Estimate Proposal details
                  </h3>
                </div>

                <button
                  onClick={() => setSelectedEstimate(null)}
                  className="p-2 text-text-muted hover:text-text-main bg-bg-main hover:bg-hover-soft border border-border-subtle rounded-xl transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Identity block */}
              <div className="bg-bg-main border border-border-subtle p-4 rounded-2xl mb-6 space-y-3">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Customer / Client</span>
                    <span className="font-bold text-text-main uppercase tracking-tight">{selectedEstimate.customerName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Proposal Date</span>
                    <span className="font-mono text-text-main font-bold">
                      {(selectedEstimate.date?.toDate ? selectedEstimate.date.toDate() : new Date(selectedEstimate.date)).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs border-t border-border-subtle/40 pt-3">
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Expiration Timeline</span>
                    <span className="font-mono text-rose-500 font-bold">
                      {selectedEstimate.expirationDate ? (selectedEstimate.expirationDate?.toDate ? selectedEstimate.expirationDate.toDate() : new Date(selectedEstimate.expirationDate)).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                  <div className="text-right">
                    {selectedEstimate.convertedInvoiceId && (
                      <div>
                        <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Linked Invoice</span>
                        <span className="font-mono text-emerald-500 font-bold uppercase tracking-wider bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                          {selectedEstimate.convertedInvoiceId}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Items List */}
              <div className="border border-border-subtle rounded-2xl overflow-hidden bg-bg-main/30 mb-6 max-h-48 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-bg-main border-b border-border-subtle text-[9px] font-bold uppercase tracking-widest text-text-muted font-mono">
                      <th className="p-3">Product Name</th>
                      <th className="p-3 text-center">Qty</th>
                      <th className="p-3 text-right">Unit Price</th>
                      <th className="p-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {selectedEstimate.items.map((line, lIdx) => (
                      <tr key={lIdx} className="text-xs">
                        <td className="p-3 font-bold text-text-main uppercase tracking-tight">{line.name}</td>
                        <td className="p-3 text-center font-mono font-bold text-text-muted">{line.quantity}</td>
                        <td className="p-3 text-right font-mono text-text-muted">{formatCurrency(line.price, tenant?.currency || 'PKR')}</td>
                        <td className="p-3 text-right font-mono text-text-main font-bold">{formatCurrency(line.price * line.quantity, tenant?.currency || 'PKR')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals Block */}
              <div className="bg-bg-main/60 p-4 border border-border-subtle rounded-2xl mb-6 space-y-2 text-xs">
                <div className="flex justify-between text-text-muted">
                  <span>Subtotal</span>
                  <span className="font-mono font-bold">{formatCurrency(selectedEstimate.subtotal, tenant?.currency || 'PKR')}</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Sales Tax</span>
                  <span className="font-mono font-bold">{formatCurrency(selectedEstimate.taxAmount, tenant?.currency || 'PKR')}</span>
                </div>
                {selectedEstimate.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-500 font-bold">
                    <span>Applied Discount</span>
                    <span className="font-mono">-{formatCurrency(selectedEstimate.discountAmount, tenant?.currency || 'PKR')}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-text-main font-bold border-t border-border-subtle/50 pt-2 text-sm uppercase">
                  <span>Proposal total value</span>
                  <span className="font-mono text-brand-primary text-base">{formatCurrency(selectedEstimate.totalAmount, tenant?.currency || 'PKR')}</span>
                </div>
              </div>

              {selectedEstimate.notes && (
                <div className="mb-6">
                  <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Proposal terms / notes</span>
                  <p className="text-xs text-text-main italic bg-bg-main p-3 rounded-xl border border-border-subtle/50 leading-relaxed">
                    {selectedEstimate.notes}
                  </p>
                </div>
              )}

              {/* Action Toolbar */}
              <div className="flex flex-wrap justify-between items-center gap-3 border-t border-border-subtle/60 pt-4">
                <button
                  onClick={() => handleDeleteEstimate(selectedEstimate.id)}
                  className="bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white p-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Trash2 className="w-4 h-4" /> Delete Proposal
                </button>

                <div className="flex items-center gap-2">
                  {selectedEstimate.status === 'draft' && (
                    <button
                      onClick={() => handleUpdateStatus(selectedEstimate.id, 'sent')}
                      className="bg-bg-main border border-border-subtle text-text-muted hover:text-text-main px-4 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 transition-all cursor-pointer"
                    >
                      Mark as Sent
                    </button>
                  )}

                  {selectedEstimate.status === 'sent' && (
                    <>
                      <button
                        onClick={() => handleUpdateStatus(selectedEstimate.id, 'accepted')}
                        className="bg-teal-500/15 text-teal-500 border border-teal-500/20 hover:bg-teal-500 hover:text-white px-4 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 transition-all cursor-pointer"
                      >
                        Accept Proposal
                      </button>
                      <button
                        onClick={() => handleUpdateStatus(selectedEstimate.id, 'declined')}
                        className="bg-rose-500/15 text-rose-500 border border-rose-500/20 hover:bg-rose-500 hover:text-white px-4 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 transition-all cursor-pointer"
                      >
                        Decline Proposal
                      </button>
                    </>
                  )}

                  {selectedEstimate.status !== 'invoiced' && (
                    <button
                      onClick={() => handleConvertToInvoice(selectedEstimate)}
                      className="bg-brand-primary text-white px-5 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <ArrowRightLeft className="w-4 h-4 animate-bounce" /> Convert to Invoice
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
