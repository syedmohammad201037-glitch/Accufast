import React from 'react';
import {
  ShoppingCart,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Scale,
  UserPlus,
  X,
  Sliders,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
} from 'lucide-react';
import { formatCurrency, cn } from '../../lib/utils';
import { getProductUnitOptions } from '../../lib/unit-utils';
import { getBankAccounts, getCashAccounts } from '../../lib/account-utils';

interface POSCartSidebarProps {
  t: (key: string, fallback: string) => string;
  tenant: any;
  products: any[];
  accounts: any[];
  contacts: any[];
  cart: any[];
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, qty: number) => void;
  updateItemUnit: (productId: string, unit: string, multiplier: number, price: number) => void;
  clearCart: () => void;
  activeView: 'products' | 'cart';
  isDesktop: boolean;
  cartWidth: number;
  setCartWidth: (w: number) => void;
  showCartSlider: boolean;
  setShowCartSlider: (v: boolean) => void;
  selectedCustomerId: string;
  setSelectedCustomerId: (id: string) => void;
  isAddingCustomer: boolean;
  setIsAddingCustomer: (v: boolean) => void;
  newCustomerForm: { name: string; email: string; phone: string; address: string };
  setNewCustomerForm: (form: { name: string; email: string; phone: string; address: string }) => void;
  handleAddCustomer: (e: React.FormEvent) => void;
  showCheckoutDetails: boolean;
  setShowCheckoutDetails: (v: boolean) => void;
  subtotal: number;
  totalTax: number;
  discountInput: string;
  setDiscountInput: (v: string) => void;
  discountAmount: number;
  total: number;
  isPartialPayment: boolean;
  setIsPartialPayment: (v: boolean) => void;
  partialPaidInput: string;
  setPartialPaidInput: (v: string) => void;
  partialPaymentMethod: 'cash' | 'bank';
  setPartialPaymentMethod: (m: 'cash' | 'bank') => void;
  excludeFromAccounting: boolean;
  setExcludeFromAccounting: (v: boolean) => void;
  checkoutMethod: 'cash' | 'bank' | 'credit';
  setCheckoutMethod: (m: 'cash' | 'bank' | 'credit') => void;
  selectedPaymentAccountId: string;
  setSelectedPaymentAccountId: (id: string) => void;
  isProcessing: boolean;
  handleCheckout: (method: 'cash' | 'bank' | 'credit' | 'partial') => void;
}

export default function POSCartSidebar({
  t,
  tenant,
  products,
  accounts,
  contacts,
  cart,
  removeFromCart,
  updateQuantity,
  updateItemUnit,
  clearCart,
  activeView,
  isDesktop,
  cartWidth,
  setCartWidth,
  showCartSlider,
  setShowCartSlider,
  selectedCustomerId,
  setSelectedCustomerId,
  isAddingCustomer,
  setIsAddingCustomer,
  newCustomerForm,
  setNewCustomerForm,
  handleAddCustomer,
  showCheckoutDetails,
  setShowCheckoutDetails,
  subtotal,
  totalTax,
  discountInput,
  setDiscountInput,
  discountAmount,
  total,
  isPartialPayment,
  setIsPartialPayment,
  partialPaidInput,
  setPartialPaidInput,
  partialPaymentMethod,
  setPartialPaymentMethod,
  excludeFromAccounting,
  setExcludeFromAccounting,
  checkoutMethod,
  setCheckoutMethod,
  selectedPaymentAccountId,
  setSelectedPaymentAccountId,
  isProcessing,
  handleCheckout,
}: POSCartSidebarProps) {
  const currency = tenant?.currency || 'USD';
  const activeChannel = isPartialPayment ? partialPaymentMethod : checkoutMethod;
  const activeMethodAccounts = activeChannel === 'bank' ? getBankAccounts(accounts) : getCashAccounts(accounts);

  return (
    <div
      style={{
        width: isDesktop ? `${cartWidth}px` : '100%',
        maxWidth: isDesktop ? 'min(50vw, 600px)' : '100%',
        minWidth: isDesktop ? '340px' : undefined,
      }}
      className={cn(
        'w-full lg:w-auto flex flex-col bg-bg-card border border-border-subtle transition-all duration-200 relative overflow-hidden shrink-0 h-full rounded-2xl shadow-sm',
        activeView === 'products' ? 'hidden lg:flex' : 'flex'
      )}
    >
      {/* Header */}
      <div className="p-3.5 sm:p-4 border-b border-border-subtle flex items-center justify-between bg-bg-alt/60 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-text-main">
              <ShoppingCart className="w-4 h-4 text-brand-primary" />
              <span>{t('pos.cart', 'Shopping Cart')}</span>
            </h2>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-full bg-brand-primary/10 text-brand-primary font-semibold">
              {cart.reduce((s, i) => s + i.quantity, 0)} items
            </span>
          </div>
          <p className="text-xs font-medium text-text-muted mt-0.5">
            {t('common.status', 'Status')}: {t('common.ready', 'Ready')}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCartSlider(!showCartSlider)}
              className={cn(
                'p-1.5 rounded-lg border text-text-muted hover:text-text-main transition-all flex items-center gap-1 text-[10px] font-semibold cursor-pointer',
                showCartSlider
                  ? 'bg-brand-primary/10 border-brand-primary text-brand-primary'
                  : 'bg-bg-card border-border-subtle hover:bg-bg-alt'
              )}
              title="Adjust Cart Width"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span className="hidden xl:inline text-[10px] font-mono">{cartWidth}px</span>
            </button>

            {showCartSlider && (
              <div className="absolute right-0 top-full mt-2 w-60 p-3 bg-bg-card border border-border-subtle rounded-xl shadow-md z-50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-text-muted">Cart Width</span>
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
                    try {
                      localStorage.setItem('pos_cart_width', String(val));
                    } catch {}
                  }}
                  className="w-full h-1.5 bg-bg-alt rounded-lg appearance-none cursor-pointer accent-brand-primary"
                />
                <div className="flex items-center justify-between gap-1 mt-2.5 pt-2 border-t border-border-subtle/50">
                  {[
                    { label: 'Compact', val: 380 },
                    { label: 'Default', val: 440 },
                    { label: 'Wide', val: 540 },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        setCartWidth(opt.val);
                        try {
                          localStorage.setItem('pos_cart_width', String(opt.val));
                        } catch {}
                      }}
                      className={cn(
                        'px-2 py-0.5 rounded text-xs font-medium cursor-pointer',
                        cartWidth === opt.val
                          ? 'bg-brand-primary text-white'
                          : 'bg-bg-alt text-text-muted hover:text-text-main'
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={clearCart}
            className="px-2.5 py-1.5 bg-bg-card border border-border-subtle text-text-muted hover:text-rose-500 hover:border-rose-300 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
          >
            {t('pos.clear_all', 'Clear')}
          </button>
        </div>
      </div>

      {/* Cart Items List */}
      <div className="flex-1 overflow-y-auto divide-y divide-border-subtle cart-scrollbar min-h-[140px]">
        {cart.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-text-muted py-12 opacity-40">
            <ShoppingCart className="w-12 h-12 mb-3 stroke-[1.25]" />
            <p className="text-xs font-medium">{t('pos.cart_empty', 'Cart is Empty')}</p>
          </div>
        ) : (
          cart.map((item) => {
            const associatedProduct = products.find((p) => p.id === item.productId);
            const unitOptions = associatedProduct ? getProductUnitOptions(associatedProduct) : [];

            return (
              <div
                key={`${item.productId}-${item.unit}`}
                className="p-3.5 hover:bg-bg-alt/40 transition-colors space-y-2.5"
              >
                <div className="flex justify-between items-start gap-2">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-text-main block truncate">{item.name}</span>
                    <span className="text-[11px] text-text-muted">
                      @ {formatCurrency(item.price, currency)} / {item.unit || 'pc'} • Base:{' '}
                      {item.baseQuantity || item.quantity} {associatedProduct?.unit || 'pc'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-sm font-semibold text-text-main font-mono">
                      {formatCurrency(item.subtotal, currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeFromCart(item.productId)}
                      className="p-1 text-text-muted hover:text-rose-500 transition-colors cursor-pointer"
                      aria-label={`Remove ${item.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <select
                    className="bg-bg-alt border border-border-subtle rounded-lg px-2 py-1 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer max-w-[140px]"
                    value={item.unit || associatedProduct?.unit || 'pc'}
                    onChange={(e) => {
                      const opt = unitOptions.find((o) => o.unit === e.target.value);
                      if (opt) {
                        updateItemUnit(item.productId, opt.unit, opt.multiplier, opt.price);
                      }
                    }}
                  >
                    {unitOptions.length > 0 ? (
                      unitOptions.map((opt, oIdx) => (
                        <option key={oIdx} value={opt.unit} className="bg-bg-card text-text-main">
                          {opt.label} ({formatCurrency(opt.price, currency)})
                        </option>
                      ))
                    ) : (
                      <option value={item.unit || 'pc'} className="bg-bg-card text-text-main">
                        {item.unit || 'pc'}
                      </option>
                    )}
                  </select>

                  <div className="flex items-center border border-border-subtle rounded-lg p-0.5 bg-bg-alt">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, Math.max(0.001, item.quantity - 1))}
                      className="w-6 h-6 flex items-center justify-center hover:bg-bg-card rounded transition-colors cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      step="any"
                      className="w-14 bg-transparent text-xs font-mono font-semibold text-center focus:outline-none text-text-main"
                      value={item.quantity}
                      onChange={(e) => updateQuantity(item.productId, Number(e.target.value) || 0)}
                    />
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      className="w-6 h-6 flex items-center justify-center hover:bg-bg-card rounded transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Customer Selection & Inline Registration */}
      <div className="px-4 py-2.5 bg-bg-alt/40 border-t border-border-subtle shrink-0">
        <div className="flex items-center justify-between mb-1.5">
          <label className="text-xs font-medium text-text-muted">
            {t('pos.customer', 'Customer')}
          </label>
          <button
            type="button"
            onClick={() => setIsAddingCustomer(!isAddingCustomer)}
            className="text-xs font-medium text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
          >
            {isAddingCustomer ? (
              <>
                <X className="w-3.5 h-3.5" /> {t('common.cancel', 'Cancel')}
              </>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" /> {t('pos.new_customer', 'New Customer')}
              </>
            )}
          </button>
        </div>

        {isAddingCustomer ? (
          <form onSubmit={handleAddCustomer} className="space-y-2 bg-bg-card p-3 border border-border-subtle rounded-xl">
            <input
              type="text"
              required
              placeholder="Customer name..."
              className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
              value={newCustomerForm.name}
              onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                placeholder="Email..."
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
                value={newCustomerForm.email}
                onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
              />
              <input
                type="text"
                placeholder="Phone..."
                className="w-full px-3 py-1.5 bg-bg-alt border border-border-subtle rounded-lg text-xs text-text-main focus:outline-none focus:border-brand-primary"
                value={newCustomerForm.phone}
                onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
              />
            </div>
            <button
              type="submit"
              className="w-full bg-brand-primary hover:opacity-90 text-white py-1.5 rounded-lg text-xs font-medium cursor-pointer"
            >
              Save Customer
            </button>
          </form>
        ) : (
          <div className="flex gap-2">
            <select
              className="flex-1 bg-bg-card border border-border-subtle rounded-xl px-3 py-1.5 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary cursor-pointer"
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
            >
              <option value="" className="bg-bg-card text-text-main">
                {t('pos.walk_in_customer', 'Walk-in Customer')}
              </option>
              {contacts
                .filter((c) => c.type === 'customer')
                .map((c) => (
                  <option key={c.id} value={c.id} className="bg-bg-card text-text-main">
                    {c.name} {c.phone ? `(${c.phone})` : ''}
                  </option>
                ))}
            </select>
            {selectedCustomerId && (
              <button
                type="button"
                onClick={() => setSelectedCustomerId('')}
                className="px-2 border border-border-subtle rounded-xl hover:bg-rose-500/10 hover:text-rose-500 text-text-muted cursor-pointer"
                title="Clear Customer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Checkout Panel */}
      <div className="p-3.5 sm:p-4 bg-bg-alt border-t border-border-subtle shrink-0 max-h-[52vh] overflow-y-auto cart-scrollbar space-y-2.5">
        <div className="bg-bg-card p-3 rounded-xl border border-border-subtle space-y-1.5">
          <div className="flex justify-between items-center text-[11px] text-text-muted font-medium">
            <span className="flex items-center gap-2 flex-wrap">
              <span>
                {t('pos.subtotal', 'Subtotal')}:{' '}
                <span className="font-mono text-text-main">{formatCurrency(subtotal, currency)}</span>
              </span>
              {totalTax > 0 && (
                <span>
                  • {t('pos.tax', 'Tax')}:{' '}
                  <span className="font-mono text-text-main">{formatCurrency(totalTax, currency)}</span>
                </span>
              )}
              {discountAmount > 0 && (
                <span className="text-emerald-600">
                  • Disc: -{formatCurrency(discountAmount, currency)}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => setShowCheckoutDetails(!showCheckoutDetails)}
              className="text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <span>{showCheckoutDetails ? 'Less' : 'Options'}</span>
              {showCheckoutDetails ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          </div>

          {showCheckoutDetails && (
            <div className="pt-2 border-t border-dashed border-border-subtle space-y-2">
              <div className="flex justify-between items-center text-xs text-text-muted font-medium">
                <span>{t('pos.discount', 'Discount')}</span>
                <input
                  type="number"
                  min="0"
                  max={subtotal + totalTax}
                  className="w-24 px-2 py-1 text-right bg-bg-alt border border-border-subtle rounded-md text-xs font-semibold text-text-main focus:outline-none focus:border-brand-primary font-mono"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                />
              </div>

              <div className="p-2 rounded-lg border border-amber-500/20 bg-amber-500/5 flex flex-col gap-1.5 text-left">
                <div className="flex items-center gap-2 select-none">
                  <input
                    type="checkbox"
                    id="posPartialPayment"
                    checked={isPartialPayment}
                    onChange={(e) => {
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
                    {t('pos.partial_payment', 'Partial Payment')}
                  </label>
                </div>

                {isPartialPayment && (
                  <div className="space-y-1.5 pt-1.5 border-t border-dashed border-border-subtle">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] font-medium text-text-muted">{t('pos.paid_now', 'Paid Now')}</span>
                        <input
                          type="number"
                          min="0"
                          max={total}
                          step="any"
                          className="w-full px-2 py-1 bg-bg-card border border-border-subtle rounded-md text-xs font-semibold text-text-main font-mono"
                          value={partialPaidInput}
                          onChange={(e) => setPartialPaidInput(e.target.value)}
                        />
                      </div>
                      <div>
                        <span className="text-[10px] font-medium text-text-muted">{t('pos.credit_balance_due', 'Credit Due')}</span>
                        <div className="w-full px-2 py-1 bg-bg-alt border border-border-subtle rounded-md text-xs font-semibold text-amber-600 font-mono">
                          {formatCurrency(Math.max(0, total - (parseFloat(partialPaidInput) || 0)), currency)}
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
                          'flex-1 py-1 rounded-md text-xs font-medium border cursor-pointer',
                          partialPaymentMethod === 'cash'
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-bg-card text-text-muted border-border-subtle'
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
                          'flex-1 py-1 rounded-md text-xs font-medium border cursor-pointer',
                          partialPaymentMethod === 'bank'
                            ? 'bg-brand-primary text-white border-brand-primary'
                            : 'bg-bg-card text-text-muted border-border-subtle'
                        )}
                      >
                        Bank / Card
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 select-none pt-1">
                <input
                  type="checkbox"
                  id="posExcludeFromAccounting"
                  checked={excludeFromAccounting}
                  onChange={(e) => setExcludeFromAccounting(e.target.checked)}
                  className="w-3.5 h-3.5 accent-brand-primary rounded cursor-pointer shrink-0"
                />
                <label htmlFor="posExcludeFromAccounting" className="cursor-pointer text-xs font-medium text-text-muted hover:text-text-main">
                  {t('pos.non_accounting', 'Skip Accounting Entry')}
                </label>
              </div>
            </div>
          )}

          <div className="flex justify-between items-baseline font-semibold text-text-main pt-1 border-t border-border-subtle/60">
            <span className="text-xs text-text-muted">{t('pos.total_amount', 'Total')}</span>
            <span className="font-mono text-xl sm:text-2xl text-brand-primary font-semibold tracking-tight">
              {formatCurrency(total, currency)}
            </span>
          </div>
        </div>

        {/* Payment Method Selector */}
        {!isPartialPayment && (
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-bg-card border border-border-subtle rounded-xl">
            <button
              type="button"
              onClick={() => {
                setCheckoutMethod('cash');
                const cashAccs = getCashAccounts(accounts);
                if (cashAccs.length > 0) setSelectedPaymentAccountId(cashAccs[0].id);
              }}
              className={cn(
                'py-1.5 px-1 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer',
                checkoutMethod === 'cash'
                  ? 'bg-brand-primary text-white shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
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
                'py-1.5 px-1 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer',
                checkoutMethod === 'bank'
                  ? 'bg-brand-primary text-white shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
              )}
            >
              <CreditCard className="w-3.5 h-3.5" />
              <span>{t('pos.bank_card', 'Bank/Card')}</span>
            </button>
            <button
              type="button"
              onClick={() => setCheckoutMethod('credit')}
              className={cn(
                'py-1.5 px-1 rounded-lg text-xs font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer',
                checkoutMethod === 'credit'
                  ? 'bg-amber-600 text-white shadow-xs font-semibold'
                  : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
              )}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>{t('pos.credit_short', 'Credit')}</span>
            </button>
          </div>
        )}

        {/* Account Selector */}
        {((!isPartialPayment && checkoutMethod !== 'credit') || isPartialPayment) && (
          <div className="flex items-center gap-2 bg-bg-card px-2.5 py-1.5 border border-border-subtle rounded-xl">
            <span className="text-xs font-medium text-text-muted shrink-0">
              {activeChannel === 'bank' ? 'Bank:' : 'Cash:'}
            </span>
            <select
              value={selectedPaymentAccountId}
              onChange={(e) => setSelectedPaymentAccountId(e.target.value)}
              className="flex-1 bg-bg-card text-xs font-medium text-text-main focus:outline-none cursor-pointer truncate"
            >
              {activeMethodAccounts.map((a) => (
                <option key={a.id} value={a.id} className="bg-bg-card text-text-main">
                  {a.code} · {a.name} ({formatCurrency(a.balance, currency)})
                </option>
              ))}
              {activeMethodAccounts.length === 0 && (
                <option value="" className="bg-bg-card text-text-main">
                  {activeChannel === 'bank' ? 'No Bank account found' : 'No Cash account found'}
                </option>
              )}
            </select>
          </div>
        )}

        {!isPartialPayment && checkoutMethod === 'credit' && (
          <div className="p-2 bg-amber-500/10 border border-amber-500/20 rounded-xl text-left">
            <span className="text-xs font-medium text-amber-600 block">
              {selectedCustomerId
                ? `Receivable: ${contacts.find((c) => c.id === selectedCustomerId)?.name || 'Selected'}`
                : 'Select a customer above for credit sales.'}
            </span>
          </div>
        )}

        {/* Checkout Button */}
        <button
          type="button"
          onClick={() => handleCheckout(isPartialPayment ? 'partial' : checkoutMethod)}
          disabled={isProcessing || cart.length === 0 || (total <= 0 && (!isPartialPayment || (parseFloat(partialPaidInput) || 0) <= 0))}
          className={cn(
            'w-full py-3 px-4 rounded-xl text-xs font-semibold transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-xs flex items-center justify-center gap-2 text-white',
            activeChannel === 'bank'
              ? 'bg-brand-primary hover:opacity-90'
              : (isPartialPayment ? 'partial' : checkoutMethod) === 'credit'
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-emerald-600 hover:opacity-90'
          )}
        >
          {isProcessing ? (
            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isPartialPayment
                  ? `Pay Partial ${formatCurrency(parseFloat(partialPaidInput) || 0, currency)}`
                  : `Pay ${formatCurrency(total, currency)}`}
              </span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
