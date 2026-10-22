import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  Users, 
  ArrowDownLeft, 
  Search, 
  Phone, 
  Mail, 
  MapPin, 
  Edit3, 
  FileText, 
  Plus, 
  Download, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  DollarSign, 
  Receipt,
  X,
  CreditCard,
  Building2
} from 'lucide-react';
import { formatCurrency, cn, toDate, formatCurrencyCompact } from '../../lib/utils';
import { ChartCard, HorizontalBarChart, PieChart as PieViz, GaugeChart, PolarAreaChart } from '../../components/charts';
import { AccountType } from '../../types';
import type { Contact } from '../../types';
import { db } from '../../lib/firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { postJournalEntry, recordContactPayment } from '../../lib/accounting-engine';
import { exportToCSV } from '../../lib/export-utils';
import { motion, AnimatePresence } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';

import { deduplicateAccounts, isLiquidPaymentAccount, getPaymentBlocker } from '../../lib/account-utils';
import ScrollArrows from '../../components/ScrollArrows';
export default function Receivables() {
  const navigate = useNavigate();
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { sales, subscribeSales } = useSalesStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'outstanding' | 'overdue' | 'settled'>('outstanding');
  
  // Receive Payment Modal state
  const [transactModal, setTransactModal] = useState<{
    isOpen: boolean;
    customer: Contact | null;
  }>({ isOpen: false, customer: null });

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDesc, setPaymentDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (tenant?.id) {
      const unsub1 = subscribeContacts(tenant.id);
      const unsub2 = subscribeAccounts(tenant.id);
      const unsub3 = subscribeSales(tenant.id);
      return () => {
        unsub1();
        unsub2();
        unsub3();
      };
    }
  }, [tenant?.id, subscribeContacts, subscribeAccounts, subscribeSales]);

  // Filter Customer contacts only
  const customerContacts = useMemo(() => {
    return contacts.filter(c => !c.isDeleted && (c.type === 'customer' || (!c.type && (c.balance || 0) >= 0)));
  }, [contacts]);

  // Calculations for KPI Cards
  const totalReceivables = useMemo(() => {
    return customerContacts.reduce((sum, c) => sum + Math.max(0, c.balance || 0), 0);
  }, [customerContacts]);

  const overdueReceivables = useMemo(() => {
    // Customers with balance > 0 who have sales older than 30 days unpaid
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const overdueCustomerIds = new Set(
      sales
        .filter(s => s.paymentStatus !== 'paid' && toDate(s.date) && toDate(s.date)! < thirtyDaysAgo)
        .map(s => s.customerId)
        .filter(Boolean)
    );

    return customerContacts
      .filter(c => c.balance > 0 && overdueCustomerIds.has(c.id))
      .reduce((sum, c) => sum + c.balance, 0);
  }, [customerContacts, sales]);

  const currentReceivables = Math.max(0, totalReceivables - overdueReceivables);
  const topDebtors = useMemo(() => [...customerContacts].filter(c => (c.balance || 0) > 0).sort((a, b) => b.balance - a.balance).slice(0, 7).map(c => ({ name: c.name, value: c.balance })), [customerContacts]);

  // Liquid Cash / Bank Accounts for receiving money
  const liquidAccounts = useMemo(() => {
    return deduplicateAccounts(accounts).filter(isLiquidPaymentAccount);
  }, [accounts]);

  useEffect(() => {
    if (liquidAccounts.length > 0 && !paymentAccountId) {
      const defaultAcc = liquidAccounts.find(a => a.name.toLowerCase().includes('cash') || a.code.startsWith('1010')) || liquidAccounts[0];
      setPaymentAccountId(defaultAcc.id);
    }
  }, [liquidAccounts, paymentAccountId]);

  // Filtered customers
  const filteredCustomers = useMemo(() => {
    let list = customerContacts;

    if (filterStatus === 'outstanding') {
      list = list.filter(c => (c.balance || 0) > 0);
    } else if (filterStatus === 'overdue') {
      const now = new Date();
      const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const overdueCustomerIds = new Set(
        sales
          .filter(s => s.paymentStatus !== 'paid' && toDate(s.date) && toDate(s.date)! < thirtyDaysAgo)
          .map(s => s.customerId)
          .filter(Boolean)
      );
      list = list.filter(c => c.balance > 0 && overdueCustomerIds.has(c.id));
    } else if (filterStatus === 'settled') {
      list = list.filter(c => (c.balance || 0) <= 0);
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

    return list.sort((a, b) => (b.balance || 0) - (a.balance || 0));
  }, [customerContacts, filterStatus, searchQuery, sales]);

  // Open Receive Payment Modal
  const handleOpenReceiveModal = (c: Contact) => {
    setTransactModal({ isOpen: true, customer: c });
    setPaymentAmount(c.balance > 0 ? String(c.balance) : '');
    setPaymentRef(`REC-${Date.now().toString().slice(-5)}`);
    setPaymentDesc(`Customer Payment Received from ${c.name}`);
  };

  // Live check used to disable the submit button
  const receiptBlocker = getPaymentBlocker({ amount: paymentAmount });

  // Process Receipt
  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !transactModal.customer) return;

    const amt = Number(paymentAmount);
    if (!Number.isFinite(amt) || Number(amt.toFixed(2)) <= 0) {
      addToast('Receipt amount must be greater than zero', 'error');
      return;
    }

    if (!paymentAccountId) {
      addToast('Please select a receiving cash or bank account', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const cust = transactModal.customer;
      const arAccount = accounts.find(a => a.code === '1100' || a.name.toLowerCase().includes('receivable')) || { id: '1100', name: 'Accounts Receivable' };

      // Atomic payment: writes journal entry, updates GL accounts, decrements customer balance, creates payment record
      await recordContactPayment(
        tenant.id,
        {
          type: 'receipt',
          contactId: cust.id,
          amount: amt,
          paymentAccountId,
          arApAccountId: arAccount.id,
          date: new Date(),
          reference: paymentRef,
          description: paymentDesc || `Payment received from customer ${cust.name}`
        },
        { id: user?.uid || 'system', email: user?.email || 'system' }
      );

      addToast(`Recorded payment receipt of ${formatCurrency(amt, tenant?.currency)} from ${cust.name}`, 'success');
      setTransactModal({ isOpen: false, customer: null });
    } catch (err: any) {
      addToast(`Receipt failed: ${err.message || String(err)}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExportCSV = () => {
    const exportData = filteredCustomers.map(c => ({
      CustomerName: c.name,
      CompanyName: c.companyName || '',
      Phone: c.phone || '',
      Email: c.email || '',
      AmountToReceive: c.balance || 0,
      CreditLimit: c.creditLimit || 0,
      Status: c.balance > 0 ? 'Outstanding Receivable' : 'Settled'
    }));
    exportToCSV(exportData, `Accounts_Receivable_Summary`);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Receivables Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-text-main tracking-tight font-display">
            Customer Receivables
          </h1>
          <p className="text-xs text-text-muted font-normal mt-0.5">
            Monitor customer credit balances, track payment aging, and record collections.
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
            onClick={() => navigate('/app/sales/invoices')}
            className="px-4 py-2 bg-brand-primary text-bg-main hover:opacity-90 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="p-4 sm:p-5 bg-bg-card border border-border-subtle rounded-xl shadow-xs relative overflow-hidden flex flex-col justify-between min-w-0">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-text-muted block truncate">Total Receivables</span>
              <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center border border-emerald-500/20 shrink-0">
                <DollarSign className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-lg xs:text-xl sm:text-2xl font-mono font-semibold text-text-main tabular-nums truncate block"
              title={formatCurrency(totalReceivables, tenant?.currency)}
            >
              {formatCurrency(totalReceivables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted font-normal mt-2 block truncate">
            {customerContacts.filter(c => c.balance > 0).length} client accounts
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
              title={formatCurrency(currentReceivables, tenant?.currency)}
            >
              {formatCurrency(currentReceivables, tenant?.currency)}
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
              <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center border border-rose-500/20 shrink-0">
                <AlertCircle className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-lg xs:text-xl sm:text-2xl font-mono font-semibold text-rose-600 tabular-nums truncate block"
              title={formatCurrency(overdueReceivables, tenant?.currency)}
            >
              {formatCurrency(overdueReceivables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-rose-500/90 font-normal mt-2 block truncate">
            Past due collection
          </span>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search customer name, company, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-4 py-2 text-xs font-medium text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
          />
        </div>

        <ScrollArrows wrapperClassName="w-full sm:w-auto" className="flex items-center gap-1.5">
          {[
            { id: 'outstanding', label: 'Outstanding Receivables' },
            { id: 'overdue', label: 'Overdue Only' },
            { id: 'all', label: 'All Customers' },
            { id: 'settled', label: 'Zero / Paid' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setFilterStatus(tab.id as any)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold   transition-all whitespace-nowrap cursor-pointer",
                filterStatus === tab.id
                  ? "bg-brand-primary text-bg-main shadow-sm"
                  : "bg-bg-alt text-text-muted hover:text-text-main hover:bg-bg-card border border-border-subtle"
              )}
            >
              {tab.label}
            </button>
          ))}
        </ScrollArrows>
      </div>

      {topDebtors.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
          <ChartCard title="Top Debtors" subtitle="Largest outstanding balances" badge="Ranked">
            <HorizontalBarChart data={topDebtors} yWidth={100} fmt={(v) => formatCurrencyCompact(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Current vs Overdue" subtitle="Receivable health" badge="Pie">
            <PieViz data={[{ name: 'Current', value: currentReceivables, color: '#10b981' }, { name: 'Overdue', value: overdueReceivables, color: '#f43f5e' }]} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Collection Health" subtitle="Share not overdue" badge="Gauge" h={190}>
            <GaugeChart value={totalReceivables > 0 ? (currentReceivables / totalReceivables) * 100 : 100} thresholds={[0.5, 0.8]} label="of receivables are current" height={180} />
          </ChartCard>
        </div>
      )}

      {/* Customer Receivables Table / Cards */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-sm overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-bg-alt/50 border-b border-border-subtle text-xs font-medium text-text-muted">
                <th className="p-4">Customer Name & Info</th>
                <th className="p-4">Phone / Contact</th>
                <th className="p-4">Credit Limit</th>
                <th className="p-4 text-right">Amount to Receive (AR)</th>
                <th className="p-4 text-center">AR Status</th>
                <th className="p-4 text-right">Quick Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/60 text-xs font-medium">
              {filteredCustomers.map(cust => {
                const bal = cust.balance || 0;
                const isOverdue = overdueReceivables > 0 && bal > 0;

                return (
                  <tr key={cust.id} className="hover:bg-bg-alt/30 transition-colors">
                    <td className="p-4">
                      <div className="font-semibold text-text-main ">{cust.name}</div>
                      {cust.companyName && (
                        <div className="text-[11px] text-text-muted">{cust.companyName}</div>
                      )}
                    </td>
                    <td className="p-4 font-mono text-text-muted">
                      {cust.phone || cust.email || '—'}
                    </td>
                    <td className="p-4 font-mono text-text-main">
                      {cust.creditLimit ? formatCurrency(cust.creditLimit, tenant?.currency) : '—'}
                    </td>
                    <td className="p-4 text-right font-mono text-base">
                      <span className={cn(
                        bal > 0 ? "text-text-main font-normal" : "text-text-muted"
                      )}>
                        {formatCurrency(bal, tenant?.currency)}
                      </span>
                    </td>
                    <td className="p-4 text-center">
                      <span className={cn(
                        "px-2.5 py-1 rounded-full text-xs font-medium   inline-flex items-center gap-1 font-mono",
                        bal > 0 
                          ? isOverdue
                            ? "bg-rose-500/10 text-rose-600 border border-rose-500/20"
                            : "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                          : "bg-bg-alt text-text-muted border border-border-subtle"
                      )}>
                        {bal > 0 ? (isOverdue ? 'Overdue AR' : 'Receivable') : 'Settled'}
                      </span>
                    </td>
                    <td className="p-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {bal > 0 && (
                          <button
                            onClick={() => handleOpenReceiveModal(cust)}
                            className="px-3 py-1.5 bg-brand-primary text-text-contrast rounded-xl text-xs font-medium hover:opacity-90 shadow-sm flex items-center gap-1 cursor-pointer transition-all"
                          >
                            <ArrowDownLeft className="w-3.5 h-3.5" /> Receive Payment
                          </button>
                        )}
                        <Link
                          to={`/app/contacts/${cust.id}/statement`}
                          className="px-3 py-1.5 bg-bg-alt hover:bg-border-subtle text-text-main rounded-xl text-xs font-medium transition-all flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Statement
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredCustomers.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-text-muted">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-semibold text-xs">No Customer Receivables Found</p>
                    <p className="text-[11px] text-text-muted">No customers match the current filter state.</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* Receive Payment Modal */}
      <AnimatePresence>
        {transactModal.isOpen && transactModal.customer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-sm relative"
            >
              <div className="flex items-center justify-between pb-4 border-b border-border-subtle mb-4">
                <div className="flex items-center gap-2">
                  <div className="p-2 bg-emerald-500/10 text-emerald-600 rounded-xl">
                    <ArrowDownLeft className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold tracking-tight text-text-main font-display">
                      Receive Customer Payment
                    </h3>
                    <p className="text-[11px] text-text-muted font-medium">{transactModal.customer.name}</p>
                  </div>
                </div>
                <button
                  onClick={() => setTransactModal({ isOpen: false, customer: null })}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleRecordReceipt} className="space-y-4">
                <div className="p-3 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-between">
                  <span className="text-xs font-normal text-text-muted">Total Outstanding AR Balance:</span>
                  <span className="text-base font-mono font-normal text-text-main">
                    {formatCurrency(transactModal.customer.balance || 0, tenant?.currency)}
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-text-main">
                    Amount Received ({tenant?.currency || 'PKR'})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    inputMode="decimal"
                    required
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    placeholder="Enter amount received"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-sm font-mono font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-medium text-text-main">
                    Deposit To (Cash or Bank Account)
                  </label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {liquidAccounts.map(acc => (
                      <option key={acc.id} value={acc.id}>
                        [{acc.code}] {acc.name} ({formatCurrency(acc.balance || 0, tenant?.currency)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-text-main">Receipt Ref / Instrument #</label>
                    <input
                      type="text"
                      value={paymentRef}
                      onChange={(e) => setPaymentRef(e.target.value)}
                      placeholder="e.g. REC-1021 / Cheque #"
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-xs font-mono font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-medium text-text-main">Description / Memo</label>
                    <input
                      type="text"
                      value={paymentDesc}
                      onChange={(e) => setPaymentDesc(e.target.value)}
                      placeholder="e.g. Received via Bank Transfer"
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-xs font-semibold text-text-main focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-border-subtle flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setTransactModal({ isOpen: false, customer: null })}
                    className="px-4 py-2.5 bg-bg-alt hover:bg-border-subtle text-text-main rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting || !!receiptBlocker}
                    className="px-6 py-2.5 bg-emerald-500 hover:bg-brand-primary text-text-contrast rounded-xl text-xs font-semibold disabled:opacity-50 cursor-pointer shadow-sm transition-all flex items-center gap-2"
                  >
                    {isSubmitting ? 'Recording...' : 'Record Payment Receipt'}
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
