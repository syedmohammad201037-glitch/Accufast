import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useContactStore } from '../../store/useContactStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { doc, updateDoc, serverTimestamp, collection, addDoc, setDoc, query, where, getDocs, getDoc, writeBatch } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { recordPurchase, rebuildAccountBalances, recordPayment, voidPurchase } from '../../lib/accounting-engine';
import { Truck, Plus, Search, Trash2, CheckCircle, Package, History, FileText, UserPlus, X, Coins, Clock } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn, formatCurrency, generateSecureCode, localDateStr, parseLocalDate } from '../../lib/utils';
import { toDate } from '../../lib/utils';
import { ChartCard, ComboChart, DoughnutChart, HorizontalBarChart, CumulativeChart, monthlySeries, sumBy, C } from '../../components/charts';
import { deduplicateAccounts, isLiquidPaymentAccount, isBankAccount, getPaymentBlocker, hasFunds } from '../../lib/account-utils';
import { fetchExchangeRate } from '../../lib/currency-service';

import ScrollArrows from '../../components/ScrollArrows';
export default function Bills() {
  const { tenant, user } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { addToast } = useUIStore();

  const hasAccess = user?.role === 'admin' || user?.role === 'owner' || user?.role === 'accountant';

  const [activeTab, setActiveTab] = useState<'record' | 'history'>('record');
  const [cart, setCart] = useState<{ productId: string, name: string, quantity: number, cost: number, isNewProduct?: boolean, sku?: string, price?: number, taxRate?: number, valuationMethod?: 'WAC' | 'FIFO' }[]>([]);
  const [billNumber, setBillNumber] = useState(`BILL-${Date.now().toString().slice(-6)}`);
  const [supplierId, setSupplierId] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  const billsSummary = useMemo(() => {
    const active = purchases.filter(p => !p.isVoided && !p.isDeleted);
    const totalPurchases = active.reduce((acc, b) => acc + (b.totalAmount || 0), 0);
    const totalPaid = active.reduce((acc, b) => acc + (b.amountPaid || 0), 0);
    const totalOutstanding = Math.max(0, totalPurchases - totalPaid);
    return {
      totalPurchases,
      totalPaid,
      totalOutstanding,
      count: active.length,
    };
  }, [purchases]);

  // Multi-Currency & Forex States
  const [billCurrency, setBillCurrency] = useState(tenant?.currency || 'PKR');
  const [billExchangeRate, setBillExchangeRate] = useState('1.0');
  const [isFetchingRate, setIsFetchingRate] = useState(false);

  // Pay Credit Bill Modal States
  const [selectedPaymentBill, setSelectedPaymentBill] = useState<any | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('');
  const [paymentExchangeRateInput, setPaymentExchangeRateInput] = useState('1.0');
  const [isFetchingPayRate, setIsFetchingPayRate] = useState(false);
  const [paymentAccountMethod, setPaymentAccountMethod] = useState<'cash' | 'bank'>('cash');
  const [paymentDate, setPaymentDate] = useState(localDateStr(new Date()));
  const [paymentMemo, setPaymentMemo] = useState('');
  const [modalPaymentAccountId, setModalPaymentAccountId] = useState('');

  // Exchange rate lookup helper
  const getExchangeRate = async (fromCur: string, toCur: string): Promise<number> => {
    return fetchExchangeRate(fromCur, toCur);
  };

  useEffect(() => {
    if (tenant?.currency) {
      setBillCurrency(tenant.currency);
    }
  }, [tenant?.currency]);

  // Supplier inline creation
  const [isAddingSupplier, setIsAddingSupplier] = useState(false);
  const [newSupplierForm, setNewSupplierForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: ''
  });

  // Custom (new) product creation choice
  const [isAddingCustomProduct, setIsAddingCustomProduct] = useState(false);
  const [customProduct, setCustomProduct] = useState({
    name: '',
    sku: '',
    price: '',
    cost: '',
    taxRate: '0',
    valuationMethod: 'WAC' as 'WAC' | 'FIFO',
    quantity: '1'
  });

  useEffect(() => {
    if (tenant?.id) {
      const unsubProducts = subscribeProducts(tenant.id);
      const unsubAccounts = subscribeAccounts(tenant.id);
      const unsubContacts = subscribeContacts(tenant.id);
      const unsubPurchases = subscribePurchases(tenant.id);
      return () => {
        unsubProducts();
        unsubAccounts();
        unsubContacts();
        unsubPurchases();
      };
    }
  }, [tenant?.id, subscribeProducts, subscribeAccounts, subscribeContacts, subscribePurchases]);

  const suppliers = contacts.filter(c => c.type === 'supplier');
  const inventoryAccount = accounts.find(a => a.code === '1200' || a.name.toLowerCase().includes('inventory'));

  const total = cart.reduce((sum, item) => sum + (item.quantity * item.cost), 0);
  const subtotal = total;
  const taxAmount = 0;

  const addToCart = (product: any) => {
    const existing = cart.find(i => i.productId === product.id);
    if (existing) {
      setCart(cart.map(i => i.productId === product.id ? { ...i, quantity: i.quantity + 1 } : i));
    } else {
      setCart([...cart, { productId: product.id, name: product.name, quantity: 1, cost: product.cost || 0 }]);
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !newSupplierForm.name.trim()) return;

    const path = `tenants/${tenant.id}/contacts`;
    try {
      const docRef = await addDoc(collection(db, path), {
        name: newSupplierForm.name.trim(),
        email: newSupplierForm.email.trim() || '',
        phone: newSupplierForm.phone.trim() || '',
        address: newSupplierForm.address.trim() || '',
        type: 'supplier',
        balance: 0,
        isDeleted: false,
        deleted: false,
        createdAt: serverTimestamp()
      });
      setSupplierId(docRef.id);
      setIsAddingSupplier(false);
      setNewSupplierForm({ name: '', email: '', phone: '', address: '' });
      addToast("Supplier registered successfully", 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleAddCustomToCart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customProduct.name.trim()) {
      addToast("Product name is required.", "error");
      return;
    }

    const qty = parseInt(customProduct.quantity) || 1;
    const costPrice = parseFloat(customProduct.cost) || 0;
    const sellingPrice = parseFloat(customProduct.price) || 0;
    const sku = customProduct.sku.trim() || generateSecureCode('SKU', 6);

    const cartItem = {
      productId: generateSecureCode('TMP', 8),
      name: customProduct.name.trim(),
      quantity: qty,
      cost: costPrice,
      isNewProduct: true,
      sku: sku,
      price: sellingPrice,
      taxRate: parseFloat(customProduct.taxRate) || 0,
      valuationMethod: customProduct.valuationMethod
    };

    setCart([...cart, cartItem]);
    setCustomProduct({
      name: '',
      sku: '',
      price: '',
      cost: '',
      taxRate: '0',
      valuationMethod: 'WAC',
      quantity: '1'
    });
    setIsAddingCustomProduct(false);
    addToast("New product choice added to draft bill", 'success');
  };

  const handlePurchase = async () => {
    if (!tenant?.id || !user || !supplierId || !paymentAccountId || cart.length === 0 || !inventoryAccount) {
      addToast("Please select supplier, payment account, and items.", "error");
      return;
    }
    if (!Number.isFinite(total) || Number(total.toFixed(2)) <= 0) {
      addToast("Bill total must be greater than zero.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      // 1. Pre-register any newly purchased custom items into the product/inventory catalog with 0 stock
      const finalItems = [];
      for (const item of cart) {
        if (item.isNewProduct) {
          const productRef = doc(collection(db, 'tenants', tenant.id, 'products'));
          await setDoc(productRef, {
            id: productRef.id,
            name: item.name,
            sku: item.sku || generateSecureCode('SKU', 6),
            barcode: '',
            category: 'Purchase',
            price: Number(item.price || 0),
            cost: Number(item.cost || 0),
            stockLevel: 0, // Starts at 0, recordPurchase transaction will add the purchased quantity
            taxRate: Number(item.taxRate || 0),
            valuationMethod: item.valuationMethod || 'WAC',
            isDeleted: false,
            createdAt: serverTimestamp()
          });

          finalItems.push({
            productId: productRef.id,
            name: item.name,
            quantity: item.quantity,
            cost: item.cost
          });
        } else {
          finalItems.push({
            productId: item.productId,
            name: item.name,
            quantity: item.quantity,
            cost: item.cost
          });
        }
      }

      const selectedAcc = accounts.find(a => a.id === paymentAccountId);
      const isCreditPurchase = selectedAcc?.code === '2000' || (selectedAcc?.type === 'liability' && selectedAcc?.name?.toLowerCase().includes('payable'));

      if (!isCreditPurchase) {
        const blocker = getPaymentBlocker({
          amount: total,
          account: selectedAcc,
          outgoing: true,
          format: (n) => formatCurrency(n, tenant?.currency || 'USD')
        });
        if (blocker) {
          addToast(blocker, "error");
          setIsProcessing(false);
          return;
        }
      }

      // 2. Perform recordPurchase transaction with real product IDs
      await recordPurchase(tenant.id, {
        supplierId,
        total,
        subtotal,
        tax: taxAmount,
        items: finalItems,
        billNumber,
        method: isCreditPurchase ? 'credit' : (selectedAcc && isBankAccount(selectedAcc) ? 'bank' : 'cash'),
        currency: billCurrency,
        exchangeRate: 1.0,
        accounts: {
          inventory: inventoryAccount.id,
          payment: paymentAccountId
        }
      }, { id: user.uid, email: user.email });

      setCart([]);
      setBillNumber(`BILL-${Date.now().toString().slice(-6)}`);
      addToast("Purchase recorded successfully", 'success');
      setActiveTab('history');
    } catch (error: any) {
      addToast("Purchase failed: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async (id: string, number: string) => {
    if (!tenant?.id) return;
    try {
      const purchaseRef = doc(db, `tenants/${tenant.id}/purchases`, id);
      const purchaseSnap = await getDoc(purchaseRef);
      const purchaseData = purchaseSnap.data();
      const billNumberValue = purchaseData?.billNumber || number;

      const batch = writeBatch(db);
      batch.update(purchaseRef, {
        deleted: false,
        isDeleted: false,
        restoredAt: serverTimestamp()
      });

      // 1. Revert product stock level adjustments (add stock back since we are restoring/undeleting the purchase)
      if (purchaseData?.items) {
        for (const item of purchaseData.items) {
          const productRef = doc(db, `tenants/${tenant.id}/products`, item.productId);
          const prodSnap = await getDoc(productRef);
          if (prodSnap.exists()) {
            const prodData = prodSnap.data();
            const currentStock = prodData.stockLevel || 0;
            const effectiveBaseQty = item.baseQuantity !== undefined && item.baseQuantity !== null
              ? Number(item.baseQuantity)
              : Number(item.quantity * (item.unitMultiplier || 1));
            batch.update(productRef, {
              stockLevel: currentStock + effectiveBaseQty,
              updatedAt: serverTimestamp()
            });
          }
        }
      }

      // 2. Query and restore ALL journal entries matching this reference/billNumber
      const entriesRef = collection(db, `tenants/${tenant.id}/journalEntries`);
      const q = query(entriesRef, where("reference", "==", billNumberValue));
      const qSnap = await getDocs(q);

      qSnap.docs.forEach(entryDoc => {
        batch.update(entryDoc.ref, {
          isDeleted: false,
          restoredAt: serverTimestamp()
        });
      });

      await batch.commit();
      await rebuildAccountBalances(tenant.id);

      addToast(`Restored Bill ${number} and rebuilt balances`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/purchases/${id}`);
    }
  };

  const handleVoidBill = async (id: string, number: string) => {
    if (!tenant?.id || !user) return;
    const reason = prompt(`Enter reason for voiding Bill ${number}:`);
    if (!reason) return;

    if (!await confirmAction(`Are you sure you want to void Bill ${number}? This will reverse inventory, FIFO cost layers, supplier balance, and ledger postings.`, "Void Bill", true)) return;

    try {
      await voidPurchase(tenant.id, id, reason, { id: user.uid, email: user.email });
      addToast(`Bill ${number} voided and inventory/ledger records reversed.`, 'success');
    } catch (error: any) {
      addToast(`Error voiding bill: ${error.message || String(error)}`, 'error');
    }
  };

  const handleRecordBillPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || !selectedPaymentBill || !modalPaymentAccountId) {
      addToast("Missing required fields for recording payment.", "error");
      return;
    }

    const payAmount = parseFloat(paymentAmountInput);
    if (!Number.isFinite(payAmount) || Number(payAmount.toFixed(2)) <= 0) {
      addToast("Payment amount must be greater than zero.", "error");
      return;
    }

    const apAccount = accounts.find(a => a.code === '2000');
    if (!apAccount) {
      addToast("Accounts Payable account (code 2000) not found.", "error");
      return;
    }

    const payAcc = accounts.find(a => a.id === modalPaymentAccountId);
    const blocker = getPaymentBlocker({ amount: payAmount, account: payAcc, outgoing: true, format: (n) => formatCurrency(n, tenant?.currency || 'USD') });
    if (blocker) {
      addToast(blocker, "error");
      return;
    }

    setIsProcessing(true);
    try {
      const payRate = parseFloat(paymentExchangeRateInput) || 1.0;
      await recordPayment(tenant.id, {
        targetType: 'purchase',
        targetId: selectedPaymentBill.id,
        amount: payAmount,
        paymentAccountId: modalPaymentAccountId,
        receivablePayableAccountId: apAccount.id,
        date: parseLocalDate(paymentDate),
        memo: paymentMemo || `Paid supplier bill ${selectedPaymentBill.billNumber}`,
        paymentExchangeRate: payRate
      }, { id: user.uid, email: user.email });

      addToast(`Payment of ${formatCurrency(payAmount, selectedPaymentBill.currency || 'USD')} logged successfully`, 'success');
      setSelectedPaymentBill(null);
      await rebuildAccountBalances(tenant.id);
    } catch (err: any) {
      addToast("Payment failed: " + err.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const getLiveForexImpact = () => {
    if (!selectedPaymentBill) return null;
    const isForeign = false;
    if (!isForeign) return null;

    const amt = parseFloat(paymentAmountInput) || 0;
    const originalRate = selectedPaymentBill.exchangeRate || 1.0;
    const currentRate = parseFloat(paymentExchangeRateInput) || 1.0;

    const originalBase = amt * originalRate;
    const currentBase = amt * currentRate;
    const diff = currentBase - originalBase;

    return {
      diff: Number(diff.toFixed(2)),
      isLoss: diff > 0,
      isGain: diff < 0
    };
  };

  const billCharts = useMemo(() => {
    const live = purchases.filter((p: any) => !p.isDeleted && !p.isVoided);
    const trend = monthlySeries(live, (p: any) => toDate(p.date), (p: any) => ({ Billed: p.totalAmount, Paid: p.totalPaid ?? p.amountPaid ?? (p.paymentStatus === 'paid' ? p.totalAmount : 0) }));
    const status = ['paid', 'partial', 'unpaid'].map((st, i) => ({ name: st[0].toUpperCase() + st.slice(1), value: live.filter((p: any) => p.paymentStatus === st).reduce((s: number, p: any) => s + (p.totalAmount || 0), 0), color: [C.emerald, C.amber, C.rose][i] }));
    const suppliers = sumBy(live, (p: any) => p.supplierName || 'Unknown', (p: any) => p.totalAmount, 6);
    return { trend, status, suppliers };
  }, [purchases]);

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 sm:mb-10 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-rose-600 rounded-xl flex items-center justify-center shadow-xs">
            <Truck className="text-white w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold text-text-main tracking-tight font-display">
              Supplier Bills
            </h1>

          </div>
        </div>

        <div className="flex bg-bg-alt p-1.5 rounded-xl border border-border-subtle shadow-sm">
          <button
            onClick={() => setActiveTab('record')}
            className={cn(
              "px-5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer",
              activeTab === 'record' ? "bg-brand-primary text-white shadow-sm" : "text-text-muted hover:text-text-main"
            )}
          >
            Record Bill
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={cn(
              "px-5 py-2 text-xs font-semibold rounded-lg transition-all flex items-center gap-2 cursor-pointer",
              activeTab === 'history' ? "bg-brand-primary text-white shadow-sm" : "text-text-muted hover:text-text-main"
            )}
          >
            <History className="w-3.5 h-3.5" />
            Bill History
          </button>
        </div>
      </div>

      {activeTab === 'history' && billCharts.trend.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-8">
          <ChartCard className="lg:col-span-2" title="Billed vs Paid" subtitle="Monthly supplier spend" badge="Combo">
            <ComboChart data={billCharts.trend} series={[{ key: 'Billed', color: C.rose }, { key: 'Paid', color: C.emerald, type: 'line' } as any]} />
          </ChartCard>
          <ChartCard title="Payment Status" subtitle="Value by status" badge="Doughnut">
            <DoughnutChart data={billCharts.status} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Top Suppliers" subtitle="By billed value" badge="Ranked">
            <HorizontalBarChart data={billCharts.suppliers} yWidth={100} />
          </ChartCard>
          <ChartCard className="lg:col-span-2" title="Cumulative Purchases" subtitle="Running totals" badge="Cumulative">
            <CumulativeChart data={billCharts.trend} series={[{ key: 'Billed', color: C.violet }, { key: 'Paid', color: C.teal }]} />
          </ChartCard>
        </div>
      )}

      {activeTab === 'record' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          {/* Left: Product Selection */}
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-bg-card p-8 rounded-2xl border border-border-subtle shadow-sm relative overflow-hidden group">
               <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                  <Package className="w-24 h-24 text-text-main" />
               </div>
               <div className="flex justify-between items-center mb-8">
                 <h2 className="text-xs font-medium tracking-[0.4em] text-text-muted ">Available Stock Inventory</h2>
                 <button
                   type="button"
                   onClick={() => setIsAddingCustomProduct(!isAddingCustomProduct)}
                   className="px-5 py-2.5 bg-bg-alt hover:bg-bg-card text-brand-primary border border-border-subtle hover:border-brand-primary rounded-xl text-xs font-medium transition-all flex items-center gap-2 "
                 >
                   {isAddingCustomProduct ? (
                     <>
                       <X className="w-3.5 h-3.5 text-brand-rose" /> Select from Stock
                     </>
                   ) : (
                     <>
                       <Plus className="w-3.5 h-3.5" /> Buy New Item
                     </>
                   )}
                 </button>
               </div>

               {!isAddingCustomProduct && (
                 <div className="relative mb-6">
                   <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-50" />
                   <input
                     type="text"
                     placeholder="Search products by name..."
                     value={productSearch}
                     onChange={e => setProductSearch(e.target.value)}
                     className="w-full bg-bg-alt/50 border border-border-subtle rounded-2xl pl-11 pr-4 py-3.5 text-xs font-semibold text-text-main placeholder-text-muted/50 focus:outline-none focus:ring-1 focus:ring-brand-primary "
                   />
                 </div>
               )}

               {isAddingCustomProduct ? (
                 <form onSubmit={handleAddCustomToCart} className="space-y-6 bg-bg-alt/30 p-6 border border-border-subtle rounded-2xl animate-in slide-in-from-top-3 duration-300">
                   <h3 className="text-xs font-semibold text-text-main ">Buy and Register New Product</h3>
                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Product Name *</label>
                       <input
                         type="text"
                         required
                         placeholder="e.g. Standard Keyboard"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary "
                         value={customProduct.name}
                         onChange={e => setCustomProduct({ ...customProduct, name: e.target.value })}
                       />
                     </div>
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">SKU</label>
                       <input
                         type="text"
                         placeholder="e.g. KB-101"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary "
                         value={customProduct.sku}
                         onChange={e => setCustomProduct({ ...customProduct, sku: e.target.value })}
                       />
                     </div>
                   </div>

                   <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Purchase Cost *</label>
                       <input
                         type="number"
                         required
                         step="any"
                         placeholder="0.00"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                         value={customProduct.cost}
                         onChange={e => setCustomProduct({ ...customProduct, cost: e.target.value })}
                       />
                     </div>
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Selling Price *</label>
                       <input
                         type="number"
                         required
                         step="any"
                         placeholder="0.00"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                         value={customProduct.price}
                         onChange={e => setCustomProduct({ ...customProduct, price: e.target.value })}
                       />
                     </div>
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Tax Rate (%)</label>
                       <input
                         type="number"
                         step="any"
                         placeholder="0"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                         value={customProduct.taxRate}
                         onChange={e => setCustomProduct({ ...customProduct, taxRate: e.target.value })}
                       />
                     </div>
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Quantity *</label>
                       <input
                         type="number"
                         required
                         min="1"
                         placeholder="1"
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                         value={customProduct.quantity}
                         onChange={e => setCustomProduct({ ...customProduct, quantity: e.target.value })}
                       />
                     </div>
                   </div>

                   <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">Valuation Method</label>
                       <select
                         className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-semibold text-text-main focus:outline-none cursor-pointer"
                         value={customProduct.valuationMethod}
                         onChange={e => setCustomProduct({ ...customProduct, valuationMethod: e.target.value as 'WAC' | 'FIFO' })}
                       >
                         <option value="WAC">Weighted Average Cost</option>
                         <option value="FIFO">First In, First Out</option>
                       </select>
                     </div>
                   </div>

                   <button
                     type="submit"
                     className="w-full bg-brand-primary text-white font-semibold py-3 rounded-xl hover:opacity-90 transition-all text-xs cursor-pointer"
                   >
                     Add New Product to Bill
                   </button>
                 </form>
               ) : (
                 <div className="border border-border-subtle rounded-xl divide-y divide-border-subtle max-h-[340px] overflow-y-auto bg-bg-card">
                   {products
                     .filter(product => product.name.toLowerCase().includes(productSearch.trim().toLowerCase()))
                     .map(product => (
                     <button
                       type="button"
                       key={product.id}
                       onClick={() => addToCart(product)}
                       className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-bg-alt/60 transition-colors text-left group/product cursor-pointer"
                     >
                       <div className="flex items-center gap-3 min-w-0">
                         <div className="w-8 h-8 rounded-lg bg-bg-alt border border-border-subtle flex items-center justify-center group-hover/product:bg-brand-primary transition-colors shrink-0">
                           <Package className="w-4 h-4 text-text-muted group-hover/product:text-white transition-colors" />
                         </div>
                         <div className="min-w-0">
                           <p className="text-xs font-semibold text-text-main truncate">{product.name}</p>
                           <p className="text-[10px] text-text-muted font-mono">Stock: {product.stockLevel || 0}</p>
                         </div>
                       </div>
                       <div className="flex items-center gap-2.5 shrink-0">
                         <span className="text-xs font-mono text-text-muted">{formatCurrency(product.cost || 0, tenant?.currency || 'USD')}</span>
                         <span className="w-6 h-6 rounded-md bg-brand-primary/10 text-brand-primary group-hover/product:bg-brand-primary group-hover/product:text-white flex items-center justify-center transition-colors">
                           <Plus className="w-3.5 h-3.5" />
                         </span>
                       </div>
                     </button>
                   ))}
                   {products.filter(product => product.name.toLowerCase().includes(productSearch.trim().toLowerCase())).length === 0 && (
                     <div className="py-10 text-center text-text-muted font-semibold text-xs">
                       No products match your search
                     </div>
                   )}
                 </div>
               )}
            </div>

            <div className="bg-bg-card p-8 rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
              <h2 className="text-xs font-medium tracking-[0.4em] text-text-muted mb-8 ">Bill Items List</h2>
              <ScrollArrows variant="strip" wrapperClassName="-mx-8">
                <table className="w-full">
                  <thead>
                    <tr className="bg-bg-alt/50 border-y border-border-subtle">
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted ">Product / Service</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted ">Quantity</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted ">Unit Cost</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted ">Subtotal</th>
                      <th className="px-8 py-4"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/30">
                    {cart.map((item, idx) => (
                      <tr key={idx} className="group hover:bg-bg-alt/30 transition-colors">
                        <td className="px-8 py-5 text-[13px] font-semibold text-text-main tracking-tight">{item.name}</td>
                        <td className="px-8 py-5">
                          <input
                            type="number"
                            className="w-20 bg-bg-alt border border-border-subtle rounded-xl px-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner"
                            value={item.quantity}
                            onChange={e => {
                              const val = parseInt(e.target.value);
                              setCart(cart.map((it, i) => i === idx ? { ...it, quantity: isNaN(val) ? 0 : val } : it));
                            }}
                          />
                        </td>
                        <td className="px-8 py-5">
                          <div className="relative">
                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-text-muted opacity-40">{tenant?.currency || 'USD'}</span>
                            <input
                              type="number"
                              className="w-28 bg-bg-alt border border-border-subtle rounded-xl pl-6 pr-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner"
                              value={item.cost}
                              onChange={e => {
                                const val = parseFloat(e.target.value);
                                setCart(cart.map((it, i) => i === idx ? { ...it, cost: isNaN(val) ? 0 : val } : it));
                              }}
                            />
                          </div>
                        </td>
                        <td className="px-6 py-4 zb-body font-semibold">{formatCurrency(item.quantity * item.cost, tenant?.currency || 'USD')}</td>
                        <td className="px-8 py-5 text-right">
                          <button
                            onClick={() => setCart(cart.filter((_, i) => i !== idx))}
                            className="text-text-muted hover:text-brand-rose p-2 hover:bg-brand-rose/10 rounded-xl transition-all"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {cart.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-24 text-center text-text-muted font-semibold text-xs opacity-40">No products added to this bill yet</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollArrows>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-brand-primary text-white p-6 rounded-2xl shadow-sm relative overflow-hidden">
              <div className="absolute top-0 right-0 p-6 opacity-10">
                 <Truck className="w-32 h-32 text-white" />
              </div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-white/80 mb-6 relative z-10">Supplier Bill</h2>

              <div className="space-y-6 relative z-10">
                <div>
                  <label className="text-xs font-medium opacity-60 block mb-2 pl-1">Bill Number</label>
                  <input
                    className="w-full bg-white/10 border border-white/20 rounded-2xl px-5 py-4 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-white/50 shadow-inner"
                    value={billNumber}
                    onChange={e => setBillNumber(e.target.value)}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-2 pl-1">
                    <label className="text-xs font-medium opacity-60 block">Source Supplier *</label>
                    <button
                      type="button"
                      onClick={() => setIsAddingSupplier(!isAddingSupplier)}
                      className="text-xs font-medium text-white hover:text-white/80 flex items-center gap-1.5 transition-colors"
                    >
                      {isAddingSupplier ? (
                        <>
                          <X className="w-3.5 h-3.5" /> Cancel
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" /> + New Supplier
                        </>
                      )}
                    </button>
                  </div>

                  {isAddingSupplier ? (
                    <div className="space-y-4 bg-white/5 p-5 border border-white/10 rounded-2xl">
                      <p className="text-xs font-medium text-white/80">Register New Supplier</p>
                      <div>
                        <input
                          type="text"
                          required
                          placeholder="SUPPLIER NAME..."
                          className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:border-white/50 "
                          value={newSupplierForm.name}
                          onChange={e => setNewSupplierForm({ ...newSupplierForm, name: e.target.value })}
                        />
                      </div>
                      <div>
                        <input
                          type="email"
                          placeholder="EMAIL ADDRESS..."
                          className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:border-white/50"
                          value={newSupplierForm.email}
                          onChange={e => setNewSupplierForm({ ...newSupplierForm, email: e.target.value })}
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder="PHONE..."
                          className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:border-white/50 "
                          value={newSupplierForm.phone}
                          onChange={e => setNewSupplierForm({ ...newSupplierForm, phone: e.target.value })}
                        />
                      </div>
                      <div>
                        <input
                          type="text"
                          placeholder="ADDRESS..."
                          className="w-full bg-white/10 border border-white/20 rounded-xl px-4 py-2.5 text-xs font-semibold text-white placeholder-white/40 focus:outline-none focus:border-white/50 "
                          value={newSupplierForm.address}
                          onChange={e => setNewSupplierForm({ ...newSupplierForm, address: e.target.value })}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddSupplier}
                        className="w-full bg-white text-brand-primary py-2 rounded-xl text-xs font-medium hover:bg-opacity-95 transition-all"
                      >
                        SAVE & SELECT SUPPLIER
                      </button>
                    </div>
                  ) : (
                    <select
                      className="w-full bg-white/15 border border-white/25 rounded-xl px-4 py-3 text-sm font-semibold text-white focus:outline-none appearance-none cursor-pointer"
                      value={supplierId}
                      onChange={e => setSupplierId(e.target.value)}
                    >
                      <option value="" disabled className="bg-bg-card text-text-main">Select Supplier</option>
                      {suppliers.map(s => (
                        <option key={s.id} value={s.id} className="bg-bg-card text-text-main">{s.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Multi-Currency Support (Hidden as requested to enforce single currency) */}
                {false && (
                <div className="p-4 rounded-2xl border border-white/15 bg-white/5 space-y-3 mb-4">
                  <div>
                    <span className="text-xs font-medium text-white font-display flex items-center gap-1.5">
                      <Coins className="w-4 h-4 text-white" /> Multi-Currency Settings
                    </span>

                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <span className="text-[8px] font-semibold text-white/70 font-display">Bill Currency</span>
                      <select
                        className="w-full bg-white/10 border border-white/20 p-2.5 rounded-xl text-xs font-semibold text-white cursor-pointer focus:outline-none"
                        value={billCurrency}
                        onChange={async (e) => {
                          const cur = e.target.value;
                          setBillCurrency(cur);
                          if (cur === (tenant?.currency || 'USD')) {
                            setBillExchangeRate('1.0');
                          } else {
                            setIsFetchingRate(true);
                            try {
                              const rate = await getExchangeRate(cur, tenant?.currency || 'USD');
                              setBillExchangeRate(rate.toString());
                            } catch (err) {
                              console.error(err);
                            } finally {
                              setIsFetchingRate(false);
                            }
                          }
                        }}
                      >
                        <option value="USD" className="text-black">USD - US Dollar</option>
                        <option value="EUR" className="text-black">EUR - Euro</option>
                        <option value="GBP" className="text-black">GBP - British Pound</option>
                        <option value="PKR" className="text-black">PKR - Pakistani Rupee</option>
                        <option value="INR" className="text-black">INR - Indian Rupee</option>
                        <option value="AED" className="text-black">AED - UAE Dirham</option>
                        <option value="CAD" className="text-black">CAD - Canadian Dollar</option>
                      </select>
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[8px] font-semibold text-white/70 font-display">Exchange Rate ({tenant?.currency || 'USD'} per unit)</span>
                      <div className="relative">
                        <input
                          type="number"
                          step="any"
                          className="w-full pl-3 pr-8 py-2.5 bg-white/10 border border-white/20 rounded-xl text-xs font-semibold text-white font-mono focus:outline-none"
                          value={billExchangeRate}
                          onChange={e => setBillExchangeRate(e.target.value)}
                          disabled={billCurrency === (tenant?.currency || 'USD')}
                        />
                        {isFetchingRate && (
                          <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                            <Clock className="w-3 h-3 animate-spin text-white" />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
                )}

                <div>
                  <label className="text-xs font-medium text-white/80 block mb-2 pl-1">Payment / Credit Account *</label>
                  <select
                    className="w-full bg-white/15 border border-white/25 rounded-xl px-4 py-3 text-sm font-semibold text-white focus:outline-none appearance-none cursor-pointer"
                    value={paymentAccountId}
                    onChange={e => setPaymentAccountId(e.target.value)}
                  >
                    <option value="" disabled className="bg-bg-card text-text-main">Select Payment or Payable Account</option>
                    {deduplicateAccounts(accounts).filter(a => a.code === '2000' || (a.type === 'liability' && a.name.toLowerCase().includes('payable'))).map(a => (
                      <option key={a.id} value={a.id} className="bg-bg-card text-text-main">
                        [{a.code}] {a.name} (Credit / Unpaid Bill)
                      </option>
                    ))}
                    {deduplicateAccounts(accounts).filter(isLiquidPaymentAccount).map(a => (
                      <option key={a.id} value={a.id} className="bg-bg-card text-text-main">
                        [{a.code}] {a.name} ({formatCurrency(a.balance || 0, tenant?.currency || 'USD')})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-12 pt-10 border-t border-white/10 space-y-4 relative z-10">
                <div className="space-y-1">
                   <p className="text-xs font-medium tracking-[0.3em] opacity-40">Aggregate Liability</p>
                   <div className="flex justify-between items-end">
                      <span className="text-4xl font-semibold tracking-tighter">{formatCurrency(total, tenant?.currency || 'PKR')}</span>
                   </div>
                </div>
              </div>

              <button
                onClick={handlePurchase}
                disabled={isProcessing || cart.length === 0 || !hasAccess}
                className="w-full bg-white text-brand-primary font-semibold tracking-[0.2em] py-5 rounded-2xl mt-10 flex items-center justify-center gap-3 hover:bg-opacity-90 transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed group"
              >
                <CheckCircle className="w-5 h-5 group-hover:scale-110 transition-transform" />
                {isProcessing ? 'SYNCHRONIZING...' : hasAccess ? 'COMMIT PURCHASE' : 'CLEARANCE DENIED'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Bills Summary KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 shadow-xs flex flex-col justify-between min-w-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-text-muted truncate">Total Purchases</span>
                  <div className="p-1.5 bg-brand-primary/10 rounded-lg text-brand-primary shrink-0">
                    <FileText className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-text-main tabular-nums truncate block"
                  title={formatCurrency(billsSummary.totalPurchases, tenant?.currency || 'USD')}
                >
                  {formatCurrency(billsSummary.totalPurchases, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Billed vendor orders</span>
            </div>

            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 shadow-xs flex flex-col justify-between min-w-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-text-muted truncate">Paid Out</span>
                  <div className="p-1.5 bg-emerald-500/10 rounded-lg text-emerald-600 shrink-0">
                    <CheckCircle className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-text-main tabular-nums truncate block"
                  title={formatCurrency(billsSummary.totalPaid, tenant?.currency || 'USD')}
                >
                  {formatCurrency(billsSummary.totalPaid, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Settled payments</span>
            </div>

            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 shadow-xs flex flex-col justify-between min-w-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-text-muted truncate">Outstanding Due</span>
                  <div className="p-1.5 bg-rose-500/10 rounded-lg text-rose-600 shrink-0">
                    <Truck className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p 
                  className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-rose-600 tabular-nums truncate block"
                  title={formatCurrency(billsSummary.totalOutstanding, tenant?.currency || 'USD')}
                >
                  {formatCurrency(billsSummary.totalOutstanding, tenant?.currency || 'USD')}
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">Pending supplier balance</span>
            </div>

            <div className="bg-bg-card border border-border-subtle rounded-xl p-4 shadow-xs flex flex-col justify-between min-w-0">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-medium text-text-muted truncate">Total Bills</span>
                  <div className="p-1.5 bg-amber-500/10 rounded-lg text-amber-600 shrink-0">
                    <Package className="w-3.5 h-3.5" />
                  </div>
                </div>
                <p className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-text-main tabular-nums truncate block">
                  {billsSummary.count} <span className="text-xs font-normal text-text-muted">records</span>
                </p>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-2">All recorded invoices</span>
            </div>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
            {purchases.length === 0 ? (
              <div className="p-10 text-center">
                <Truck className="text-text-muted opacity-30 w-8 h-8 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-text-main mb-1">No Bills Found</h3>
                <p className="text-text-muted text-xs max-w-xs mx-auto mb-5">No supplier bills have been recorded yet.</p>
                <button
                  onClick={() => setActiveTab('record')}
                  className="bg-brand-primary text-white px-5 py-2.5 rounded-xl text-xs font-semibold shadow-sm hover:opacity-90 transition-all cursor-pointer"
                >
                  Record First Bill
                </button>
              </div>
            ) : (
              <ScrollArrows variant="strip">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-alt/60 border-b border-border-subtle text-[11px] uppercase tracking-wider text-text-muted font-semibold">
                    <tr>
                      <th className="px-4 py-3">Bill #</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3">Items</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Total</th>
                      <th className="px-4 py-3 text-right">Paid</th>
                      <th className="px-4 py-3 text-right">Due</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {purchases.map(bill => {
                      const supplier = contacts.find(c => c.id === bill.supplierId);
                      const paidAmt = bill.totalPaid ?? bill.amountPaid ?? 0;
                      const dueAmt = Math.max(0, (bill.totalAmount || 0) - paidAmt);
                      const status = bill.isVoided ? 'voided' : (bill.paymentStatus || (dueAmt <= 0 ? 'paid' : 'unpaid'));
                      return (
                        <tr key={bill.id} className="hover:bg-bg-alt/40 transition-colors">
                          <td className="px-4 py-3 font-mono font-semibold text-text-main">#{bill.billNumber}</td>
                          <td className="px-4 py-3 font-semibold text-text-main">{bill.supplierName || supplier?.name || 'Unknown Supplier'}</td>
                          <td className="px-4 py-3 text-text-muted">{bill.items?.length || 0} items</td>
                          <td className="px-4 py-3">
                            <span className={cn(
                              "inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border capitalize",
                              status === 'voided'
                                ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                                : status === 'paid'
                                ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                                : "bg-amber-500/10 text-amber-600 border-amber-500/20"
                            )}>
                              {status} · {bill.paymentMethod || 'cash'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-text-main">
                            {formatCurrency(bill.totalAmount || 0, tenant?.currency || 'PKR')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-emerald-600">
                            {formatCurrency(paidAmt, tenant?.currency || 'PKR')}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold text-amber-600">
                            {formatCurrency(dueAmt, tenant?.currency || 'PKR')}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {!bill.isVoided && status !== 'paid' && dueAmt > 0 && (
                                <button
                                  onClick={() => {
                                    setSelectedPaymentBill(bill);
                                    const remaining = Number(dueAmt.toFixed(2));
                                    setPaymentAmountInput(remaining.toString());
                                    setPaymentExchangeRateInput('1.0');
                                    setPaymentAccountMethod('cash');
                                    setPaymentMemo(`Paid supplier bill ${bill.billNumber}`);
                                    const defaultAsset = deduplicateAccounts(accounts).find(a => isLiquidPaymentAccount(a) && hasFunds(a)) || deduplicateAccounts(accounts).find(isLiquidPaymentAccount);
                                    setModalPaymentAccountId(defaultAsset?.id || '');
                                  }}
                                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-[11px] font-semibold transition-all inline-flex items-center gap-1 cursor-pointer"
                                  title="Record Bill Payment"
                                >
                                  <Coins className="w-3.5 h-3.5" />
                                  Pay
                                </button>
                              )}
                              <button
                                onClick={() => handleVoidBill(bill.id, bill.billNumber)}
                                disabled={bill.isVoided}
                                className={cn(
                                  "p-1.5 rounded-lg transition-all border cursor-pointer",
                                  bill.isVoided
                                    ? "opacity-30 cursor-not-allowed bg-bg-alt text-text-muted border-border-subtle"
                                    : "bg-bg-alt text-text-muted hover:text-brand-rose hover:bg-brand-rose/10 border-border-subtle"
                                )}
                                title={bill.isVoided ? "Bill Voided" : "Void Bill"}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
        </div>
      )}

      {/* Record Vendor Payment Modal */}
      <AnimatePresence>
        {selectedPaymentBill && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              className="bg-bg-card border border-border-subtle rounded-2xl shadow-sm w-full max-w-xl overflow-hidden relative text-left"
            >
              {/* Modal Header */}
              <div className="bg-brand-primary p-8 text-white relative overflow-hidden">
                <div className="absolute top-0 right-0 p-8 opacity-10">
                  <Coins className="w-32 h-32 text-white" />
                </div>
                <div className="flex justify-between items-start relative z-10">
                  <div>
                    <span className="text-xs font-medium tracking-[0.3em] text-white/60 block mb-1">Treasury Settlement</span>
                    <h2 className="text-3xl font-semibold tracking-tight">Record Bill Payment</h2>
                    <p className="text-xs font-semibold opacity-80 mt-1">Settling vendor liability for Bill #{selectedPaymentBill.billNumber}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentBill(null)}
                    className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleRecordBillPayment} className="p-8 space-y-6">
                {/* Due Information Summary */}
                <div className="bg-bg-alt/50 border border-border-subtle rounded-2xl p-5 grid grid-cols-2 gap-4">
                  <div>
                    <span className="text-xs font-medium text-text-muted opacity-60 block">Original Bill Total</span>
                    <span className="text-lg font-semibold font-mono text-text-main">
                      {formatCurrency(selectedPaymentBill.totalAmount, tenant?.currency || 'PKR')}
                    </span>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-text-muted opacity-60 block">Outstanding Balance</span>
                    <span className="text-lg font-semibold font-mono text-brand-amber">
                      {formatCurrency(selectedPaymentBill.totalAmount - (selectedPaymentBill.totalPaid || 0), tenant?.currency || 'PKR')}
                    </span>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Amount to Pay */}
                  <div>
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1">
                      Payment Amount ({tenant?.currency || 'PKR'}) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      className="w-full bg-bg-alt border border-border-subtle rounded-2xl px-5 py-4 text-sm font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      value={paymentAmountInput}
                      onChange={e => setPaymentAmountInput(e.target.value)}
                    />
                  </div>

                  {/* Liquidity/Asset Account */}
                  <div>
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1">
                      Payment Account *
                    </label>
                    <select
                      required
                      className="w-full bg-bg-alt border border-border-subtle rounded-2xl px-5 py-4 text-sm font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer text-text-main"
                      value={modalPaymentAccountId}
                      onChange={e => setModalPaymentAccountId(e.target.value)}
                    >
                      <option value="" disabled className="text-text-muted">Select settlement source</option>
                      {deduplicateAccounts(accounts).filter(isLiquidPaymentAccount).map(a => (
                        <option key={a.id} value={a.id} disabled={!hasFunds(a)} className="text-text-main">[{a.code}] {a.name}{!hasFunds(a) ? ' – no balance' : ''}</option>
                      ))}
                    </select>
                  </div>

                  {/* Multi-Currency / Exchange Rate settlement options (Disabled) */}
                  {false && (
                    <div className="bg-amber-50/40 border border-amber-100 rounded-2xl p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-xs font-medium text-amber-800 flex items-center gap-1">
                          <Coins className="w-3.5 h-3.5 text-amber-600" /> Forex Settlement Rate
                        </span>
                        <span className="text-[9px] font-mono font-semibold text-amber-700">
                          Original Booking Rate: 1 {selectedPaymentBill.currency} = {selectedPaymentBill.exchangeRate || 1.0} {tenant?.currency || 'USD'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-1.5">
                          <span className="text-[8px] font-semibold text-amber-700">Payment Exchange Rate</span>
                          <div className="relative">
                            <input
                              type="number"
                              step="any"
                              className="w-full bg-white border border-amber-200 p-2.5 rounded-xl text-xs font-semibold text-amber-950 font-mono focus:outline-none focus:border-amber-400"
                              value={paymentExchangeRateInput}
                              onChange={e => setPaymentExchangeRateInput(e.target.value)}
                            />
                            {isFetchingPayRate && (
                              <div className="absolute right-2.5 top-1/2 -translate-y-1/2">
                                <Clock className="w-3.5 h-3.5 animate-spin text-amber-600" />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col justify-end">
                          <button
                            type="button"
                            onClick={async () => {
                              setIsFetchingPayRate(true);
                              try {
                                const rate = await getExchangeRate(selectedPaymentBill.currency, tenant?.currency || 'USD');
                                setPaymentExchangeRateInput(rate.toString());
                              } catch (err) {
                                console.error(err);
                              } finally {
                                setIsFetchingPayRate(false);
                              }
                            }}
                            className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 py-2.5 px-4 border border-amber-200 hover:border-amber-300 rounded-xl text-xs font-medium transition-all cursor-pointer text-center"
                          >
                            Fetch Market Rate
                          </button>
                        </div>
                      </div>

                      {/* Real-time calculated Forex Gain/Loss readout */}
                      {getLiveForexImpact() && (
                        <div className="pt-2 border-t border-amber-100 flex justify-between items-center">
                          <span className="text-xs font-medium text-amber-800">Calculated Forex Impact:</span>
                          {getLiveForexImpact()?.diff === 0 ? (
                            <span className="text-[10px] font-mono font-semibold text-gray-500">Neutral (0.00)</span>
                          ) : getLiveForexImpact()?.isGain ? (
                            <span className="text-[10px] font-mono font-semibold text-emerald-600">
                              Realized Gain: {formatCurrency(Math.abs(getLiveForexImpact()?.diff || 0), tenant?.currency || 'USD')} (Save)
                            </span>
                          ) : (
                            <span className="text-[10px] font-mono font-semibold text-rose-600">
                              Realized Loss: {formatCurrency(Math.abs(getLiveForexImpact()?.diff || 0), tenant?.currency || 'USD')} (Expense)
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-4">
                    {/* Payment Date */}
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1">Payment Date *</label>
                      <input
                        type="date"
                        required
                        className="w-full bg-bg-alt border border-border-subtle rounded-2xl px-5 py-3 text-xs font-semibold text-text-main focus:outline-none"
                        value={paymentDate}
                        onChange={e => setPaymentDate(e.target.value)}
                      />
                    </div>

                    {/* Memo */}
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1">Payment Notes / Memo</label>
                      <input
                        type="text"
                        placeholder="E.g., Bank wire transaction ID..."
                        className="w-full bg-bg-alt border border-border-subtle rounded-2xl px-5 py-3 text-xs font-semibold text-text-main focus:outline-none "
                        value={paymentMemo}
                        onChange={e => setPaymentMemo(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                {/* Footer buttons */}
                <div className="flex gap-4 pt-4 border-t border-border-subtle">
                  <button
                    type="button"
                    onClick={() => setSelectedPaymentBill(null)}
                    className="flex-1 py-4 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-text-muted font-semibold rounded-2xl text-[10px] transition-all cursor-pointer"
                  >
                    Discard
                  </button>
                  <button
                    type="submit"
                    disabled={isProcessing || !!getPaymentBlocker({ amount: paymentAmountInput, account: accounts.find(a => a.id === modalPaymentAccountId), outgoing: true })}
                    className="flex-1 py-4 bg-brand-primary hover:bg-brand-primary-hover text-white font-semibold rounded-2xl text-[10px] shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle className="w-4 h-4" />
                    {isProcessing ? 'PROCESSSING...' : 'COMMIT PAYMENT'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}