import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Clock,
  Tag,
  Award,
  DollarSign,
  Plus,
  CheckCircle2,
  AlertTriangle,
  X,
  History,
  Percent,
  Sliders,
  Sparkles,
  Layers,
  ArrowRight
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureCode } from '../../lib/utils';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  serverTimestamp,
  orderBy
} from 'firebase/firestore';
import type { CashierShift, POSPromotion, LoyaltyProfile, PricingTier } from '../../lib/retail-engine';

interface RetailOperationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeShift: CashierShift | null;
  onShiftUpdated: (shift: CashierShift | null) => void;
  pricingTier: PricingTier;
  onTierChange: (tier: PricingTier) => void;
  promotions: POSPromotion[];
  onRefreshPromos: () => void;
}

export default function RetailOperationsModal({
  isOpen,
  onClose,
  activeShift,
  onShiftUpdated,
  pricingTier,
  onTierChange,
  promotions,
  onRefreshPromos
}: RetailOperationsModalProps) {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'shift' | 'promotions' | 'loyalty' | 'pricing'>('shift');

  // Shift state
  const [openingFloat, setOpeningFloat] = useState(100);
  const [countedCash, setCountedCash] = useState(0);
  const [shiftNotes, setShiftNotes] = useState('');
  const [cashDropAmount, setCashDropAmount] = useState(0);
  const [pastShifts, setPastShifts] = useState<CashierShift[]>([]);

  // Promo form state
  const [isNewPromoOpen, setIsNewPromoOpen] = useState(false);
  const [promoName, setPromoName] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<POSPromotion['type']>('percentage');
  const [promoValue, setPromoValue] = useState(10);
  const [promoMinSpend, setPromoMinSpend] = useState(50);

  // Loyalty profiles
  const [loyaltyList, setLoyaltyList] = useState<LoyaltyProfile[]>([]);

  // Load shifts and loyalty records
  useEffect(() => {
    if (!tenant?.id || !isOpen) return;

    // Load past shifts
    const shiftsQ = query(
      collection(db, 'tenants', tenant.id, 'cashier_shifts')
    );
    const unsubShifts = onSnapshot(shiftsQ, (snap) => {
      const list: CashierShift[] = [];
      snap.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as CashierShift);
      });
      setPastShifts(list.sort((a, b) => (b.startTime || '').localeCompare(a.startTime || '')));
    }, (err) => {
      console.error('Shifts error:', err);
    });

    // Load loyalty members
    const loyaltyQ = query(collection(db, 'tenants', tenant.id, 'loyalty_members'));
    const unsubLoyalty = onSnapshot(loyaltyQ, (snap) => {
      const list: LoyaltyProfile[] = [];
      snap.forEach((d) => {
        list.push({ ...d.data(), customerId: d.id } as LoyaltyProfile);
      });
      setLoyaltyList(list);
    }, (err) => {
      console.error('Loyalty error:', err);
    });

    return () => {
      unsubShifts();
      unsubLoyalty();
    };
  }, [tenant?.id, isOpen]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user) return;

    const shiftId = generateSecureCode('SHF', 6);
    const newShift: CashierShift = {
      id: shiftId,
      cashierId: user.uid,
      cashierName: user.name || user.email || 'Cashier',
      openingFloat: Number(openingFloat) || 0,
      startTime: new Date().toISOString(),
      cashSales: 0,
      bankSales: 0,
      creditSales: 0,
      totalSales: 0,
      totalTransactions: 0,
      cashDrops: 0,
      status: 'open'
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'cashier_shifts', shiftId), {
        ...newShift,
        createdAt: serverTimestamp()
      });
      onShiftUpdated(newShift);
      addToast?.(`Cashier shift opened with ${formatCurrency(newShift.openingFloat, tenant.currency)} float!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to open shift: ${err.message}`, 'error');
    }
  };

  const handleRecordCashDrop = async () => {
    if (!tenant?.id || !activeShift || cashDropAmount <= 0) return;
    try {
      const updatedDrops = (activeShift.cashDrops || 0) + Number(cashDropAmount);
      await updateDoc(doc(db, 'tenants', tenant.id, 'cashier_shifts', activeShift.id), {
        cashDrops: updatedDrops
      });
      onShiftUpdated({ ...activeShift, cashDrops: updatedDrops });
      addToast?.(`Cash drop of ${formatCurrency(cashDropAmount, tenant.currency)} recorded to safe!`, 'success');
      setCashDropAmount(0);
    } catch (err: any) {
      addToast?.(`Error recording cash drop: ${err.message}`, 'error');
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !activeShift) return;

    const expectedCashInDrawer = (activeShift.openingFloat || 0) + (activeShift.cashSales || 0) - (activeShift.cashDrops || 0);
    const variance = Number(countedCash) - expectedCashInDrawer;

    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'cashier_shifts', activeShift.id), {
        status: 'closed',
        endTime: new Date().toISOString(),
        countedCash: Number(countedCash),
        variance,
        notes: shiftNotes.trim()
      });

      onShiftUpdated(null);
      addToast?.(
        `Shift closed! Variance: ${variance >= 0 ? '+' : ''}${formatCurrency(variance, tenant.currency)} (${variance === 0 ? 'Balanced' : variance > 0 ? 'Surplus' : 'Deficit'})`,
        variance === 0 ? 'success' : 'info'
      );
    } catch (err: any) {
      addToast?.(`Failed to close shift: ${err.message}`, 'error');
    }
  };

  const handleSavePromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const promoId = generateSecureCode('PRM', 5);
    const newPromo: POSPromotion = {
      id: promoId,
      name: promoName.trim(),
      code: promoCode.trim().toUpperCase(),
      type: promoType,
      value: Number(promoValue) || 0,
      minSpend: Number(promoMinSpend) || 0,
      isActive: true
    };

    try {
      await setDoc(doc(db, 'tenants', tenant.id, 'pos_promotions', promoId), {
        ...newPromo,
        createdAt: serverTimestamp()
      });
      setIsNewPromoOpen(false);
      setPromoName('');
      setPromoCode('');
      onRefreshPromos();
      addToast?.(`Promotion "${newPromo.name}" activated!`, 'success');
    } catch (err: any) {
      addToast?.(`Failed to save promotion: ${err.message}`, 'error');
    }
  };

  const handleTogglePromoStatus = async (promo: POSPromotion) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'pos_promotions', promo.id), {
        isActive: !promo.isActive
      });
      onRefreshPromos();
      addToast?.(`Promotion status updated`, 'info');
    } catch (err: any) {
      addToast?.(`Error updating promo: ${err.message}`, 'error');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-bg-card border border-border-subtle rounded-3xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="p-5 border-b border-border-subtle flex items-center justify-between bg-bg-alt/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-brand-primary/10 text-brand-primary">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-text-main font-display">Retail Operations & Cashier Center</h2>
              <p className="text-xs text-text-muted">Cashier shifts, promotions, loyalty club & advanced pricing</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 px-5 pt-3 border-b border-border-subtle bg-bg-card overflow-x-auto scrollbar-none">
          <button
            onClick={() => setActiveTab('shift')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'shift'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Cashier Shift & Drawer
            {activeShift && (
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse ml-1" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('promotions')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'promotions'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            Promotions & Coupons ({promotions.length})
          </button>

          <button
            onClick={() => setActiveTab('loyalty')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'loyalty'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Loyalty Rewards ({loyaltyList.length})
          </button>

          <button
            onClick={() => setActiveTab('pricing')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5 ${
              activeTab === 'pricing'
                ? 'bg-brand-primary text-white shadow-xs'
                : 'text-text-muted hover:text-text-main hover:bg-bg-alt'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Pricing Tiers ({pricingTier.toUpperCase()})
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5">
          {/* TAB 1: CASHIER SHIFTS */}
          {activeTab === 'shift' && (
            <div className="space-y-5">
              {activeShift ? (
                <div className="p-5 rounded-2xl bg-brand-primary/5 border border-brand-primary/20 space-y-4">
                  <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                        <h4 className="text-sm font-bold text-text-main font-display">Active Cashier Shift</h4>
                        <span className="text-[10px] font-mono bg-bg-card border px-2 py-0.5 rounded text-text-muted">
                          {activeShift.id}
                        </span>
                      </div>
                      <p className="text-xs text-text-muted mt-1">
                        Cashier: <strong className="text-text-main">{activeShift.cashierName}</strong> • Started at {new Date(activeShift.startTime).toLocaleTimeString()}
                      </p>
                    </div>
                    <span className="px-2.5 py-1 bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-xs font-bold rounded-full uppercase">
                      Open Drawer
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-bg-card border border-border-subtle">
                      <span className="text-[10px] font-bold text-text-muted uppercase">Opening Float</span>
                      <p className="text-sm font-bold text-text-main font-mono mt-0.5">
                        {formatCurrency(activeShift.openingFloat, tenant?.currency)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-card border border-border-subtle">
                      <span className="text-[10px] font-bold text-text-muted uppercase">Cash Sales</span>
                      <p className="text-sm font-bold text-emerald-600 font-mono mt-0.5">
                        {formatCurrency(activeShift.cashSales, tenant?.currency)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-card border border-border-subtle">
                      <span className="text-[10px] font-bold text-text-muted uppercase">Cash Drops to Safe</span>
                      <p className="text-sm font-bold text-amber-600 font-mono mt-0.5">
                        -{formatCurrency(activeShift.cashDrops, tenant?.currency)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-bg-card border border-brand-primary/30 bg-brand-primary/[0.02]">
                      <span className="text-[10px] font-bold text-brand-primary uppercase">Expected In Drawer</span>
                      <p className="text-base font-extrabold text-brand-primary font-mono mt-0.5">
                        {formatCurrency(
                          (activeShift.openingFloat || 0) + (activeShift.cashSales || 0) - (activeShift.cashDrops || 0),
                          tenant?.currency
                        )}
                      </p>
                    </div>
                  </div>

                  {/* Cash Drop to Safe Form */}
                  <div className="p-3.5 bg-bg-card rounded-xl border border-border-subtle flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div>
                      <h5 className="text-xs font-bold text-text-main">Mid-Shift Cash Drop (Transfer to Safe)</h5>
                      <p className="text-[11px] text-text-muted">Skim excess cash from register drawer into back-office safe</p>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <input
                        type="number"
                        min="1"
                        placeholder="Amount"
                        value={cashDropAmount || ''}
                        onChange={(e) => setCashDropAmount(parseFloat(e.target.value) || 0)}
                        className="px-3 py-1.5 rounded-lg bg-bg-alt border border-border-subtle text-xs text-text-main font-mono w-28"
                      />
                      <button
                        onClick={handleRecordCashDrop}
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Drop to Safe
                      </button>
                    </div>
                  </div>

                  {/* Close Shift Reconciliation Form */}
                  <form onSubmit={handleCloseShift} className="p-4 bg-bg-card rounded-2xl border border-rose-500/20 space-y-3">
                    <h5 className="text-xs font-bold text-text-main flex items-center gap-1.5 text-rose-500">
                      <AlertTriangle className="w-4 h-4" /> End Cashier Shift &amp; Drawer Reconcile
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-text-main block mb-1">
                          Actual Counted Cash in Drawer
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          required
                          value={countedCash || ''}
                          onChange={(e) => setCountedCash(parseFloat(e.target.value) || 0)}
                          placeholder="e.g. 540.00"
                          className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs font-mono text-text-main"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-text-main block mb-1">
                          Shift Notes / Variance Reasons
                        </label>
                        <input
                          type="text"
                          value={shiftNotes}
                          onChange={(e) => setShiftNotes(e.target.value)}
                          placeholder="e.g. Minor float rounding difference"
                          className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border-subtle">
                      <div className="text-xs font-medium text-text-muted">
                        Live Computed Variance:{' '}
                        <strong className={
                          (Number(countedCash) - ((activeShift.openingFloat || 0) + (activeShift.cashSales || 0) - (activeShift.cashDrops || 0))) === 0
                            ? 'text-emerald-600'
                            : (Number(countedCash) - ((activeShift.openingFloat || 0) + (activeShift.cashSales || 0) - (activeShift.cashDrops || 0))) > 0
                            ? 'text-blue-600'
                            : 'text-rose-500'
                        }>
                          {formatCurrency(
                            Number(countedCash) - ((activeShift.openingFloat || 0) + (activeShift.cashSales || 0) - (activeShift.cashDrops || 0)),
                            tenant?.currency
                          )}
                        </strong>
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs cursor-pointer"
                      >
                        Reconcile &amp; Close Shift
                      </button>
                    </div>
                  </form>
                </div>
              ) : (
                <div className="p-6 rounded-2xl bg-bg-card border border-border-subtle text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
                    <Clock className="w-6 h-6" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-text-main font-display">No Cashier Shift Currently Active</h4>
                    <p className="text-xs text-text-muted mt-1 max-w-md mx-auto">
                      Opening a shift enables cash drawer accountability, drawer float tracking, and automated day-end reconciliation.
                    </p>
                  </div>
                  <form onSubmit={handleOpenShift} className="max-w-xs mx-auto space-y-3 text-left">
                    <div>
                      <label className="text-xs font-semibold text-text-main block mb-1">
                        Opening Drawer Cash Float ({tenant?.currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        required
                        value={openingFloat}
                        onChange={(e) => setOpeningFloat(parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs font-mono text-text-main"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Start Cashier Shift
                    </button>
                  </form>
                </div>
              )}

              {/* Past Shifts Log */}
              {pastShifts.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-bold text-text-main uppercase tracking-wider flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Shift Audit Log (Recent 5)
                  </h5>
                  <div className="space-y-1.5">
                    {pastShifts.slice(0, 5).map((s) => (
                      <div key={s.id} className="p-3 rounded-xl bg-bg-card border border-border-subtle text-xs flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-text-main">{s.cashierName}</span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                              s.status === 'open' ? 'bg-emerald-500/10 text-emerald-600' : 'bg-bg-alt text-text-muted'
                            }`}>
                              {s.status}
                            </span>
                          </div>
                          <span className="text-[11px] text-text-muted">{new Date(s.startTime).toLocaleDateString()} {new Date(s.startTime).toLocaleTimeString()}</span>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-bold text-text-main">Sales: {formatCurrency(s.totalSales, tenant?.currency)}</p>
                          {s.variance !== undefined && (
                            <span className={`text-[10px] font-bold ${s.variance === 0 ? 'text-emerald-600' : s.variance > 0 ? 'text-blue-600' : 'text-rose-500'}`}>
                              Variance: {s.variance >= 0 ? '+' : ''}{formatCurrency(s.variance, tenant?.currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PROMOTIONS & COUPONS */}
          {activeTab === 'promotions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-bold text-text-main">Discounts &amp; Promotional Deals</h4>
                  <p className="text-xs text-text-muted">Automated cart discounts or coupon promo codes</p>
                </div>
                <button
                  onClick={() => setIsNewPromoOpen(!isNewPromoOpen)}
                  className="px-3 py-1.5 rounded-xl bg-brand-primary text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Promo Rule
                </button>
              </div>

              {isNewPromoOpen && (
                <form onSubmit={handleSavePromotion} className="p-4 rounded-2xl bg-bg-alt/70 border border-brand-primary/20 space-y-3">
                  <h5 className="text-xs font-bold text-text-main">Create Promotion Rule</h5>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs font-semibold text-text-main block mb-1">Deal Title</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Weekend Flash Sale"
                        value={promoName}
                        onChange={(e) => setPromoName(e.target.value)}
                        className="w-full px-3 py-1.5 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-text-main block mb-1">Promo Coupon Code (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. FLASH15 (Leave blank for auto-deal)"
                        value={promoCode}
                        onChange={(e) => setPromoCode(e.target.value)}
                        className="w-full px-3 py-1.5 bg-bg-card border border-border-subtle rounded-xl text-xs font-mono text-text-main uppercase"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-text-main block mb-1">Discount Type</label>
                      <select
                        value={promoType}
                        onChange={(e) => setPromoType(e.target.value as any)}
                        className="w-full px-3 py-1.5 bg-bg-card border border-border-subtle rounded-xl text-xs text-text-main"
                      >
                        <option value="percentage">Percentage Off (%)</option>
                        <option value="fixed">Flat Amount Off ({tenant?.currency})</option>
                        <option value="min_spend">Spend Threshold Discount</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-text-main block mb-1">Discount Value</label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={promoValue}
                        onChange={(e) => setPromoValue(parseFloat(e.target.value) || 0)}
                        className="w-full px-3 py-1.5 bg-bg-card border border-border-subtle rounded-xl text-xs font-mono text-text-main"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-2 border-t border-border-subtle">
                    <button
                      type="button"
                      onClick={() => setIsNewPromoOpen(false)}
                      className="px-3 py-1.5 text-xs text-text-muted hover:text-text-main"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 bg-brand-primary text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Activate Promo
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                {promotions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-text-muted bg-bg-card border rounded-2xl">
                    No active promotions configured. Click &quot;New Promo Rule&quot; to configure your first retail deal.
                  </div>
                ) : (
                  promotions.map((p) => (
                    <div key={p.id} className="p-3.5 rounded-2xl bg-bg-card border border-border-subtle flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <h5 className="text-xs font-bold text-text-main">{p.name}</h5>
                          {p.code ? (
                            <span className="px-2 py-0.5 rounded bg-brand-primary/10 text-brand-primary font-mono text-[10px] font-bold">
                              {p.code}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                              Auto-Applied Deal
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-text-muted mt-0.5">
                          {p.type === 'percentage' ? `${p.value}% OFF` : `${formatCurrency(p.value, tenant?.currency)} Flat OFF`}
                          {p.minSpend ? ` • Minimum spend: ${formatCurrency(p.minSpend, tenant?.currency)}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleTogglePromoStatus(p)}
                          className={`px-3 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition-colors ${
                            p.isActive ? 'bg-emerald-500/20 text-emerald-600' : 'bg-bg-alt text-text-muted'
                          }`}
                        >
                          {p.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 3: LOYALTY CLUB */}
          {activeTab === 'loyalty' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-brand-primary/5 border border-brand-primary/20 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-text-main flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" /> Points Program Formula
                  </h4>
                  <p className="text-[11px] text-text-muted mt-0.5">
                    Customers earn <strong>1 Point</strong> per 10 {tenant?.currency} spent. Every <strong>10 Points = 1 {tenant?.currency}</strong> checkout credit.
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-lg font-bold text-brand-primary font-mono">
                    {loyaltyList.reduce((acc, l) => acc + (l.pointsBalance || 0), 0)}
                  </span>
                  <span className="text-[10px] text-text-muted block uppercase">Total Points in Circulation</span>
                </div>
              </div>

              <div className="space-y-2">
                <h5 className="text-xs font-bold text-text-main">Loyalty Member Balances</h5>
                {loyaltyList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-text-muted bg-bg-card border rounded-2xl">
                    No loyalty point records yet. Points automatically accrue whenever a registered customer purchases through POS!
                  </div>
                ) : (
                  loyaltyList.map((m) => (
                    <div key={m.customerId} className="p-3 rounded-xl bg-bg-card border border-border-subtle flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-text-main">{m.customerName}</span>
                        <span className="text-[11px] text-text-muted block">ID: {m.customerId}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-bold text-amber-600 font-mono">{m.pointsBalance || 0} pts</span>
                        <span className="text-[10px] text-text-muted block">
                          Value: {formatCurrency((m.pointsBalance || 0) / 10, tenant?.currency)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: PRICING TIERS */}
          {activeTab === 'pricing' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-sm font-bold text-text-main">Catalog Pricing Tier Selector</h4>
                <p className="text-xs text-text-muted">Dynamically switches POS unit pricing across your store catalog</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  onClick={() => onTierChange('retail')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                    pricingTier === 'retail'
                      ? 'bg-brand-primary/10 border-brand-primary ring-2 ring-brand-primary/20'
                      : 'bg-bg-card border-border-subtle hover:bg-bg-alt'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-text-main">Standard Retail</h5>
                    {pricingTier === 'retail' && <CheckCircle2 className="w-4 h-4 text-brand-primary" />}
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">Full MSRP retail consumer pricing</p>
                  <span className="inline-block mt-3 px-2 py-0.5 rounded bg-bg-alt text-[10px] font-semibold text-text-main">
                    100% Base Price
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTierChange('wholesale')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                    pricingTier === 'wholesale'
                      ? 'bg-brand-primary/10 border-brand-primary ring-2 ring-brand-primary/20'
                      : 'bg-bg-card border-border-subtle hover:bg-bg-alt'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-text-main">Wholesale B2B</h5>
                    {pricingTier === 'wholesale' && <CheckCircle2 className="w-4 h-4 text-brand-primary" />}
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">Bulk distributor &amp; retailer price list</p>
                  <span className="inline-block mt-3 px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 text-[10px] font-semibold">
                    15% Wholesale Discount
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onTierChange('vip')}
                  className={`p-4 rounded-2xl border text-left cursor-pointer transition-all ${
                    pricingTier === 'vip'
                      ? 'bg-brand-primary/10 border-brand-primary ring-2 ring-brand-primary/20'
                      : 'bg-bg-card border-border-subtle hover:bg-bg-alt'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold text-text-main">VIP Club Members</h5>
                    {pricingTier === 'vip' && <CheckCircle2 className="w-4 h-4 text-brand-primary" />}
                  </div>
                  <p className="text-[11px] text-text-muted mt-1">Preferred subscriber club member pricing</p>
                  <span className="inline-block mt-3 px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 text-[10px] font-semibold">
                    10% VIP Discount
                  </span>
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-bg-card border border-border-subtle space-y-2">
                <h5 className="text-xs font-bold text-text-main">Automated Volume Quantity Breaks</h5>
                <ul className="text-xs text-text-muted space-y-1">
                  <li>• <strong>5 to 9 Units:</strong> Automatic extra 2% bulk reduction</li>
                  <li>• <strong>10+ Units:</strong> Automatic extra 5% case discount</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border-subtle flex justify-end bg-bg-alt/30">
          <button
            onClick={onClose}
            className="px-5 py-2 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 cursor-pointer"
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>
  );
}
