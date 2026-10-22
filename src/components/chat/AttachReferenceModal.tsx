import React, { useState } from 'react';
import { 
  Paperclip, 
  X, 
  Search, 
  Receipt, 
  Box, 
  Users, 
  DollarSign, 
  Check, 
  FileText 
} from 'lucide-react';
import type { ChatMessageReference } from '../../types';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useSalesStore } from '../../store/useSalesStore';
import { useContactStore } from '../../store/useContactStore';
import { formatCurrency } from '../../lib/utils';

export default function AttachReferenceModal({
  isOpen,
  onClose,
  onSelect
}: {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (ref: ChatMessageReference) => void;
}) {
  const [tab, setTab] = useState<'product' | 'sale' | 'contact'>('product');
  const [search, setSearch] = useState('');

  const { products } = useInventoryStore();
  const { sales } = useSalesStore();
  const { contacts } = useContactStore();

  if (!isOpen) return null;

  const filteredProducts = products.filter(p => 
    !p.isDeleted && (
      p.name.toLowerCase().includes(search.toLowerCase()) || 
      p.sku.toLowerCase().includes(search.toLowerCase()) ||
      (p.barcode && p.barcode.includes(search))
    )
  ).slice(0, 10);

  const filteredSales = sales.filter(s =>
    !s.isDeleted && !s.isVoided && (
      s.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      (s.customerName && s.customerName.toLowerCase().includes(search.toLowerCase()))
    )
  ).slice(0, 10);

  const filteredContacts = contacts.filter(c =>
    !c.isDeleted && (
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone && c.phone.includes(search)) ||
      (c.companyName && c.companyName.toLowerCase().includes(search.toLowerCase()))
    )
  ).slice(0, 10);

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center p-4">
      <div 
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      <div className="relative w-full max-w-md bg-bg-card rounded-2xl border border-border-subtle p-5 shadow-2xl z-10 space-y-4 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-brand-primary" />
            <h3 className="text-sm font-bold text-text-main font-display">
              Attach Store Record
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-text-muted hover:bg-bg-alt hover:text-text-main transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Selection */}
        <div className="flex items-center gap-1 bg-bg-alt/70 p-1 rounded-xl border border-border-subtle text-xs">
          <button
            type="button"
            onClick={() => { setTab('product'); setSearch(''); }}
            className={`flex-1 py-1.5 px-2 rounded-lg font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'product' ? 'bg-bg-card text-brand-primary shadow-xs font-semibold' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Box className="w-3.5 h-3.5" /> Product SKU
          </button>
          <button
            type="button"
            onClick={() => { setTab('sale'); setSearch(''); }}
            className={`flex-1 py-1.5 px-2 rounded-lg font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'sale' ? 'bg-bg-card text-brand-primary shadow-xs font-semibold' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Receipt className="w-3.5 h-3.5" /> Invoice #
          </button>
          <button
            type="button"
            onClick={() => { setTab('contact'); setSearch(''); }}
            className={`flex-1 py-1.5 px-2 rounded-lg font-medium transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'contact' ? 'bg-bg-card text-brand-primary shadow-xs font-semibold' : 'text-text-muted hover:text-text-main'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Customer
          </button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={`Search ${tab === 'product' ? 'products by name or SKU...' : tab === 'sale' ? 'invoices by # or customer...' : 'party contacts by name...'}`}
            className="w-full pl-8 pr-3 py-2 bg-bg-alt/50 border border-border-subtle rounded-xl text-xs text-text-main focus:outline-none focus:border-brand-primary"
            autoFocus
          />
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto space-y-1.5 max-h-60 pr-1">
          {tab === 'product' && (
            filteredProducts.length > 0 ? (
              filteredProducts.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelect({
                      type: 'product',
                      id: p.id,
                      title: p.name,
                      subtitle: `SKU: ${p.sku} | In Stock: ${p.stockLevel} ${p.unit || 'pcs'}`,
                      amount: p.price
                    });
                    onClose();
                  }}
                  className="w-full p-2.5 text-left rounded-xl border border-border-subtle bg-bg-alt/30 hover:bg-brand-primary/5 hover:border-brand-primary/40 transition-colors flex items-center justify-between cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-text-main">{p.name}</p>
                    <p className="text-[11px] text-text-muted">SKU: {p.sku} • Stock: <span className={p.stockLevel <= (p.minStock || 5) ? 'text-rose-600 font-bold' : 'text-emerald-600 font-semibold'}>{p.stockLevel} {p.unit || 'units'}</span></p>
                  </div>
                  <span className="text-xs font-mono font-bold text-text-main">
                    {formatCurrency(p.price)}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-center py-6 text-xs text-text-muted">No products matching search</p>
            )
          )}

          {tab === 'sale' && (
            filteredSales.length > 0 ? (
              filteredSales.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    onSelect({
                      type: 'sale',
                      id: s.id,
                      title: `Invoice #${s.invoiceNumber}`,
                      subtitle: `Customer: ${s.customerName || 'Walk-in'} | Status: ${s.paymentStatus}`,
                      amount: s.totalAmount
                    });
                    onClose();
                  }}
                  className="w-full p-2.5 text-left rounded-xl border border-border-subtle bg-bg-alt/30 hover:bg-brand-primary/5 hover:border-brand-primary/40 transition-colors flex items-center justify-between cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-text-main">Invoice #{s.invoiceNumber}</p>
                    <p className="text-[11px] text-text-muted">Party: {s.customerName || 'Walk-in'} • Status: <span className="font-semibold text-brand-primary uppercase text-[10px]">{s.paymentStatus}</span></p>
                  </div>
                  <span className="text-xs font-mono font-bold text-emerald-600">
                    {formatCurrency(s.totalAmount)}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-center py-6 text-xs text-text-muted">No sales invoices matching search</p>
            )
          )}

          {tab === 'contact' && (
            filteredContacts.length > 0 ? (
              filteredContacts.map(c => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect({
                      type: 'contact',
                      id: c.id,
                      title: c.name,
                      subtitle: `${c.type === 'customer' ? 'Customer' : 'Supplier'} • Balance: ${formatCurrency(c.balance || 0)}`,
                      amount: c.balance
                    });
                    onClose();
                  }}
                  className="w-full p-2.5 text-left rounded-xl border border-border-subtle bg-bg-alt/30 hover:bg-brand-primary/5 hover:border-brand-primary/40 transition-colors flex items-center justify-between cursor-pointer"
                >
                  <div className="space-y-0.5">
                    <p className="text-xs font-semibold text-text-main">{c.name}</p>
                    <p className="text-[11px] text-text-muted">{c.phone || c.email || 'No phone'} • <span className="capitalize">{c.type}</span></p>
                  </div>
                  <span className={`text-xs font-mono font-bold ${(c.balance || 0) > 0 ? 'text-emerald-600' : (c.balance || 0) < 0 ? 'text-rose-600' : 'text-text-muted'}`}>
                    {formatCurrency(c.balance || 0)}
                  </span>
                </button>
              ))
            ) : (
              <p className="text-center py-6 text-xs text-text-muted">No contacts matching search</p>
            )
          )}
        </div>
      </div>
    </div>
  );
}
