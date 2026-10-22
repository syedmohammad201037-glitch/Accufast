import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  Truck, 
  ArrowUpRight, 
  Search, 
  Phone, 
  Mail, 
  MapPin, 
  FileText, 
  Plus, 
  Download, 
  Clock, 
  AlertCircle, 
  CreditCard, 
  Wallet,
  X,
  Building2,
  DollarSign
} from 'lucide-react';
import { formatCurrency, cn, toDate, formatCurrencyCompact } from '../../lib/utils';
import { ChartCard, HorizontalBarChart, DoughnutChart, GaugeChart } from '../../components/charts';
import { AccountType } from '../../types';
import type { Contact } from '../../types';
import { db } from '../../lib/firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { postJournalEntry, recordContactPayment } from '../../lib/accounting-engine';
import { exportToCSV } from '../../lib/export-utils';
import { motion, AnimatePresence } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';

import { deduplicateAccounts, isLiquidPaymentAccount, getPaymentBlocker, hasFunds } from '../../lib/account-utils';
import ScrollArrows from '../../components/ScrollArrows';
export default function Payables() {
  const navigate = useNavigate();
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'outstanding' | 'overdue' | 'settled'>('outstanding');
  
  // Pay Supplier Modal state
  const [transactModal, setTransactModal] = useState<{
    isOpen: boolean;
    supplier: Contact | null;
  }>({ isOpen: false, supplier: null });

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDesc, setPaymentDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      const unsub1 = subscribeContacts(tenant.id);
      const unsub2 = subscribeAccounts(tenant.id);
      const unsub3 = subscribePurchases(tenant.id);
      return () => {
        unsub1();
        unsub2();
        unsub3();
      };
    }
  }, [tenant?.id, subscribeContacts, subscribeAccounts, subscribePurchases]);

  // Filter Supplier contacts only
  const supplierContacts = useMemo(() => {
    return contacts.filter(c => !c.isDeleted && (c.type === 'supplier' || (!c.type && (c.balance || 0) < 0)));
  }, [contacts]);

  // Calculations for KPI Cards
  // Standard convention: supplier balance in system is stored as negative or positive absolute amount owed
  const totalPayables = useMemo(() => {
    return supplierContacts.reduce((sum, c) => sum + Math.abs(c.balance || 0), 0);
  }, [supplierContacts]);

  const overduePayables = useMemo(() => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const overdueSupplierIds = new Set(
      purchases
        .filter(p => p.status !== 'received' && toDate(p.createdAt) && toDate(p.createdAt)! < thirtyDaysAgo)
        .map(p => p.supplierId)
        .filter(Boolean)
    );

    return supplierContacts
      .filter(c => Math.abs(c.balance || 0) > 0 && overdueSupplierIds.has(c.id))
      .reduce((sum, c) => sum + Math.abs(c.balance || 0), 0);
  }, [supplierContacts, purchases]);

  const currentPayables = Math.max(0, totalPayables - overduePayables);
  const topCreditors = useMemo(() => [...supplierContacts].filter((c: any) => Math.abs(c.balance || 0) > 0).sort((a: any, b: any) => Math.abs(b.balance) - Math.abs(a.balance)).slice(0, 7).map((c: any) => ({ name: c.name, value: Math.abs(c.balance) })), [supplierContacts]);

  // Liquid Cash / Bank Accounts for paying money
  const liquidAccounts = useMemo(() => {
    return deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);
  }, [accounts]);

  useEffect(() => {
    if (liquidAccounts.length > 0 && !paymentAccountId) {
      const funded = liquidAccounts.filter(hasFunds);
      const pool = funded.length ? funded : liquidAccounts;
      const defaultAcc = pool.find(a => a.name.toLowerCase().includes('cash') || a.code.startsWith('1010')) || pool[0];
      setPaymentAccountId(defaultAcc.id);
    }
  }, [liquidAccounts, paymentAccountId]);

  // Filtered suppliers
  const filteredSuppliers = useMemo(() => {
    let list = supplierContacts;

    if (filterStatus === 'outstanding') {
      list = list.filter(c => Math.abs(c.balance || 0) > 0);
    } else if (filterStatus === 'overdue') {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const overdueSupplierIds = new Set(
        purchases
          .filter(p => p.status !== 'received' && toDate(p.createdAt) && toDate(p.createdAt)! < thirtyDaysAgo)
          .map(p => p.supplierId)
          .filter(Boolean)
      );
      list = list.filter(c => Math.abs(c.balance || 0) > 0 && overdueSupplierIds.has(c.id));
    } else if (filterStatus === 'settled') {
      list = list.filter(c => Math.abs(c.balance || 0) === 0);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => 
        c.name.toLowerCase().includes(q) || 
        (c.companyName && c.companyName.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => Math.abs(b.balance || 0) - Math.abs(a.balance || 0));
  }, [supplierContacts, filterStatus, searchQuery, purchases]);

  // Open Pay Supplier Modal
  const handleOpenPayModal = (c: Contact) => {
    setTransactModal({ isOpen: true, supplier: c });
    const absBal = Math.abs(c.balance || 0);
    setPaymentAmount(absBal > 0 ? String(absBal) : '');
    setPaymentRef(`PAY-${Date.now().toString().slice(-5)}`);
    setPaymentDesc(`Supplier Bill Payment to ${c.name}`);
  };

  // Live check shown under the form and used to disable the submit button
  const payBlocker = getPaymentBlocker({
    amount: paymentAmount,
    account: accounts.find(a => a.id === paymentAccountId),
    outgoing: true,
    format: (n) => formatCurrency(n, tenant?.currency || 'USD'),
  });

  // Process Supplier Payment Disbursement
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !transactModal.supplier) return;

    const amt = Number(paymentAmount);
    if (!Number.isFinite(amt) || Number(amt.toFixed(2)) <= 0) {
      addToast('Payment amount must be greater than zero', 'error');
      return;
    }

    if (!paymentAccountId) {
      addToast('Please select a payment cash or bank account', 'error');
      return;
    }

    const payAcc = accounts.find(a => a.id === paymentAccountId);
    const blocker = getPaymentBlocker({ amount: amt, account: payAcc, outgoing: true, format: (n) => formatCurrency(n, tenant?.currency || 'USD') });
    if (blocker) {
      addToast(blocker, 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const supp = transactModal.supplier;
      const apAccount = accounts.find(a => a.code === '2000' || a.name.toLowerCase().includes('payable')) || { id: '2000', name: 'Accounts Payable' };

      // Atomic payment: writes journal entry, updates GL accounts, decrements supplier debt, creates payment record
      await recordContactPayment(
        tenant.id,
        {
          type: 'payment',
          contactId: supp.id,
          amount: amt,
          paymentAccountId,
          arApAccountId: apAccount.id,
          date: new Date(),
          reference: paymentRef,
          description: paymentDesc || `Supplier Payment Disbursement to ${supp.name}`
        },
        { id: user?.uid || 'system', email: user?.email || 'system' }
      );

      addToast(`Recorded supplier payment of ${formatCurrency(amt, tenant?.currency)} to ${supp.name}`, 'success');
      setTransactModal({ isOpen: false, supplier: null });
    } catch (err: any) {
      addToast(`Payment failed: ${err.message || String(err)}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    const exportData = filteredSuppliers.map(s => ({
      SupplierName: s.name,
      CompanyName: s.companyName || '',
      Phone: s.phone || '',
      Email: s.email || '',
      AmountPayable: Math.abs(s.balance || 0),
      CreditLimit: s.creditLimit || 0,
      Status: Math.abs(s.balance || 0) > 0 ? 'Outstanding Payable' : 'Settled'
    }));
    exportToCSV(exportData, `Accounts_Payable_Summary`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Payables Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-text-main tracking-tight font-display">
            Supplier Payables
          </h1>
          <p className="text-xs text-text-muted font-normal mt-0.5">
            Track vendor bills, review payment schedules, and record disbursements.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="px-3.5 py-2 bg-bg-alt hover:bg-bg-card border border-border-subtle text-text-main rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
          >
            <Download className="w-3.5 h-3.5 text-brand-primary" />
            <span>Export CSV</span>
          </button>

          <button
            onClick={() => navigate('/app/purchases/bills')}
            className="px-4 py-2 bg-brand-primary text-text-contrast hover:opacity-90 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Bill</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-bg-card border border-border-subtle rounded-xl shadow-xs relative overflow-hidden flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-text-muted block truncate">Total Payables</span>
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center border border-rose-500/20 shrink-0">
                <CreditCard className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-lg xs:text-xl sm:text-2xl font-mono font-semibold text-text-main tabular-nums truncate block"
              title={formatCurrency(totalPayables, tenant?.currency)}
            >
              {formatCurrency(totalPayables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted font-normal mt-2 block truncate">
            {filteredSuppliers.filter(s => Math.abs(s.balance || 0) > 0).length} suppliers with balance
          </span>
        </div>

        <div className="p-4 sm:p-5 bg-bg-card border border-border-subtle rounded-xl shadow-xs relative overflow-hidden flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-text-muted block truncate">Current (&lt;30 Days)</span>
              <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center border border-blue-500/20 shrink-0">
                <Clock className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-lg xs:text-xl sm:text-2xl font-mono font-semibold text-text-main tabular-nums truncate block"
              title={formatCurrency(currentPayables, tenant?.currency)}
            >
              {formatCurrency(currentPayables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted font-normal mt-2 block truncate">
            Within payment terms
          </span>
        </div>

        <div className="p-4 sm:p-5 bg-bg-card border border-border-subtle rounded-xl shadow-xs relative overflow-hidden flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-text-muted block truncate">Overdue (&gt;30 Days)</span>
              <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20 shrink-0">
                <AlertCircle className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-lg xs:text-xl sm:text-2xl font-mono font-semibold text-amber-600 tabular-nums truncate block"
              title={formatCurrency(overduePayables, tenant?.currency)}
            >
              {formatCurrency(overduePayables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-amber-600/90 font-normal mt-2 block truncate">
            Due for settlement
          </span>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search supplier name, company, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
          />
        </div>

        <ScrollArrows wrapperClassName="w-full sm:w-auto" className="flex items-center gap-1.5">
          {[
            { id: 'outstanding', label: 'Outstanding Payables' },
            { id: 'overdue', label: 'Overdue Bills' },
            { id: 'all', label: 'All Suppliers' },
            { id: 'settled', label: 'Zero / Settled' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id as any)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold   transition-all whitespace-nowrap cursor-pointer",
                filterStatus === tab.id
                  ? "bg-brand-primary text-text-contrast shadow-sm"
                  : "bg-bg-alt text-text-muted hover:text-text-main hover:bg-bg-card border border-border-subtle"
              )}
            >
              {tab.label}
            </button>
          ))}
        </ScrollArrows>
      </div>

      {topCreditors.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Top Creditors" subtitle="Largest amounts owed" badge="Ranked">
            <HorizontalBarChart data={topCreditors} yWidth={100} fmt={(v) => formatCurrencyCompact(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Current vs Overdue" subtitle="Payable health" badge="Doughnut">
            <DoughnutChart data={[{ name: 'Current', value: currentPayables, color: '#0ea5e9' }, { name: 'Overdue', value: overduePayables, color: '#f43f5e' }]} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Payment Discipline" subtitle="Share not overdue" badge="Gauge" h={190}>
            <GaugeChart value={totalPayables > 0 ? (currentPayables / totalPayables) * 100 : 100} thresholds={[0.5, 0.8]} label="of payables are current" height={180} />
          </ChartCard>
        </div>
      )}

      {/* Supplier Payables Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-sm overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-alt/50 border-b border-border-subtle text-xs font-medium text-text-muted">
                <th className="p-4">Supplier Name & Info</th>
                <th className="p-4">Phone / Contact</th>
                <th className="p-4">Credit Limit</th>
                <th className="p-4 text-right">Amount Owed / Payable (AP)</th>
                <th className="p-4 text-center">AP Status</th>
                <th className="p-4 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/60 text-xs font-medium">
              {filteredSuppliers.map(supp => {
                const absBal = Math.abs(supp.balance || 0);
                const isOverdue = overduePayables > 0 && absBal > 0;

                return (
                  <tr key={supp.id} className="hover:bg-bg-alt/30 transition-colors">
                    <td className="p-4">
                      <div className="font-semibold text-text-main ">{supp.name}</div>
                      {supp.companyName && (
                        <div className="text-[11px] text-text-muted">{supp.companyName}</div>
                      )}
                    </td>
                    <td className="p-4 font-mono text-text-muted">
                      {supp.phone || supp.email || '—'}
                    </td>
                    <td className="p-4 font-mono text-text-main">
                      {supp.creditLimit ? formatCurrency(supp.creditLimit, tenant?.currency) : '—'}
                    </td>
                    <td className="p-4 text-right font-mono text-base">
                      <span className={cn(
                        absBal > 0 ? "text-text-main font-normal" : "text-text-muted"
                      )}>
                        {formatCurrency(absBal, tenant?.currency)}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-medium   inline-flex items-center gap-1 font-mono",
                        absBal > 0 
                          ? isOverdue
                            ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                            : "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                          : "bg-bg-alt text-text-muted border border-border-subtle"
                      )}>
                        {absBal > 0 ? (isOverdue ? 'Overdue AP' : 'Amount Payable') : 'Settled'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {absBal > 0 && (
                          <button
                            onClick={() => handleOpenPayModal(supp)}
                            className="px-3 py-1.5 bg-brand-primary text-text-contrast rounded-xl text-xs font-medium hover:opacity-90 shadow-sm flex items-center gap-1 cursor-pointer transition-all"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" /> Make Payment
                          </button>
                        )}
                        <Link
                          to={`/app/contacts/${supp.id}/statement`}
                          className="px-3 py-1.5 bg-bg-alt hover:bg-border-subtle text-text-main rounded-xl text-xs font-medium transition-all flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Statement
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredSuppliers.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-text-muted">
                    <Truck className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-semibold text-xs">No Supplier Payables Found</p>
                    <p className="text-[11px] text-text-muted">No suppliers match the current filter state.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* Pay Supplier Modal */}
      <AnimatePresence>
        {transactModal.isOpen && transactModal.supplier && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-rose-500/10 text-rose-600 rounded-xl">
                    <ArrowUpRight className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight text-text-main font-display">
                      Make Supplier Payment
                    </h3>
                    <p className="text-[11px] text-text-muted font-medium">{transactModal.supplier.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setTransactModal({ isOpen: false, supplier: null })}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRecordPayment} className="space-y-4">
                <div className="p-3 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                  <span className="text-xs font-normal text-text-muted">Total Outstanding AP Balance:</span>
                  <span className="text-base font-mono font-normal text-text-main">
                    {formatCurrency(Math.abs(transactModal.supplier.balance || 0), tenant?.currency)}
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-text-main">
                    Amount Paid ({tenant?.currency || 'PKR'})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    inputMode="decimal"
                    required
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Enter disbursement amount"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-sm font-mono font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-rose-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-text-main">
                    Pay From (Cash or Bank Account)
                  </label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-rose-500"
                  >
                    {liquidAccounts.map(acc => (
                      <option key={acc.id} value={acc.id} disabled={!hasFunds(acc)}>
                        [{acc.code}] {acc.name} ({formatCurrency(acc.balance || 0, tenant?.currency)}){!hasFunds(acc) ? ' – no balance' : ''}
                      </option>
                    ))}
                  </select>
                  {paymentAmount !== '' && payBlocker && (
                    <p className="text-[11px] text-rose-600 pt-1" role="alert">{payBlocker}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-text-main">Payment Ref / Voucher #</label>
                    <input
                      type="text"
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="e.g. PAY-8801 / Cheque #"
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-xs font-mono font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-rose-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-text-main">Description / Memo</label>
                    <input
                      type="text"
                      value={paymentDesc}
                      onChange={(e) => setPaymentDesc(e.target.value)}
                      placeholder="e.g. Disbursed via Bank Transfer"
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-rose-500"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-border-subtle flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setTransactModal({ isOpen: false, supplier: null })}
                    className="px-4 py-2.5 bg-bg-alt hover:bg-border-subtle text-text-main rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !!payBlocker}
                    className="px-6 py-2.5 bg-rose-600 hover:opacity-90 text-white rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer shadow-sm transition-all flex items-center gap-2"
                  >
                    {isSubmitting ? 'Processing...' : 'Disburse Supplier Payment'}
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
