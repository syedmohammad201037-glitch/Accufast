import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useContactStore } from '../../store/useContactStore';
import { usePurchaseStore, PurchaseOrder } from '../../store/usePurchaseStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { collection, addDoc, setDoc, serverTimestamp, doc, updateDoc } from 'firebase/firestore';
import { FileText, Plus, Search, Trash2, CheckCircle, Package, Clock, Send, FileCheck, XCircle, UserPlus, X } from 'lucide-react';
import { cn, formatCurrency, generateSecureCode } from '../../lib/utils';
import { toDate } from '../../lib/utils';
import { ChartCard, GroupedBarChart, DoughnutChart, GaugeChart, StepLineChart, monthlySeries, C } from '../../components/charts';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { recordPurchase } from '../../lib/accounting-engine';

import ScrollArrows from '../../components/ScrollArrows';
export default function PurchaseOrders() {
  const { tenant, user } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { purchaseOrders, subscribePurchaseOrders } = usePurchaseStore();
  const { addToast } = useUIStore();
  
  const [isAdding, setIsAdding] = useState(false);
  const [cart, setCart] = useState<{ productId: string, name: string, quantity: number, cost: number, isNewProduct?: boolean, sku?: string, price?: number, taxRate?: number, valuationMethod?: 'WAC' | 'FIFO' }[]>([]);
  const [orderNumber, setOrderNumber] = useState(generateSecureCode('PO', 6));
  const [supplierId, setSupplierId] = useState('');
  const [notes, setNotes] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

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
      const unsubPurchaseOrders = subscribePurchaseOrders(tenant.id);
      return () => {
        unsubProducts();
        unsubAccounts();
        unsubContacts();
        unsubPurchaseOrders();
      };
    }
  }, [tenant?.id, subscribeProducts, subscribeAccounts, subscribeContacts, subscribePurchaseOrders]);

  const suppliers = contacts.filter(c => c.type === 'supplier');
  const inventoryAccount = accounts.find(a => a.code === '1200' || a.name.toLowerCase().includes('inventory'));
  const total = cart.reduce((sum, item) => sum + (item.quantity * item.cost), 0);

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
    addToast("New product choice added to draft PO", 'success');
  };

  const handleSaveDraft = async () => {
    if (!tenant?.id || !supplierId || cart.length === 0) {
      addToast("Please select supplier and items.", "error");
      return;
    }

    setIsProcessing(true);
    const path = `tenants/${tenant.id}/purchaseOrders`;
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
            stockLevel: 0,
            taxRate: Number(item.taxRate || 0),
            valuationMethod: item.valuationMethod || 'WAC',
            isDeleted: false,
            createdAt: serverTimestamp()
          });

          finalItems.push({
            productId: productRef.id,
            name: item.name,
            quantity: item.quantity,
            cost: item.cost,
            subtotal: item.quantity * item.cost
          });
        } else {
          finalItems.push({
            productId: item.productId,
            name: item.name,
            quantity: item.quantity,
            cost: item.cost,
            subtotal: item.quantity * item.cost
          });
        }
      }

      await addDoc(collection(db, path), {
        orderNumber,
        supplierId,
        items: finalItems,
        totalAmount: total,
        status: 'draft',
        notes,
        date: serverTimestamp(),
      });
      setIsAdding(false);
      setCart([]);
      setOrderNumber(`PO-${Date.now().toString().slice(-6)}`);
      setSupplierId('');
      setNotes('');
      addToast("Purchase Order draft saved successfully", 'success');
    } catch (error: any) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  const updateStatus = async (orderId: string, status: 'draft' | 'sent' | 'billed' | 'cancelled') => {
    if (!tenant?.id) return;
    const path = `tenants/${tenant.id}/purchaseOrders/${orderId}`;
    try {
      await updateDoc(doc(db, path), { status });
    } catch (error) {
       handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const convertToBill = async (order: PurchaseOrder) => {
    if (!tenant?.id || !inventoryAccount) {
      addToast("Missing inventory account configuration.", "error");
      return;
    }

    const payWithCash = await confirmAction(
      "Pay this bill now from your main cash account? (Choose Cancel to record as unpaid on supplier credit)",
      "Convert to Bill"
    );

    let paymentAccountId: string | undefined;
    if (payWithCash) {
      paymentAccountId = accounts.find(a => a.code === '1001')?.id || accounts.find(a => a.type === 'asset')?.id;
    } else {
      paymentAccountId = accounts.find(a => a.code === '2000')?.id || accounts.find(a => a.type === 'liability')?.id;
    }

    if (!paymentAccountId) {
      addToast("Could not find payment or accounts payable account.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      // Record the actual purchase (updates ledger and inventory)
      await recordPurchase(tenant.id, {
        supplierId: order.supplierId,
        total: order.totalAmount,
        items: order.items,
        billNumber: `BILL-PO-${order.orderNumber}`,
        accounts: {
          inventory: inventoryAccount.id,
          payment: paymentAccountId
        }
      }, { id: user.uid, email: user.email });

      // Update PO status
      const path = `tenants/${tenant.id}/purchaseOrders/${order.id}`;
      await updateDoc(doc(db, path), { status: 'billed' });
      
      addToast("Purchase order converted to bill successfully!", "success");
    } catch (error: any) {
      addToast("Conversion failed: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async (id: string, number: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/purchaseOrders`, id), {
        deleted: false,
        restoredAt: serverTimestamp()
      });
      addToast(`Restored Purchase Order ${number}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/purchaseOrders/${id}`);
    }
  };

  const deleteOrder = async (orderId: string, orderNumber: string) => {
    if (!tenant?.id) return;
    const path = `tenants/${tenant.id}/purchaseOrders/${orderId}`;
    try {
      await updateDoc(doc(db, path), {
        deleted: true,
        deletedAt: serverTimestamp()
      });
      addToast(`Purchase Order ${orderNumber} moved to archive`, 'info', {
        label: 'Undo',
        onClick: () => handleRestore(orderId, orderNumber)
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const poCharts = useMemo(() => {
    const live = purchaseOrders.filter((o: any) => o.status !== 'cancelled');
    const trend = monthlySeries(purchaseOrders, (o: any) => toDate(o.date), (o: any) => ({ Ordered: o.totalAmount, Billed: o.status === 'billed' ? o.totalAmount : 0 }));
    const status = (['draft', 'sent', 'billed', 'cancelled'] as const).map((st, i) => ({ name: st[0].toUpperCase() + st.slice(1), value: purchaseOrders.filter((o: any) => o.status === st).length, color: [C.amber, C.sky, C.emerald, C.rose][i] }));
    const billedPct = live.length ? (live.filter((o: any) => o.status === 'billed').length / live.length) * 100 : 0;
    return { trend, status, billedPct };
  }, [purchaseOrders]);

  if (isAdding) {
    return (
      <div className="p-8 max-w-7xl mx-auto animate-in slide-in-from-bottom duration-500 pb-20">
        <div className="flex items-center justify-between mb-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-brand-primary rounded-2xl flex items-center justify-center shadow-sm ">
              <Plus className="text-bg-main w-8 h-8" />
            </div>
            <div>
              <h1 className="text-4xl font-semibold text-text-main tracking-tighter italic ">
                New <span className="text-text-muted not-italic font-normal">Purchase Order</span>
              </h1>
              <p className="text-text-muted text-sm font-medium italic opacity-80">Create a new purchase order for your suppliers.</p>
            </div>
          </div>
          <button 
            onClick={() => setIsAdding(false)}
            className="px-8 py-3 bg-bg-alt border border-border-subtle hover:bg-bg-card rounded-xl text-xs font-medium text-text-muted transition-all italic"
          >
            Abort Draft
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-bg-card p-8 rounded-2xl border border-border-subtle shadow-sm relative overflow-hidden group">
               <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                  <Package className="w-24 h-24 text-text-main" />
               </div>
               <div className="flex justify-between items-center mb-8">
                 <h2 className="text-xs font-medium tracking-[0.4em] text-text-muted italic">Available Stock Inventory</h2>
                 <button
                   type="button"
                   onClick={() => setIsAddingCustomProduct(!isAddingCustomProduct)}
                   className="px-5 py-2.5 bg-bg-alt hover:bg-bg-card text-brand-primary border border-border-subtle hover:border-brand-primary rounded-xl text-xs font-medium transition-all flex items-center gap-2 italic"
                 >
                   {isAddingCustomProduct ? (
                     <>
                       <X className="w-3.5 h-3.5 text-brand-rose" /> Select from Stock
                     </>
                   ) : (
                     <>
                       <Plus className="w-3.5 h-3.5" /> Buy New Item (Add to Catalog)
                     </>
                   )}
                 </button>
               </div>

               {isAddingCustomProduct ? (
                 <form onSubmit={handleAddCustomToCart} className="space-y-6 bg-bg-alt/30 p-6 border border-border-subtle rounded-2xl animate-in slide-in-from-top-3 duration-300">
                   <h3 className="text-xs font-semibold text-text-main italic">Buy and Register New Product</h3>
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
                       <label className="text-xs font-medium text-text-muted mb-1.5 block">SKU (Auto if empty)</label>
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
                         <option value="WAC">Weighted Average Cost (WAC)</option>
                         <option value="FIFO">First In, First Out (FIFO)</option>
                       </select>
                     </div>
                   </div>

                   <button
                     type="submit"
                     className="w-full bg-brand-primary text-bg-main font-semibold py-3.5 rounded-xl hover:bg-brand-accent transition-all text-xs"
                   >
                     Add New Product to PO
                   </button>
                 </form>
               ) : (
                 <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                   {products.map(product => (
                     <button
                       key={product.id}
                       onClick={() => addToCart(product)}
                       className="flex items-center justify-between p-5 rounded-2xl border border-border-subtle bg-bg-alt/50 hover:bg-bg-alt hover:border-brand-primary transition-all text-left group relative overflow-hidden"
                     >
                       <div className="flex items-center gap-4 relative z-10">
                         <div className="w-10 h-10 rounded-xl bg-bg-card border border-border-subtle flex items-center justify-center group-hover:bg-brand-primary transition-all shadow-sm group-hover:">
                           <Package className="w-5 h-5 text-text-muted group-hover:text-white transition-colors" />
                         </div>
                         <div>
                           <p className="zb-body font-semibold">{product.name}</p>
                           <p className="zb-meta mt-1">Stock Level: {product.stockLevel}</p>
                         </div>
                       </div>
                       <Plus className="w-4 h-4 text-text-muted group-hover:text-brand-primary transition-all group-hover:rotate-90" />
                     </button>
                   ))}
                 </div>
               )}
            </div>

            <div className="bg-bg-card p-8 rounded-2xl border border-border-subtle shadow-sm overflow-hidden">
              <h2 className="text-xs font-medium tracking-[0.4em] text-text-muted mb-8 italic">Order Items List</h2>
              <ScrollArrows variant="strip" wrapperClassName="-mx-8">
                <table className="w-full">
                  <thead>
                    <tr className="bg-bg-alt/50 border-y border-border-subtle">
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted italic">Product / Service</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted italic">Quantity</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted italic">Unit Cost</th>
                      <th className="px-8 py-4 text-left text-xs font-medium text-text-muted italic">Subtotal</th>
                      <th className="px-8 py-4"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/30">
                    {cart.map((item, idx) => (
                      <tr key={idx} className="group hover:bg-bg-alt/30 transition-colors">
                        <td className="px-8 py-5 text-[13px] font-semibold italic text-text-main tracking-tight">{item.name}</td>
                        <td className="px-8 py-5">
                          <input 
                            type="number"
                            className="w-20 bg-bg-alt border border-border-subtle rounded-xl px-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary italic shadow-inner"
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
                              className="w-28 bg-bg-alt border border-border-subtle rounded-xl pl-6 pr-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary italic shadow-inner"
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
                        <td colSpan={5} className="py-24 text-center text-text-muted italic font-semibold text-xs opacity-40">No products added to this order yet</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </ScrollArrows>
            </div>
          </div>

          <div className="space-y-8">
            <div className="bg-brand-primary text-bg-main p-10 rounded-2xl shadow-sm relative overflow-hidden italic">
              <div className="absolute top-0 right-0 p-8 opacity-10">
                 <FileText className="w-40 h-40 text-bg-main" />
              </div>
              <h2 className="text-xs font-medium tracking-[0.4em] text-bg-main opacity-40 mb-10 relative z-10">Order Details</h2>
              
              <div className="space-y-6 relative z-10">
                <div>
                  <label className="text-xs font-medium opacity-60 block mb-2 pl-1">Order Number (PO#)</label>
                  <input 
                    className="w-full bg-white/10 border border-white/20 rounded-2xl px-5 py-4 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-white/50 shadow-inner"
                    value={orderNumber}
                    onChange={e => setOrderNumber(e.target.value)}
                  />
                </div>

                 <div>
                  <div className="flex justify-between items-center mb-2 pl-1">
                    <label className="text-xs font-medium opacity-60 block">Supplier *</label>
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
                      className="w-full bg-white/10 border border-white/20 rounded-2xl px-5 py-4 text-sm font-semibold focus:outline-none appearance-none cursor-pointer shadow-inner"
                      value={supplierId}
                      onChange={e => setSupplierId(e.target.value)}
                    >
                      <option value="" disabled className="bg-brand-primary">Select Supplier</option>
                      {suppliers.map(s => (
                        <option key={s.id} value={s.id} className="bg-brand-primary">{s.name}</option>
                      ))}
                    </select>
                  )}
                 </div>

                <div>
                  <label className="text-xs font-medium opacity-60 block mb-2 pl-1">Operational Notes</label>
                  <textarea 
                    className="w-full bg-white/10 border border-white/20 rounded-2xl px-5 py-4 text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-white/50 h-32 shadow-inner placeholder:text-white/20"
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="Reference, expected synchronization timeframe..."
                  />
                </div>
              </div>

              <div className="mt-12 pt-10 border-t border-white/10 space-y-4 relative z-10">
                <div className="flex justify-between items-center text-xs">
                  <span className="opacity-40 font-semibold ">Base Valuation</span>
                  <span className="font-mono font-semibold">{formatCurrency(total, tenant?.currency || 'USD')}</span>
                </div>
                <div className="space-y-1">
                   <p className="text-xs font-medium tracking-[0.3em] opacity-40 italic">Aggregate Total</p>
                   <div className="flex justify-between items-end">
                      <span className="text-4xl font-semibold tracking-tighter">{formatCurrency(total, tenant?.currency || 'USD')}</span>
                   </div>
                </div>
              </div>

              <button
                onClick={handleSaveDraft}
                disabled={isProcessing || cart.length === 0}
                className="w-full bg-white text-brand-primary font-semibold tracking-[0.2em] py-5 rounded-2xl mt-10 flex items-center justify-center gap-3 hover:bg-opacity-90 transition-all shadow-sm disabled:opacity-50 group"
              >
                <CheckCircle className="w-5 h-5 group-hover:scale-110 transition-transform" />
                {isProcessing ? 'COMMITTING...' : 'INITIALIZE DRAFT PO'}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-sm">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-amber-600 rounded-2xl flex items-center justify-center shadow-sm">
            <FileText className="text-white w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-500/10 text-amber-600 border border-amber-500/20">
                Procurement Hub
              </span>
              <span className="text-xs text-text-muted font-medium">• Supplier Deliveries</span>
            </div>
            <h1 className="text-2xl font-semibold text-text-main tracking-tight font-display">
              Purchase Orders
            </h1>
            <p className="text-xs text-text-muted font-medium">Issue purchase orders to suppliers, track expected deliveries, and convert received goods to bills.</p>
          </div>
        </div>
        <button 
          onClick={() => setIsAdding(true)}
          className="bg-brand-primary text-text-contrast px-5 py-2.5 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-sm cursor-pointer flex items-center gap-2 shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>New Purchase Order</span>
        </button>
      </div>

      {purchaseOrders.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-6">
          <ChartCard title="Orders by Status" subtitle="Count of purchase orders" badge="Doughnut">
            <DoughnutChart data={poCharts.status} fmt={(v) => `${v} orders`} />
          </ChartCard>
          <ChartCard title="Ordered vs Billed" subtitle="Monthly procurement value" badge="Grouped">
            <GroupedBarChart data={poCharts.trend} series={[{ key: 'Ordered', color: C.amber }, { key: 'Billed', color: C.emerald }]} />
          </ChartCard>
          <ChartCard title="Conversion to Bills" subtitle="Orders already billed" badge="Gauge" h={190}>
            <GaugeChart value={poCharts.billedPct} thresholds={[0.3, 0.7]} label="of active orders billed" height={180} />
          </ChartCard>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6">
        {purchaseOrders.map(order => {
          const supplier = contacts.find(c => c.id === order.supplierId);
          return (
            <div key={order.id} className="bg-bg-card border border-border-subtle rounded-2xl p-8 hover:shadow-sm hover: transition-all group relative overflow-hidden">
               <div className="absolute top-0 left-0 w-2 h-full bg-brand-primary opacity-20" />
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
                <div className="flex items-start gap-6">
                  <div className={cn(
                    "w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border border-border-subtle shadow-sm",
                    order.status === 'draft' ? "bg-bg-alt text-text-muted" :
                    order.status === 'sent' ? "bg-brand-primary/10 text-brand-primary" :
                    order.status === 'billed' ? "bg-brand-emerald/10 text-brand-emerald" :
                    "bg-brand-rose/10 text-brand-rose"
                  )}>
                    {order.status === 'draft' && <Clock className="w-6 h-6" />}
                    {order.status === 'sent' && <Send className="w-6 h-6" />}
                    {order.status === 'billed' && <FileCheck className="w-6 h-6" />}
                    {order.status === 'cancelled' && <XCircle className="w-6 h-6" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-3 mb-2">
                      <span className="text-[11px] font-mono font-semibold tracking-[0.2em] text-text-muted opacity-40">#{order.orderNumber}</span>
                      <span className={cn(
                        "text-xs font-medium   px-3 py-1 rounded-full border italic",
                        order.status === 'draft' ? "border-border-subtle text-text-muted bg-bg-alt" :
                        order.status === 'sent' ? "border-brand-primary/20 text-brand-primary bg-brand-primary/5" :
                        order.status === 'billed' ? "border-brand-emerald/20 text-brand-emerald bg-brand-emerald/5" :
                        "border-brand-rose/20 text-brand-rose bg-brand-rose/5"
                      )}>
                        {order.status}
                      </span>
                    </div>
                    <h3 className="text-xl font-semibold text-text-main italic tracking-tight">{supplier?.name || 'Unknown Supplier'}</h3>
                    <p className="text-[11px] text-text-muted mt-1 font-semibold opacity-60">
                      {order.items.length} Products/Services • <span className="text-text-main">{formatCurrency(order.totalAmount, tenant?.currency || 'USD')}</span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {order.status === 'draft' && (
                    <button 
                      onClick={() => updateStatus(order.id, 'sent')}
                      className="px-5 py-3 rounded-xl bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-(--on-primary) transition-all text-xs font-medium italic border border-brand-primary/20"
                    >
                      Send Order
                    </button>
                  )}
                  {order.status === 'sent' && (
                    <button 
                      onClick={() => convertToBill(order)}
                      className="px-6 py-3 rounded-xl bg-brand-primary text-text-contrast hover:opacity-90 transition-all text-xs font-medium italic flex items-center gap-2 shadow-sm cursor-pointer"
                    >
                      <CheckCircle className="w-4 h-4" />
                      Convert to Bill
                    </button>
                  )}
                   {order.status !== 'billed' && (
                    <button 
                      onClick={() => updateStatus(order.id, 'cancelled')}
                      className="px-5 py-3 rounded-xl bg-bg-alt text-text-muted hover:text-brand-rose hover:bg-brand-rose/10 transition-all text-xs font-medium italic border border-border-subtle"
                    >
                      Cancel PO
                    </button>
                  )}
                  <button 
                    onClick={() => deleteOrder(order.id, order.orderNumber)}
                    className="p-3 rounded-xl bg-bg-alt text-text-muted hover:text-brand-rose hover:bg-brand-rose/10 transition-all border border-border-subtle"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {purchaseOrders.length === 0 && (
          <div className="bg-bg-card border-2 border-dashed border-border-subtle rounded-2xl p-24 text-center">
            <div className="w-20 h-20 bg-bg-alt rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-inner border border-border-subtle">
              <FileText className="text-text-muted opacity-20 w-10 h-10" />
            </div>
            <h3 className="text-xl font-semibold text-text-main mb-2 italic tracking-tight">No Purchase Orders</h3>
            <p className="text-text-muted text-sm max-w-xs mx-auto mb-10 italic leading-relaxed">No purchase orders have been created yet.</p>
            <button 
              onClick={() => setIsAdding(true)}
              className="bg-brand-primary text-text-contrast px-10 py-4 rounded-2xl text-xs font-medium italic shadow-sm hover:scale-105 transition-all cursor-pointer"
            >
              Create First Order
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
