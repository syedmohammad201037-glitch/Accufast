import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  Users, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Plus, 
  Search, 
  Phone, 
  Mail, 
  MapPin, 
  Edit3, 
  Trash2, 
  X, 
  Check, 
  Wallet, 
  Landmark, 
  FileText, 
  Scale, 
  TrendingUp, 
  TrendingDown, 
  UserCheck, 
  Briefcase,
  SlidersHorizontal
} from 'lucide-react';
import { formatCurrency, cn } from '../../lib/utils';
import { AccountType } from '../../types';
import type { Contact } from '../../types';
import { db } from '../../lib/firebase';
import { collection, addDoc, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { postJournalEntry } from '../../lib/accounting-engine';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';

import ScrollArrows from '../../components/ScrollArrows';
export default function ReceivingPayingAccounts() {
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'receiving' | 'paying' | 'other'>('all');
  
  // Modals state
  const [isAdding, setIsAdding] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Receive/Pay Money Modal state
  const [transactModal, setTransactModal] = useState<{
    isOpen: boolean;
    type: 'receive' | 'pay';
    contact: Contact | null;
  }>({ isOpen: false, type: 'receive', contact: null });

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentDesc, setPaymentDesc] = useState('');

  // Add / Edit Form state
  const [formName, setFormName] = useState('');
  const [formCompany, setFormCompany] = useState('');
  const [formType, setFormType] = useState<'customer' | 'supplier' | 'other'>('customer');
  const [formPhone, setFormPhone] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formCreditLimit, setFormCreditLimit] = useState('0');
  const [formOpeningBalance, setFormOpeningBalance] = useState('0');
  const [formNotes, setFormNotes] = useState('');

  useEffect(() => {
    if (tenant?.id) {
      const unsub1 = subscribeContacts(tenant.id);
      const unsub2 = subscribeAccounts(tenant.id);
      return () => {
        unsub1();
        unsub2();
      };
    }
  }, [tenant?.id, subscribeContacts, subscribeAccounts]);

  const activeContacts = useMemo(() => {
    return contacts.filter(c => !c.isDeleted);
  }, [contacts]);

  const receivingAccounts = useMemo(() => {
    return activeContacts.filter(c => c.type === 'customer' || (!c.type && (c.balance || 0) >= 0) || (c.type === 'other' && c.balance > 0));
  }, [activeContacts]);

  const payingAccounts = useMemo(() => {
    return activeContacts.filter(c => c.type === 'supplier' || (!c.type && (c.balance || 0) < 0) || (c.type === 'other' && c.balance < 0));
  }, [activeContacts]);

  const otherAccounts = useMemo(() => {
    return activeContacts.filter(c => c.type === 'other');
  }, [activeContacts]);

  const totalReceivables = useMemo(() => {
    return receivingAccounts.reduce((sum, c) => sum + Math.abs(c.balance || 0), 0);
  }, [receivingAccounts]);

  const totalPayables = useMemo(() => {
    return payingAccounts.reduce((sum, c) => sum + Math.abs(c.balance || 0), 0);
  }, [payingAccounts]);

  const netPosition = totalReceivables - totalPayables;

  const filteredContacts = useMemo(() => {
    let list = activeContacts;
    if (activeTab === 'receiving') list = receivingAccounts;
    if (activeTab === 'paying') list = payingAccounts;
    if (activeTab === 'other') list = otherAccounts;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(c => 
        c.name.toLowerCase().includes(q) || 
        (c.companyName && c.companyName.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q))
      );
    }

    return list.sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [activeContacts, receivingAccounts, payingAccounts, otherAccounts, activeTab, searchQuery]);

  // Cash / Bank Payment Accounts
  const liquidAccounts = useMemo(() => {
    return accounts.filter(a => !a.isDeleted && (a.type === AccountType.ASSET || a.code.startsWith('10')));
  }, [accounts]);

  // Set default payment account
  useEffect(() => {
    if (liquidAccounts.length > 0 && !paymentAccountId) {
      const defaultAcc = liquidAccounts.find(a => a.name.toLowerCase().includes('cash') || a.code.startsWith('1010')) || liquidAccounts[0];
      setPaymentAccountId(defaultAcc.id);
    }
  }, [liquidAccounts, paymentAccountId]);

  // Open Add Modal
  const handleOpenAdd = () => {
    setEditingContact(null);
    setFormName('');
    setFormCompany('');
    setFormType(activeTab === 'paying' ? 'supplier' : activeTab === 'other' ? 'other' : 'customer');
    setFormPhone('');
    setFormEmail('');
    setFormAddress('');
    setFormCreditLimit('0');
    setFormOpeningBalance('0');
    setFormNotes('');
    setIsAdding(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (c: Contact) => {
    setEditingContact(c);
    setFormName(c.name);
    setFormCompany(c.companyName || '');
    setFormType(c.type);
    setFormPhone(c.phone || '');
    setFormEmail(c.email || '');
    setFormAddress(c.address || '');
    setFormCreditLimit(String(c.creditLimit || 0));
    setFormOpeningBalance(String(c.balance || 0));
    setFormNotes(c.notes || '');
  };

  // Create Contact / Account
  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!formName.trim()) {
      addToast('Please enter an account / party name', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const openingBal = Number(formOpeningBalance) || 0;
      const creditLim = Number(formCreditLimit) || 0;

      if (editingContact) {
        const path = `tenants/${tenant.id}/contacts/${editingContact.id}`;
        await updateDoc(doc(db, path), {
          name: formName.trim(),
          companyName: formCompany.trim() || null,
          type: formType,
          phone: formPhone.trim() || null,
          email: formEmail.trim() || null,
          address: formAddress.trim() || null,
          creditLimit: creditLim,
          balance: openingBal,
          notes: formNotes.trim() || null,
          updatedAt: serverTimestamp()
        });
        addToast(`Party account "${formName}" updated successfully`, 'success');
        setEditingContact(null);
      } else {
        const path = `tenants/${tenant.id}/contacts`;
        await addDoc(collection(db, path), {
          name: formName.trim(),
          companyName: formCompany.trim() || null,
          type: formType,
          phone: formPhone.trim() || null,
          email: formEmail.trim() || null,
          address: formAddress.trim() || null,
          creditLimit: creditLim,
          balance: openingBal,
          notes: formNotes.trim() || null,
          createdAt: serverTimestamp()
        });
        addToast(`New ${formType} account "${formName}" registered successfully`, 'success');
        setIsAdding(false);
      }
    } catch (err) {
      handleFirestoreError(err, editingContact ? OperationType.UPDATE : OperationType.CREATE, `tenants/${tenant.id}/contacts`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete / Archive Contact
  const handleDeleteContact = async (c: Contact) => {
    if (!tenant?.id) return;
    try {
      const path = `tenants/${tenant.id}/contacts/${c.id}`;
      await updateDoc(doc(db, path), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });
      addToast(`Account "${c.name}" moved to archive`, 'info', {
        label: 'Undo',
        onClick: async () => {
          await updateDoc(doc(db, path), { isDeleted: false });
          addToast(`Restored Account: ${c.name}`, 'success');
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tenants/${tenant.id}/contacts/${c.id}`);
    }
  };

  // Open Receive / Pay Modal
  const handleOpenTransact = (c: Contact, type: 'receive' | 'pay') => {
    setTransactModal({ isOpen: true, type, contact: c });
    setPaymentAmount('');
    setPaymentRef(`REC-${Date.now().toString().slice(-6)}`);
    setPaymentDesc(`${type === 'receive' ? 'Payment received from' : 'Payment made to'} ${c.name}`);
  };

  // Submit Receive or Pay Transaction
  const handleExecuteTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !transactModal.contact || !paymentAmount) return;

    const amt = parseFloat(paymentAmount);
    if (isNaN(amt) || amt <= 0) {
      addToast('Please enter a valid amount', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const contact = transactModal.contact;
      const isReceive = transactModal.type === 'receive';
      
      // Update contact balance under standardized sign convention:
      // Customer positive = owes us. When they pay us, balance decreases by amt.
      // Supplier positive = we owe them. When we pay them, balance decreases by amt.
      const newBalance = Number(((contact.balance || 0) - amt).toFixed(2));

      await updateDoc(doc(db, `tenants/${tenant.id}/contacts`, contact.id), {
        balance: newBalance,
        updatedAt: serverTimestamp()
      });

      // Post Journal Entry if payment account selected
      if (paymentAccountId) {
        const cashAcc = accounts.find(a => a.id === paymentAccountId);
        const arAcc = accounts.find(a => a.code === '1100' || a.name.toLowerCase().includes('receivable')) || liquidAccounts[0];
        const apAcc = accounts.find(a => a.code === '2000' || (a.name.toLowerCase().includes('payable') && !a.name.toLowerCase().includes('tax') && !a.name.toLowerCase().includes('loan'))) || liquidAccounts[0];

        const partyAccId = isReceive ? (arAcc?.id || paymentAccountId) : (apAcc?.id || paymentAccountId);

        const lines = isReceive ? [
          { accountId: paymentAccountId, debit: amt, credit: 0, description: paymentDesc },
          { accountId: partyAccId, debit: 0, credit: amt, description: paymentDesc }
        ] : [
          { accountId: partyAccId, debit: amt, credit: 0, description: paymentDesc },
          { accountId: paymentAccountId, debit: 0, credit: amt, description: paymentDesc }
        ];

        await postJournalEntry(tenant.id, {
          date: new Date(),
          reference: paymentRef || `TX-${Date.now().toString().slice(-6)}`,
          description: paymentDesc,
          lines
        }, { id: user?.uid || 'system', email: user?.email || 'system' });
      }

      addToast(`${isReceive ? 'Receipt' : 'Payment'} of ${formatCurrency(amt, tenant?.currency)} recorded for ${contact.name}`, 'success');
      setTransactModal({ isOpen: false, type: 'receive', contact: null });
    } catch (err) {
      console.error(err);
      addToast('Failed to record transaction', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-300">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
            Party Balances
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Directory of customer receivables, supplier payables, and outstanding party balances.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            to="/app/accounting/receivables"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 text-emerald-600 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Receivables
          </Link>

          <Link
            to="/app/accounting/payables"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-500/10 hover:bg-rose-500 hover:text-white border border-rose-500/20 text-rose-600 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap shadow-xs"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Payables
          </Link>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-semibold hover:opacity-90 shadow-xs transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Party
          </button>
        </div>
      </header>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Receivables</span>
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg shrink-0">
                <ArrowDownLeft className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-emerald-600 tabular-nums truncate block"
              title={formatCurrency(totalReceivables, tenant?.currency)}
            >
              {formatCurrency(totalReceivables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">To receive from clients</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Payables</span>
              <div className="p-1.5 bg-rose-500/10 text-rose-600 rounded-lg shrink-0">
                <ArrowUpRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-rose-600 tabular-nums truncate block"
              title={formatCurrency(totalPayables, tenant?.currency)}
            >
              {formatCurrency(totalPayables, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">To pay to suppliers</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Net Position</span>
              <div className="p-1.5 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                <Wallet className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className={cn(
                "text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight tabular-nums truncate block",
                netPosition >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
              title={formatCurrency(netPosition, tenant?.currency)}
            >
              {formatCurrency(netPosition, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Receivables minus payables</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Active Parties</span>
              <div className="p-1.5 bg-amber-500/10 text-amber-600 rounded-lg shrink-0">
                <Users className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block">
              {activeContacts.length} <span className="text-xs font-normal text-text-muted">contacts</span>
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Total registered parties</span>
        </div>
      </div>

      {/* Control Toolbar & Filter Tabs */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 p-4 bg-bg-card border border-border-subtle rounded-2xl">
        <ScrollArrows className="flex items-center gap-2 pb-1 md:pb-0">
          {[
            { id: 'all', label: `All Accounts (${activeContacts.length})` },
            { id: 'receiving', label: `Receiving Accounts (${receivingAccounts.length})` },
            { id: 'paying', label: `Paying Accounts (${payingAccounts.length})` },
            { id: 'other', label: `Other Parties (${otherAccounts.length})` },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer",
                activeTab === tab.id
                  ? "bg-brand-primary text-bg-main shadow-md"
                  : "bg-bg-alt text-text-muted hover:text-text-main hover:bg-bg-card"
              )}
            >
              {tab.label}
            </button>
          ))}
        </ScrollArrows>

        <div className="flex items-center gap-3">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search party, code, or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-bg-alt border border-border-subtle rounded-xl pl-9 pr-4 py-2 text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>

          <Link
            to="/app/accounting/receivables"
            className="flex items-center gap-1.5 px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 text-emerald-600 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            AR Center
          </Link>

          <Link
            to="/app/accounting/payables"
            className="flex items-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500 hover:text-white border border-rose-500/20 text-rose-600 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            AP Center
          </Link>

          <button
            onClick={handleOpenAdd}
            className="flex items-center gap-2 px-5 py-2.5 bg-brand-primary text-bg-main rounded-xl text-xs font-bold uppercase tracking-wider hover:opacity-90 shadow-md transition-all cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Party Account
          </button>
        </div>
      </div>

      {/* Grid of Accounts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredContacts.map(c => {
          const isReceivable = c.balance > 0;
          const isPayable = c.balance < 0;
          const isZero = c.balance === 0;

          return (
            <div
              key={c.id}
              className="bg-bg-card border border-border-subtle hover:border-brand-primary/40 rounded-3xl p-6 shadow-sm transition-all flex flex-col justify-between group relative"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border font-mono",
                    c.type === 'customer' 
                      ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" 
                      : c.type === 'supplier' 
                      ? "bg-rose-500/10 text-rose-600 border-rose-500/20" 
                      : "bg-purple-500/10 text-purple-600 border-purple-500/20"
                  )}>
                    {c.type === 'customer' ? 'Receiving Party (Customer)' : c.type === 'supplier' ? 'Paying Party (Supplier)' : 'Other Party Account'}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenEdit(c)}
                      className="p-1.5 bg-bg-alt hover:bg-brand-primary hover:text-bg-main text-text-muted rounded-lg transition-all cursor-pointer"
                      title="Edit Account Details"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteContact(c)}
                      className="p-1.5 bg-bg-alt hover:bg-rose-500 hover:text-white text-text-muted rounded-lg transition-all cursor-pointer"
                      title="Archive Account"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <h3 className="text-lg font-bold text-text-main tracking-tight uppercase mb-1">
                  {c.name}
                </h3>
                {c.companyName && (
                  <p className="text-xs text-text-muted font-medium mb-3">{c.companyName}</p>
                )}

                <div className="space-y-1.5 text-xs text-text-muted mb-6">
                  {c.phone && (
                    <div className="flex items-center gap-2 font-mono">
                      <Phone className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                      <span>{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                      <span className="truncate">{c.email}</span>
                    </div>
                  )}
                  {c.address && (
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-brand-primary shrink-0" />
                      <span className="truncate">{c.address}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Balance Box & Action Buttons */}
              <div className="pt-4 border-t border-border-subtle/60">
                <div className="flex items-end justify-between mb-4">
                  <div>
                    <span className="text-[10px] font-bold text-text-muted uppercase tracking-wider block">
                      {c.type === 'supplier' || isPayable ? 'Amount Payable (AP) / Owed' : c.type === 'customer' || isReceivable ? 'Amount to Receive (AR) / Balance' : 'Account Balance'}
                    </span>
                    <span className={cn(
                      "text-xl font-mono font-normal",
                      isReceivable ? "text-emerald-600" : isPayable ? "text-rose-600" : "text-text-main"
                    )}>
                      {formatCurrency(Math.abs(c.balance), tenant?.currency)}
                    </span>
                  </div>

                  {c.creditLimit && c.creditLimit > 0 ? (
                    <div className="text-right">
                      <span className="text-[9px] font-bold text-text-muted uppercase tracking-wider block">Credit Limit</span>
                      <span className="text-xs font-mono font-bold text-text-main">{formatCurrency(c.creditLimit, tenant?.currency)}</span>
                    </div>
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handleOpenTransact(c, 'receive')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-500/10 hover:bg-emerald-500 hover:text-white border border-emerald-500/20 text-emerald-600 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <ArrowDownLeft className="w-3.5 h-3.5" /> Receive
                  </button>

                  <button
                    onClick={() => handleOpenTransact(c, 'pay')}
                    className="flex items-center justify-center gap-1.5 px-3 py-2 bg-rose-500/10 hover:bg-rose-500 hover:text-white border border-rose-500/20 text-rose-600 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" /> Pay
                  </button>
                </div>

                <div className="mt-2 text-center">
                  <Link
                    to={`/app/contacts/${c.id}/statement`}
                    className="text-[10px] font-bold text-brand-primary hover:underline uppercase tracking-wider inline-flex items-center gap-1"
                  >
                    <FileText className="w-3 h-3" /> View Full Account Statement →
                  </Link>
                </div>
              </div>
            </div>
          );
        })}

        {filteredContacts.length === 0 && (
          <div className="col-span-full bg-bg-card border border-border-subtle rounded-3xl p-12 text-center space-y-3">
            <Users className="w-10 h-10 text-text-muted mx-auto opacity-40" />
            <p className="text-sm font-bold text-text-main uppercase">No Party Accounts Found</p>
            <p className="text-xs text-text-muted">Register a receiving account, paying supplier, or custom party account to manage.</p>
          </div>
        )}
      </div>

      {/* Add / Edit Account Modal */}
      <AnimatePresence>
        {(isAdding || editingContact) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-lg bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-subtle">
                <div>
                  <h3 className="text-base font-semibold text-text-main uppercase tracking-tight">
                    {editingContact ? 'Edit Party Account' : 'Register New Party Account'}
                  </h3>
                  <p className="text-xs text-text-muted font-normal">Configure receiving, paying, or custom party details.</p>
                </div>
                <button
                  onClick={() => {
                    setIsAdding(false);
                    setEditingContact(null);
                  }}
                  className="p-2 text-text-muted hover:text-text-main rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveContact} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Account / Party Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. John Doe / Global Traders"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>

                  <div className="space-y-1 col-span-2 sm:col-span-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Party Category</label>
                    <select
                      value={formType}
                      onChange={(e) => setFormType(e.target.value as any)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    >
                      <option value="customer">Receiving Party (Customer / Debtor)</option>
                      <option value="supplier">Paying Party (Supplier / Creditor)</option>
                      <option value="other">Other Account (Employee / Director / Misc)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Company Name (Optional)</label>
                    <input
                      type="text"
                      placeholder="e.g. Acme Corp"
                      value={formCompany}
                      onChange={(e) => setFormCompany(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Phone Number</label>
                    <input
                      type="text"
                      placeholder="+92 300 1234567"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Email Address</label>
                    <input
                      type="email"
                      placeholder="party@example.com"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Credit Limit ({tenant?.currency || 'PKR'})</label>
                    <input
                      type="number"
                      step="any"
                      placeholder="0"
                      value={formCreditLimit}
                      onChange={(e) => setFormCreditLimit(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">
                    Opening Balance ({tenant?.currency || 'PKR'}) <span className="text-[10px] text-text-muted">(+ To Receive, - To Pay)</span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    placeholder="0"
                    value={formOpeningBalance}
                    onChange={(e) => setFormOpeningBalance(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Address / Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Street address, payment terms, or remarks..."
                    value={formNotes}
                    onChange={(e) => setFormNotes(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary resize-none"
                  />
                </div>

                <div className="pt-4 border-t border-border-subtle flex gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingContact(null);
                    }}
                    className="flex-1 py-3 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-3 bg-brand-primary text-bg-main hover:opacity-90 text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Saving...' : editingContact ? 'Save Changes' : 'Register Party'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Receive / Pay Transaction Modal */}
      <AnimatePresence>
        {transactModal.isOpen && transactModal.contact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative"
            >
              <div className="flex items-center justify-between mb-6 pb-4 border-b border-border-subtle">
                <div>
                  <h3 className="text-base font-semibold text-text-main uppercase tracking-tight">
                    {transactModal.type === 'receive' ? 'Receive Money (Receipt)' : 'Make Payment'}
                  </h3>
                  <p className="text-xs text-text-muted font-medium">Party: {transactModal.contact.name}</p>
                </div>
                <button
                  onClick={() => setTransactModal({ isOpen: false, type: 'receive', contact: null })}
                  className="p-2 text-text-muted hover:text-text-main rounded-xl cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleExecuteTransaction} className="space-y-4">
                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">
                    Amount ({tenant?.currency || 'PKR'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    placeholder="0.00"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-base font-mono font-normal text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Select Cash / Bank Account</label>
                  <select
                    value={paymentAccountId}
                    onChange={(e) => setPaymentAccountId(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    {liquidAccounts.map(a => (
                      <option key={a.id} value={a.id}>
                        {a.code} - {a.name} ({formatCurrency(a.balance, tenant?.currency)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Voucher Reference</label>
                  <input
                    type="text"
                    required
                    value={paymentRef}
                    onChange={(e) => setPaymentRef(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-mono font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-text-main">Description / Note</label>
                  <input
                    type="text"
                    value={paymentDesc}
                    onChange={(e) => setPaymentDesc(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-3 text-xs font-bold text-text-main focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>

                <div className="pt-4 border-t border-border-subtle flex gap-3">
                  <button
                    type="button"
                    onClick={() => setTransactModal({ isOpen: false, type: 'receive', contact: null })}
                    className="flex-1 py-3 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className={cn(
                      "flex-1 py-3 text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50",
                      transactModal.type === 'receive' ? "bg-emerald-600 hover:bg-emerald-700" : "bg-rose-600 hover:bg-rose-700"
                    )}
                  >
                    {isSubmitting ? 'Posting...' : transactModal.type === 'receive' ? 'Post Receipt' : 'Post Payment'}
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
