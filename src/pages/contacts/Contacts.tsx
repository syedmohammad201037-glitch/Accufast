import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useContactStore } from '../../store/useContactStore';
import { db } from '../../lib/firebase';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';
import { collection, addDoc, serverTimestamp, updateDoc, doc, writeBatch } from 'firebase/firestore';
import { Users2, Plus, Search, Phone, Mail, MapPin, Trash2, Star, Activity, ArrowRight, X, Pencil, Upload, Download, Check, AlertCircle, UserPlus } from 'lucide-react';
import { useUIStore } from '../../store/useUIStore';
import { cn, formatCurrency } from '../../lib/utils';
import { ChartCard, PieChart as PieViz, HorizontalBarChart, DoughnutChart, RadarChart, sumBy, C } from '../../components/charts';
import { motion, AnimatePresence } from 'motion/react';
import type { Contact } from '../../types';
import { useSalesStore } from '../../store/useSalesStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import Papa from 'papaparse';
import { readExcelFile } from '../../lib/excel-service';
import {
  downloadCustomerBulkTemplate,
  downloadSupplierBulkTemplate,
  parseCustomerRows as parseSharedCustomerRows,
  parseSupplierRows as parseSharedSupplierRows
} from '../../lib/bulk-import-utils';

import ScrollArrows from '../../components/ScrollArrows';
interface ParsedContactRow {
  name: string;
  companyName?: string;
  email?: string;
  phone?: string;
  address?: string;
  creditLimit: number;
  balance: number;
  hasError?: boolean;
  error?: string;
}

export default function Contacts({ type }: { type: 'customer' | 'supplier' }) {
  const { tenant, user } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();
  const { addToast } = useUIStore();
  const [search, setSearch] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);

  // Bulk Upload Preview State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [previewRows, setPreviewRows] = useState<ParsedContactRow[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const [newContact, setNewContact] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    creditLimit: 0
  });

  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    creditLimit: 0
  });

  const downloadTemplate = (format: 'csv' | 'excel' = 'csv') => {
    if (type === 'customer') {
      downloadCustomerBulkTemplate(format);
    } else {
      downloadSupplierBulkTemplate(format);
    }
  };

  const processParsedData = (data: any[]) => {
    if (!data || data.length === 0) {
      addToast("No records found in file", "error");
      return;
    }

    let rows: ParsedContactRow[] = [];
    if (type === 'customer') {
      const parsed = parseSharedCustomerRows(data);
      rows = parsed.map(c => ({
        name: c.name,
        companyName: c.companyName,
        email: c.email,
        phone: c.phone,
        address: c.address,
        creditLimit: c.creditLimit,
        balance: c.openingReceivable,
        hasError: c.hasError,
        error: c.error
      }));
    } else {
      const parsed = parseSharedSupplierRows(data);
      rows = parsed.map(s => ({
        name: s.name,
        companyName: s.companyName,
        email: s.email,
        phone: s.phone,
        address: s.address,
        creditLimit: s.creditLimit,
        balance: s.openingPayable,
        hasError: s.hasError,
        error: s.error
      }));
    }

    setPreviewRows(rows);
    setIsBulkModalOpen(true);
  };

  const handleBulkUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !tenant?.id) return;

    if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      readExcelFile(file)
        .then(({ data }) => processParsedData(data))
        .catch((err: any) => addToast(`Failed to parse Excel file: ${err.message}`, "error"));
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          processParsedData(results.data);
        },
        error: (err) => {
          addToast(`Failed to parse CSV file: ${err.message}`, "error");
        }
      });
    }
    e.target.value = '';
  };

  const confirmBulkImport = async () => {
    if (!tenant?.id) return;

    const validRows = previewRows.filter(r => !r.hasError && r.name.trim().length > 0);
    if (validRows.length === 0) {
      addToast("No valid rows to import", "error");
      return;
    }

    setIsImporting(true);

    try {
      // Process in batches of 400 (Firestore max batch size limit is 500)
      const chunkSize = 400;
      let importedCount = 0;

      for (let i = 0; i < validRows.length; i += chunkSize) {
        const chunk = validRows.slice(i, i + chunkSize);
        const batch = writeBatch(db);

        for (const row of chunk) {
          const contactRef = doc(collection(db, `tenants/${tenant.id}/contacts`));
          batch.set(contactRef, {
            name: row.name,
            companyName: row.companyName || '',
            email: row.email || '',
            phone: row.phone || '',
            address: row.address || '',
            creditLimit: row.creditLimit || 0,
            balance: row.balance || 0,
            type,
            isDeleted: false,
            deleted: false,
            createdAt: serverTimestamp()
          });
          importedCount++;
        }

        await batch.commit();
      }

      addToast(`Successfully imported ${importedCount} ${type}s!`, "success");
      setIsBulkModalOpen(false);
      setPreviewRows([]);
    } catch (error) {
      console.error("Bulk upload import error:", error);
      addToast("Failed to import contacts to database", "error");
    } finally {
      setIsImporting(false);
    }
  };

  useEffect(() => {
    if (!tenant?.id) return;
    const unsubContacts = subscribeContacts(tenant.id);
    const unsubSales = subscribeSales(tenant.id);
    const unsubPurchases = subscribePurchases(tenant.id);
    return () => {
      unsubContacts();
      unsubSales();
      unsubPurchases();
    };
  }, [tenant?.id, subscribeContacts, subscribeSales, subscribePurchases]);

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 12;

  const filteredContacts = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = contacts.filter(c => {
      if (type === 'customer') {
        return c.type === 'customer' || (!c.type && (c.openingReceivable !== undefined || !c.openingPayable));
      } else {
        return c.type === 'supplier' || (!c.type && (c.openingPayable !== undefined || !!c.companyName));
      }
    });
    if (!term) return list;
    return list.filter(c =>
      (c.name || '').toLowerCase().includes(term) ||
      (c.phone || '').toLowerCase().includes(term) ||
      (c.email || '').toLowerCase().includes(term) ||
      (c.address || '').toLowerCase().includes(term)
    );
  }, [contacts, type, search]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, type]);

  const totalPages = Math.ceil(filteredContacts.length / itemsPerPage) || 1;
  const paginatedContacts = React.useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredContacts.slice(start, start + itemsPerPage);
  }, [filteredContacts, currentPage, itemsPerPage]);

  const contactStats = React.useMemo(() => {
    const list = contacts.filter(c => c.type === type && !c.isDeleted);
    const totalBalance = list.reduce((acc, c) => acc + (c.balance || 0), 0);
    const withBalance = list.filter(c => Math.abs(c.balance || 0) > 0.01).length;
    const avgBalance = list.length > 0 ? totalBalance / list.length : 0;
    return {
      totalCount: list.length,
      totalBalance,
      withBalance,
      avgBalance,
    };
  }, [contacts, type]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    const path = `tenants/${tenant.id}/contacts`;
    try {
      await addDoc(collection(db, path), {
        ...newContact,
        type,
        balance: 0,
        isDeleted: false,
        deleted: false,
        createdAt: serverTimestamp()
      });
      setIsAdding(false);
      setNewContact({ name: '', email: '', phone: '', address: '', creditLimit: 0 });
      addToast(`${type === 'customer' ? 'Customer' : 'Supplier'} added successfully`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !editingContact) return;

    const path = `tenants/${tenant.id}/contacts/${editingContact.id}`;
    try {
      await updateDoc(doc(db, path), {
        ...editForm,
        updatedAt: serverTimestamp()
      });
      setEditingContact(null);
      addToast(`${type === 'customer' ? 'Customer' : 'Supplier'} updated successfully`, 'success');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleRestore = async (id: string, name: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/contacts`, id), {
        deleted: false,
        isDeleted: false,
        restoredAt: serverTimestamp()
      });
      addToast(`Restored contact: ${name}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/contacts/${id}`);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!tenant?.id) return;
    const path = `tenants/${tenant.id}/contacts/${id}`;

    try {
      await updateDoc(doc(db, path), {
        deleted: true,
        isDeleted: true,
        deletedAt: serverTimestamp()
      });

      addToast(`${type === 'customer' ? 'Customer' : 'Supplier'} archived`, 'info', {
        label: 'Undo',
        onClick: () => handleRestore(id, name)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const contactCharts = useMemo(() => {
    const live = contacts.filter((c: any) => !c.isDeleted);
    const types = ['customer', 'supplier', 'other'].map((t, i) => ({ name: t[0].toUpperCase() + t.slice(1) + 's', value: live.filter((c: any) => (c.type || 'customer') === t).length, color: [C.indigo, C.amber, C.teal][i] }));
    const owe = sumBy(live.filter((c: any) => (c.balance || 0) > 0), (c: any) => c.name, (c: any) => c.balance, 7);
    const sold = sumBy(sales.filter((s: any) => !s.isVoided && !s.isDeleted), (s: any) => s.customerName || 'Walk-in', (s: any) => s.totalAmount, 7);
    const bought = sumBy(purchases.filter((p: any) => !p.isVoided && !p.isDeleted), (p: any) => p.supplierName || 'Unknown', (p: any) => p.totalAmount, 7);
    return { types, owe, sold, bought };
  }, [contacts, sales, purchases]);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 pb-40 overflow-x-hidden w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-text-main tracking-tight font-display">
            {type === 'customer' ? 'Customers' : 'Suppliers'}
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            {type === 'customer' 
              ? 'Manage customer directory, contact details, and outstanding balances.' 
              : 'Manage vendor directory, payment terms, and trade payables.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsAdding(true)}
            className="px-4 py-2 bg-brand-primary text-text-contrast rounded-xl text-xs font-semibold hover:opacity-90 shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add {type === 'customer' ? 'Customer' : 'Supplier'}</span>
          </button>
        </div>
      </div>

      {contacts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5 mb-6">
          <ChartCard title="Contact Mix" subtitle="Customers, suppliers and others" badge="Pie">
            <PieViz data={contactCharts.types} fmt={(v) => `${v}`} />
          </ChartCard>
          <ChartCard title="Top Customers by Sales" subtitle="Lifetime billed value" badge="Ranked">
            <HorizontalBarChart data={contactCharts.sold} yWidth={100} />
          </ChartCard>
          <ChartCard title="Top Suppliers by Purchases" subtitle="Lifetime billed value" badge="Ranked">
            <HorizontalBarChart data={contactCharts.bought} yWidth={100} />
          </ChartCard>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-text-muted truncate">
                {type === 'customer' ? 'Total Customers' : 'Total Suppliers'}
              </span>
              <div className="p-1.5 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                <Users2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-text-main tabular-nums truncate block">
              {contactStats.totalCount} <span className="text-xs font-normal text-text-muted">records</span>
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Active business entities</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-text-muted truncate">
                {type === 'customer' ? 'Total Receivables' : 'Total Payables'}
              </span>
              <div className={cn(
                "p-1.5 rounded-lg shrink-0",
                type === 'customer' ? "bg-emerald-500/10 text-emerald-600" : "bg-rose-500/10 text-rose-600"
              )}>
                <Activity className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className={cn(
                "text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight tabular-nums truncate block",
                type === 'customer' ? "text-emerald-600" : "text-rose-600"
              )}
              title={formatCurrency(contactStats.totalBalance, tenant?.currency || 'USD')}
            >
              {formatCurrency(contactStats.totalBalance, tenant?.currency || 'USD')}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">
            {type === 'customer' ? 'Outstanding customer dues' : 'Pending supplier bills'}
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-text-muted truncate">With Active Balance</span>
              <div className="p-1.5 bg-amber-500/10 text-amber-600 rounded-lg shrink-0">
                <Star className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-amber-600 tabular-nums truncate block">
              {contactStats.withBalance} <span className="text-xs font-normal text-text-muted">parties</span>
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Non-zero balance accounts</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-medium text-text-muted truncate">Average Balance</span>
              <div className="p-1.5 bg-blue-500/10 text-blue-600 rounded-lg shrink-0">
                <Phone className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-semibold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(contactStats.avgBalance, tenant?.currency || 'USD')}
            >
              {formatCurrency(contactStats.avgBalance, tenant?.currency || 'USD')}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Per-entity mean balance</span>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 justify-between items-center mb-8 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-brand-primary" />
          <input
            type="text"
            placeholder={`Search ${type}s...`}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-bg-alt border border-border-subtle rounded-xl py-2 pl-10 pr-4 text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner w-full"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto justify-end">
          {/* Template Download Options */}
          <div className="flex items-center border border-border-subtle rounded-xl overflow-hidden bg-bg-alt shadow-xs">
            <button
              onClick={() => downloadTemplate('csv')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-text-muted hover:text-text-main hover:bg-bg-card border-r border-border-subtle transition-all cursor-pointer"
              title="Download CSV template"
            >
              <Download className="w-3.5 h-3.5 text-brand-primary" />
              <span>CSV</span>
            </button>
            <button
              onClick={() => downloadTemplate('excel')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-text-muted hover:text-text-main hover:bg-bg-card transition-all cursor-pointer"
              title="Download Excel template"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </button>
          </div>

          {/* Bulk Upload Button */}
          <label
            className="flex items-center justify-center gap-2 bg-bg-alt border border-border-subtle hover:bg-bg-card text-text-main px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shadow-xs"
            title="Bulk import customers or suppliers from CSV or Excel file"
          >
            <Upload className="w-3.5 h-3.5 text-brand-primary" />
            <span>Bulk Import</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls"
              onChange={handleBulkUpload}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredContacts.length === 0 ? (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="col-span-full py-32 flex flex-col items-center justify-center gap-8 bg-bg-alt/30 rounded-2xl sm:rounded-2xl border-2 border-dashed border-border-subtle opacity-40 shadow-inner group"
            >
              <Users2 className="w-20 h-20 text-brand-primary/20 shrink-0" />
              <div className="text-center px-4">
                <p className="text-2xl font-semibold text-text-muted mb-2">No {type}s Found</p>
                <p className="text-xs font-medium text-text-muted leading-none">Get started by adding your first {type} below.</p>
              </div>
            </motion.div>
          ) : (
            paginatedContacts.map((contact) => (
              <div
                key={contact.id}
                className="bg-bg-card p-6 sm:p-8 rounded-2xl sm:rounded-2xl border border-border-subtle hover:border-brand-primary transition-all group relative overflow-hidden h-full flex flex-col min-w-0"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between mb-6 relative z-10 gap-3">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-14 h-14 shrink-0 rounded-2xl bg-bg-alt border-2 border-border-subtle flex items-center justify-center text-text-main group-hover:bg-brand-primary group-hover:text-bg-main group-hover:rotate-6 transition-all relative overflow-hidden">
                      <span className="text-xl font-semibold relative z-10">{contact.name[0]}</span>
                      <Activity className="absolute bottom-1 right-1 w-3 h-3 text-brand-primary/20" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-lg font-semibold text-text-main group-hover:text-brand-primary transition-colors tracking-tight leading-tight truncate underline decoration-brand-primary/0 group-hover:decoration-brand-primary decoration-4 underline-offset-4">
                        {contact.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="w-2 h-2 shrink-0 rounded-full bg-brand-emerald animate-pulse" />
                        <p className="text-xs font-medium text-text-muted opacity-60 truncate">Active</p>
                      </div>
                    </div>
                  </div>
                  {(user?.role === 'admin' || user?.role === 'owner') && (
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all shrink-0">
                      <button
                        onClick={() => {
                          setEditingContact(contact);
                          setEditForm({
                            name: contact.name,
                            email: contact.email || '',
                            phone: contact.phone || '',
                            address: contact.address || '',
                            creditLimit: contact.creditLimit || 0
                          });
                        }}
                        className="text-text-muted hover:text-brand-primary p-2 rounded-xl hover:bg-brand-primary/5 transition-colors"
                        title="Edit Contact"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(contact.id, contact.name)}
                        className="text-text-muted hover:text-brand-rose p-2 rounded-xl hover:bg-brand-rose/5 transition-colors"
                        title="Archive Contact"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Balance Block */}
                <div className="flex-1 space-y-4 relative z-10">
                  <div className="bg-bg-alt p-5 sm:p-6 rounded-2xl border border-border-subtle shadow-inner group-hover:bg-bg-card group-hover:border-brand-primary/20 transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-text-muted opacity-60">Current Balance</span>
                      <Star className="w-3 h-3 text-brand-primary shrink-0" />
                    </div>
                    <div className="flex items-baseline gap-2 min-w-0">
                      <p className={cn("text-3xl font-semibold tracking-tight font-mono truncate", contact.balance > 0 ? "text-brand-emerald" : "text-text-main")}>
                        {formatCurrency(contact.balance, tenant?.currency || 'USD')}
                      </p>
                      <span className="text-xs font-medium text-text-muted/30 shrink-0">{tenant?.currency || 'USD'}</span>
                    </div>
                    
                    <div className="mt-3 pt-3 border-t border-border-subtle/30 space-y-2">
                      <div className="flex justify-between items-center gap-2">
                        <span className="text-xs font-medium text-text-muted opacity-40 truncate">
                          {type === 'customer' ? 'Total Purchased' : 'Total Supplies'}
                        </span>
                        <span className="text-xs font-semibold text-brand-primary shrink-0 font-mono">
                          {formatCurrency(
                            type === 'customer'
                              ? sales.filter(s => s.customerId === contact.id).reduce((sum, s) => sum + s.totalAmount, 0)
                              : purchases.filter(p => p.supplierId === contact.id).reduce((sum, p) => sum + p.totalAmount, 0),
                            tenant?.currency || 'USD'
                          )}
                        </span>
                      </div>
                      {contact.creditLimit > 0 && (
                        <div className="flex justify-between items-center gap-2 pt-2 border-t border-border-subtle/10">
                          <span className="text-xs font-medium text-text-muted opacity-40 truncate">Credit Limit</span>
                          <span className="text-xs font-semibold text-text-muted shrink-0 font-mono">{formatCurrency(contact.creditLimit, tenant?.currency || 'USD')} Max</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Contact Details */}
                  <div className="grid grid-cols-1 gap-3 opacity-60 group-hover:opacity-100 transition-opacity">
                    {contact.email && (
                      <div className="flex items-center gap-3 text-[13px] text-text-muted font-semibold group-hover:text-text-main transition-colors min-w-0">
                        <div className="w-7 h-7 shrink-0 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle">
                          <Mail className="w-3 h-3 text-brand-primary" />
                        </div>
                        <span className="truncate">{contact.email}</span>
                      </div>
                    )}
                    {contact.phone && (
                      <div className="flex items-center gap-3 text-[13px] text-text-muted font-semibold group-hover:text-text-main transition-colors min-w-0">
                        <div className="w-7 h-7 shrink-0 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle">
                          <Phone className="w-3 h-3 text-brand-primary" />
                        </div>
                        <span className="truncate">{contact.phone}</span>
                      </div>
                    )}
                    {contact.address && (
                      <div className="flex items-center gap-3 text-[13px] text-text-muted font-semibold group-hover:text-text-main transition-colors min-w-0">
                        <div className="w-7 h-7 shrink-0 rounded-xl bg-bg-alt flex items-center justify-center border border-border-subtle">
                          <MapPin className="w-3 h-3 text-brand-primary" />
                        </div>
                        <span className="truncate">{contact.address}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* CTA */}
                <div className="mt-6 relative z-10">
                  <button
                    onClick={() => window.location.href = `/app/contacts/${contact.id}/statement`}
                    className="w-full flex items-center justify-between p-4 bg-text-main text-bg-card rounded-2xl text-xs font-medium hover:bg-brand-primary transition-all group/btn active:scale-95"
                  >
                    <span>View Statement</span>
                    <ArrowRight className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform shrink-0" />
                  </button>
                </div>
              </div>
            ))
          )}
        </AnimatePresence>
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 bg-bg-card p-4 rounded-2xl border border-border-subtle text-xs font-semibold text-text-main">
          <span>
            Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filteredContacts.length)} - {Math.min(currentPage * itemsPerPage, filteredContacts.length)} of {filteredContacts.length} {type}s
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-alt hover:bg-bg-card disabled:opacity-40 transition-colors"
            >
              Previous
            </button>
            <span className="px-3 py-1.5 bg-brand-primary text-text-contrast font-semibold rounded-xl shadow-xs">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-alt hover:bg-bg-card disabled:opacity-40 transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Add Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-black/70"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-bg-card border border-border-subtle rounded-2xl sm:rounded-2xl w-full max-w-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh] overflow-y-auto"
            >
              {/* Close Button */}
              <div className="absolute top-0 right-0 p-5 sm:p-6 z-20">
                <button
                  onClick={() => setIsAdding(false)}
                  className="w-10 h-10 rounded-2xl bg-bg-alt flex items-center justify-center text-text-muted hover:text-brand-rose hover:rotate-90 transition-all border border-border-subtle"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 sm:p-10 lg:p-12">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-4 h-10 bg-brand-primary rounded-full shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-brand-primary opacity-60 block">New {type} Entry</span>
                    <h2 className="text-2xl sm:text-3xl font-semibold text-text-main tracking-tight leading-tight">Add New {type}</h2>
                  </div>
                </div>

                <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Contact Name</label>
                    <input
                      autoFocus
                      required
                      placeholder="e.g. Acme Corp"
                      className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                      value={newContact.name}
                      onChange={e => setNewContact({ ...newContact, name: e.target.value })}
                    />
                  </div>

                  <div className="space-y-6">
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Email Address</label>
                      <input
                        type="email"
                        placeholder="email@example.com"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={newContact.email}
                        onChange={e => setNewContact({ ...newContact, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Phone Number</label>
                      <input
                        placeholder="+00 (000) 000-0000"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={newContact.phone}
                        onChange={e => setNewContact({ ...newContact, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Credit Limit</label>
                      <input
                        type="number"
                        placeholder="Ex: 5000"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={newContact.creditLimit}
                        onChange={e => setNewContact({ ...newContact, creditLimit: parseFloat(e.target.value) || 0 })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Address</label>
                    <textarea
                      placeholder="Physical or Mailing Address"
                      className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner h-full min-h-[148px] resize-none"
                      value={newContact.address}
                      onChange={e => setNewContact({ ...newContact, address: e.target.value })}
                    />
                  </div>

                  <div className="md:col-span-2 pt-6 border-t border-border-subtle/50 flex justify-end gap-4 items-center">
                    <button
                      type="submit"
                      className="bg-brand-primary text-text-contrast px-10 py-4 rounded-2xl text-[12px] font-semibold hover:opacity-95 shadow-sm cursor-pointer transition-all active:scale-95"
                    >
                      Save Contact
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Edit Modal */}
      <AnimatePresence>
        {editingContact && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingContact(null)}
              className="absolute inset-0 bg-black/70"
            />
            <motion.div
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="bg-bg-card border border-border-subtle rounded-2xl sm:rounded-2xl w-full max-w-2xl relative z-10 overflow-hidden flex flex-col max-h-[90vh] overflow-y-auto"
            >
              {/* Close Button */}
              <div className="absolute top-0 right-0 p-5 sm:p-6 z-20">
                <button
                  onClick={() => setEditingContact(null)}
                  className="w-10 h-10 rounded-2xl bg-bg-alt flex items-center justify-center text-text-muted hover:text-brand-rose hover:rotate-90 transition-all border border-border-subtle"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 sm:p-10 lg:p-12">
                <div className="flex items-center gap-4 mb-8">
                  <div className="w-4 h-10 bg-brand-primary rounded-full shrink-0" />
                  <div className="min-w-0">
                    <span className="text-xs font-medium text-brand-primary opacity-60 block">Edit Contact Details</span>
                    <h2 className="text-2xl sm:text-3xl font-semibold text-text-main tracking-tight leading-tight">Edit {type}</h2>
                  </div>
                </div>

                <form onSubmit={handleUpdate} className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  <div className="md:col-span-2">
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Contact Name</label>
                    <input
                      autoFocus
                      required
                      placeholder="e.g. Acme Corp"
                      className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                      value={editForm.name}
                      onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </div>

                  <div className="space-y-6">
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Email Address</label>
                      <input
                        type="email"
                        placeholder="email@example.com"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={editForm.email}
                        onChange={e => setEditForm({ ...editForm, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Phone Number</label>
                      <input
                        placeholder="+00 (000) 000-0000"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={editForm.phone}
                        onChange={e => setEditForm({ ...editForm, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Credit Limit</label>
                      <input
                        type="number"
                        placeholder="Ex: 5000"
                        className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner"
                        value={editForm.creditLimit}
                        onChange={e => setEditForm({ ...editForm, creditLimit: parseFloat(e.target.value) || 0 })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-text-muted block mb-2 pl-1 opacity-40">Address</label>
                    <textarea
                      placeholder="Physical or Mailing Address"
                      className="w-full bg-bg-alt border-2 border-border-subtle rounded-2xl px-5 py-4 text-base font-semibold text-text-main focus:outline-none focus:border-brand-primary transition-all shadow-inner h-full min-h-[148px] resize-none"
                      value={editForm.address}
                      onChange={e => setEditForm({ ...editForm, address: e.target.value })}
                    />
                  </div>

                  <div className="md:col-span-2 pt-6 border-t border-border-subtle/50 flex justify-end gap-4 items-center">
                    <button
                      type="submit"
                      className="bg-brand-primary text-text-contrast px-10 py-4 rounded-2xl text-[12px] font-semibold hover:opacity-95 shadow-sm cursor-pointer transition-all active:scale-95"
                    >
                      Update Contact
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Bulk Upload Preview Modal */}
      <AnimatePresence>
        {isBulkModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isImporting && setIsBulkModalOpen(false)}
              className="absolute inset-0 bg-black/70"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-bg-card border border-border-subtle rounded-2xl w-full max-w-4xl relative z-10 overflow-hidden flex flex-col max-h-[85vh] shadow-sm"
            >
              {/* Header */}
              <div className="p-6 sm:p-8 border-b border-border-subtle flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-text-main capitalize">Bulk Import {type}s Preview</h3>
                    <p className="text-xs text-text-muted">
                      Found {previewRows.length} records in file ({previewRows.filter(r => !r.hasError).length} valid to import)
                    </p>
                  </div>
                </div>

                <button
                  disabled={isImporting}
                  onClick={() => setIsBulkModalOpen(false)}
                  className="w-9 h-9 rounded-xl bg-bg-alt flex items-center justify-center text-text-muted hover:text-text-main border border-border-subtle disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Table Body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-2">
                <ScrollArrows variant="strip">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle text-text-muted text-[10px] font-semibold">
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Name</th>
                        {type === 'supplier' && <th className="py-2.5 px-3">Company</th>}
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3">Email</th>
                        <th className="py-2.5 px-3 text-right">Balance</th>
                        <th className="py-2.5 px-3 text-right">Credit Limit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/40">
                      {previewRows.map((row, idx) => (
                        <tr key={idx} className={cn("hover:bg-bg-alt/50 transition-colors", row.hasError && "bg-red-500/5")}>
                          <td className="py-2.5 px-3">
                            {row.hasError ? (
                              <span className="inline-flex items-center gap-1 text-red-500 font-semibold text-[10px]">
                                <AlertCircle className="w-3.5 h-3.5" /> Skip
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold text-[10px]">
                                <Check className="w-3.5 h-3.5" /> Valid
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-text-main">{row.name || <span className="text-red-400 italic">Empty</span>}</td>
                          {type === 'supplier' && <td className="py-2.5 px-3 text-text-muted">{row.companyName || '-'}</td>}
                          <td className="py-2.5 px-3 text-text-muted">{row.phone || '-'}</td>
                          <td className="py-2.5 px-3 text-text-muted">{row.email || '-'}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-text-main font-semibold">{row.balance ? formatCurrency(row.balance) : '-'}</td>
                          <td className="py-2.5 px-3 text-right font-mono text-text-muted">{row.creditLimit ? formatCurrency(row.creditLimit) : '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </ScrollArrows>
              </div>

              {/* Footer Actions */}
              <div className="p-6 border-t border-border-subtle bg-bg-alt/30 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-xs text-text-muted">
                  Ready to add <strong className="text-text-main font-semibold">{previewRows.filter(r => !r.hasError).length}</strong> {type}s to database.
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto">
                  <button
                    disabled={isImporting}
                    onClick={() => setIsBulkModalOpen(false)}
                    className="flex-1 sm:flex-initial px-5 py-3 rounded-xl border border-border-subtle text-text-muted hover:text-text-main font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isImporting || previewRows.filter(r => !r.hasError).length === 0}
                    onClick={confirmBulkImport}
                    className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-brand-primary text-text-contrast font-semibold text-xs hover:opacity-90 transition-all flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {isImporting ? (
                      <span>Importing...</span>
                    ) : (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Confirm & Import ({previewRows.filter(r => !r.hasError).length})</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
