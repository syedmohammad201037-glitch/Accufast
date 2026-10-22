import React, { useEffect, useState } from 'react';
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
  History, 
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
  Download, 
  Play, 
  Activity 
} from 'lucide-react';
import { formatCurrency, cn, localDateStr } from '../../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import type { RecurringInvoice, SaleItem } from '../../types';

import ScrollArrows from '../../components/ScrollArrows';
export default function RecurringInvoices() {
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [templates, setTemplates] = useState<RecurringInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [frequencyFilter, setFrequencyFilter] = useState<string>('all');
  const [isAdding, setIsAdding] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  // Form State
  const [templateName, setTemplateName] = useState('');
  const [frequency, setFrequency] = useState<'weekly' | 'monthly' | 'yearly'>('monthly');
  const [selectedContact, setSelectedContact] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank' | 'credit'>('credit');
  const [nextDueDate, setNextDueDate] = useState(localDateStr(new Date()));
  const [templateItems, setTemplateItems] = useState<{ productId: string, quantity: number, price: number, name: string }[]>([]);
  const [discountInput, setDiscountInput] = useState('0');
  const [notes, setNotes] = useState('');
  const [productSearch, setProductSearch] = useState('');

  // Template details view state
  const [selectedTemplate, setSelectedTemplate] = useState<RecurringInvoice | null>(null);

  useEffect(() => {
    if (!tenant?.id) return;
    
    const unsubContacts = subscribeContacts(tenant.id);
    const unsubProducts = subscribeProducts(tenant.id);
    const unsubAccounts = subscribeAccounts(tenant.id);

    // Subscribe to recurringInvoices collection
    const path = `tenants/${tenant.id}/recurringInvoices`;
    const q = query(collection(db, path), orderBy('createdAt', 'desc'));
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched = snapshot.docs.map(docSnap => ({
        id: docSnap.id,
        ...docSnap.data()
      } as RecurringInvoice)).filter(e => !e.isDeleted);
      setTemplates(fetched);
      setLoading(false);
    }, (error) => {
      console.error("Error subscribing to recurring templates:", error);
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

  // Calculations
  const formSubtotal = templateItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const formTax = templateItems.reduce((sum, item) => {
    const prod = products.find(p => p.id === item.productId);
    const taxRate = prod?.taxRate || 0;
    return sum + ((item.price * item.quantity) * (taxRate / 100));
  }, 0);
  const formDiscount = parseFloat(discountInput) || 0;
  const formTotal = Math.max(0, formSubtotal + formTax - formDiscount);

  const handleAddItem = (productId: string) => {
    const prod = products.find(p => p.id === productId);
    if (!prod) return;

    const existing = templateItems.find(i => i.productId === productId);
    if (existing) {
      setTemplateItems(templateItems.map(i => 
        i.productId === productId 
          ? { ...i, quantity: i.quantity + 1 }
          : i
      ));
    } else {
      setTemplateItems([...templateItems, {
        productId,
        quantity: 1,
        price: prod.price,
        name: prod.name
      }]);
    }
  };

  const handleRemoveItem = (index: number) => {
    setTemplateItems(templateItems.filter((_, i) => i !== index));
  };

  const handleUpdateItemQty = (index: number, qty: number) => {
    if (qty <= 0) return;
    setTemplateItems(templateItems.map((item, i) => 
      i === index ? { ...item, quantity: qty } : item
    ));
  };

  const handleUpdateItemPrice = (index: number, price: number) => {
    if (price < 0) return;
    setTemplateItems(templateItems.map((item, i) => 
      i === index ? { ...item, price: price } : item
    ));
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;
    if (!templateName.trim()) {
      addToast("Please enter a template name.", "error");
      return;
    }
    if (!selectedContact) {
      addToast("Please select a Customer.", "error");
      return;
    }
    if (templateItems.length === 0) {
      addToast("Please add at least one item to the recurring template.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      const customer = contacts.find(c => c.id === selectedContact);
      
      const newTemplate = {
        templateName: templateName.trim(),
        frequency,
        customerId: selectedContact,
        customerName: customer?.name || 'Unknown Customer',
        nextDueDate: new Date(nextDueDate),
        subtotal: formSubtotal,
        taxAmount: formTax,
        discountAmount: formDiscount,
        totalAmount: formTotal,
        paymentMethod,
        items: templateItems,
        notes: notes,
        isActive: true,
        isDeleted: false,
        createdAt: serverTimestamp()
      };

      await addDoc(collection(db, `tenants/${tenant.id}/recurringInvoices`), newTemplate);
      addToast(`Recurring template "${templateName}" created successfully.`, 'success');
      
      // Reset Form
      setIsAdding(false);
      setTemplateName('');
      setSelectedContact('');
      setTemplateItems([]);
      setDiscountInput('0');
      setNotes('');
    } catch (error: any) {
      console.error(error);
      addToast("Error creating template: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleToggleTemplateState = async (id: string, currentState: boolean) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/recurringInvoices`, id), {
        isActive: !currentState,
        updatedAt: serverTimestamp()
      });
      addToast(`Subscription template set to ${!currentState ? 'ACTIVE' : 'PAUSED'}`, 'info');
      if (selectedTemplate && selectedTemplate.id === id) {
        setSelectedTemplate({ ...selectedTemplate, isActive: !currentState });
      }
    } catch (err: any) {
      addToast("Error toggling template state: " + err.message, "error");
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!tenant?.id) return;
    if (!await confirmAction("Are you sure you want to delete this recurring invoice template?", "Delete Template", true)) return;

    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/recurringInvoices`, id), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });
      addToast("Subscription template deleted", "info");
      setSelectedTemplate(null);
    } catch (err: any) {
      addToast("Error deleting template: " + err.message, "error");
    }
  };

  const handleGenerateInvoiceNow = async (temp: RecurringInvoice) => {
    if (!tenant?.id || !user) return;

    const confirmGen = await confirmAction(
      `Generate a new sales invoice for ${temp.customerName} from template "${temp.templateName}" now?`,
      "Generate Invoice"
    );
    if (!confirmGen) return;

    setIsProcessing(true);
    try {
      const autoAccs = getAutoAccounts(accounts, tenant);
      let paymentAccountId = '';

      if (temp.paymentMethod === 'cash') {
        paymentAccountId = autoAccs.cashAccountId;
      } else if (temp.paymentMethod === 'bank') {
        paymentAccountId = autoAccs.bankAccountId;
      } else {
        paymentAccountId = autoAccs.arAccountId;
      }

      const invoiceNumber = `INV-REC-${Date.now().toString().slice(-6)}`;

      // Use recordSale from accounting engine
      await recordSale(tenant.id, {
        method: temp.paymentMethod === 'credit' ? 'credit' : 'cash',
        total: temp.totalAmount,
        subtotal: temp.subtotal,
        tax: temp.taxAmount,
        discount: temp.discountAmount,
        amountPaid: temp.paymentMethod === 'credit' ? 0 : temp.totalAmount,
        amountDue: temp.paymentMethod === 'credit' ? temp.totalAmount : 0,
        items: temp.items,
        invoiceNumber,
        customerId: temp.customerId,
        customerName: temp.customerName,
        excludeFromAccounting: false,
        notes: `Generated automatically via recurring billing schedule "${temp.templateName}". ${temp.notes || ''}`,
        accounts: {
          cash: paymentAccountId,
          sales: autoAccs.salesAccountId,
          tax: autoAccs.taxAccountId,
          inventory: autoAccs.inventoryAccountId,
          cogs: autoAccs.cogsAccountId,
          receivable: autoAccs.arAccountId || undefined
        }
      }, { id: user.uid, email: user.email, name: user.name });

      // Calculate Next Due Date based on frequency
      const nextDate = temp.nextDueDate?.toDate ? temp.nextDueDate.toDate() : new Date(temp.nextDueDate);
      if (temp.frequency === 'weekly') {
        nextDate.setDate(nextDate.getDate() + 7);
      } else if (temp.frequency === 'monthly') {
        nextDate.setMonth(nextDate.getMonth() + 1);
      } else if (temp.frequency === 'yearly') {
        nextDate.setFullYear(nextDate.getFullYear() + 1);
      }

      await updateDoc(doc(db, `tenants/${tenant.id}/recurringInvoices`, temp.id), {
        lastGeneratedDate: serverTimestamp(),
        nextDueDate: nextDate,
        updatedAt: serverTimestamp()
      });

      addToast(`Invoice ${invoiceNumber} successfully created. Schedule updated.`, 'success');
      setSelectedTemplate(null);
    } catch (error: any) {
      console.error(error);
      addToast("Error generating invoice: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const filteredTemplates = templates.filter(temp => {
    const matchesSearch = 
      temp.templateName.toLowerCase().includes(search.toLowerCase()) ||
      (temp.customerName || '').toLowerCase().includes(search.toLowerCase());
    
    if (frequencyFilter === 'all') return matchesSearch;
    return temp.frequency === frequencyFilter && matchesSearch;
  });

  return (
    <div className="max-w-7xl mx-auto space-y-6 font-sans">
      {/* Header section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-bg-card p-6 rounded-3xl border border-border-subtle shadow-sm">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-teal-500/10 text-teal-600 border border-teal-500/20">
              Subscription Billing
            </span>
            <span className="text-xs text-text-muted font-medium">• Automated Invoicing</span>
          </div>
          <h1 className="text-2xl font-bold text-text-main tracking-tight uppercase font-display">
            Recurring Invoices
          </h1>
          <p className="text-xs text-text-muted font-medium">Automate periodic client billings on weekly, monthly, or yearly contract intervals.</p>
        </div>

        <button
          onClick={() => setIsAdding(!isAdding)}
          className="bg-brand-primary text-white font-bold px-5 py-2.5 rounded-xl hover:opacity-90 transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer"
        >
          {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span className="text-xs uppercase tracking-wider">
            {isAdding ? 'Close Builder' : 'New Schedule Template'}
          </span>
        </button>
      </div>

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
              <Plus className="w-4 h-4 text-brand-primary" /> New Scheduled Invoice template
            </h2>

            <form onSubmit={handleCreateTemplate} className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {/* Template Name */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Template name / Contract tag <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    required
                    placeholder="e.g. Monthly Maintenance Retainer"
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3.5 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans"
                  />
                </div>

                {/* Frequency */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Billing Interval <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={frequency}
                    onChange={(e) => setFrequency(e.target.value as any)}
                    required
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3.5 text-xs text-text-main focus:outline-none focus:border-brand-primary cursor-pointer font-sans"
                  >
                    <option value="weekly">Weekly Schedule</option>
                    <option value="monthly">Monthly Schedule</option>
                    <option value="yearly">Yearly Contract Schedule</option>
                  </select>
                </div>

                {/* Customer */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Customer Entity <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={selectedContact}
                    onChange={(e) => setSelectedContact(e.target.value)}
                    required
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3.5 text-xs text-text-main focus:outline-none focus:border-brand-primary cursor-pointer font-sans"
                  >
                    <option value="">-- Choose Customer --</option>
                    {activeCustomers.map(cust => (
                      <option key={cust.id} value={cust.id}>
                        {cust.name} {cust.phone ? `(${cust.phone})` : ''}
                      </option>
                    ))}
                  </select>
                </div>

                {/* First Due Date */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    First execution date
                  </label>
                  <div className="relative">
                    <input
                      type="date"
                      value={nextDueDate}
                      onChange={(e) => setNextDueDate(e.target.value)}
                      required
                      className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans"
                    />
                    <Calendar className="absolute right-4 top-3.5 w-4 h-4 text-text-muted pointer-events-none" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                {/* Payment Method */}
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2 font-mono">
                    Contract payment terms
                  </label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as any)}
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3.5 text-xs text-text-main focus:outline-none focus:border-brand-primary cursor-pointer font-sans"
                  >
                    <option value="credit">Bill to Accounts Receivable (Credit)</option>
                    <option value="cash">Auto-settle with Cash Account</option>
                    <option value="bank">Auto-settle with Bank Account</option>
                  </select>
                </div>
              </div>

              {/* Items Table Builder */}
              <div className="border border-border-subtle/80 rounded-2xl overflow-hidden bg-bg-main/30">
                <div className="bg-bg-main p-4 border-b border-border-subtle flex justify-between items-center">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono flex items-center gap-2">
                    <Package className="w-4 h-4" /> Subscription Products & Services
                  </span>
                  <span className="text-xs text-text-muted font-bold font-mono">
                    {templateItems.length} item(s) listed
                  </span>
                </div>

                {templateItems.length === 0 ? (
                  <div className="p-8 text-center text-xs text-text-muted italic">
                    Add standard subscription catalog items below to populate this billing schedule
                  </div>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {templateItems.map((item, idx) => {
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
                              <span className="text-[10px] text-text-muted font-mono">{tenant?.currencySymbol || tenant?.currency || 'PKR'}</span>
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
                              {formatCurrency(item.price * item.quantity)}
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
                    Quick Add Billing Services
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
                            {formatCurrency(prod.price)}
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
                    Template Memo & Description
                  </label>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Enter subscription details, customer billing contract references, or discount notes..."
                    rows={4}
                    className="w-full bg-bg-main border border-border-subtle rounded-2xl px-4 py-3 text-xs text-text-main focus:outline-none focus:border-brand-primary font-sans resize-none"
                  />
                </div>

                {/* Calculation Cards */}
                <div className="bg-bg-main/40 border border-border-subtle/55 rounded-2xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between text-text-muted">
                      <span>Subtotal</span>
                      <span className="font-mono">{formatCurrency(formSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-text-muted">
                      <span>Estimated Sales Tax</span>
                      <span className="font-mono">{formatCurrency(formTax)}</span>
                    </div>
                    <div className="flex justify-between items-center text-text-muted">
                      <span>Applied template discount ({tenant?.currencySymbol || tenant?.currency || 'PKR'})</span>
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
                      Total Invoice Amount per Period
                    </span>
                    <span className="text-lg font-bold font-mono text-brand-primary">
                      {formatCurrency(formTotal)}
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
                  {isProcessing ? 'Creating Schedule...' : 'Save Subscription Template'}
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
            placeholder="Search templates by contract tag or customer name..."
            className="w-full bg-bg-main border border-border-subtle rounded-xl pl-10 pr-4 py-2.5 text-xs text-text-main placeholder-text-muted focus:outline-none focus:border-brand-primary font-sans"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-text-muted shrink-0" />
          <select
            value={frequencyFilter}
            onChange={(e) => setFrequencyFilter(e.target.value)}
            className="bg-bg-main border border-border-subtle rounded-xl px-3 py-2 text-xs font-bold uppercase tracking-wider text-text-main focus:outline-none focus:border-brand-primary cursor-pointer w-full sm:w-48"
          >
            <option value="all">All Frequencies</option>
            <option value="weekly">Weekly Billings</option>
            <option value="monthly">Monthly Billings</option>
            <option value="yearly">Yearly Billings</option>
          </select>
        </div>
      </div>

      {/* Table representing active templates */}
      <div className="bg-bg-card border border-border-subtle rounded-3xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 text-center text-xs text-text-muted italic flex flex-col items-center justify-center gap-2">
            <div className="w-6 h-6 border-2 border-brand-primary border-t-transparent rounded-full animate-spin" />
            Synchronizing Subscription Schedules...
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="py-20 text-center text-xs text-text-muted italic">
            No recurring invoice schedules found.
          </div>
        ) : (
          <ScrollArrows variant="strip">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-bg-main/60 border-b border-border-subtle">
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Template / Contract Tag</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Frequency</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono">Customer Name</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-right font-bold">Standard Value</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-center">Next Run Date</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-center">Status</th>
                  <th className="py-4 px-6 text-[10px] font-bold uppercase tracking-widest text-text-muted font-mono text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {filteredTemplates.map(temp => {
                  const nextRunDate = temp.nextDueDate?.toDate ? temp.nextDueDate.toDate() : new Date(temp.nextDueDate);
                  const lastRunDate = temp.lastGeneratedDate?.toDate ? temp.lastGeneratedDate.toDate() : (temp.lastGeneratedDate ? new Date(temp.lastGeneratedDate) : null);
                  return (
                    <tr 
                      key={temp.id} 
                      className="hover:bg-hover-soft/30 transition-colors cursor-pointer group"
                      onClick={() => setSelectedTemplate(temp)}
                    >
                      <td className="py-4 px-6">
                        <span className="text-xs font-bold font-sans uppercase tracking-tight text-text-main flex items-center gap-1.5">
                          <Activity className="w-3.5 h-3.5 text-brand-primary shrink-0" /> {temp.templateName}
                        </span>
                        {lastRunDate && (
                          <span className="text-[9px] text-text-muted font-mono uppercase tracking-wider block mt-0.5">
                            Last Run: {lastRunDate.toLocaleDateString()}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-6">
                        <span className="inline-block text-[9px] font-bold uppercase tracking-widest px-2 py-0.5 bg-brand-primary/10 text-brand-primary rounded border border-brand-primary/20 font-mono">
                          {temp.frequency}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-xs font-bold text-text-main uppercase tracking-tight">
                        {temp.customerName}
                      </td>
                      <td className="py-4 px-6 text-right font-mono text-xs font-bold text-brand-primary">
                        {formatCurrency(temp.totalAmount)}
                      </td>
                      <td className="py-4 px-6 text-center text-xs font-mono font-bold text-text-main">
                        {nextRunDate.toLocaleDateString()}
                      </td>
                      <td className="py-4 px-6 text-center">
                        <span className={cn(
                          "inline-block text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full",
                          temp.isActive ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" : "bg-neutral-500/10 text-text-muted border border-border-subtle"
                        )}>
                          {temp.isActive ? 'Active Schedule' : 'Paused Schedule'}
                        </span>
                      </td>
                      <td className="py-4 px-6 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1.5 opacity-90 sm:opacity-0 group-hover:opacity-100 transition-opacity">
                          {temp.isActive && (
                            <button
                              onClick={() => handleGenerateInvoiceNow(temp)}
                              className="bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-(--on-primary) px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider transition-colors cursor-pointer flex items-center gap-1"
                              title="Instantly generate an invoice now"
                            >
                              <Play className="w-2.5 h-2.5" /> Execute Now
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedTemplate(temp)}
                            className="bg-bg-main border border-border-subtle text-text-muted hover:text-text-main px-2.5 py-1.5 rounded-lg text-[9px] font-bold uppercase tracking-wider hover:bg-hover-soft transition-colors cursor-pointer"
                          >
                            Config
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

      {/* Selected Template Modal */}
      <AnimatePresence>
        {selectedTemplate && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="max-w-2xl w-full bg-bg-card border border-border-subtle rounded-3xl p-6 shadow-2xl relative overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-primary" />
              
              <div className="flex justify-between items-start mb-6">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold font-mono text-brand-primary uppercase tracking-wider bg-brand-primary/10 px-2.5 py-1 rounded border border-brand-primary/20">
                      {selectedTemplate.frequency} billing
                    </span>
                    <span className={cn(
                      "text-[9px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full",
                      selectedTemplate.isActive ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20" : "bg-neutral-500/10 text-text-muted border border-border-subtle"
                    )}>
                      {selectedTemplate.isActive ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold uppercase font-display italic text-text-main mt-2">
                    {selectedTemplate.templateName}
                  </h3>
                </div>

                <button
                  onClick={() => setSelectedTemplate(null)}
                  className="p-2 text-text-muted hover:text-text-main bg-bg-main hover:bg-hover-soft border border-border-subtle rounded-xl transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Stats Block */}
              <div className="bg-bg-main border border-border-subtle p-4 rounded-2xl mb-6 space-y-3">
                <div className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Billing Client</span>
                    <span className="font-bold text-text-main uppercase tracking-tight">{selectedTemplate.customerName}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Contract Payment Terms</span>
                    <span className="font-mono text-text-main font-bold uppercase">
                      {selectedTemplate.paymentMethod === 'credit' ? 'Due on Receipt (Credit terms)' : `Auto-Pay (${selectedTemplate.paymentMethod})`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 text-xs border-t border-border-subtle/40 pt-3">
                  <div>
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Next Scheduled Date</span>
                    <span className="font-mono text-brand-primary font-bold">
                      {(selectedTemplate.nextDueDate?.toDate ? selectedTemplate.nextDueDate.toDate() : new Date(selectedTemplate.nextDueDate)).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Last run action</span>
                    <span className="font-mono text-text-muted">
                      {selectedTemplate.lastGeneratedDate ? (selectedTemplate.lastGeneratedDate?.toDate ? selectedTemplate.lastGeneratedDate.toDate() : new Date(selectedTemplate.lastGeneratedDate)).toLocaleDateString() : 'Never Executed'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Items Table */}
              <div className="border border-border-subtle rounded-2xl overflow-hidden bg-bg-main/30 mb-6 max-h-40 overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-bg-main border-b border-border-subtle text-[9px] font-bold uppercase tracking-widest text-text-muted font-mono">
                      <th className="p-3">Billing Item Description</th>
                      <th className="p-3 text-center">Qty</th>
                      <th className="p-3 text-right">Unit Price</th>
                      <th className="p-3 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {selectedTemplate.items.map((line, lIdx) => (
                      <tr key={lIdx} className="text-xs">
                        <td className="p-3 font-bold text-text-main uppercase tracking-tight">{line.name}</td>
                        <td className="p-3 text-center font-mono font-bold text-text-muted">{line.quantity}</td>
                        <td className="p-3 text-right font-mono text-text-muted">{formatCurrency(line.price)}</td>
                        <td className="p-3 text-right font-mono text-text-main font-bold">{formatCurrency(line.price * line.quantity)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary Block */}
              <div className="bg-bg-main/60 p-4 border border-border-subtle rounded-2xl mb-6 space-y-2 text-xs">
                <div className="flex justify-between text-text-muted">
                  <span>Subtotal per period</span>
                  <span className="font-mono font-bold">{formatCurrency(selectedTemplate.subtotal)}</span>
                </div>
                <div className="flex justify-between text-text-muted">
                  <span>Sales Tax per period</span>
                  <span className="font-mono font-bold">{formatCurrency(selectedTemplate.taxAmount)}</span>
                </div>
                {selectedTemplate.discountAmount > 0 && (
                  <div className="flex justify-between text-rose-500 font-bold">
                    <span>Recurring Template Discount</span>
                    <span className="font-mono">-{formatCurrency(selectedTemplate.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center text-text-main font-bold border-t border-border-subtle/50 pt-2 text-sm uppercase">
                  <span>Billing total amount</span>
                  <span className="font-mono text-brand-primary text-base">{formatCurrency(selectedTemplate.totalAmount)}</span>
                </div>
              </div>

              {selectedTemplate.notes && (
                <div className="mb-6">
                  <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block mb-1">Contract terms / Memo</span>
                  <p className="text-xs text-text-main italic bg-bg-main p-3 rounded-xl border border-border-subtle/50 leading-relaxed">
                    {selectedTemplate.notes}
                  </p>
                </div>
              )}

              {/* Footer action buttons */}
              <div className="flex flex-wrap justify-between items-center gap-3 border-t border-border-subtle/60 pt-4">
                <button
                  onClick={() => handleDeleteTemplate(selectedTemplate.id)}
                  className="bg-rose-500/10 text-rose-500 hover:bg-rose-500 hover:text-white p-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Trash2 className="w-4 h-4" /> Delete Schedule
                </button>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleToggleTemplateState(selectedTemplate.id, selectedTemplate.isActive)}
                    className={cn(
                      "px-4 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 transition-all cursor-pointer border",
                      selectedTemplate.isActive 
                        ? "bg-amber-500/15 text-amber-500 border-amber-500/20 hover:bg-amber-500 hover:text-white" 
                        : "bg-emerald-500/15 text-emerald-500 border-emerald-500/20 hover:bg-emerald-500 hover:text-white"
                    )}
                  >
                    {selectedTemplate.isActive ? 'Pause Schedule' : 'Activate Schedule'}
                  </button>

                  {selectedTemplate.isActive && (
                    <button
                      onClick={() => handleGenerateInvoiceNow(selectedTemplate)}
                      className="bg-brand-primary text-white px-5 py-2.5 rounded-xl text-xs uppercase font-bold tracking-widest active:scale-95 hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Play className="w-4 h-4" /> Run Manual Invoice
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
