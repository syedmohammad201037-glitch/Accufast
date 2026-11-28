import React, { useEffect, useState, useMemo } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { useInventoryStore, usePOSStore } from '../store/useInventoryStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useContactStore } from '../store/useContactStore';
import {
  ShoppingCart,
  Search,
  Plus,
  Package,
  X,
  ScanBarcode,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatCurrency, cn } from '../lib/utils';
import { recordSale } from '../lib/accounting-engine';
import { db } from '../lib/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { getProductUnitOptions, formatDetailedStock } from '../lib/unit-utils';
import { isBankAccount, isCashAccount, getBankAccounts, getCashAccounts, getAutoAccounts } from '../lib/account-utils';
import { useLanguageStore } from '../store/useLanguageStore';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import ScrollArrows from '../components/ScrollArrows';
import POSCartSidebar from '../components/pos/POSCartSidebar';

export default function POS() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { t } = useLanguageStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { cart, addToCart, removeFromCart, updateQuantity, updateItemUnit, clearCart } = usePOSStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { sendNotification } = useRealtimeStore();

  const [search, setSearch] = useState('');
  const [showScanner, setShowScanner] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeView, setActiveView] = useState<'products' | 'cart'>('products');
  const [excludeFromAccounting, setExcludeFromAccounting] = useState(false);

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
    const handleResize = () => setIsDesktop(window.innerWidth >= 1024);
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
    address: '',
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
      return () => {
        unsubP();
        unsubA();
        unsubC();
      };
    }
  }, [tenant?.id, subscribeProducts, subscribeAccounts, subscribeContacts]);

  const categories = useMemo(() => {
    const map = new Map<string, number>();
    products.forEach((p) => {
      const cat = (p.category || 'General').trim();
      map.set(cat, (map.get(cat) || 0) + 1);
    });
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const term = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCategory =
        selectedCategory === 'all' || (p.category || 'General').toLowerCase() === selectedCategory.toLowerCase();
      const matchesSearch =
        !term ||
        (p.name || '').toLowerCase().includes(term) ||
        (p.sku || '').toLowerCase().includes(term) ||
        (p.barcode || '').toLowerCase().includes(term) ||
        (p.category || '').toLowerCase().includes(term) ||
        (p.brand || '').toLowerCase().includes(term);
      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  useEffect(() => {
    setVisibleCount(30);
    if (catalogScrollRef.current) {
      catalogScrollRef.current.scrollTop = 0;
    }
  }, [search, selectedCategory]);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setVisibleCount((prev) => (prev < filteredProducts.length ? Math.min(prev + 24, filteredProducts.length) : prev));
        }
      },
      { root: catalogScrollRef.current, rootMargin: '200px', threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filteredProducts.length]);

  const handleCatalogScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    if (scrollHeight - scrollTop - clientHeight < 250 && visibleCount < filteredProducts.length) {
      setVisibleCount((prev) => Math.min(prev + 24, filteredProducts.length));
    }
  };

  useEffect(() => {
    const autoAccs = getAutoAccounts(accounts, tenant);
    const effectiveMethod = isPartialPayment ? partialPaymentMethod : checkoutMethod;

    if (effectiveMethod === 'bank') {
      const bankAccs = getBankAccounts(accounts);
      const isCurrentValidBank = bankAccs.some((a) => a.id === selectedPaymentAccountId);
      if (!isCurrentValidBank) {
        setSelectedPaymentAccountId(autoAccs.bankAccountId || bankAccs[0]?.id || '');
      }
    } else if (effectiveMethod === 'cash') {
      const cashAccs = getCashAccounts(accounts);
      const isCurrentValidCash = cashAccs.some((a) => a.id === selectedPaymentAccountId);
      if (!isCurrentValidCash) {
        setSelectedPaymentAccountId(autoAccs.cashAccountId || cashAccs[0]?.id || '');
      }
    }
  }, [checkoutMethod, partialPaymentMethod, isPartialPayment, accounts, tenant]);

  const displayedProducts = useMemo(() => filteredProducts.slice(0, visibleCount), [filteredProducts, visibleCount]);

  const subtotal = cart.reduce((sum, item) => sum + item.subtotal, 0);
  const totalTax = cart.reduce((sum, item) => {
    const product = products.find((p) => p.id === item.productId);
    const rate = product?.taxRate || 0;
    return sum + item.subtotal * (rate / 100);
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
        createdAt: serverTimestamp(),
      });
      setSelectedCustomerId(docRef.id);
      setIsAddingCustomer(false);
      setNewCustomerForm({ name: '', email: '', phone: '', address: '' });
      sendNotification(tenant.id, {
        type: 'system',
        title: 'New Customer Added',
        message: `Customer ${newCustomerForm.name} added from POS.`,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleCheckout = async (method: 'cash' | 'bank' | 'credit' | 'partial') => {
    if (!tenant?.id || !user || cart.length === 0) return;

    const actualPaid = isPartialPayment ? parseFloat(partialPaidInput) || 0 : method === 'credit' ? 0 : total;
    const actualDue = Number((total - actualPaid).toFixed(2));

    if (actualDue > 0 && !selectedCustomerId) {
      addToast('Select a customer for credit sales.', 'error');
      return;
    }

    if (isPartialPayment && (actualPaid < 0 || actualPaid > total)) {
      addToast('Partial payment must be between 0 and total.', 'error');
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
      const arAccountId = autoAccs.arAccountId || '1100';

      const effectiveChannel = isPartialPayment ? partialPaymentMethod : method;
      let paymentAccountId = '';

      if (effectiveChannel === 'bank') {
        const availableBankAccounts = getBankAccounts(accounts);
        const selectedAcc = accounts.find((a) => a.id === selectedPaymentAccountId);
        if (selectedAcc && isBankAccount(selectedAcc)) {
          paymentAccountId = selectedAcc.id;
        } else if (autoAccs.bankAccountId && isBankAccount(accounts.find((a) => a.id === autoAccs.bankAccountId)!)) {
          paymentAccountId = autoAccs.bankAccountId;
        } else if (availableBankAccounts.length > 0) {
          paymentAccountId = availableBankAccounts[0].id;
        }

        const resolvedAcc = accounts.find((a) => a.id === paymentAccountId);
        if (!paymentAccountId || !resolvedAcc || !isBankAccount(resolvedAcc) || isCashAccount(resolvedAcc)) {
          addToast('No Bank account found. Add one in Chart of Accounts first.', 'error');
          setIsProcessing(false);
          return;
        }
      } else if (effectiveChannel === 'cash') {
        const availableCashAccounts = getCashAccounts(accounts);
        const selectedAcc = accounts.find((a) => a.id === selectedPaymentAccountId);
        if (selectedAcc && isCashAccount(selectedAcc)) {
          paymentAccountId = selectedAcc.id;
        } else if (autoAccs.cashAccountId && isCashAccount(accounts.find((a) => a.id === autoAccs.cashAccountId)!)) {
          paymentAccountId = autoAccs.cashAccountId;
        } else if (availableCashAccounts.length > 0) {
          paymentAccountId = availableCashAccounts[0].id;
        }

        if (!paymentAccountId) {
          paymentAccountId = autoAccs.cashAccountId || '1001';
        }
      } else {
        paymentAccountId = arAccountId;
      }

      const customerObj = contacts.find((c) => c.id === selectedCustomerId);

      await recordSale(
        tenant.id,
        {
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
            cogs: posCogsAccountId && posCogsAccountId !== '5000' ? posCogsAccountId : '5500',
            receivable: arAccountId,
          },
        },
        { id: user.uid, email: user.email, name: user.name }
      );

      const saleData: any = {
        invoiceNumber,
        date: new Date(),
        totalAmount: total,
        subtotal,
        taxAmount: totalTax,
        discountAmount,
        items: cart,
        paymentMethod: isPartialPayment ? 'partial' : method,
        paymentStatus: actualDue <= 0 ? 'paid' : actualPaid > 0 ? 'partial' : 'unpaid',
        amountPaid: actualPaid,
        amountDue: actualDue,
        customerId: selectedCustomerId || undefined,
        customerName: customerObj?.name || undefined,
        cashierName: user.name || user.email,
        excludeFromAccounting,
      };

      clearCart();
      setSelectedCustomerId('');
      setDiscountInput('0');
      setExcludeFromAccounting(false);
      setIsPartialPayment(false);
      setPartialPaidInput('0');
      sendNotification(tenant.id, {
        type: 'sale',
        title: 'Sale Completed',
        message: `Order ${invoiceNumber} saved and posted to ledger.`,
      });

      import('../lib/export-utils').then((m) => {
        m.exportInvoiceToPDF(saleData, tenant);
      });

      addToast('Sale saved and receipt generated.', 'success');
    } catch (error: any) {
      addToast('Error: ' + error.message, 'error');
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsProcessing(false);
    }
  };

  const currency = tenant?.currency || 'USD';

  return (
    <div className="flex flex-col h-full min-h-[580px] max-h-full gap-3 sm:gap-4 overflow-hidden relative w-full">
      {/* Mobile View Toggle */}
      <div className="lg:hidden flex items-center p-1.5 bg-bg-alt rounded-xl border border-border-subtle shrink-0 gap-1">
        <button
          type="button"
          onClick={() => setActiveView('products')}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer',
            activeView === 'products' ? 'bg-bg-card text-text-main border border-border-subtle shadow-2xs' : 'text-text-muted'
          )}
        >
          <Package className="w-4 h-4" />
          <span>{t('pos.catalog', 'Products')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveView('cart')}
          className={cn(
            'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-xs font-medium transition-all cursor-pointer',
            activeView === 'cart' ? 'bg-bg-card text-text-main border border-border-subtle shadow-2xs' : 'text-text-muted'
          )}
        >
          <ShoppingCart className="w-4 h-4" />
          <span>{t('pos.terminal', 'Cart')}</span>
          {cart.length > 0 && (
            <span className="px-2 py-0.5 bg-brand-primary text-white text-[10px] font-semibold rounded-full">
              {cart.length}
            </span>
          )}
        </button>
      </div>

      <div className="flex flex-1 gap-4 lg:gap-5 overflow-hidden h-full min-h-0">
        {/* Products List Column */}
        <div
          className={cn(
            'flex-1 flex flex-col min-w-0 h-full overflow-hidden transition-all duration-300',
            activeView === 'cart' && 'hidden lg:flex'
          )}
        >
          {/* Search & Category Filter Bar */}
          <div className="space-y-2.5 mb-3 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" />
                <input
                  type="text"
                  placeholder={t('pos.search_placeholder', 'Search by name, SKU, barcode or category...')}
                  className="w-full pl-10 pr-8 py-2.5 bg-bg-card border border-border-subtle rounded-xl text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary shadow-2xs"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-main cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowScanner(true)}
                className="px-3.5 py-2.5 bg-brand-primary text-white hover:opacity-90 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all shadow-2xs shrink-0 cursor-pointer"
                title="Scan Barcode"
              >
                <ScanBarcode className="w-4 h-4" />
                <span className="hidden sm:inline">Scan</span>
              </button>

              <Link
                to="/app/sales/returns"
                className="px-3 py-2.5 bg-bg-card hover:bg-bg-alt border border-border-subtle text-text-main hover:text-rose-500 rounded-xl font-semibold text-xs flex items-center gap-1.5 transition-all shadow-2xs shrink-0 cursor-pointer"
                title="Sales Returns"
              >
                <RotateCcw className="w-4 h-4 text-rose-500" />
                <span className="hidden sm:inline">Returns</span>
              </Link>
            </div>

            {/* Category Tabs & Counter */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <ScrollArrows wrapperClassName="max-w-full" className="flex items-center gap-1.5 pb-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={cn(
                    'px-3 py-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap border shrink-0 cursor-pointer',
                    selectedCategory === 'all'
                      ? 'bg-brand-primary text-white border-brand-primary shadow-2xs'
                      : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-alt'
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
                      'px-3 py-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap border shrink-0 cursor-pointer',
                      selectedCategory.toLowerCase() === catName.toLowerCase()
                        ? 'bg-brand-primary text-white border-brand-primary shadow-2xs'
                        : 'bg-bg-card border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-alt'
                    )}
                  >
                    {t(catName, catName)} ({catCount})
                  </button>
                ))}
              </ScrollArrows>

              <div className="text-[11px] font-mono text-text-muted shrink-0 flex items-center gap-1.5 bg-bg-card px-2.5 py-1 rounded-lg border border-border-subtle">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                <span>
                  <strong className="text-text-main">{displayedProducts.length}</strong> /{' '}
                  <strong className="text-text-main">{filteredProducts.length}</strong> items
                </span>
              </div>
            </div>
          </div>

          {/* Products List UI */}
          <div
            ref={catalogScrollRef}
            onScroll={handleCatalogScroll}
            className="flex-1 overflow-y-auto cart-scrollbar bg-bg-card border border-border-subtle rounded-2xl shadow-2xs"
          >
            {filteredProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-text-muted py-12 px-4 text-center">
                <Package className="w-12 h-12 stroke-[1.25] mb-3 opacity-35" />
                <p className="text-sm font-semibold text-text-main">{t('pos.zero_matches', 'No products found')}</p>
                <p className="text-xs text-text-muted mt-1">
                  {t('pos.zero_matches_desc', 'Clear search or switch category.')}
                </p>
              </div>
            ) : (
              <>
                <div className="hidden sm:grid grid-cols-12 gap-3 px-4 py-2.5 bg-bg-alt/70 border-b border-border-subtle text-[11px] font-semibold text-text-muted sticky top-0 z-10 backdrop-blur-xs">
                  <div className="col-span-5">Product</div>
                  <div className="col-span-2">Category</div>
                  <div className="col-span-2 text-right">Stock</div>
                  <div className="col-span-2 text-right">Price</div>
                  <div className="col-span-1 text-right">Add</div>
                </div>

                <div className="divide-y divide-border-subtle">
                  {displayedProducts.map((product) => {
                    const unitOptions = getProductUnitOptions(product);
                    const stock = product.stockLevel || 0;
                    const minStock = product.minStockLevel || 5;
                    const stockTone =
                      stock <= 0
                        ? 'bg-rose-500/10 text-rose-600 border-rose-500/20'
                        : stock <= minStock
                          ? 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                          : 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';

                    return (
                      <div
                        key={product.id}
                        onClick={() => addToCart(product)}
                        className="group px-4 py-3 hover:bg-bg-alt/50 transition-colors cursor-pointer select-none grid grid-cols-12 items-center gap-2 sm:gap-3"
                        title={`Add ${product.name} to cart`}
                      >
                        {/* Product Name & SKU & Quick Units */}
                        <div className="col-span-7 sm:col-span-5 flex items-center gap-3 min-w-0">
                          <div className="w-8 h-8 bg-bg-alt border border-border-subtle rounded-lg flex items-center justify-center text-text-muted group-hover:bg-brand-primary group-hover:text-white group-hover:border-brand-primary transition-colors shrink-0">
                            <Package className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-xs text-text-main truncate group-hover:text-brand-primary transition-colors">
                              {product.name}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                              <span className="text-[11px] font-mono text-text-muted truncate">
                                {product.sku || 'ITEM'}
                              </span>
                              {unitOptions.length > 1 && (
                                <div className="flex items-center gap-1 flex-wrap">
                                  {unitOptions.map((opt, oIdx) => (
                                    <button
                                      key={oIdx}
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        addToCart(product, opt.unit, opt.multiplier, opt.price);
                                      }}
                                      className="text-[10px] font-medium px-1.5 py-0.5 rounded border border-border-subtle bg-bg-alt hover:bg-brand-primary hover:text-white transition-colors cursor-pointer"
                                      title={`Add 1 ${opt.label} @ ${formatCurrency(opt.price, currency)}`}
                                    >
                                      +{opt.label}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Category (desktop) */}
                        <div className="hidden sm:block sm:col-span-2 min-w-0">
                          <span className="inline-block text-[11px] px-2 py-0.5 rounded-md bg-bg-alt border border-border-subtle text-text-muted truncate max-w-full">
                            {product.category || 'General'}
                          </span>
                        </div>

                        {/* Stock */}
                        <div className="hidden sm:flex sm:col-span-2 justify-end">
                          <span className={cn('text-[10.5px] font-semibold font-mono px-2 py-0.5 rounded-md border whitespace-nowrap', stockTone)}>
                            {formatDetailedStock(product)}
                          </span>
                        </div>

                        {/* Price */}
                        <div className="col-span-3 sm:col-span-2 text-right">
                          <div className="text-xs sm:text-sm font-semibold text-text-main font-mono">
                            {formatCurrency(product.price, currency)}
                          </div>
                          <div className="text-[10px] text-text-muted">
                            /{product.unit || 'pc'}
                            <span className="sm:hidden ml-1">• {stock}</span>
                          </div>
                        </div>

                        {/* Add button */}
                        <div className="col-span-2 sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              addToCart(product);
                            }}
                            className="w-8 h-8 rounded-lg bg-brand-primary/10 text-brand-primary hover:bg-brand-primary hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
                            aria-label={`Add ${product.name}`}
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {visibleCount < filteredProducts.length ? (
                  <div ref={sentinelRef} className="flex justify-center items-center py-4 border-t border-border-subtle">
                    <span className="text-xs font-medium text-text-muted">
                      Scroll to load more ({visibleCount} / {filteredProducts.length})
                    </span>
                  </div>
                ) : (
                  filteredProducts.length > 30 && (
                    <div className="text-center py-3 text-xs font-medium text-text-muted border-t border-border-subtle">
                      All {filteredProducts.length} products loaded
                    </div>
                  )
                )}
              </>
            )}
          </div>
        </div>

        <POSCartSidebar
          t={t}
          tenant={tenant}
          products={products}
          accounts={accounts}
          contacts={contacts}
          cart={cart}
          removeFromCart={removeFromCart}
          updateQuantity={updateQuantity}
          updateItemUnit={updateItemUnit}
          clearCart={clearCart}
          activeView={activeView}
          isDesktop={isDesktop}
          cartWidth={cartWidth}
          setCartWidth={setCartWidth}
          showCartSlider={showCartSlider}
          setShowCartSlider={setShowCartSlider}
          selectedCustomerId={selectedCustomerId}
          setSelectedCustomerId={setSelectedCustomerId}
          isAddingCustomer={isAddingCustomer}
          setIsAddingCustomer={setIsAddingCustomer}
          newCustomerForm={newCustomerForm}
          setNewCustomerForm={setNewCustomerForm}
          handleAddCustomer={handleAddCustomer}
          showCheckoutDetails={showCheckoutDetails}
          setShowCheckoutDetails={setShowCheckoutDetails}
          subtotal={subtotal}
          totalTax={totalTax}
          discountInput={discountInput}
          setDiscountInput={setDiscountInput}
          discountAmount={discountAmount}
          total={total}
          isPartialPayment={isPartialPayment}
          setIsPartialPayment={setIsPartialPayment}
          partialPaidInput={partialPaidInput}
          setPartialPaidInput={setPartialPaidInput}
          partialPaymentMethod={partialPaymentMethod}
          setPartialPaymentMethod={setPartialPaymentMethod}
          excludeFromAccounting={excludeFromAccounting}
          setExcludeFromAccounting={setExcludeFromAccounting}
          checkoutMethod={checkoutMethod}
          setCheckoutMethod={setCheckoutMethod}
          selectedPaymentAccountId={selectedPaymentAccountId}
          setSelectedPaymentAccountId={setSelectedPaymentAccountId}
          isProcessing={isProcessing}
          handleCheckout={handleCheckout}
        />
      </div>

      <BarcodeScannerModal
        isOpen={showScanner}
        onClose={() => setShowScanner(false)}
        allowContinuous={true}
        onScan={(code, prod) => {
          if (prod) {
            addToCart(prod);
            addToast(`Added ${prod.name} to cart`, 'success');
          } else {
            addToast(`Barcode ${code} not found`, 'info');
          }
        }}
        title="Scan Barcode"
        subtitle="Scan product barcode to add it to cart"
      />
    </div>
  );
}
