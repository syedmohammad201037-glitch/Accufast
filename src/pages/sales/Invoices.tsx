import React, { useEffect, useState, useMemo } from 'react';
import Logo from '../../components/Logo';
import BgImage from '../../components/BgImage';
import { useAuthStore } from '../../store/useAuthStore';
import { useSalesStore } from '../../store/useSalesStore';
import { 
  FileText, 
  Download, 
  Search, 
  Filter, 
  FileDown, 
  CheckCircle2, 
  Clock,
  Trash2,
  EyeOff,
  BookOpen,
  DollarSign,
  Check,
  AlertCircle,
  TrendingUp,
  Eye,
  Printer,
  BarChart3
} from 'lucide-react';
import { formatCurrency, cn, toDate, localDateStr } from '../../lib/utils';
import { ChartCard, ComboChart, DoughnutChart, CumulativeChart, C } from '../../components/charts';
import { exportInvoiceToPDF, exportSalesLedgerToCSV } from '../../lib/export-utils';
import { motion, AnimatePresence } from 'motion/react';

import { useContactStore } from '../../store/useContactStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useExpenseStore } from '../../store/useExpenseStore';
import { recordSale, recordSaleReturn, rebuildAccountBalances, recordPayment, voidSale } from '../../lib/accounting-engine';
import { Plus, X, Package, User, Undo2, Coins } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { updateDoc, doc, serverTimestamp, getDoc, writeBatch, collection, query, where, getDocs } from 'firebase/firestore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { db } from '../../lib/firebase';
import { fetchExchangeRate } from '../../lib/currency-service';
import { deduplicateAccounts, isLiquidPaymentAccount, isCashAccount, isBankAccount, isInventoryAccount, getAutoAccounts } from '../../lib/account-utils';

import ScrollArrows from '../../components/ScrollArrows';
export default function Invoices() {
  const { tenant, user } = useAuthStore();
  const { sales, subscribeSales, loading: salesLoading } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { expenses, subscribeExpenses } = useExpenseStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [activeMainTab, setActiveMainTab] = useState<'all' | 'sales' | 'purchases' | 'expenses'>('all');
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [showCharts, setShowCharts] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('tab') === 'create' || params.get('action') === 'new') {
      setIsAdding(true);
      setActiveMainTab('sales');
    }
  }, []);

  // Advanced Filter State
  const [filterStatus, setFilterStatus] = useState<'all' | 'paid' | 'unpaid' | 'partially_paid' | 'voided'>('all');
  const [filterMethod, setFilterMethod] = useState<'all' | 'cash' | 'bank' | 'credit' | 'partial'>('all');
  const [filterDateRange, setFilterDateRange] = useState<'all' | 'today' | 'week' | 'month' | 'year'>('all');
  const [filterCustomer, setFilterCustomer] = useState<string>('all');
  const [showFilters, setShowFilters] = useState<boolean>(false);

  // Invoice Form State
  const [selectedContact, setSelectedContact] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bank' | 'credit' | 'partial'>('cash');
  const [customPaymentAccountId, setCustomPaymentAccountId] = useState('');
  const [invoiceItems, setInvoiceItems] = useState<{ productId: string, quantity: number, price: number, name: string, unit?: string, unitMultiplier?: number, baseQuantity?: number }[]>([]);
  const [excludeFromAccounting, setExcludeFromAccounting] = useState(false);
  const [discountInput, setDiscountInput] = useState('0');
  const [isPartialPayment, setIsPartialPayment] = useState(false);
  const [partialPaidInput, setPartialPaidInput] = useState('0');
  const [partialPaymentMethod, setPartialPaymentMethod] = useState<'cash' | 'bank'>('cash');

  // Multi-currency Form State
  const [invoiceCurrency, setInvoiceCurrency] = useState(tenant?.currency || 'PKR');
  const [invoiceExchangeRate, setInvoiceExchangeRate] = useState('1.0');
  const [isFetchingRate, setIsFetchingRate] = useState(false);

  // Exchange rate lookup helper
  const getExchangeRate = async (fromCur: string, toCur: string): Promise<number> => {
    return fetchExchangeRate(fromCur, toCur);
  };

  // Invoice Viewer Modal State
  const [viewingSale, setViewingSale] = useState<any | null>(null);

  // Payment Modal State
  const [selectedPaymentSale, setSelectedPaymentSale] = useState<any | null>(null);
  const [paymentAmountInput, setPaymentAmountInput] = useState('0');
  const [paymentAccountMethod, setPaymentAccountMethod] = useState<'cash' | 'bank'>('cash');
  const [receivePaymentAccountId, setReceivePaymentAccountId] = useState('');
  const [paymentMemo, setPaymentMemo] = useState('');
  const [paymentDate, setPaymentDate] = useState(localDateStr(new Date()));
  const [paymentExchangeRateInput, setPaymentExchangeRateInput] = useState('1.0');
  const [isFetchingPayRate, setIsFetchingPayRate] = useState(false);

  const handleReceivePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || !selectedPaymentSale) return;

    const isForeign = false;
    const amount = parseFloat(paymentAmountInput) || 0;
    const remainingDue = Number((selectedPaymentSale.totalAmount - (selectedPaymentSale.totalPaid || 0)).toFixed(2));

    if (amount <= 0 || amount > remainingDue) {
      addToast(`Invalid payment amount. Amount must be between 0.01 and ${remainingDue.toFixed(2)}`, "error");
      return;
    }

    setIsProcessing(true);
    try {
      const cashAccountId = tenant.posCashAccountId || accounts.find(a => a.code === '1000' || a.name.toLowerCase().includes('cash'))?.id;
      const bankAccountId = tenant.posBankAccountId || accounts.find(a => a.code === '1010' || a.name.toLowerCase().includes('bank') || a.name.toLowerCase().includes('card'))?.id;
      
      let paymentAccountId = receivePaymentAccountId;
      if (!paymentAccountId) {
        paymentAccountId = paymentAccountMethod === 'cash' ? (cashAccountId || '') : (bankAccountId || '');
      }

      if (!paymentAccountId) {
        throw new Error(`Payment account not selected or not configured.`);
      }

      const arAcc = accounts.find(a => a.code === '1100') || accounts.find(a => a.name.toLowerCase().includes('receivable') || a.name.toLowerCase().includes('udhar') || a.name.toLowerCase().includes('customer'));
      const receivablePayableAccountId = arAcc?.id;

      if (!receivablePayableAccountId) {
        throw new Error("Accounts Receivable account (Code 1100) not found in Chart of Accounts.");
      }

      await recordPayment(tenant.id, {
        targetType: 'sale',
        targetId: selectedPaymentSale.id,
        amount,
        paymentAccountId,
        receivablePayableAccountId,
        date: new Date(paymentDate),
        memo: paymentMemo || `Payment received for ${selectedPaymentSale.invoiceNumber}`,
        paymentExchangeRate: isForeign ? parseFloat(paymentExchangeRateInput) || 1.0 : 1.0
      }, { id: user.uid, email: user.email });

      addToast("Payment recorded successfully and balances synchronized.", "success");
      setSelectedPaymentSale(null);
    } catch (error: any) {
      addToast("Error: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  useEffect(() => {
    if (tenant?.id) {
      const unsubSales = subscribeSales(tenant.id);
      const unsubContacts = subscribeContacts(tenant.id);
      const unsubProducts = subscribeProducts(tenant.id);
      const unsubAccounts = subscribeAccounts(tenant.id);
      const unsubPurchases = subscribePurchases(tenant.id);
      const unsubExpenses = subscribeExpenses(tenant.id);
      return () => {
        unsubSales();
        unsubContacts();
        unsubProducts();
        unsubAccounts();
        unsubPurchases();
        unsubExpenses();
      };
    }
  }, [tenant?.id, subscribeSales, subscribeContacts, subscribeProducts, subscribeAccounts, subscribePurchases, subscribeExpenses]);

  useEffect(() => {
    if (isAdding && tenant?.currency) {
      setInvoiceCurrency(tenant.currency);
      setInvoiceExchangeRate('1.0');
    }
  }, [isAdding, tenant?.currency]);

  const rateMultiplier = 1.0;
  const subtotal = invoiceItems.reduce((s, i) => s + ((i.price * rateMultiplier) * i.quantity), 0);
  const totalTax = invoiceItems.reduce((s, i) => {
    const p = products.find(prod => prod.id === i.productId);
    return s + (((i.price * rateMultiplier) * i.quantity) * ((p?.taxRate || 0) / 100));
  }, 0);
  const discountAmount = parseFloat(discountInput) || 0;
  const total = Math.max(0, subtotal + totalTax - discountAmount);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;
    if (invoiceItems.length === 0) return;

    const actualPaid = isPartialPayment ? (parseFloat(partialPaidInput) || 0) : (paymentMethod === 'credit' ? 0 : total);
    const actualDue = Number((total - actualPaid).toFixed(2));

    if (actualDue > 0 && !selectedContact) {
      addToast("A Customer Entity must be selected for Credit Sales.", "error");
      return;
    }

    if (isPartialPayment && (actualPaid < 0 || actualPaid > total)) {
      addToast("Invalid partial payment amount. Paid amount must be between 0 and final total.", "error");
      return;
    }

    setIsProcessing(true);
    try {
      const autoAccs = getAutoAccounts(accounts, tenant);
      const defaultCashAcc = autoAccs.cashAccountId;
      const defaultBankAcc = autoAccs.bankAccountId;
      const defaultSalesAcc = autoAccs.salesAccountId;
      const defaultTaxAcc = autoAccs.taxAccountId;
      const defaultInvAcc = autoAccs.inventoryAccountId;
      const defaultCogsAcc = autoAccs.cogsAccountId;

      let paymentAccountId = '';
      const arAccountId = autoAccs.arAccountId;

      if (customPaymentAccountId) {
        paymentAccountId = customPaymentAccountId;
      } else if (isPartialPayment) {
        paymentAccountId = partialPaymentMethod === 'cash' ? (defaultCashAcc || arAccountId) : (defaultBankAcc || arAccountId);
      } else {
        if (paymentMethod === 'cash') {
          paymentAccountId = defaultCashAcc || arAccountId;
        } else if (paymentMethod === 'bank') {
          paymentAccountId = defaultBankAcc || arAccountId;
        } else {
          paymentAccountId = arAccountId;
        }
      }

      const contactObj = contacts.find(c => c.id === selectedContact);
      const customerName = contactObj ? contactObj.name : undefined;

      await recordSale(tenant.id, {
        method: isPartialPayment ? 'partial' : paymentMethod,
        total,
        subtotal,
        tax: totalTax,
        discount: discountAmount,
        amountPaid: actualPaid,
        amountDue: actualDue,
        items: invoiceItems.map(item => ({
          ...item,
          price: Number((item.price * rateMultiplier).toFixed(2))
        })),
        invoiceNumber: `INV-${Date.now()}`,
        customerId: selectedContact || undefined,
        customerName: customerName,
        excludeFromAccounting: excludeFromAccounting,
        currency: invoiceCurrency,
        exchangeRate: 1.0,
        accounts: {
          cash: paymentAccountId,
          sales: tenant.posSalesAccountId,
          tax: tenant.posSalesTaxAccountId,
          inventory: tenant.posInventoryAccountId,
          cogs: tenant.posCogsAccountId,
          receivable: arAccountId || undefined
        }
      }, { id: user.uid, email: user.email, name: user.name });

      setIsAdding(false);
      setActiveMainTab('sales');
      setInvoiceItems([]);
      setSelectedContact('');
      setPaymentMethod('cash');
      setDiscountInput('0');
      setExcludeFromAccounting(false);
      setIsPartialPayment(false);
      setPartialPaidInput('0');
      setInvoiceCurrency(tenant?.currency || 'USD');
      setInvoiceExchangeRate('1.0');
      addToast("Invoice created and ledger entries posted successfully!", "success");
    } catch (error: any) {
      addToast("Error: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestore = async (id: string, number: string) => {
    if (!tenant?.id) return;
    try {
      const saleRef = doc(db, `tenants/${tenant.id}/sales`, id);
      await updateDoc(saleRef, {
        deleted: false,
        isDeleted: false,
        restoredAt: serverTimestamp()
      });

      await rebuildAccountBalances(tenant.id);
      addToast(`Restored Invoice ${number}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/sales/${id}`);
    }
  };

  const handleDelete = async (id: string, number: string) => {
    if (!tenant?.id || !user) return;
    const path = `tenants/${tenant.id}/sales/${id}`;
    
    try {
      const saleRef = doc(db, path);
      const saleSnap = await getDoc(saleRef);
      if (!saleSnap.exists()) return;
      const saleData = saleSnap.data();

      // If the sale has not already been voided, route through canonical voidSale to atomically reverse stock, FIFO layers, and journal entries
      if (!saleData.isVoided) {
        await voidSale(tenant.id, id, `Invoice Deleted/Archived: ${number}`, { id: user.uid, email: user.email });
      }

      await updateDoc(saleRef, {
        deleted: true,
        isDeleted: true,
        deletedAt: serverTimestamp()
      });

      await rebuildAccountBalances(tenant.id);
      
      addToast(`Invoice ${number} moved to archive and financial records safely reversed`, 'info', {
        label: 'Undo',
        onClick: () => handleRestore(id, number)
      });
    } catch (err: any) {
      addToast(`Error deleting invoice: ${err.message || String(err)}`, 'error');
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleToggleAccounting = async (sale: any) => {
    if (!tenant?.id || !user) return;
    const path = `tenants/${tenant.id}/sales/${sale.id}`;
    
    const actionText = sale.excludeFromAccounting 
      ? "Include in Accounting (re-posts inventory deduction and journal entries through accounting engine)?" 
      : "Exclude from Accounting (atomically voids ledger entries and restores inventory layers via accounting engine)?";
      
    if (!await confirmAction(`Are you sure you want to ${actionText}`, "Confirm Accounting Adjustment")) return;
    
    setIsProcessing(true);
    try {
      if (!sale.excludeFromAccounting) {
        // Exclude from accounting: void through accounting engine if not already voided
        if (!sale.isVoided) {
          await voidSale(tenant.id, sale.id, 'Excluded from accounting', { id: user.uid, email: user.email });
        }
        await updateDoc(doc(db, path), {
          excludeFromAccounting: true,
          updatedAt: serverTimestamp()
        });
        await rebuildAccountBalances(tenant.id);
        addToast(`Sale ${sale.invoiceNumber} excluded from accounting and inventory safely restored`, 'success');
      } else {
        // Include back: re-post through atomic accounting engine
        const autoAccs = getAutoAccounts(accounts, tenant);
        const paymentAccountId = sale.paymentMethod === 'bank' 
          ? (autoAccs.bankAccountId || accounts.find(isBankAccount)?.id || '1010')
          : (autoAccs.cashAccountId || accounts.find(isCashAccount)?.id || '1001');

        await recordSale(tenant.id, {
          invoiceNumber: `${sale.invoiceNumber}-R`,
          customerName: sale.customerName || 'Customer',
          customerId: sale.customerId,
          items: sale.items || [],
          subtotal: sale.subtotal || sale.totalAmount,
          tax: sale.taxAmount || 0,
          total: sale.totalAmount,
          method: (['cash', 'bank', 'credit', 'partial'].includes(sale.paymentMethod) ? sale.paymentMethod : 'cash') as any,
          amountPaid: sale.totalPaid || (sale.paymentStatus === 'paid' ? sale.totalAmount : 0),
          accounts: {
            sales: autoAccs.salesAccountId || '4000',
            inventory: autoAccs.inventoryAccountId || '1200',
            cogs: autoAccs.cogsAccountId || '5500',
            cash: paymentAccountId,
            tax: autoAccs.taxAccountId || '2200',
            receivable: autoAccs.arAccountId || '1100'
          },
          currency: tenant.currency || 'USD',
          exchangeRate: 1.0
        }, { id: user.uid, email: user.email, name: user.name });

        await updateDoc(doc(db, path), {
          excludeFromAccounting: false,
          updatedAt: serverTimestamp()
        });
        await rebuildAccountBalances(tenant.id);
        addToast(`Sale ${sale.invoiceNumber} re-included in accounting via accounting engine`, 'success');
      }
    } catch (err: any) {
      addToast("Error toggling accounting: " + err.message, "error");
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleVoidSale = async (sale: any) => {
    const reason = prompt(`Enter reason for voiding invoice ${sale.invoiceNumber}:`);
    if (!reason || !tenant?.id || !user) return;

    if (!await confirmAction(`Are you sure you want to void invoice ${sale.invoiceNumber}? This will reverse inventory, COGS, customer balance, and all ledger postings.`, "Void Invoice", true)) return;

    setIsProcessing(true);
    try {
      await voidSale(tenant.id, sale.id, reason, { id: user.uid, email: user.email });
      addToast(`Invoice ${sale.invoiceNumber} voided and financial/inventory records reversed successfully.`, "success");
    } catch (error: any) {
      addToast("Error voiding sale: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReturn = async (sale: any) => {
    const reason = prompt("Enter reason for customer return:");
    if (!reason || !tenant?.id || !user) return;

    if (!await confirmAction(`Are you sure you want to process return for invoice ${sale.invoiceNumber}?`, "Process Return", true)) return;

    setIsProcessing(true);
    try {
      const autoAccs = getAutoAccounts(accounts, tenant);
      let fallbackPaymentAccountId = '';
      if (sale.paymentMethod === 'cash') {
        fallbackPaymentAccountId = autoAccs.cashAccountId;
      } else if (sale.paymentMethod === 'bank') {
        fallbackPaymentAccountId = autoAccs.bankAccountId;
      } else {
        fallbackPaymentAccountId = autoAccs.arAccountId || autoAccs.cashAccountId;
      }

      if (sale.paymentMethod === 'cash' || sale.paymentMethod === 'bank') {
        const refundAcc = accounts.find(a => a.id === fallbackPaymentAccountId);
        const refundAmount = sale.totalAmount || 0;
        if (refundAcc && refundAcc.type === 'asset' && (refundAcc.balance || 0) < refundAmount) {
          addToast(`Cannot process return: Not enough money in "${refundAcc.name}" for refund. Available: ${formatCurrency(refundAcc.balance || 0, tenant?.currency || 'USD')}`, "error");
          setIsProcessing(false);
          return;
        }
      }

      await recordSaleReturn(tenant.id, sale.id, reason, { id: user.uid, email: user.email }, fallbackPaymentAccountId);
      addToast("Sale return processed and ledger updated.", "success");
    } catch (error: any) {
      addToast("Error: " + error.message, "error");
    } finally {
      setIsProcessing(false);
    }
  };

  const addItem = (productId: string) => {
    const p = products.find(prod => prod.id === productId);
    if (!p) return;
    setInvoiceItems([
      ...invoiceItems, 
      { 
        productId: p.id, 
        quantity: 1, 
        price: p.price, 
        name: p.name,
        unit: p.unit || 'pc',
        unitMultiplier: 1,
        baseQuantity: 1
      }
    ]);
  };

  const filteredTransactions = (() => {
    const list: any[] = [];

    // Add sales if applicable
    if (activeMainTab === 'all' || activeMainTab === 'sales') {
      sales.forEach(s => {
        if (s.isDeleted || s.deleted) return;
        list.push({
          id: s.id,
          type: 'sale',
          number: s.invoiceNumber,
          contactName: s.customerName || 'Walk-in Customer',
          date: s.date,
          amount: s.totalAmount,
          paymentStatus: s.isVoided ? 'voided' : (s.paymentStatus || 'paid'),
          paymentMethod: s.paymentMethod || 'cash',
          isVoided: s.isVoided,
          original: s
        });
      });
    }

    // Add purchases if applicable
    if (activeMainTab === 'all' || activeMainTab === 'purchases') {
      purchases.forEach(p => {
        if (p.isDeleted || p.deleted) return;
        const outstanding = p.totalAmount - (p.totalPaid || 0);
        let status = 'paid';
        if (p.totalPaid === 0) status = 'unpaid';
        else if (outstanding > 0) status = 'partially_paid';

        list.push({
          id: p.id,
          type: 'purchase',
          number: p.billNumber || 'BILL',
          contactName: p.supplierName || 'Unknown Vendor',
          date: p.date,
          amount: p.totalAmount,
          paymentStatus: status,
          paymentMethod: p.paymentMethod || 'cash',
          original: p
        });
      });
    }

    // Add expenses if applicable
    if (activeMainTab === 'all' || activeMainTab === 'expenses') {
      expenses.forEach(e => {
        if (e.isDeleted) return;
        list.push({
          id: e.id,
          type: 'expense',
          number: `EXP-${e.id.slice(-6).toUpperCase()}`,
          contactName: e.description || 'General Expense',
          date: e.date,
          amount: e.amount,
          paymentStatus: 'paid',
          paymentMethod: e.paymentAccountId ? 'bank' : 'cash', // Fallback
          original: e
        });
      });
    }

    // Now filter this combined list
    return list.filter(t => {
      // 1. Search Query
      const matchQuery = !search ||
        t.number.toLowerCase().includes(search.toLowerCase()) ||
        (t.contactName || '').toLowerCase().includes(search.toLowerCase()) ||
        (t.paymentMethod || '').toLowerCase().includes(search.toLowerCase()) ||
        t.type.toLowerCase().includes(search.toLowerCase());

      if (!matchQuery) return false;

      // 2. Filter Status
      if (filterStatus !== 'all') {
        if (filterStatus === 'voided') {
          if (t.type === 'sale') {
            if (!t.original.isVoided) return false;
          } else {
            return false; // purchases & expenses can't be voided in current simple schema
          }
        } else {
          if (t.type === 'sale' && t.original.isVoided) return false;
          if (t.paymentStatus !== filterStatus) return false;
        }
      }

      // 3. Filter Method
      if (filterMethod !== 'all') {
        if (t.paymentMethod !== filterMethod) return false;
      }

      // 4. Filter Contact
      if (filterCustomer !== 'all') {
        if (t.contactName !== filterCustomer) return false;
      }

      // 5. Filter Date Range
      if (filterDateRange !== 'all') {
        const dateVal = t.date?.toDate?.() || t.date;
        if (!dateVal) return false;
        const transDate = new Date(dateVal);
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        if (filterDateRange === 'today') {
          if (transDate < startOfDay) return false;
        } else if (filterDateRange === 'week') {
          const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          if (transDate < oneWeekAgo) return false;
        } else if (filterDateRange === 'month') {
          const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
          if (transDate < startOfMonth) return false;
        } else if (filterDateRange === 'year') {
          const startOfYear = new Date(now.getFullYear(), 0, 1);
          if (transDate < startOfYear) return false;
        }
      }

      return true;
    }).sort((a, b) => {
      const dateA = new Date(a.date?.toDate?.() || a.date).getTime();
      const dateB = new Date(b.date?.toDate?.() || b.date).getTime();
      return dateB - dateA;
    });
  })();

  const invoiceKPIs = useMemo(() => {
    let totalInvoiced = 0;
    let totalPaid = 0;
    let totalOutstanding = 0;
    let unpaidCount = 0;

    sales.forEach(s => {
      if (s.isDeleted || (s as any).deleted || s.isVoided) return;
      const tot = Number((s as any).total || s.totalAmount || 0);
      const paid = Number(s.amountPaid !== undefined ? s.amountPaid : (s.paymentStatus === 'paid' ? tot : 0));
      const due = Number(s.amountDue !== undefined ? s.amountDue : Math.max(0, tot - paid));
      
      totalInvoiced += tot;
      totalPaid += paid;
      totalOutstanding += due;
      if (due > 0) unpaidCount++;
    });

    return { totalInvoiced, totalPaid, totalOutstanding, unpaidCount };
  }, [sales]);

  const invoiceCharts = useMemo(() => {
    const months: Record<string, { name: string; key: string; Invoiced: number; Paid: number }> = {};
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      months[key] = { key, name: d.toLocaleString('default', { month: 'short', year: '2-digit' }), Invoiced: 0, Paid: 0 };
    }

    let paid = 0, partial = 0, unpaid = 0;
    sales.forEach(sl => {
      if (sl.isDeleted || (sl as any).deleted || sl.isVoided) return;
      const d = toDate(sl.date || (sl as any).createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const tot = Number((sl as any).total || sl.totalAmount || 0);
      const pd = Number(sl.amountPaid !== undefined ? sl.amountPaid : (sl.paymentStatus === 'paid' ? tot : 0));
      if (!months[key]) {
        months[key] = { key, name: d.toLocaleString('default', { month: 'short', year: '2-digit' }), Invoiced: 0, Paid: 0 };
      }
      months[key].Invoiced += tot;
      months[key].Paid += pd;
      if (pd >= tot && tot > 0) paid += tot;
      else if (pd > 0) partial += tot;
      else unpaid += tot;
    });
    const trend = Object.values(months).sort((a, b) => a.key.localeCompare(b.key)).slice(-6);
    return { trend, status: [{ name: 'Paid', value: paid, color: C.emerald }, { name: 'Partial', value: partial, color: C.amber }, { name: 'Unpaid', value: unpaid, color: C.rose }] };
  }, [sales]);

  return (
    <div className="animate-in fade-in duration-500 pb-20">
      <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-6 bg-bg-card p-5 sm:p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
            Sales Invoices
          </h1>
          <p className="text-xs text-text-muted font-normal mt-0.5">Manage customer billing, track payment statuses, and print receipts.</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setShowCharts(!showCharts)}
            className={cn(
              "px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs border",
              showCharts 
                ? "bg-brand-primary text-white border-brand-primary" 
                : "bg-bg-alt border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-card"
            )}
            title="Toggle sales visual analytics"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{showCharts ? 'Hide Insights' : 'Show Insights'}</span>
          </button>
          <button 
            onClick={() => exportSalesLedgerToCSV(sales, tenant)}
            className="bg-bg-alt border border-border-subtle px-3.5 py-2 rounded-xl text-text-main hover:bg-bg-card transition-all flex items-center gap-1.5 text-xs font-bold shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
          >
             <FileDown className="w-3.5 h-3.5 text-brand-primary" />
             <span>Export CSV</span>
          </button>
          <button 
            onClick={() => setIsAdding(true)}
            className="bg-brand-primary px-4 py-2 rounded-xl text-white hover:opacity-90 transition-all flex items-center gap-1.5 text-xs font-bold shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
          >
             <Plus className="w-3.5 h-3.5" />
             <span>New Invoice</span>
          </button>
        </div>
      </header>

      {/* Compact Clean Sales KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <div className="bg-bg-card border border-border-subtle p-3.5 rounded-xl shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Invoiced</span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0 border border-blue-500/20">
              <DollarSign className="w-3.5 h-3.5" />
            </div>
          </div>
          <span 
            className="text-sm xs:text-base sm:text-lg font-bold font-mono tabular-nums text-text-main truncate block mt-0.5"
            title={formatCurrency(invoiceKPIs.totalInvoiced, tenant?.currency)}
          >
            {formatCurrency(invoiceKPIs.totalInvoiced, tenant?.currency)}
          </span>
          <span className="text-[10px] text-text-muted block truncate mt-1">
            {sales.filter(s => !s.isDeleted && !s.isVoided).length} invoices
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3.5 rounded-xl shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 truncate">Received</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-500/20">
              <Check className="w-3.5 h-3.5" />
            </div>
          </div>
          <span 
            className="text-sm xs:text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-600 truncate block mt-0.5"
            title={formatCurrency(invoiceKPIs.totalPaid, tenant?.currency)}
          >
            {formatCurrency(invoiceKPIs.totalPaid, tenant?.currency)}
          </span>
          <span className="text-[10px] text-text-muted block truncate mt-1">
            Settled collections
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3.5 rounded-xl shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 truncate">Outstanding</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0 border border-amber-500/20">
              <AlertCircle className="w-3.5 h-3.5" />
            </div>
          </div>
          <span 
            className="text-sm xs:text-base sm:text-lg font-bold font-mono tabular-nums text-amber-600 truncate block mt-0.5"
            title={formatCurrency(invoiceKPIs.totalOutstanding, tenant?.currency)}
          >
            {formatCurrency(invoiceKPIs.totalOutstanding, tenant?.currency)}
          </span>
          <span className="text-[10px] text-text-muted block truncate mt-1">
            {invoiceKPIs.unpaidCount} open bills
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-3.5 rounded-xl shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-1 mb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-purple-600 truncate">Collection Rate</span>
            <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0 border border-purple-500/20">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <span className="text-sm xs:text-base sm:text-lg font-bold font-mono tabular-nums text-purple-600 truncate block mt-0.5">
            {invoiceKPIs.totalInvoiced > 0 ? ((invoiceKPIs.totalPaid / invoiceKPIs.totalInvoiced) * 100).toFixed(1) + '%' : '100%'}
          </span>
          <span className="text-[10px] text-text-muted block truncate mt-1">
            Recovery rate
          </span>
        </div>
      </div>
 
      {showCharts && invoiceCharts.trend.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-6 animate-in fade-in duration-300">
          <ChartCard className="lg:col-span-2" title="Invoiced vs Collected" subtitle="Monthly billing and receipts" badge="Combo">
            <ComboChart data={invoiceCharts.trend} series={[{ key: 'Invoiced', color: C.indigo }, { key: 'Paid', color: C.emerald, type: 'line' } as any]} />
          </ChartCard>
          <ChartCard title="Payment Status" subtitle="Value by status" badge="Doughnut">
            <DoughnutChart data={invoiceCharts.status} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard className="lg:col-span-3" title="Cumulative Billing" subtitle="Running totals" badge="Cumulative" h={200}>
            <CumulativeChart data={invoiceCharts.trend} series={[{ key: 'Invoiced', color: C.violet }, { key: 'Paid', color: C.teal }]} />
          </ChartCard>
        </div>
      )}

      {/* Invoice Creation Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               onClick={() => setIsAdding(false)}
               className="absolute inset-0 bg-black/70"
             />
             <motion.div 
               initial={{ scale: 0.95, opacity: 0 }}
               animate={{ scale: 1, opacity: 1 }}
               exit={{ scale: 0.95, opacity: 0 }}
               className="bg-bg-card w-full max-w-5xl max-h-[92vh] h-full sm:h-[88vh] rounded-3xl relative z-10 flex flex-col overflow-hidden border border-border-subtle shadow-2xl"
             >
                <div className="p-5 sm:p-7 border-b border-border-subtle/30 flex items-center justify-between bg-bg-alt/30 shrink-0">
                   <div>
                      <h2 className="text-xl sm:text-2xl font-bold uppercase text-text-main font-display">Create Invoice</h2>
                      <p className="text-[9px] font-bold uppercase tracking-widest text-text-muted mt-0.5 opacity-60">Record a new sales transaction</p>
                   </div>
                   <button onClick={() => setIsAdding(false)} className="p-2 sm:p-2.5 hover:bg-bg-alt rounded-xl transition-all border border-border-subtle cursor-pointer">
                      <X className="w-5 h-5 text-text-muted" />
                   </button>
                </div>
 
                <div className="flex-1 overflow-hidden flex flex-col lg:flex-row">
                   {/* Left Side: Selectors */}
                   <div className="w-full lg:w-1/2 p-5 sm:p-7 border-r border-border-subtle/30 overflow-y-auto space-y-6 bg-bg-card">
                      <div className="space-y-3">
                         <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted flex items-center gap-2 opacity-60 pl-1">
                            <User className="w-3 h-3" /> Customer Entity
                         </label>
                         <select 
                           className="w-full bg-bg-alt border border-border-subtle p-5 rounded-2xl text-sm font-bold text-text-main truncate focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner appearance-none cursor-pointer"
                           value={selectedContact}
                           onChange={e => setSelectedContact(e.target.value)}
                         >
                            <option value="">Select customer...</option>
                            {contacts.filter(c => c.type === 'customer').map(c => <option key={c.id} value={c.id} className="font-sans font-bold">{c.name}</option>)}
                         </select>
                       </div>
                       <div className="space-y-3">
                          <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted flex items-center gap-2 opacity-60 pl-1">
                             Payment Method
                          </label>
                          <div className="grid grid-cols-3 gap-2">
                             <button
                               type="button"
                               onClick={() => setPaymentMethod("cash")}
                               className={`p-4 border rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all cursor-pointer ${paymentMethod === "cash" ? "border-brand-primary bg-brand-primary/10 text-brand-primary" : "border-border-subtle bg-bg-alt/50 text-text-muted hover:bg-bg-alt"}`}
                             >
                               Cash
                             </button>
                             <button
                               type="button"
                               onClick={() => setPaymentMethod("bank")}
                               className={`p-4 border rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all cursor-pointer ${paymentMethod === "bank" ? "border-brand-primary bg-brand-primary/10 text-brand-primary" : "border-border-subtle bg-bg-alt/50 text-text-muted hover:bg-bg-alt"}`}
                             >
                               Bank
                             </button>
                             <button
                               type="button"
                               onClick={() => { setPaymentMethod("credit"); setCustomPaymentAccountId(""); }}
                               className={`p-4 border rounded-2xl text-[10px] font-bold uppercase tracking-widest transition-all cursor-pointer ${paymentMethod === "credit" ? "border-brand-primary bg-brand-primary/10 text-brand-primary" : "border-border-subtle bg-bg-alt/50 text-text-muted hover:bg-bg-alt"}`}
                             >
                               Credit Sale
                             </button>
                          </div>

                          {(paymentMethod === "cash" || paymentMethod === "bank" || isPartialPayment) && (
                             <div className="space-y-1.5 pt-1">
                               <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted flex items-center justify-between opacity-80 pl-1">
                                 <span>Deposit / Receiving Account</span>
                                 {customPaymentAccountId && (
                                   <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                     {formatCurrency(accounts.find(a => a.id === customPaymentAccountId)?.balance || 0, tenant?.currency || 'PKR')}
                                   </span>
                                 )}
                               </label>
                               <select
                                 className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary appearance-none cursor-pointer"
                                 value={customPaymentAccountId}
                                 onChange={e => setCustomPaymentAccountId(e.target.value)}
                               >
                                 <option value="">Default Mapped ({paymentMethod === 'cash' ? 'Cash' : 'Bank'}) Account</option>
                                 {deduplicateAccounts(accounts).filter(isLiquidPaymentAccount).map(a => (
                                   <option key={a.id} value={a.id}>
                                     [{a.code}] {a.name} ({formatCurrency(a.balance, tenant?.currency || 'PKR')})
                                   </option>
                                 ))}
                               </select>
                             </div>
                          )}
                       </div>
 
                        {/* Partial / Split Payment Section */}
                        <div className="p-4 rounded-2xl border border-amber-500/20 bg-amber-500/10 hover:border-amber-500/30 transition-all flex flex-col gap-3 mb-4">
                          <div className="flex items-center gap-3 select-none">
                            <input 
                              type="checkbox" 
                              id="invoicePartialPayment"
                              checked={isPartialPayment}
                              onChange={e => {
                                setIsPartialPayment(e.target.checked);
                                if (e.target.checked) {
                                  setPaymentMethod("partial");
                                  setPartialPaidInput((total / 2).toFixed(2));
                                } else {
                                  setPaymentMethod("cash");
                                  setPartialPaidInput("0");
                                }
                              }}
                              className="w-5 h-5 accent-amber-500 rounded cursor-pointer shrink-0"
                            />
                            <label htmlFor="invoicePartialPayment" className="flex flex-col cursor-pointer flex-1 text-left">
                              <span className="text-[10px] font-bold uppercase tracking-widest text-text-main font-display">Partial Payment (Split Credit)</span>
                              <span className="text-[8px] font-bold text-text-muted mt-0.5 leading-normal font-sans">Pay partial amount now, balance on Credit</span>
                            </label>
                          </div>

                          {isPartialPayment && (
                            <div className="space-y-3 pt-2 border-t border-dashed border-border-subtle animate-in slide-in-from-top-2 duration-200">
                              <div className="grid grid-cols-2 gap-3">
                                <div className="flex flex-col gap-1.5 text-left">
                                  <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Paid Now ({tenant?.currency || 'USD'})</span>
                                  <input 
                                    type="number"
                                    min="0"
                                    max={total}
                                    step="any"
                                    className="w-full px-3 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main font-mono focus:outline-none focus:border-brand-primary"
                                    value={partialPaidInput}
                                    onChange={e => setPartialPaidInput(e.target.value)}
                                  />
                                </div>
                                <div className="flex flex-col gap-1.5 text-left">
                                  <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display font-bold">Credit Balance Due</span>
                                  <div className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs font-bold text-amber-600 font-mono select-none">
                                    {total - (parseFloat(partialPaidInput) || 0) > 0 
                                      ? (total - (parseFloat(partialPaidInput) || 0)).toFixed(2) 
                                      : '0.00'}
                                  </div>
                                </div>
                              </div>

                              <div className="flex flex-col gap-1.5 text-left">
                                <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Paid Portion Channel</span>
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setPartialPaymentMethod('cash')}
                                    className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border ${
                                      partialPaymentMethod === 'cash' 
                                        ? "bg-brand-primary text-white border-brand-primary font-bold shadow-xs" 
                                        : "bg-bg-card text-text-muted border-border-subtle hover:text-text-main"
                                    }`}
                                  >
                                    Cash
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPartialPaymentMethod('bank')}
                                    className={`flex-1 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-all border ${
                                      partialPaymentMethod === 'bank' 
                                        ? "bg-brand-primary text-(--on-primary) border-brand-primary font-bold shadow-xs" 
                                        : "bg-bg-card text-text-muted border-border-subtle hover:text-text-main"
                                    }`}
                                  >
                                    Bank / Card
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Multi-Currency Support (Hiden as requested to use single currency) */}
                        {false && (
                          <div className="p-4 rounded-2xl border border-brand-primary/20 bg-brand-primary/5 hover:border-brand-primary/40 transition-all flex flex-col gap-3 mb-4 text-left">
                            <div>
                              <span className="text-[10px] font-bold uppercase tracking-widest text-brand-primary font-display flex items-center gap-1.5">
                                <Coins className="w-4 h-4 text-brand-primary" /> Multi-Currency Settings
                              </span>
                              <span className="text-[8px] font-bold text-text-muted mt-0.5 leading-normal font-sans block">
                                Issue invoices in foreign currencies with automatic exchange rate conversion.
                              </span>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                              <div className="flex flex-col gap-1.5">
                                <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Invoice Currency</span>
                                <select
                                  className="w-full bg-bg-alt border border-border-subtle p-3 rounded-xl text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer"
                                  value={invoiceCurrency}
                                  onChange={async (e) => {
                                    const cur = e.target.value;
                                    setInvoiceCurrency(cur);
                                    if (cur === (tenant?.currency || 'USD')) {
                                      setInvoiceExchangeRate('1.0');
                                    } else {
                                      setIsFetchingRate(true);
                                      try {
                                        const rate = await getExchangeRate(cur, tenant?.currency || 'USD');
                                        setInvoiceExchangeRate(rate.toString());
                                      } catch (err) {
                                        console.error(err);
                                      } finally {
                                        setIsFetchingRate(false);
                                      }
                                    }
                                  }}
                                >
                                  <option value="USD">USD - US Dollar</option>
                                  <option value="EUR">EUR - Euro</option>
                                  <option value="GBP">GBP - British Pound</option>
                                  <option value="PKR">PKR - Pakistani Rupee</option>
                                  <option value="INR">INR - Indian Rupee</option>
                                  <option value="AED">AED - UAE Dirham</option>
                                  <option value="CAD">CAD - Canadian Dollar</option>
                                </select>
                              </div>

                              <div className="flex flex-col gap-1.5">
                                <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Exchange Rate ({tenant?.currency || 'USD'} per unit)</span>
                                <div className="relative">
                                  <input
                                    type="number"
                                    step="any"
                                    className="w-full pl-3 pr-10 py-3 bg-bg-alt border border-border-subtle rounded-xl text-xs font-bold text-text-main font-mono focus:outline-none focus:border-brand-primary"
                                    value={invoiceExchangeRate}
                                    onChange={e => setInvoiceExchangeRate(e.target.value)}
                                    disabled={invoiceCurrency === (tenant?.currency || 'USD')}
                                  />
                                  {isFetchingRate && (
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                      <Clock className="w-3.5 h-3.5 animate-spin text-brand-primary" />
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            {invoiceCurrency !== (tenant?.currency || 'USD') && (
                              <div className="text-[9px] font-bold text-brand-primary uppercase mt-1 font-mono flex justify-between">
                                <span>Converted Total:</span>
                                <span>{formatCurrency(total * (parseFloat(invoiceExchangeRate) || 1.0), tenant?.currency || 'USD')}</span>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="flex items-center gap-3.5 p-5 bg-purple-500/10 border border-purple-500/20 rounded-2xl select-none mb-4">
                           <input 
                             type="checkbox" 
                             id="excludeFromAccounting"
                             checked={excludeFromAccounting}
                             onChange={e => setExcludeFromAccounting(e.target.checked)}
                             className="w-5 h-5 accent-brand-primary rounded cursor-pointer"
                           />
                           <label htmlFor="excludeFromAccounting" className="flex flex-col cursor-pointer">
                              <span className="text-[10px] font-bold uppercase tracking-widest text-text-main font-display font-bold">Non-Accounting Sale</span>
                              <span className="text-[8px] font-bold text-text-muted mt-0.5 opacity-80">Exclude this sale from accounts, reports & stock levels</span>
                           </label>
                        </div>

                      <div className="space-y-3">
                         <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted flex items-center gap-2 opacity-60 pl-1">
                            <Package className="w-3 h-3" /> Product Catalog
                         </label>
                         <div className="grid grid-cols-2 gap-3 max-h-[400px] overflow-y-auto pr-2">
                            {products.map(p => (
                               <button 
                                 key={p.id}
                                 onClick={() => addItem(p.id)}
                                 className="p-4 text-left bg-bg-alt/50 border border-border-subtle rounded-2xl hover:border-brand-primary hover:bg-bg-alt transition-all group"
                               >
                                  <p className="text-[11px] font-bold uppercase tracking-tight text-text-main group-hover:text-brand-primary line-clamp-1">{p.name}</p>
                                  <p className="text-[10px] font-bold text-text-muted mt-1 opacity-60">{formatCurrency(p.price, tenant?.currency || 'USD')}</p>
                               </button>
                            ))}
                         </div>
                      </div>
                   </div>
 
                   {/* Right Side: Order Summary */}
                   <div className="flex-1 bg-bg-alt/10 p-10 flex flex-col">
                      <h3 className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-8 opacity-60">Invoice Items</h3>
                      <div className="flex-1 space-y-4 overflow-y-auto pr-3">
                         {invoiceItems.map((item, idx) => {
                            const p = products.find(prod => prod.id === item.productId);
                            const unitOptions = p ? [
                              { label: p.unit || 'pc', value: p.unit || 'pc', multiplier: 1, price: p.price },
                              ...(p.secondaryUnit ? [{ label: p.secondaryUnit, value: p.secondaryUnit, multiplier: p.secondaryConversionFactor || 1, price: p.secondaryPrice || (p.price * (p.secondaryConversionFactor || 1)) }] : []),
                              ...(p.tertiaryUnit ? [{ label: p.tertiaryUnit, value: p.tertiaryUnit, multiplier: p.tertiaryConversionFactor || 1, price: p.tertiaryPrice || (p.price * (p.tertiaryConversionFactor || 1)) }] : []),
                            ] : [];

                            return (
                             <div key={idx} className="flex justify-between items-center bg-bg-card p-4 rounded-xl border border-border-subtle group gap-3">
                                <div className="flex items-center gap-3 flex-1">
                                   <div className="w-10 h-10 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle group-hover:bg-brand-primary transition-colors flex-shrink-0">
                                      <Package className="w-5 h-5 text-text-muted group-hover:text-(--on-primary) transition-colors" />
                                   </div>
                                   <div className="flex-1">
                                      <p className="text-[12px] font-bold uppercase tracking-tight text-text-main line-clamp-1">{item.name}</p>
                                      <div className="flex flex-wrap items-center gap-2 mt-1.5">
                                         <input 
                                           type="number" 
                                           step="any"
                                           className="w-20 bg-bg-alt border border-border-subtle rounded-lg p-1.5 text-[11px] font-mono font-bold text-center text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                                           value={item.quantity}
                                           onChange={e => {
                                              const newItems = [...invoiceItems];
                                              const q = Number(e.target.value) || 0;
                                              const mult = (newItems[idx] as any).unitMultiplier || 1;
                                              newItems[idx].quantity = q;
                                              (newItems[idx] as any).baseQuantity = q * mult;
                                              setInvoiceItems(newItems);
                                           }}
                                         />

                                         {unitOptions.length > 1 ? (
                                           <select
                                             className="bg-bg-alt border border-border-subtle rounded-lg p-1 text-[10px] font-bold uppercase text-text-main cursor-pointer"
                                             value={(item as any).unit || p?.unit || 'pc'}
                                             onChange={e => {
                                               const selectedUnit = e.target.value;
                                               const opt = unitOptions.find(o => o.value === selectedUnit);
                                               if (opt) {
                                                 const newItems = [...invoiceItems];
                                                 (newItems[idx] as any).unit = opt.value;
                                                 (newItems[idx] as any).unitMultiplier = opt.multiplier;
                                                 newItems[idx].price = opt.price;
                                                 (newItems[idx] as any).baseQuantity = newItems[idx].quantity * opt.multiplier;
                                                 setInvoiceItems(newItems);
                                               }
                                             }}
                                           >
                                             {unitOptions.map((opt, oIdx) => (
                                               <option key={oIdx} value={opt.value}>
                                                 {opt.label}
                                               </option>
                                             ))}
                                           </select>
                                         ) : (
                                           <span className="text-[10px] font-bold uppercase text-text-muted">
                                             {(item as any).unit || p?.unit || 'pc'}
                                           </span>
                                         )}

                                         <span className="text-[10px] text-text-muted font-bold opacity-60">
                                           @ {formatCurrency(item.price, tenant?.currency || 'USD')}
                                         </span>
                                      </div>
                                   </div>
                                </div>
                                <div className="text-right font-mono font-bold text-xs text-text-main">
                                  {formatCurrency(item.price * item.quantity, tenant?.currency || 'USD')}
                                </div>
                                <button 
                                  onClick={() => setInvoiceItems(invoiceItems.filter((_, i) => i !== idx))}
                                  className="p-2.5 text-text-muted hover:text-red-500 transition-all bg-bg-alt rounded-lg border border-border-subtle"
                                >
                                   <Trash2 className="w-4 h-4" />
                                 </button>
                             </div>
                            );
                          })}
                         {invoiceItems.length === 0 && (
                            <div className="flex-1 flex flex-col items-center justify-center opacity-30 text-center py-20">
                               <Package className="w-12 h-12 mb-4" />
                               <p className="text-[10px] font-bold uppercase tracking-widest">No items selected</p>
                            </div>
                         )}
                      </div>
 
                      <div className="mt-10 pt-8 border-t border-border-subtle space-y-3">
                         <div className="flex justify-between text-[11px] font-bold uppercase tracking-widest text-text-muted opacity-60">
                            <span>Subtotal</span>
                            <span className="font-bold">{formatCurrency(subtotal, tenant?.currency || 'USD')}</span>
                         </div>
                         <div className="flex justify-between text-[11px] font-bold uppercase tracking-widest text-text-muted opacity-60">
                            <span>Tax</span>
                            <span className="font-bold">{formatCurrency(totalTax, tenant?.currency || 'USD')}</span>
                         </div>
                         <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-widest text-text-muted opacity-60">
                            <span>Discount (Flat)</span>
                            <input
                              type="number"
                              min="0"
                              max={subtotal + totalTax}
                              className="w-24 px-3 py-1 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary font-mono text-right"
                              value={discountInput}
                              onChange={e => setDiscountInput(e.target.value)}
                            />
                         </div>
                         <div className="flex justify-between text-3xl font-bold text-text-main tracking-tight pt-4 border-t border-border-subtle/20 mt-4 font-display">
                            <span>TOTAL</span>
                            <span className="text-brand-primary">{formatCurrency(total, tenant?.currency || 'USD')}</span>
                         </div>
                         
                          <div className="flex items-center gap-6 pt-10">
                            <button 
                              onClick={() => handleCreateInvoice({ preventDefault: () => {} } as any)}
                              disabled={isProcessing || invoiceItems.length === 0}
                              className="flex-1 bg-brand-primary text-white py-4 rounded-xl font-bold text-xs uppercase tracking-widest hover:bg-brand-primary/90 transition-all flex items-center justify-center gap-3 group font-display disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer shadow-md"
                            >
                               {isProcessing ? (
                                  <Clock className="w-5 h-5 animate-spin" />
                               ) : (
                                  <CheckCircle2 className="w-5 h-5 group-hover:scale-110 transition-transform" />
                               )}
                               <span>{isProcessing ? 'Synchronizing...' : 'Create Invoice'}</span>
                            </button>
                            <div className="text-[8px] font-bold uppercase tracking-widest text-text-muted opacity-40 max-w-[150px]">
                               Secure double-entry ledger verification protocol active.
                            </div>
                         </div>
                      </div>
                   </div>
                </div>
             </motion.div>
          </div>
        )}
      </AnimatePresence>
 
      {/* Receive Credit Payment Modal */}
      <AnimatePresence>
        {selectedPaymentSale && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
             <motion.div 
               initial={{ opacity: 0 }}
               animate={{ opacity: 1 }}
               exit={{ opacity: 0 }}
               onClick={() => setSelectedPaymentSale(null)}
               className="absolute inset-0 bg-black/70"
             />
             <motion.div 
               initial={{ scale: 0.95, opacity: 0 }}
               animate={{ scale: 1, opacity: 1 }}
               exit={{ scale: 0.95, opacity: 0 }}
               className="relative bg-bg-main border border-border-subtle rounded-[32px] shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]"
             >
                <div className="p-8 border-b border-border-subtle flex justify-between items-center bg-bg-alt">
                   <div className="text-left">
                      <h2 className="text-lg font-bold uppercase tracking-widest text-text-main font-display">Receive Credit Payment</h2>
                      <p className="text-[10px] font-bold text-text-muted mt-1 uppercase tracking-wider">Record payment from customer to clear or reduce credit balance</p>
                   </div>
                   <button 
                     type="button"
                     onClick={() => setSelectedPaymentSale(null)}
                     className="p-3 hover:bg-bg-card rounded-2xl border border-border-subtle/40 text-text-muted hover:text-text-main transition-all cursor-pointer"
                   >
                      <X className="w-5 h-5" />
                   </button>
                </div>

                <form onSubmit={handleReceivePayment} className="p-8 space-y-6 overflow-y-auto">
                   {/* Info Card */}
                   {(() => {
                      const isForeign = false;
                      const invoiceCurrency = tenant?.currency || 'PKR';
                      const origRate = 1.0;
                      const totalAmt = selectedPaymentSale.totalAmount;
                      const paidAmt = selectedPaymentSale.totalPaid || 0;
                      const remDue = Number((totalAmt - paidAmt).toFixed(2));
                      
                      // Live calculations
                      const payAmount = parseFloat(paymentAmountInput) || 0;
                      const payRate = 1.0;
                      const basePaidAmount = payAmount;
                      const baseInvoiceReduction = payAmount;
                      const forexDiff = 0;

                      return (
                         <>
                            <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-left">
                               <div className="flex justify-between items-center mb-3">
                                  <span className="text-[10px] font-bold uppercase tracking-widest text-amber-600 font-display">Invoice Reference</span>
                                  <span className="text-[11px] font-bold text-text-main font-mono">{selectedPaymentSale.invoiceNumber}</span>
                               </div>
                               <div className="grid grid-cols-2 gap-4 text-xs font-bold font-mono">
                                  <div className="flex flex-col gap-1">
                                     <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Total Sale ({invoiceCurrency})</span>
                                     <span className="text-text-main">{formatCurrency(totalAmt, invoiceCurrency)}</span>
                                     {isForeign && (
                                        <span className="text-[9px] text-text-muted">Equivalent to: {formatCurrency(selectedPaymentSale.totalAmount, tenant?.currency || 'USD')}</span>
                                     )}
                                  </div>
                                  <div className="flex flex-col gap-1 text-right">
                                     <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Remaining Due ({invoiceCurrency})</span>
                                     <span className="text-amber-600 font-bold">{formatCurrency(remDue, invoiceCurrency)}</span>
                                  </div>
                               </div>
                            </div>

                            {/* Payment Method / Account Choice */}
                            <div className="space-y-2 text-left">
                               <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Pese Kidhar Aye? (Paid Portion Channel)</label>
                               <div className="grid grid-cols-2 gap-3">
                                  <button
                                    type="button"
                                    onClick={() => setPaymentAccountMethod('cash')}
                                    className={cn(
                                      "py-4 rounded-2xl text-[11px] font-bold uppercase tracking-wider transition-all border text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer",
                                      paymentAccountMethod === 'cash' 
                                        ? "bg-brand-primary text-white border-brand-primary font-bold shadow-md shadow-brand-primary/10" 
                                        : "bg-bg-card text-text-muted border-border-subtle hover:text-text-main"
                                    )}
                                  >
                                     <span className="text-[12px] font-bold">Cash Account</span>
                                     <span className="text-[8px] tracking-widest uppercase opacity-85 font-mono">Add to Cash Box</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPaymentAccountMethod('bank')}
                                    className={cn(
                                      "py-4 rounded-2xl text-[11px] font-bold uppercase tracking-wider transition-all border text-center flex flex-col items-center justify-center gap-1.5 cursor-pointer",
                                      paymentAccountMethod === 'bank' 
                                        ? "bg-brand-primary text-white border-brand-primary font-bold shadow-md shadow-brand-primary/10" 
                                        : "bg-bg-card text-text-muted border-border-subtle hover:text-text-main"
                                    )}
                                  >
                                     <span className="text-[12px] font-bold">Bank Account</span>
                                     <span className="text-[8px] tracking-widest uppercase opacity-85 font-mono">Add to Bank / Card</span>
                                  </button>
                               </div>

                               <div className="space-y-1.5 pt-1">
                                  <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted flex items-center justify-between opacity-80">
                                     <span>Select Receiving Account</span>
                                     {receivePaymentAccountId && (
                                        <span className="text-[9px] font-mono font-bold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                                           {formatCurrency(accounts.find(a => a.id === receivePaymentAccountId)?.balance || 0, tenant?.currency || 'PKR')}
                                        </span>
                                     )}
                                  </label>
                                  <select
                                    className="w-full bg-bg-card border border-border-subtle rounded-xl px-4 py-3 text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary appearance-none cursor-pointer"
                                    value={receivePaymentAccountId}
                                    onChange={e => setReceivePaymentAccountId(e.target.value)}
                                  >
                                     <option value="">Default ({paymentAccountMethod === 'cash' ? 'Cash' : 'Bank'}) Account</option>
                                     {deduplicateAccounts(accounts).filter(isLiquidPaymentAccount).map(a => (
                                        <option key={a.id} value={a.id}>
                                           [{a.code}] {a.name} ({formatCurrency(a.balance, tenant?.currency || 'PKR')})
                                        </option>
                                     ))}
                                  </select>
                               </div>
                            </div>

                            {/* Amount Input */}
                            <div className="flex flex-col gap-2 text-left">
                               <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Amount to Receive ({invoiceCurrency})</label>
                               <input 
                                 type="number"
                                 min="0.01"
                                 max={remDue}
                                 step="any"
                                 required
                                 className="w-full px-5 py-4 bg-bg-card border border-border-subtle rounded-2xl text-sm font-bold text-text-main font-mono focus:outline-none focus:border-brand-primary"
                                 value={paymentAmountInput}
                                 onChange={e => setPaymentAmountInput(e.target.value)}
                               />
                               <div className="flex justify-between text-[9px] font-bold text-text-muted uppercase mt-1">
                                  <span>Click to auto-fill full payment:</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPaymentAmountInput(remDue.toString());
                                    }}
                                    className="text-brand-primary hover:underline"
                                  >
                                     Full Amount ({formatCurrency(remDue, invoiceCurrency)})
                                  </button>
                               </div>
                            </div>

                            {/* Payment Exchange Rate (only displayed for foreign currency payments) */}
                            {isForeign && (
                               <div className="grid grid-cols-2 gap-4 text-left font-sans">
                                  <div className="flex flex-col gap-2">
                                     <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Payment Exchange Rate</label>
                                     <div className="relative">
                                        <input 
                                          type="number"
                                          step="any"
                                          required
                                          className="w-full px-4 py-3 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary font-mono"
                                          value={paymentExchangeRateInput}
                                          onChange={e => setPaymentExchangeRateInput(e.target.value)}
                                        />
                                        {isFetchingPayRate && (
                                           <div className="absolute right-3 top-1/2 -translate-y-1/2">
                                              <Clock className="w-3 h-3 animate-spin text-brand-primary" />
                                           </div>
                                        )}
                                     </div>
                                  </div>
                                  
                                  <div className="flex flex-col gap-2 justify-center">
                                     <span className="text-[8px] font-bold uppercase tracking-widest text-text-muted font-display">Forex Settlement Impact</span>
                                     <div className="p-3 rounded-xl border border-border-subtle bg-bg-card font-mono text-[10px] font-bold flex items-center justify-between">
                                        <span>Result:</span>
                                        {forexDiff > 0 ? (
                                           <span className="text-emerald-500 font-bold bg-emerald-500/10 px-2 py-0.5 rounded-lg border border-emerald-500/20">Gain +{formatCurrency(Math.abs(forexDiff), tenant?.currency || 'USD')}</span>
                                        ) : forexDiff < 0 ? (
                                           <span className="text-rose-500 font-bold bg-rose-500/10 px-2 py-0.5 rounded-lg border border-rose-500/20">Loss -{formatCurrency(Math.abs(forexDiff), tenant?.currency || 'USD')}</span>
                                        ) : (
                                           <span className="text-text-muted bg-bg-alt px-2 py-0.5 rounded-lg border border-border-subtle">No impact</span>
                                        )}
                                     </div>
                                  </div>
                               </div>
                            )}
                         </>
                      );
                   })()}

                   {/* Date & Memo */}
                   <div className="grid grid-cols-2 gap-4 text-left">
                      <div className="flex flex-col gap-2">
                         <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Payment Date</label>
                         <input 
                           type="date"
                           required
                           className="w-full px-4 py-3 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary font-mono"
                           value={paymentDate}
                           onChange={e => setPaymentDate(e.target.value)}
                         />
                      </div>
                      <div className="flex flex-col gap-2">
                         <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Memo / Note</label>
                         <input 
                           type="text"
                           placeholder="Optional payment notes..."
                           className="w-full px-4 py-3 bg-bg-card border border-border-subtle rounded-xl text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary placeholder:opacity-50"
                           value={paymentMemo}
                           onChange={e => setPaymentMemo(e.target.value)}
                         />
                      </div>
                   </div>

                   {/* Buttons */}
                   <div className="flex gap-4 pt-4 border-t border-border-subtle">
                      <button 
                        type="button"
                        onClick={() => setSelectedPaymentSale(null)}
                        className="flex-1 bg-bg-card hover:bg-bg-alt text-text-main border border-border-subtle py-4 rounded-2xl font-bold text-[11px] uppercase tracking-widest transition-all text-center cursor-pointer"
                      >
                         Cancel
                      </button>
                      <button 
                        type="submit"
                        disabled={isProcessing}
                        className="flex-1 bg-brand-primary hover:bg-brand-primary/95 text-white py-4 rounded-2xl font-bold text-[11px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-brand-primary/20"
                      >
                         {isProcessing ? (
                            <Clock className="w-4 h-4 animate-spin" />
                         ) : (
                            <CheckCircle2 className="w-4 h-4" />
                         )}
                         <span>{isProcessing ? 'Processing...' : 'Submit Payment'}</span>
                      </button>
                   </div>
                </form>
             </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Invoice Sheet Modal */}
      <AnimatePresence>
        {viewingSale && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewingSale(null)}
              className="absolute inset-0 bg-black/75"
            />
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative bg-bg-card border border-border-subtle rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[92vh]"
            >
              {/* Top Modal Bar */}
              <div className="p-4 sm:p-5 border-b border-border-subtle flex justify-between items-center bg-bg-alt shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-semibold text-text-main font-display">
                      Invoice #{viewingSale.invoiceNumber}
                    </h2>
                    <p className="text-[10px] text-text-muted">
                      {new Date(viewingSale.date?.toDate?.() || viewingSale.date).toLocaleDateString([], { dateStyle: 'long' })}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => exportInvoiceToPDF(viewingSale, tenant)}
                    className="px-3 py-1.5 bg-brand-primary text-text-contrast text-xs font-semibold rounded-lg hover:opacity-90 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </button>
                  <button 
                    onClick={() => setViewingSale(null)}
                    className="p-2 hover:bg-bg-card rounded-xl border border-border-subtle text-text-muted hover:text-text-main transition-all cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Document Sheet Display */}
              <div className="p-6 sm:p-8 overflow-y-auto bg-bg-alt/30 flex justify-center">
                {(() => {
                  const accent = ({ emerald: '#10b981', indigo: '#4f46e5', rose: '#e11d48', slate: '#475569', cyan: '#0891b2', gold: '#a3733a' } as Record<string, string>)[(tenant?.invoiceColor || '').toLowerCase()] || '#111111';
                  const total = Number(viewingSale.totalAmount) || 0;
                  const paid = Number((viewingSale as any).totalPaid ?? (viewingSale as any).paidAmount ?? (viewingSale as any).amountPaid ?? (viewingSale.paymentStatus === 'unpaid' ? 0 : total)) || 0;
                  const due = (viewingSale as any).amountDue !== undefined ? Number((viewingSale as any).amountDue) || 0 : Math.max(0, total - paid);
                  const status = due <= 0.005 ? 'Paid' : paid > 0 ? 'Partially paid' : 'Unpaid';
                  const issued = new Date(viewingSale.date?.toDate?.() || viewingSale.date);
                  const dueOn = (viewingSale as any).dueDate ? new Date((viewingSale as any).dueDate?.toDate?.() || (viewingSale as any).dueDate) : null;
                  const subtotal = Number(viewingSale.subtotal) || total - (Number(viewingSale.taxAmount) || 0) + (Number(viewingSale.discountAmount) || 0);
                  const fmtDate = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
                  return (
                    <div className="document-sheet rounded-xl border border-slate-300 bg-white text-slate-900 w-full max-w-2xl overflow-hidden flex flex-col" style={{ backgroundColor: '#ffffff', color: '#111111' }}>
                      <div className="p-6 sm:p-9 space-y-7">
                        {/* Business and title */}
                        <div className="flex justify-between items-start gap-4">
                          <div className="flex items-start gap-3 min-w-0">
                            {tenant?.logoUrl ? <BgImage src={tenant.logoUrl} alt="Logo" className="h-10 w-28 shrink-0" fit="contain" position="left center" /> : null}
                            <div className="min-w-0">
                              <h4 className="text-base font-semibold text-slate-900 truncate">{tenant?.invoiceLogoText || tenant?.name || 'Invoice'}</h4>
                              {[tenant?.address, tenant?.phone].filter(Boolean).map((line, i) => (
                                <p key={i} className="text-[11px] text-slate-500 leading-snug">{line}</p>
                              ))}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <h3 className="text-2xl font-semibold tracking-tight text-slate-900">{tenant?.invoiceTitle || 'Invoice'}</h3>
                            <p className="text-[11px] text-slate-500 font-mono mt-0.5"># {viewingSale.invoiceNumber}</p>
                          </div>
                        </div>

                        <div className="h-px w-full" style={{ backgroundColor: accent }} />

                        {/* Bill to and dates */}
                        <div className="grid grid-cols-2 gap-6">
                          <div>
                            <p className="text-[11px] text-slate-500">Billed to</p>
                            <p className="text-sm font-semibold text-slate-900 mt-0.5">{viewingSale.customerName || 'Walk-in customer'}</p>
                          </div>
                          <dl className="text-[11px] space-y-1">
                            {[
                              ['Issue date', fmtDate(issued)],
                              ...(dueOn ? [['Due date', fmtDate(dueOn)]] : []),
                              ['Payment method', String(viewingSale.paymentMethod || 'cash').replace(/_/g, ' ')],
                              ...((viewingSale as any).cashierName ? [['Cashier', String((viewingSale as any).cashierName)]] : []),
                              ['Status', status]
                            ].map(([k, v]) => (
                              <div key={k} className="flex justify-between gap-3">
                                <dt className="text-slate-500">{k}</dt>
                                <dd className={cn('text-slate-900 capitalize', k === 'Status' && 'font-semibold')}>{v}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>

                        {/* Items */}
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse min-w-[420px]">
                            <thead>
                              <tr className="text-[11px] text-slate-500 border-b border-slate-900">
                                <th className="py-2 pr-2 font-normal">Description</th>
                                <th className="py-2 px-2 text-center font-normal">Qty</th>
                                <th className="py-2 px-2 text-right font-normal">Unit price</th>
                                <th className="py-2 pl-2 text-right font-normal">Amount</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(viewingSale.items || []).map((it: any, iIdx: number) => (
                                <tr key={iIdx} className="text-xs text-slate-900 border-b border-slate-200">
                                  <td className="py-2.5 pr-2">{it.name}</td>
                                  <td className="py-2.5 px-2 text-center">{it.quantity} {it.unit || ''}</td>
                                  <td className="py-2.5 px-2 text-right tabular-nums">{formatCurrency(it.price, tenant?.currency)}</td>
                                  <td className="py-2.5 pl-2 text-right tabular-nums font-semibold">{formatCurrency(Number(it.subtotal) || (it.price || 0) * (it.quantity || 0), tenant?.currency)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Notes, signature and totals */}
                        <div className="grid grid-cols-2 gap-6 items-start">
                          <div className="space-y-6">
                            {viewingSale.notes ? (
                              <div>
                                <p className="text-[11px] text-slate-500">Notes</p>
                                <p className="text-xs text-slate-900 mt-0.5 whitespace-pre-line">{viewingSale.notes}</p>
                              </div>
                            ) : null}
                            <div className="pt-6">
                              <div className="w-36 border-b border-slate-300" />
                              <p className="text-[11px] text-slate-500 mt-1">{tenant?.invoiceSigLabel || 'Authorized signature'}</p>
                            </div>
                          </div>

                          <div className="space-y-1.5 text-xs text-slate-500">
                            <div className="flex justify-between"><span>Subtotal</span><span className="text-slate-900 tabular-nums">{formatCurrency(subtotal, tenant?.currency)}</span></div>
                            {viewingSale.discountAmount ? <div className="flex justify-between"><span>Discount</span><span className="text-slate-900 tabular-nums">-{formatCurrency(viewingSale.discountAmount, tenant?.currency)}</span></div> : null}
                            {viewingSale.taxAmount ? <div className="flex justify-between"><span>Tax</span><span className="text-slate-900 tabular-nums">{formatCurrency(viewingSale.taxAmount, tenant?.currency)}</span></div> : null}
                            <div className="flex justify-between border-t border-slate-900 pt-2 text-sm font-semibold text-slate-900"><span>Total</span><span className="tabular-nums">{formatCurrency(total, tenant?.currency)}</span></div>
                            {paid > 0 && due > 0.005 ? <div className="flex justify-between"><span>Paid</span><span className="text-slate-900 tabular-nums">{formatCurrency(paid, tenant?.currency)}</span></div> : null}
                            {due > 0.005 ? (
                              <div className="flex justify-between rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-900" style={{ backgroundColor: '#f4f4f4' }}>
                                <span>Balance due</span><span className="tabular-nums">{formatCurrency(due, tenant?.currency)}</span>
                              </div>
                            ) : (
                              <p className="text-right text-sm font-semibold" style={{ color: accent }}>Paid in full</p>
                            )}
                          </div>
                        </div>

                        {/* Footer */}
                        <div className="border-t border-slate-200 pt-4 flex items-end justify-between gap-4">
                          <p className="text-[11px] text-slate-500 max-w-xs leading-snug">
                            {tenant?.invoiceFooterText || 'Thank you for your business.'}
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] text-slate-400">Generated with</span>
                            <Logo className="h-3.5" />
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
 
      {/* Transaction Type Tabs */}
      <ScrollArrows wrapperClassName="mb-8 shrink-0" className="flex gap-2 pb-4 border-b border-border-subtle/40 select-none">
        {[
          { id: 'all', label: 'All Transactions' },
          { id: 'sales', label: 'Sales Invoices' },
          { id: 'purchases', label: 'Purchase Bills' },
          { id: 'expenses', label: 'Expenses' }
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveMainTab(tab.id as any)}
            className={cn(
              "px-5 py-2.5 sm:px-6 sm:py-3 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0",
              activeMainTab === tab.id
                ? "bg-brand-primary text-white shadow-md shadow-brand-primary/15"
                : "bg-bg-card hover:bg-bg-alt text-text-muted border border-border-subtle hover:text-text-main"
            )}
          >
            {tab.label}
          </button>
        ))}
      </ScrollArrows>

      {/* Filter Bar */}
      <div className="flex flex-col gap-4">
        <div className="flex gap-4">
          <div className="flex-1 relative group">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-40 focus-within:text-brand-primary" />
            <input 
              type="text"
              placeholder="Search by invoice ID, client name, or payment method..."
              className="w-full bg-bg-card border border-border-subtle py-5 pl-14 pr-6 rounded-2xl text-[10px] font-bold uppercase tracking-widest text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary transition-all placeholder:opacity-50"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button 
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={cn(
              "bg-bg-card border p-5 rounded-2xl hover:bg-bg-alt transition-all group flex items-center gap-2",
              showFilters ? "border-brand-primary text-brand-primary" : "border-border-subtle text-text-muted"
            )}
          >
            <Filter className="w-4 h-4 transition-colors" />
            <span className="text-[10px] font-bold uppercase tracking-wider hidden sm:inline">Advanced Filters</span>
          </button>
        </div>

        {/* Collapsible Advanced Filters Row */}
        <AnimatePresence>
          {showFilters && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2, ease: 'easeInOut' }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-6 bg-bg-card border border-border-subtle rounded-2xl">
                {/* 1. Payment Status */}
                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider block">Payment Status</label>
                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value as any)}
                    className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-3 text-[10px] font-bold text-text-main uppercase tracking-wider focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">All Statuses</option>
                    <option value="paid">Paid</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="partially_paid">Partially Paid</option>
                    <option value="voided">Voided / Cancelled</option>
                  </select>
                </div>

                {/* 2. Payment Method */}
                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider block">Payment Method</label>
                  <select
                    value={filterMethod}
                    onChange={(e) => setFilterMethod(e.target.value as any)}
                    className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-3 text-[10px] font-bold text-text-main uppercase tracking-wider focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">All Methods</option>
                    <option value="cash">Cash Account</option>
                    <option value="bank">Bank Account</option>
                    <option value="credit">On Credit (A/R)</option>
                    <option value="partial">Partial Settlement</option>
                  </select>
                </div>

                {/* 3. Date Range */}
                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider block">Date Period</label>
                  <select
                    value={filterDateRange}
                    onChange={(e) => setFilterDateRange(e.target.value as any)}
                    className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-3 text-[10px] font-bold text-text-main uppercase tracking-wider focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">All Dates</option>
                    <option value="today">Today</option>
                    <option value="week">Past 7 Days</option>
                    <option value="month">This Month</option>
                    <option value="year">This Year</option>
                  </select>
                </div>

                {/* 4. Client / Customer */}
                <div className="space-y-2">
                  <label className="text-[9px] font-bold text-text-muted uppercase tracking-wider block">Client / Customer</label>
                  <select
                    value={filterCustomer}
                    onChange={(e) => setFilterCustomer(e.target.value)}
                    className="w-full bg-bg-main border border-border-subtle rounded-xl px-4 py-3 text-[10px] font-bold text-text-main uppercase tracking-wider focus:outline-none focus:border-brand-primary"
                  >
                    <option value="all">All Clients</option>
                    {contacts.filter(c => c.type === 'customer').map(c => (
                      <option key={c.id} value={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
 
      {/* Invoices & Transactions List */}
      <div className="bg-bg-card border border-border-subtle rounded-3xl relative overflow-hidden shadow-sm">
        <ScrollArrows variant="strip">
          <div className="min-w-[980px]">
             {/* Grid Header - Hidden on mobile, visible on desktop */}
             <div className="grid grid-cols-12 gap-3 bg-bg-alt border-b border-border-subtle px-6 py-4 text-[10px] font-bold uppercase tracking-wider text-text-muted">
               <div className="col-span-1 text-center">Type</div>
               <div className="col-span-3">Document / Ref</div>
               <div className="col-span-3">Contact / Description</div>
               <div className="col-span-2">Date</div>
               <div className="col-span-1 text-right">Amount</div>
               <div className="col-span-2 text-right pr-2">Actions</div>
             </div>

             <div className="divide-y divide-border-subtle/10">
                {salesLoading ? (
                  <div className="px-6 py-28 text-center">
                     <div className="flex flex-col items-center gap-4 opacity-40">
                        <Clock className="w-12 h-12 animate-spin text-brand-primary" />
                        <span className="text-[11px] font-bold uppercase tracking-widest text-text-muted">Loading transactions...</span>
                     </div>
                  </div>
                ) : filteredTransactions.length === 0 ? (
                    <div className="px-6 py-28 text-center">
                       <div className="flex flex-col items-center gap-4 opacity-20">
                          <FileText className="w-12 h-12 text-text-muted" />
                          <span className="text-[11px] font-bold uppercase tracking-widest text-text-muted">No transactions found</span>
                       </div>
                    </div>
                ) : (
                  filteredTransactions.map((tx) => (
                    <div 
                      key={`${tx.type}-${tx.id}`} 
                      className={cn(
                        "grid grid-cols-12 gap-3 items-center px-6 py-4 group hover:bg-bg-alt transition-all",
                        tx.isVoided && "bg-red-500/10 opacity-60"
                      )}
                    >
                  {/* Col 1: Type Badge */}
                  <div className="col-span-1 md:col-span-1 flex items-center justify-start md:justify-center">
                    <span className={cn(
                      "px-2 py-0.5 rounded text-[8px] font-normal uppercase tracking-widest border",
                      tx.type === 'sale' ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" :
                      tx.type === 'purchase' ? "bg-amber-500/10 text-amber-600 border-amber-500/20" :
                      "bg-rose-500/10 text-rose-600 border-rose-500/20"
                    )}>
                      {tx.type}
                    </span>
                  </div>

                  {/* Col 2: Document Number / ID */}
                  <div className="col-span-1 md:col-span-3 flex items-center gap-5">
                     <div className="w-10 h-10 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-center text-text-muted group-hover:bg-brand-primary group-hover:text-(--on-primary) transition-all shrink-0">
                        {tx.type === 'sale' ? <FileText className="w-5 h-5" /> :
                         tx.type === 'purchase' ? <Plus className="w-5 h-5" /> :
                         <Coins className="w-5 h-5" />}
                     </div>
                     <div>
                        <div className="text-[12px] font-bold text-text-main group-hover:text-brand-primary transition-colors uppercase tracking-tight font-display">{tx.number}</div>
                        <div className="text-[8px] font-bold text-text-muted uppercase tracking-widest mt-0.5 opacity-60 font-mono">Verified Records</div>
                     </div>
                  </div>

                  {/* Col 3: Contact Name / Description */}
                  <div className="col-span-1 md:col-span-3 flex flex-col justify-center">
                     <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest mb-1.5 md:hidden">Contact</span>
                     <div className="text-[11px] font-bold text-text-main uppercase tracking-tight">
                        {tx.contactName}
                     </div>
                     <div className="text-[8px] font-bold text-text-muted uppercase mt-0.5 tracking-wider">
                       Payment: {tx.paymentMethod?.toUpperCase()}
                     </div>
                  </div>

                  {/* Col 4: Date */}
                  <div className="col-span-1 md:col-span-2 flex flex-col justify-center">
                     <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest mb-1.5 md:hidden">Date</span>
                     <div className="text-[11px] font-bold text-text-muted uppercase tracking-tight opacity-80">
                        {new Date(tx.date?.toDate?.() || tx.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                     </div>
                  </div>

                  {/* Col 5: Amount */}
                  <div className="col-span-1 flex flex-col justify-center items-end">
                     <span className="text-[8px] font-bold text-text-muted uppercase tracking-widest mb-1.5 md:hidden">Amount</span>
                     <div className="text-base font-bold text-text-main tracking-tight font-display text-right">
                        {formatCurrency(tx.amount, tenant?.currency || 'PKR')}
                     </div>
                     {tx.type === 'sale' && tx.original.paymentStatus !== 'paid' && !tx.isVoided && (
                        <div className="text-[8px] font-bold text-amber-600 mt-0.5 uppercase tracking-wide">
                          Due: {formatCurrency(tx.amount - (tx.original.totalPaid || 0), tenant?.currency || 'PKR')}
                        </div>
                     )}
                     {tx.type === 'purchase' && tx.paymentStatus !== 'paid' && (
                        <div className="text-[8px] font-bold text-amber-600 mt-0.5 uppercase tracking-wide">
                          Due: {formatCurrency(tx.amount - (tx.original.totalPaid || 0), tenant?.currency || 'PKR')}
                        </div>
                     )}
                  </div>

                  {/* Col 6: Actions */}
                  <div className="col-span-2 flex items-center justify-end">
                     <div className="flex items-center gap-1.5 shrink-0 flex-nowrap">
                        {tx.type === 'sale' ? (
                          <>
                            <button 
                              onClick={() => setViewingSale(tx.original)}
                              className="p-2 bg-bg-card text-text-muted hover:text-brand-primary border border-border-subtle rounded-xl hover:bg-bg-alt transition-all cursor-pointer shrink-0"
                              title="View Invoice Sheet"
                            >
                               <Eye className="w-3.5 h-3.5" />
                            </button>
                            {tx.original.paymentStatus !== 'paid' && !tx.isVoided && (
                               <button 
                                 onClick={async () => {
                                   setSelectedPaymentSale(tx.original);
                                   const remaining = Number((tx.amount - (tx.original.totalPaid || 0)).toFixed(2));
                                   setPaymentAmountInput(remaining.toString());
                                   setPaymentExchangeRateInput('1.0');
                                   setPaymentAccountMethod('cash');
                                   setPaymentMemo(`Received payment for invoice ${tx.number}`);
                                 }}
                                 className="p-2 bg-amber-500 text-white rounded-xl hover:bg-amber-600 transition-all flex items-center justify-center cursor-pointer shrink-0"
                                 title="Receive Credit Payment"
                               >
                                  <Coins className="w-3.5 h-3.5" />
                               </button>
                            )}
                            <button 
                              onClick={() => exportInvoiceToPDF(tx.original, tenant)}
                              className="p-2 bg-bg-card text-text-main border border-border-subtle rounded-xl hover:bg-bg-alt transition-all cursor-pointer shrink-0"
                              title="Download Receipt"
                            >
                               <Download className="w-3.5 h-3.5" />
                            </button>
                            <button 
                              onClick={() => handleToggleAccounting(tx.original)}
                              disabled={isProcessing}
                              className={cn(
                                "p-2 rounded-xl border transition-all flex items-center justify-center cursor-pointer shrink-0",
                                tx.original.excludeFromAccounting 
                                  ? "bg-purple-500/10 text-purple-600 border-purple-500/20 hover:bg-purple-500/20" 
                                  : "bg-bg-card text-text-muted hover:text-brand-primary border-border-subtle hover:bg-bg-alt"
                              )}
                              title={tx.original.excludeFromAccounting ? "Include in Accounting" : "Exclude from Accounting"}
                            >
                               {tx.original.excludeFromAccounting ? (
                                  <BookOpen className="w-3.5 h-3.5" />
                               ) : (
                                  <EyeOff className="w-3.5 h-3.5" />
                               )}
                            </button>
                            <button 
                              onClick={() => handleVoidSale(tx.original)}
                              disabled={isProcessing || tx.isVoided}
                              className={cn(
                                "p-2 rounded-xl border transition-all flex items-center justify-center cursor-pointer shrink-0",
                                tx.isVoided 
                                  ? "opacity-30 cursor-not-allowed bg-bg-card text-text-muted border-border-subtle" 
                                  : "bg-bg-card text-rose-500 hover:text-white hover:bg-rose-600 border-rose-500/20"
                              )}
                              title={tx.isVoided ? "Invoice Voided" : "Void Invoice"}
                            >
                               <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider opacity-60">System Log</span>
                        )}
                     </div>
                  </div>
                </div>
              ))
            )}
         </div>
        </div>
      </ScrollArrows>
      </div>
  </div>
);
}
