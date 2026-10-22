import React, { useEffect, useState, useMemo } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { useInventoryStore } from '../store/useInventoryStore';
import { usePOSStore } from '../store/useInventoryStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useContactStore } from '../store/useContactStore';
import { ShoppingCart, Search, Plus, Minus, Trash2, CreditCard, Banknote, Package, Settings, AlertCircle, UserPlus, X, Scale, Layers, ScanBarcode, RotateCcw, Sliders, ChevronDown, ChevronUp, CheckCircle2 } from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { formatCurrency, cn } from '../lib/utils';
import { recordSale } from '../lib/accounting-engine';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { getProductUnitOptions, formatDetailedStock } from '../lib/unit-utils';
import { deduplicateAccounts, isLiquidPaymentAccount, isBankAccount, isCashAccount, getBankAccounts, getCashAccounts, getAutoAccounts } from '../lib/account-utils';
import { useLanguageStore } from '../store/useLanguageStore';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import SlideToPay from '../components/SlideToPay';

import ScrollArrows from '../components/ScrollArrows';
export default function POS() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { t } = useLanguageStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { cart, addToCart, removeFromCart, updateQuantity, updateItemUnit, clearCart } = usePOSStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { sendNotification } = useRealtimeStore();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeView, setActiveView] = useState<'products' | 'cart'>('products');
  const [excludeFromAccounting, setExcludeFromAccounting] = useState(false);

  // Cart width slider state (stored in localStorage for convenience)
  const [cartWidth, setCartWidth] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('pos_cart_width');
      return saved ? Math.min(600, Math.max(380, Number(saved))) : 440;
    } catch {
      return 440;
    }
  });
  const [isDesktop, setIsDesktop] = useState(typeof window !== 'undefined' ? window.innerWidth >= 1024 : true);

  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 1024);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const [showCartSlider, setShowCartSlider] = useState(false);
  const [showCheckoutDetails, setShowCheckoutDetails] = useState(false);

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [isAddingCustomer, setIsAddingCustomer] = useState(false);
  const [newCustomerForm, setNewCustomerForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: ''
  });

  const [discountInput, setDiscountInput] = useState('0');
  const [isPartialPayment, setIsPartialPayment] = useState(false);
  const [partialPaidInput, setPartialPaidInput] = useState('0');
  const [partialPaymentMethod, setPartialPaymentMethod] = useState<'cash' | 'bank'>('cash');
  const [checkoutMethod, setCheckoutMethod] = useState<'cash' | 'bank' | 'credit'>('cash');
  const [selectedPaymentAccountId, setSelectedPaymentAccountId] = useState('');

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [visibleCount, setVisibleCount] = useState<number>(30);
  const catalogScrollRef = React.useRef<HTMLDivElement>(null);
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (tenant?.id) {
      const unsubP = subscribeProducts(tenant.id);
      const unsubA = subscribeAccounts(tenant.id);
      const unsubC = subscribeContacts(tenant.id);
      return () => { unsubP(); unsubA(); unsubC(); };
    }
  }, [tenant?.id, subscribeProducts, subscribeAccounts, subscribeContacts]);

  // Extract unique categories from products
  const categories = React.useMemo(() => {
    const map = new Map<string, number>();
    products.forEach(p => {
      const cat = (p.category || 'General').trim();
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);

  const filteredProducts = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter(p => {
      const matchesCategory = selectedCategory === 'all' || (p.category || 'General').toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch = !term || 
        (p.name || '').toLowerCase().includes(term) || 
        (p.sku || '').toLowerCase().includes(term) ||
        (p.barcode || '').toLowerCase().includes(term) ||
        (p.category || '').toLowerCase().includes(term) ||
        (p.brand || '').toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  // Reset catalog pagination and scroll position on filter/search change
  useEffect(() => {
    setVisibleCount(30);
    if (catalogScrollRef.current) {
      catalogScrollRef.current.scrollTop = 0;
    }
  }, [search, selectedCategory]);

  // Infinite scroll observer: load more items as user scrolls down slider/container
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setVisibleCount(prev => {
          if (prev < filteredProducts.length) {
            return Math.min(prev + 24, filteredProducts.length);
          }
          return prev;
        });
      }
    }, {
      root: catalogScrollRef.current,
      rootMargin: '200px',
      threshold: 0.1
    });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredProducts.length]);

  const handleCatalogScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 250) {
      if (visibleCount < filteredProducts.length) {
        setVisibleCount(prev => Math.min(prev + 24, filteredProducts.length));
      }
    }
  };

  // Strictly synchronize the deposit account to the payment method (Bank or Cash)
  useEffect(() => {
    const autoAccs = getAutoAccounts(accounts, tenant);
    const effectiveMethod = isPartialPayment ? partialPaymentMethod : checkoutMethod;

    if (effectiveMethod === 'bank') {
      const bankAccs = getBankAccounts(accounts);
      const isCurrentValidBank = bankAccs.some(a => a.id === selectedPaymentAccountId);
      if (!isCurrentValidBank) {
        setSelectedPaymentAccountId(autoAccs.bankAccountId || bankAccs[0]?.id || '');
      }
    } else if (effectiveMethod === 'cash') {
      const cashAccs = getCashAccounts(accounts);
      const isCurrentValidCash = cashAccs.some(a => a.id === selectedPaymentAccountId);
      if (!isCurrentValidCash) {
        setSelectedPaymentAccountId(autoAccs.cashAccountId || cashAccs[0]?.id || '');
      }
    }
  }, [checkoutMethod, partialPaymentMethod, isPartialPayment, accounts, tenant]);

  const displayedProducts = React.useMemo(() => {
    return filteredProducts.slice(0, visibleCount);
  }, [filteredProducts, visibleCount]);

  const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const totalTax = cart.reduce((sum, item) => {
    const product = products.find(p => p.id === item.productId);
    const rate = product?.taxRate || 0;
    return sum + (item.subtotal * (rate / 100));
  }, 0);
  const discountAmount = parseFloat(discountInput) || 0;
  const total = Math.max(0, subtotal + totalTax - discountAmount);

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !newCustomerForm.name.trim()) return;

    const path = `tenants/${tenant.id}/contacts`;
    try {
      const docRef = await addDoc(collection(db, path), {
        name: newCustomerForm.name.trim(),
        email: newCustomerForm.email.trim() || '',
        phone: newCustomerForm.phone.trim() || '',
        address: newCustomerForm.address.trim() || '',
        type: 'customer',
        balance: 0,
        isDeleted: false,
        deleted: false,
        createdAt: serverTimestamp()
      });
      setSelectedCustomerId(docRef.id);
      setIsAddingCustomer(false);
      setNewCustomerForm({ name: '', email: '', phone: '', address: '' });
      sendNotification(tenant.id, {
        type: 'system',
        title: 'New Customer Registered',
        message: `Customer ${newCustomerForm.name} registered directly via POS terminal.`
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleCheckout = async (method: 'cash' | 'bank' | 'credit' | 'partial') => {
    if (!tenant?.id || !user) return;
    if (cart.length === 0) return;

    const actualPaid = isPartialPayment ? (parseFloat(partialPaidInput) || 0) : (method === 'credit' ? 0 : total);
    const actualDue = Number((total - actualPaid).toFixed(2));

    if (actualDue > 0 && !selectedCustomerId) {
      addToast("A Customer Entity must be selected for Credit Sales.", "error");
      return;
    }

    if (isPartialPayment && (actualPaid < 0 || actualPaid > total)) {
      addToast("Invalid partial payment amount. Paid amount must be between 0 and final total.", "error");
      return;
    }

    setIsProcessing(true);
    const path = `tenants/${tenant.id}/sales`;
    const invoiceNumber = `INV-${Date.now()}`;
    try {
      const autoAccs = getAutoAccounts(accounts, tenant);
      const posSalesAccountId = autoAccs.salesAccountId;
      const posSalesTaxAccountId = autoAccs.taxAccountId;
      const posInventoryAccountId = autoAccs.inventoryAccountId;
      const posCogsAccountId = autoAccs.cogsAccountId;
      const arAccountId = autoAccs.arAccountId;

      const effectiveChannel = isPartialPayment ? partialPaymentMethod : method;
      let paymentAccountId = '';

      if (effectiveChannel === 'bank') {
        const availableBankAccounts = getBankAccounts(accounts);
        const selectedAcc = accounts.find(a => a.id === selectedPaymentAccountId);
        if (selectedAcc && isBankAccount(selectedAcc)) {
          paymentAccountId = selectedAcc.id;
        } else if (autoAccs.bankAccountId && isBankAccount(accounts.find(a => a.id === autoAccs.bankAccountId)!)) {
          paymentAccountId = autoAccs.bankAccountId;
        } else if (availableBankAccounts.length > 0) {
          paymentAccountId = availableBankAccounts[0].id;
        }

        const resolvedAcc = accounts.find(a => a.id === paymentAccountId);
        if (!paymentAccountId || !resolvedAcc || !isBankAccount(resolvedAcc) || isCashAccount(resolvedAcc)) {
          addToast("Bank payment selected, but no valid Bank account (e.g. Meezan Bank) found. Please configure a Bank Account in Chart of Accounts.", "error");
          setIsProcessing(false);
          return;
        }
      } else if (effectiveChannel === 'cash') {
        const availableCashAccounts = getCashAccounts(accounts);
        const selectedAcc = accounts.find(a => a.id === selectedPaymentAccountId);
        if (selectedAcc && isCashAccount(selectedAcc)) {
          paymentAccountId = selectedAcc.id;
        } else if (autoAccs.cashAccountId && isCashAccount(accounts.find(a => a.id === autoAccs.cashAccountId)!)) {
          paymentAccountId = autoAccs.cashAccountId;
        } else if (availableCashAccounts.length > 0) {
          paymentAccountId = availableCashAccounts[0].id;
        }

        if (!paymentAccountId) {
          paymentAccountId = autoAccs.cashAccountId;
        }
      } else {
        paymentAccountId = arAccountId;
      }

      const customerObj = contacts.find(c => c.id === selectedCustomerId);

      await recordSale(tenant.id, {
        method: isPartialPayment ? 'partial' : method,
        total,
        subtotal,
        tax: totalTax,
        discount: discountAmount,
        amountPaid: actualPaid,
        amountDue: actualDue,
        items: cart,
        invoiceNumber,
        customerId: selectedCustomerId || undefined,
        customerName: customerObj?.name || undefined,
        excludeFromAccounting,
        accounts: {
          cash: paymentAccountId,
          sales: posSalesAccountId,
          tax: posSalesTaxAccountId,
          inventory: posInventoryAccountId,
          cogs: (posCogsAccountId && posCogsAccountId !== '5000') ? posCogsAccountId : '5500',
          receivable: arAccountId || undefined
        }
      }, { id: user.uid, email: user.email, name: user.name });

      // Save a reference for the receipt modal
      const saleData: any = {
        invoiceNumber,
        date: new Date(),
        totalAmount: total,
        subtotal: subtotal,
        taxAmount: totalTax,
        discountAmount: discountAmount,
        items: cart,
        paymentMethod: isPartialPayment ? 'partial' : method,
        paymentStatus: actualDue <= 0 ? 'paid' : (actualPaid > 0 ? 'partial' : 'unpaid'),
        amountPaid: actualPaid,
        amountDue: actualDue,
        customerId: selectedCustomerId || undefined,
        customerName: customerObj?.name || undefined,
        cashierName: user.name || user.email,
        excludeFromAccounting
      };

      clearCart();
      setSelectedCustomerId('');
      setDiscountInput('0');
      setExcludeFromAccounting(false);
      setIsPartialPayment(false);
      setPartialPaidInput('0');
      sendNotification(tenant.id, {
        type: 'sale',
        title: 'POS Terminal Transaction Success',
        message: `Order ${total} processed and synced with Ledger. Stock levels adjusted.`
      });
      
      // Auto-trigger PDF download for the receipt
      import('../lib/export-utils').then(m => {
        m.exportInvoiceToPDF(saleData, tenant);
      });

      addToast("Transaction finalized and receipt generated.", "success");
    } catch (error: any) {
      addToast("Error: " + error.message, "error");
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-[580px] max-h-full gap-3 sm:gap-4 overflow-hidden animate-in fade-in duration-300 relative w-full">
      {/* Mobile View Toggle */}
      <div className="lg:hidden flex items-center p-2 bg-bg-alt rounded-2xl mb-4 border border-border-subtle shadow-inner shrink-0">
        <button 
          onClick={() => setActiveView('products')}
          className={cn(
            "flex-1 flex items-center justify-center gap-3 py-3 rounded-xl text-xs font-medium   transition-all",
            activeView === 'products' ? "bg-bg-card text-text-main border border-border-subtle" : "text-text-muted opacity-80"
          )}
        >
          <Package className="w-4 h-4" />
          {t('pos.catalog', 'Catalog')}
        </button>
        <button 
          onClick={() => setActiveView('cart')}
          className={cn(
            "flex-1 flex items-center justify-center gap-3 py-3 rounded-xl text-xs font-medium   transition-all relative overflow-hidden",
            activeView === 'cart' ? "bg-bg-card text-text-main border border-border-subtle" : "text-text-muted opacity-80"
          )}
        >
          <ShoppingCart className="w-4 h-4" />
          {t('pos.terminal', 'Terminal')}
          {cart.length > 0 && (
            <span className="ml-3 px-2 py-0.5 bg-brand-primary text-text-contrast text-[10px] font-semibold rounded-full">
              {cart.length}
            </span>
          )}
        </button>
      </div>

      <div className="flex flex-1 gap-4 lg:gap-6 overflow-hidden h-full min-h-0">
        {/* Products Grid */}
        <div className={cn(
          "flex-1 flex flex-col min-w-0 h-full overflow-hidden transition-all duration-300",
          activeView === 'cart' && "hidden lg:flex"
        )}>
          
          {/* Search & Category Filter Bar */}
          <div className="space-y-3 mb-4 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative group flex-1">
                <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted opacity-60 group-focus-within:text-brand-primary transition-colors" />
                <input 
                  type="text"
                  placeholder={t('pos.search_placeholder', 'Search catalog by name, SKU, barcode or category...')}
                  className="w-full pl-14 pr-6 py-3.5 bg-bg-card border border-border-subtle rounded-xl text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-sm"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="absolute right-4 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-main"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="px-3.5 py-3.5 bg-brand-primary text-text-contrast hover:bg-brand-primary/90 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 cursor-pointer"
                title="Scan Item Barcode with Camera"
              >
                <ScanBarcode className="w-4 h-4" />
                <span className="hidden sm:inline">Scan Barcode</span>
              </button>

              <Link
                to="/app/sales/returns"
                className="px-3 py-3.5 bg-bg-card hover:bg-bg-alt border border-border-subtle text-text-main hover:text-rose-500 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all shadow-sm shrink-0 cursor-pointer"
                title="Process Customer Item Returns & Refunds"
              >
                <RotateCcw className="w-4 h-4 text-rose-500" />
                <span className="hidden sm:inline">Returns</span>
              </Link>
            </div>

            {/* Category Filter Pills & Counter */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <ScrollArrows wrapperClassName="max-w-full" className="flex items-center gap-1.5 pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-medium   transition-all whitespace-nowrap border shrink-0",
                    selectedCategory === 'all'
                      ? "bg-brand-primary text-text-contrast border-brand-primary shadow-sm"
                      : "bg-bg-card border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-alt"
                  )}
                >
                  {t('pos.all_items', 'All Items')} ({products.length})
                </button>
                {categories.map(([catName, catCount]) => (
                  <button
                    key={catName}
                    type="button"
                    onClick={() => setSelectedCategory(catName)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-medium   transition-all whitespace-nowrap border shrink-0",
                      selectedCategory.toLowerCase() === catName.toLowerCase()
                        ? "bg-brand-primary text-text-contrast border-brand-primary shadow-sm"
                        : "bg-bg-card border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-alt"
                    )}
                  >
                    {t(catName, catName)} ({catCount})
                  </button>
                ))}
              </ScrollArrows>

              <div className="text-[10px] font-mono text-text-muted shrink-0 flex items-center gap-1.5 bg-bg-alt/60 px-3 py-1 rounded-md border border-border-subtle">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{t('common.showing', 'Showing')} <strong className="text-text-main">{displayedProducts.length}</strong> {t('common.of', 'of')} <strong className="text-text-main">{filteredProducts.length}</strong> {t('inventory.items', 'items')}</span>
              </div>
            </div>
          </div>

          <div 
            ref={catalogScrollRef}
            onScroll={handleCatalogScroll}
            className="flex-1 overflow-y-auto pr-2 pb-6 cart-scrollbar space-y-6"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 sm:gap-6">
              {displayedProducts.map(product => {
                const unitOptions = getProductUnitOptions(product);
                return (
                  <div
                    key={product.id}
                    onClick={() => addToCart(product)}
                    className="group flex flex-col justify-between bg-bg-card border border-border-subtle p-3.5 sm:p-4 text-left transition-all hover:border-brand-primary rounded-xl relative shadow-2xs hover:shadow-xs cursor-pointer select-none active:scale-[0.99]"
                    title={`Click to add ${product.name} to cart`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <div className="w-8 h-8 bg-bg-alt border border-border-subtle rounded-lg flex items-center justify-center text-text-muted group-hover:bg-brand-primary group-hover:text-(--on-primary) transition-all shrink-0">
                          <Package className="w-4 h-4" />
                        </div>
                        <span className={cn(
                          "text-[9.5px] font-semibold font-mono px-2 py-0.5 rounded border",
                          (product.stockLevel || 0) <= 0 
                            ? "bg-rose-500/10 text-rose-600 border-rose-500/20"
                            : (product.stockLevel || 0) <= (product.minStockLevel || 5)
                              ? "bg-amber-500/10 text-amber-600 border-amber-500/20"
                              : "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                        )}>
                          {formatDetailedStock(product)}
                        </span>
                      </div>

                      <h3 className="font-semibold text-xs text-text-main line-clamp-2 leading-snug group-hover:text-brand-primary transition-colors min-h-[2rem]">{product.name}</h3>
                      <div className="mt-1 flex items-center justify-between gap-1.5 text-[9px] text-text-muted font-medium">
                        <span className="font-mono truncate">{product.sku || 'ITEM'}</span>
                        {product.category && (
                          <span className="px-1.5 py-0.5 rounded bg-bg-alt border border-border-subtle truncate max-w-[80px]">
                            {product.category}
                          </span>
                        )}
                      </div>

                      {/* Unit Options for Quick Add */}
                      {unitOptions.length > 1 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {unitOptions.map((opt, oIdx) => (
                            <button
                              key={oIdx}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                addToCart(product, opt.unit, opt.multiplier, opt.price);
                              }}
                              className="text-[8.5px] font-semibold px-1.5 py-0.5 rounded border border-border-subtle bg-bg-alt hover:bg-brand-primary hover:text-(--on-primary) transition-all cursor-pointer"
                              title={`Add 1 ${opt.label} @ ${formatCurrency(opt.price, tenant?.currency || 'USD')}`}
                            >
                              +{opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    
                    <div className="mt-3 pt-2.5 flex items-center justify-between border-t border-border-subtle/50">
                      <div>
                        <span className="text-sm font-semibold text-text-main font-mono">{formatCurrency(product.price, tenant?.currency || 'USD')}</span>
                        <span className="text-[10px] text-text-muted font-normal ml-0.5">/{product.unit || 'pc'}</span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addToCart(product);
                        }}
                        className="w-7 h-7 rounded-lg bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-(--on-primary) transition-all cursor-pointer flex items-center justify-center shrink-0 shadow-2xs"
                        aria-label={`Add ${product.name}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Continuous Lazy Load Sentinel */}
            {visibleCount < filteredProducts.length ? (
              <div ref={sentinelRef} className="flex justify-center items-center py-6">
                <div className="flex items-center gap-2 px-4 py-2 bg-bg-card border border-border-subtle rounded-xl text-xs font-medium text-text-muted shadow-2xs">
                  <div className="w-2 h-2 rounded-full bg-brand-primary animate-ping" />
                  <span>{t('pos.scrolling_loads_more', 'Scrolling down automatically loads more products...')} ({visibleCount} / {filteredProducts.length})</span>
                </div>
              </div>
            ) : (
              filteredProducts.length > 30 && (
                <div className="text-center py-4 text-xs font-medium text-text-muted opacity-60">
                  ✓ {t('pos.all_products_loaded', 'All products loaded')} ({filteredProducts.length})
                </div>
              )
            )}

            {filteredProducts.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-text-muted opacity-30 py-24">
                <Package className="w-20 h-20 stroke-[1] mb-4 animate-pulse" />
                <p className="text-xs font-medium tracking-[0.6em]">{t('pos.zero_matches', 'Zero Catalog Matches Found')}</p>
                <p className="text-xs text-text-muted mt-1">{t('pos.zero_matches_desc', 'Try clearing your search query or switching categories.')}</p>
              </div>
            )}
          </div>
        </div>

        {/* Cart (Sidebar) with Width Slider */}
        <div 
          style={{
            width: isDesktop ? `${cartWidth}px` : '100%',
            maxWidth: isDesktop ? 'min(50vw, 600px)' : '100%',
            minWidth: isDesktop ? '340px' : undefined
          }}
          className={cn(
            "w-full lg:w-auto flex flex-col bg-bg-card border-l border-border-subtle transition-all duration-200 relative overflow-hidden group shrink-0 h-full rounded-2xl shadow-sm",
            activeView === 'products' ? "hidden lg:flex" : "flex"
          )}
        >
          <div className="p-3.5 sm:p-4 border-b border-border-subtle flex items-center justify-between bg-bg-alt shrink-0">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="zb-h2 flex items-center gap-2 text-sm font-semibold">
                  <ShoppingCart className="w-4 h-4 text-brand-primary" />
                  <span>{t('pos.cart', 'Shopping Cart')}</span>
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary font-semibold">
                  {cart.reduce((s, i) => s + i.quantity, 0)} items
                </span>
              </div>
              <p className="text-xs font-medium text-text-muted opacity-80 mt-0.5">{t('common.status', 'Status')}: {t('common.ready', 'Ready')}</p>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Cart Width Slider Toggle */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowCartSlider(!showCartSlider)}
                  className={cn(
                    "p-1.5 rounded-lg border text-text-muted hover:text-text-main transition-all flex items-center gap-1 text-[10px] font-semibold",
                    showCartSlider ? "bg-brand-primary/10 border-brand-primary text-brand-primary" : "bg-bg-card border-border-subtle hover:bg-bg-alt"
                  )}
                  title="Adjust Cart Width"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline text-[9px] font-mono">{cartWidth}px</span>
                </button>

                {showCartSlider && (
                  <div className="absolute right-0 top-full mt-2 w-64 p-3 bg-bg-card border border-border-subtle rounded-xl shadow-sm z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-text-muted">Cart Width Slider</span>
                      <span className="text-[10px] font-mono font-semibold text-brand-primary">{cartWidth}px</span>
                    </div>
                    <input
                      type="range"
                      min="380"
                      max="600"
                      step="10"
                      value={cartWidth}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setCartWidth(val);
                        try { localStorage.setItem('pos_cart_width', String(val)); } catch {}
                      }}
                      className="w-full h-1.5 bg-bg-alt rounded-lg appearance-none cursor-pointer accent-brand-primary"
                    />
                    <div className="flex items-center justify-between gap-1 mt-2.5 pt-2 border-t border-border-subtle/50">
                      <button
                        type="button"
                        onClick={() => { setCartWidth(380); try { localStorage.setItem('pos_cart_width', '380'); } catch {} }}
                        className={cn("px-2 py-0.5 rounded text-xs font-medium ", cartWidth === 380 ? "bg-brand-primary text-text-contrast" : "bg-bg-alt text-text-muted hover:text-text-main")}
                      >
                        Compact
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCartWidth(440); try { localStorage.setItem('pos_cart_width', '440'); } catch {} }}
                        className={cn("px-2 py-0.5 rounded text-xs font-medium ", cartWidth === 440 ? "bg-brand-primary text-text-contrast" : "bg-bg-alt text-text-muted hover:text-text-main")}
                      >
                        Default
                      </button>
                      <button
                        type="button"
                        onClick={() => { setCartWidth(540); try { localStorage.setItem('pos_cart_width', '540'); } catch {} }}
                        className={cn("px-2 py-0.5 rounded text-xs font-medium ", cartWidth === 540 ? "bg-brand-primary text-text-contrast" : "bg-bg-alt text-text-muted hover:text-text-main")}
                      >
                        Wide
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <button 
                onClick={clearCart}
                className="px-2.5 py-1.5 bg-bg-card border border-border-subtle text-text-muted hover:text-rose-500 hover:border-rose-300 rounded-lg text-[10px] font-semibold transition-all cursor-pointer shadow-2xs"
              >
                {t('pos.clear_all', 'Clear')}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-3 cart-scrollbar min-h-[140px]">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-text-muted py-16 opacity-30">
                <ShoppingCart className="w-16 h-16 mb-4 stroke-[1]" />
                <p className="text-xs font-medium ">{t('pos.cart_empty', 'Cart is Empty')}</p>
              </div>
            ) : (
              cart.map(item => {
                const associatedProduct = products.find(p => p.id === item.productId);
                const unitOptions = associatedProduct ? getProductUnitOptions(associatedProduct) : [];
                
                return (
                  <div key={`${item.productId}-${item.unit}`} className="flex flex-col gap-3 p-4 bg-bg-card border border-border-subtle hover:border-brand-primary rounded-2xl transition-all shadow-sm">
                    <div className="flex justify-between items-start gap-4">
                      <div>
                         <span className="text-[13px] font-semibold text-text-main tracking-tight">{item.name}</span>
                         <div className="text-[10px] font-semibold text-text-muted opacity-80 mt-0.5 flex items-center gap-2">
                           <span>{t('pos.base_qty', 'Base Qty')}: {item.baseQuantity || item.quantity} {associatedProduct?.unit || 'pc'}s</span>
                         </div>
                      </div>
                      <button 
                        onClick={() => removeFromCart(item.productId)}
                        className="p-1.5 text-text-muted hover:text-brand-rose transition-all"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-border-subtle/40">
                      {/* Unit Selector */}
                      <div>
                        <label className="text-xs font-medium text-text-muted block mb-1">{t('inventory.unit', 'Unit')}</label>
                        <select
                          className="w-full bg-bg-alt border border-border-subtle rounded-xl px-2 py-1.5 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary cursor-pointer"
                          value={item.unit || associatedProduct?.unit || 'pc'}
                          onChange={(e) => {
                            const newUnitVal = e.target.value;
                            const opt = unitOptions.find(o => o.unit === newUnitVal);
                            if (opt) {
                              updateItemUnit(item.productId, opt.unit, opt.multiplier, opt.price);
                            }
                          }}
                        >
                          {unitOptions.length > 0 ? (
                            unitOptions.map((opt, oIdx) => (
                              <option key={oIdx} value={opt.unit}>
                                {opt.label} ({formatCurrency(opt.price, tenant?.currency || 'USD')})
                              </option>
                            ))
                          ) : (
                            <option value={item.unit || 'pc'}>{item.unit || 'pc'}</option>
                          )}
                        </select>
                      </div>

                      {/* Quantity Input */}
                      <div>
                        <label className="text-xs font-medium text-text-muted block mb-1">{t('pos.qty', 'Qty')} ({item.unit || 'pc'})</label>
                        <div className="flex items-center border border-border-subtle rounded-xl p-0.5 bg-bg-alt">
                          <button 
                            onClick={() => updateQuantity(item.productId, Math.max(0.001, item.quantity - 1))}
                            className="w-7 h-7 flex items-center justify-center hover:bg-bg-card rounded-lg transition-colors"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input 
                            type="number"
                            step="any"
                            className="w-16 bg-transparent text-xs font-mono font-semibold text-center focus:outline-none"
                            value={item.quantity}
                            onChange={(e) => updateQuantity(item.productId, Number(e.target.value) || 0)}
                          />
                          <button 
                            onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            className="w-7 h-7 flex items-center justify-center hover:bg-bg-card rounded-lg transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border-subtle/30">
                      <span className="text-[10px] text-text-muted font-semibold">
                        @ {formatCurrency(item.price, tenant?.currency || 'USD')} / {item.unit || 'pc'}
                      </span>
                      <div className="text-base font-semibold text-text-main font-mono tracking-tight">
                        {formatCurrency(item.subtotal, tenant?.currency || 'USD')}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Customer Selection & Inline Registration */}
          <div className="px-6 py-3 bg-bg-alt/40 border-t border-border-subtle shrink-0">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-text-muted italic">
                {t('pos.customer', 'Selected Customer')}
              </label>
              <button
                type="button"
                onClick={() => setIsAddingCustomer(!isAddingCustomer)}
                className="text-xs font-medium text-brand-primary hover:text-brand-accent flex items-center gap-1 transition-colors"
              >
                {isAddingCustomer ? (
                  <>
                    <X className="w-3.5 h-3.5" /> {t('common.cancel', 'Cancel')}
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" /> {t('pos.new_customer', '+ New Customer')}
                  </>
                )}
              </button>
            </div>

            {isAddingCustomer ? (
              <form onSubmit={handleAddCustomer} className="space-y-3 bg-bg-card p-4 border border-border-subtle rounded-xl">
                <p className="text-xs font-medium text-brand-primary">{t('pos.register_customer', 'Register New Customer')}</p>
                <div>
                  <input
                    type="text"
                    required
                    placeholder={`${t('common.name', 'Full Name')}...`}
                    className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary "
                    value={newCustomerForm.name}
                    onChange={e => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="email"
                    placeholder={`${t('common.email', 'Email')}...`}
                    className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary"
                    value={newCustomerForm.email}
                    onChange={e => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
                  />
                  <input
                    type="text"
                    placeholder={`${t('common.phone', 'Phone')}...`}
                    className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary "
                    value={newCustomerForm.phone}
                    onChange={e => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <input
                    type="text"
                    placeholder={`${t('common.address', 'Street Address')}...`}
                    className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary "
                    value={newCustomerForm.address}
                    onChange={e => setNewCustomerForm({ ...newCustomerForm, address: e.target.value })}
                  />
                </div>
                <button
                  type="submit"
                  className="w-full bg-brand-primary hover:bg-brand-accent text-white py-1.5 rounded-lg text-xs font-medium transition-all"
                >
                  {t('pos.save_and_select', 'Save & Select Customer')}
                </button>
              </form>
            ) : (
              <div className="flex gap-2">
                <select
                  className="flex-1 bg-bg-card border border-border-subtle rounded-xl px-3 py-2 text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
                  value={selectedCustomerId}
                  onChange={e => setSelectedCustomerId(e.target.value)}
                >
                  <option value="">{t('pos.walk_in_customer', 'Walk-in Customer (Anonymous)')}</option>
                  {contacts.filter(c => c.type === 'customer').map(c => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>
                {selectedCustomerId && (
                  <button
                    onClick={() => setSelectedCustomerId('')}
                    className="px-2.5 border border-border-subtle rounded-xl hover:bg-brand-rose/10 hover:text-brand-rose text-text-muted transition-colors"
                    title={t('pos.clear_customer', 'Clear Customer')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Compact Checkout Panel - Designed so cashiers never need to zoom out */}
          <div className="p-3.5 sm:p-4 bg-bg-alt border-t border-border-subtle shrink-0 max-h-[52vh] overflow-y-auto cart-scrollbar space-y-2.5">
            {/* Totals Summary */}
            <div className="bg-bg-card p-3 rounded-xl border border-border-subtle shadow-2xs space-y-1.5">
              <div className="flex justify-between items-center text-[10px] text-text-muted font-semibold ">
                <span className="flex items-center gap-2">
                  <span>{t('pos.subtotal', 'Subtotal')}: <span className="font-mono text-text-main">{formatCurrency(subtotal, tenant?.currency || 'USD')}</span></span>
                  {totalTax > 0 && (
                    <span>• {t('pos.tax', 'Tax')}: <span className="font-mono text-text-main">{formatCurrency(totalTax, tenant?.currency || 'USD')}</span></span>
                  )}
                  {discountAmount > 0 && (
                    <span className="text-emerald-600">• Disc: -{formatCurrency(discountAmount, tenant?.currency || 'USD')}</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCheckoutDetails(!showCheckoutDetails)}
                  className="text-[9px] font-semibold text-brand-primary hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <span>{showCheckoutDetails ? 'Less' : 'More Options'}</span>
                  {showCheckoutDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                </button>
              </div>

              {/* Expandable options (Discount, Split Credit, Non-accounting) */}
              {showCheckoutDetails && (
                <div className="pt-2 border-t border-dashed border-border-subtle space-y-2 animate-in fade-in duration-150">
                  <div className="flex justify-between items-center text-[10px] text-text-muted font-semibold ">
                    <span>{t('pos.discount', 'Discount')}</span>
                    <input
                      type="number"
                      min="0"
                      max={subtotal + totalTax}
                      className="w-20 px-2 py-0.5 text-right bg-bg-alt border border-border-subtle rounded-md text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary font-mono"
                      value={discountInput}
                      onChange={e => setDiscountInput(e.target.value)}
                    />
                  </div>

                  {/* Partial / Split Payment Checkbox */}
                  <div className="p-2 rounded-lg border border-amber-200/50 bg-amber-50/20 flex flex-col gap-1.5 text-left">
                    <div className="flex items-center gap-2 select-none">
                      <input 
                        type="checkbox" 
                        id="posPartialPayment"
                        checked={isPartialPayment}
                        onChange={e => {
                          setIsPartialPayment(e.target.checked);
                          if (e.target.checked) {
                            setPartialPaidInput((total / 2).toFixed(2));
                          } else {
                            setPartialPaidInput('0');
                          }
                        }}
                        className="w-3.5 h-3.5 accent-amber-500 rounded cursor-pointer shrink-0"
                      />
                      <label htmlFor="posPartialPayment" className="cursor-pointer text-xs font-medium text-text-main">
                        {t('pos.partial_payment', 'Partial / Split Credit Payment')}
                      </label>
                    </div>

                    {isPartialPayment && (
                      <div className="space-y-1.5 pt-1.5 border-t border-dashed border-border-subtle">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <span className="text-[8px] font-semibold text-text-muted">{t('pos.paid_now', 'Paid Now')}</span>
                            <input 
                              type="number"
                              min="0"
                              max={total}
                              step="any"
                              className="w-full px-2 py-1 bg-bg-card border border-border-subtle rounded-md text-xs font-semibold text-text-main font-mono"
                              value={partialPaidInput}
                              onChange={e => setPartialPaidInput(e.target.value)}
                            />
                          </div>
                          <div>
                            <span className="text-[8px] font-semibold text-text-muted">{t('pos.credit_balance_due', 'Due On Credit')}</span>
                            <div className="w-full px-2 py-1 bg-bg-alt border border-border-subtle rounded-md text-xs font-semibold text-amber-600 font-mono">
                              {formatCurrency(Math.max(0, total - (parseFloat(partialPaidInput) || 0)), tenant?.currency || 'USD')}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPartialPaymentMethod('cash');
                              const cashAccs = getCashAccounts(accounts);
                              if (cashAccs.length > 0) setSelectedPaymentAccountId(cashAccs[0].id);
                            }}
                            className={cn(
                              "flex-1 py-1 rounded-md text-xs font-medium  border cursor-pointer",
                              partialPaymentMethod === 'cash' ? "bg-brand-primary text-text-contrast border-emerald-600" : "bg-bg-card text-text-muted border-border-subtle"
                            )}
                          >
                            Cash
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPartialPaymentMethod('bank');
                              const bankAccs = getBankAccounts(accounts);
                              if (bankAccs.length > 0) setSelectedPaymentAccountId(bankAccs[0].id);
                            }}
                            className={cn(
                              "flex-1 py-1 rounded-md text-xs font-medium  border cursor-pointer",
                              partialPaymentMethod === 'bank' ? "bg-brand-primary text-text-contrast border-blue-600" : "bg-bg-card text-text-muted border-border-subtle"
                            )}
                          >
                            Bank / Card
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Non-Accounting checkbox */}
                  <div className="flex items-center gap-2 select-none pt-1">
                    <input 
                      type="checkbox" 
                      id="posExcludeFromAccounting"
                      checked={excludeFromAccounting}
                      onChange={e => setExcludeFromAccounting(e.target.checked)}
                      className="w-3.5 h-3.5 accent-brand-primary rounded cursor-pointer shrink-0"
                    />
                    <label htmlFor="posExcludeFromAccounting" className="cursor-pointer text-xs font-medium text-text-muted hover:text-text-main">
                      {t('pos.non_accounting', 'Non-Accounting Sale (Skip Ledger)')}
                    </label>
                  </div>
                </div>
              )}

              {/* Total Row */}
              <div className="flex justify-between items-baseline font-semibold text-text-main pt-1 border-t border-border-subtle/60">
                <span className=" text-[9px] text-text-muted">{t('pos.total_amount', 'Total Amount')}</span>
                <span className="font-mono text-xl sm:text-2xl text-brand-primary font-semibold tracking-tight">{formatCurrency(total, tenant?.currency || 'USD')}</span>
              </div>
            </div>

            {/* Payment Method Selector */}
            {!isPartialPayment && (
              <div className="grid grid-cols-3 gap-1.5 p-1 bg-bg-card border border-border-subtle rounded-xl shadow-2xs">
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutMethod('cash');
                    const cashAccs = getCashAccounts(accounts);
                    if (cashAccs.length > 0) setSelectedPaymentAccountId(cashAccs[0].id);
                  }}
                  className={cn(
                    "py-1.5 px-1 rounded-lg text-xs font-medium   transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    checkoutMethod === 'cash' 
                      ? "bg-brand-primary text-text-contrast shadow-xs font-semibold" 
                      : "text-text-muted hover:text-text-main hover:bg-bg-alt"
                  )}
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>{t('pos.cash', 'Cash')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutMethod('bank');
                    const bankAccs = getBankAccounts(accounts);
                    if (bankAccs.length > 0) setSelectedPaymentAccountId(bankAccs[0].id);
                  }}
                  className={cn(
                    "py-1.5 px-1 rounded-lg text-xs font-medium   transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    checkoutMethod === 'bank' 
                      ? "bg-brand-primary text-text-contrast shadow-xs font-semibold" 
                      : "text-text-muted hover:text-text-main hover:bg-bg-alt"
                  )}
                >
                  <CreditCard className="w-3.5 h-3.5" />
                  <span>{t('pos.bank_card', 'Bank/Card')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCheckoutMethod('credit')}
                  className={cn(
                    "py-1.5 px-1 rounded-lg text-xs font-medium   transition-all flex items-center justify-center gap-1.5 cursor-pointer",
                    checkoutMethod === 'credit' 
                      ? "bg-amber-600 text-white shadow-xs font-semibold" 
                      : "text-text-muted hover:text-text-main hover:bg-bg-alt"
                  )}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>{t('pos.credit_short', 'Credit')}</span>
                </button>
              </div>
            )}

            {/* Account Selector (Strictly Bank or Cash) */}
            {((!isPartialPayment && checkoutMethod !== 'credit') || isPartialPayment) && (
              <div className="flex items-center gap-2 bg-bg-card px-2.5 py-1.5 border border-border-subtle rounded-xl shadow-2xs">
                <span className="text-xs font-medium text-text-muted shrink-0">
                  {(isPartialPayment ? partialPaymentMethod : checkoutMethod) === 'bank' ? 'Bank Acct:' : 'Cash Till:'}
                </span>
                <select
                  value={selectedPaymentAccountId}
                  onChange={e => setSelectedPaymentAccountId(e.target.value)}
                  className="flex-1 bg-transparent text-[11px] font-semibold text-text-main focus:outline-none cursor-pointer truncate"
                >
                  {((isPartialPayment ? partialPaymentMethod : checkoutMethod) === 'bank' 
                    ? getBankAccounts(accounts) 
                    : getCashAccounts(accounts)
                  ).map(a => (
                    <option key={a.id} value={a.id}>
                      [{a.code}] {a.name} ({formatCurrency(a.balance, tenant?.currency || 'USD')})
                    </option>
                  ))}
                  {((isPartialPayment ? partialPaymentMethod : checkoutMethod) === 'bank' 
                    ? getBankAccounts(accounts) 
                    : getCashAccounts(accounts)
                  ).length === 0 && (
                    <option value="">
                      {(isPartialPayment ? partialPaymentMethod : checkoutMethod) === 'bank'
                        ? 'No Bank account configured'
                        : 'No Cash account configured'}
                    </option>
                  )}
                </select>
              </div>
            )}

            {!isPartialPayment && checkoutMethod === 'credit' && (
              <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-left">
                <span className="text-xs font-medium text-amber-600 block">
                  {selectedCustomerId 
                    ? `Receivable Customer: ${contacts.find(c => c.id === selectedCustomerId)?.name || 'Selected'}`
                    : 'Notice: Please select a customer above for credit sales.'}
                </span>
              </div>
            )}

            {/* Primary Checkout Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleCheckout(isPartialPayment ? 'partial' : checkoutMethod)}
                disabled={isProcessing || cart.length === 0 || (total <= 0 && (!isPartialPayment || (parseFloat(partialPaidInput) || 0) <= 0))}
                className={cn(
                  "w-full py-3.5 px-4 rounded-xl text-xs font-semibold   transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs flex items-center justify-center gap-2",
                  (isPartialPayment ? partialPaymentMethod : checkoutMethod) === 'bank'
                    ? "bg-blue-600 hover:opacity-90 text-white"
                    : (isPartialPayment ? 'partial' : checkoutMethod) === 'credit'
                      ? "bg-amber-600 hover:bg-amber-700 text-white"
                      : "bg-emerald-600 hover:opacity-90 text-white"
                )}
              >
                {isProcessing ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isPartialPayment 
                        ? `Pay Partial ${formatCurrency(parseFloat(partialPaidInput) || 0, tenant?.currency || 'USD')}` 
                        : `Pay ${formatCurrency(total, tenant?.currency || 'USD')}`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Camera Barcode Scanner for POS */}
      <BarcodeScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        allowContinuous={true}
        onScan={(code, prod) => {
          if (prod) {
            addToCart(prod);
            addToast(`Scanned: ${prod.name} added to cart`, 'success');
          } else {
            addToast(`Barcode ${code} not found in inventory`, 'info');
          }
        }}
        title="POS Item Scanner"
        subtitle="Point camera at product barcode to immediately add to cart"
      />
    </div>
  );
}
