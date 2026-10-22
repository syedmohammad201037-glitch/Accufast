import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useContactStore } from '../../store/useContactStore';
import { useAuthStore } from '../../store/useAuthStore';
import { useSalesStore } from '../../store/useSalesStore';
import { usePurchaseStore } from '../../store/usePurchaseStore';
import { formatCurrency, toDate, cn } from '../../lib/utils';
import { Download, Printer, User, Database } from 'lucide-react';
import { format } from 'date-fns';

import ScrollArrows from '../../components/ScrollArrows';
export default function ContactStatement() {
  const { contactId } = useParams();
  const { tenant } = useAuthStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { entries, subscribeEntries } = useAccountingStore();
  const { sales, subscribeSales } = useSalesStore();
  const { purchases, subscribePurchases } = usePurchaseStore();

  useEffect(() => {
    if (tenant?.id) {
      const unsubContacts = subscribeContacts(tenant.id);
      const unsubEntries = subscribeEntries(tenant.id);
      const unsubSales = subscribeSales(tenant.id);
      const unsubPurchases = subscribePurchases(tenant.id);
      return () => {
        unsubContacts();
        unsubEntries();
        unsubSales();
        unsubPurchases();
      };
    }
  }, [tenant?.id, subscribeContacts, subscribeEntries, subscribeSales, subscribePurchases]);

  const contact = contacts.find(c => c.id === contactId);

  const statementLines = useMemo(() => {
    const lines: any[] = [];
    if (!contact) return [];

    const isCustomer = contact.type === 'customer';
    const openingVal = Number(isCustomer ? (contact.openingReceivable ?? contact.balance ?? 0) : (contact.openingPayable ?? contact.balance ?? 0));

    // Initial opening balance row if non-zero
    if (openingVal !== 0) {
      lines.push({
        id: 'opening-bal',
        date: new Date(contact.createdAt?.toDate ? contact.createdAt.toDate() : (contact.createdAt || '2024-01-01')),
        reference: 'OPENING',
        description: isCustomer ? 'OPENING RECEIVABLE BALANCE' : 'OPENING PAYABLE BALANCE',
        debit: isCustomer ? Math.max(0, openingVal) : 0,
        credit: !isCustomer ? Math.max(0, openingVal) : 0
      });
    }

    if (isCustomer) {
      const customerSales = sales.filter(s => s.customerId === contact.id && !s.isVoided && !s.isDeleted);
      customerSales.forEach(s => {
        const saleDate = toDate(s.date);
        lines.push({
          id: `${s.id}-inv`,
          date: saleDate,
          reference: s.invoiceNumber,
          description: `INVOICE SALE ${s.invoiceNumber}`,
          debit: s.totalAmount,
          credit: 0
        });

        const paidAmount = s.totalPaid || (s.paymentStatus === 'paid' ? s.totalAmount : 0);
        if (paidAmount > 0) {
          lines.push({
            id: `${s.id}-pay`,
            date: saleDate,
            reference: `REC-${s.invoiceNumber}`,
            description: `PAYMENT RECEIVED FOR ${s.invoiceNumber}`,
            debit: 0,
            credit: paidAmount
          });
        }
      });
    } else {
      const supplierPurchases = purchases.filter(p => p.supplierId === contact.id && !p.isVoided && !p.isDeleted);
      supplierPurchases.forEach(p => {
        const purchaseDate = toDate(p.date);
        lines.push({
          id: `${p.id}-bill`,
          date: purchaseDate,
          reference: p.billNumber,
          description: `SUPPLIER BILL ${p.billNumber}`,
          debit: 0,
          credit: p.totalAmount
        });

        const paidAmount = p.totalPaid || (p.paymentStatus === 'paid' ? p.totalAmount : 0);
        if (paidAmount > 0) {
          lines.push({
            id: `${p.id}-pay`,
            date: purchaseDate,
            reference: `PMT-${p.billNumber}`,
            description: `PAYMENT TO SUPPLIER FOR ${p.billNumber}`,
            debit: paidAmount,
            credit: 0
          });
        }
      });
    }

    lines.sort((a, b) => a.date.getTime() - b.date.getTime());

    let running = 0;
    return lines.map(line => {
      if (isCustomer) {
        running += (line.debit - line.credit);
      } else {
        running += (line.credit - line.debit);
      }
      return { ...line, runningBalance: running };
    });
  }, [sales, purchases, contact]);

  const effectiveBalance = useMemo(() => {
    if (!contact) return 0;
    if (statementLines.length > 0) {
      return statementLines[statementLines.length - 1].runningBalance;
    }
    const isCustomer = contact.type === 'customer';
    return Number(isCustomer ? (contact.openingReceivable ?? contact.balance ?? 0) : (contact.openingPayable ?? contact.balance ?? 0));
  }, [contact, statementLines]);

  const totalAmountGoods = useMemo(() => {
    if (!contact) return 0;
    if (contact.type === 'customer') {
      return sales.filter(s => s.customerId === contact.id && !s.isVoided && !s.isDeleted).reduce((sum, s) => sum + s.totalAmount, 0);
    } else {
      return purchases.filter(p => p.supplierId === contact.id && !p.isVoided && !p.isDeleted).reduce((sum, p) => sum + p.totalAmount, 0);
    }
  }, [sales, purchases, contact]);

  return (
    <div className="px-4 sm:px-12 py-8 sm:py-12 max-w-7xl mx-auto bg-bg-card min-h-screen animate-in fade-in duration-1000 pb-40">
      <div className="flex flex-col lg:flex-row justify-between items-start mb-16 border-b-4 border-text-main pb-12 gap-10">
        <div className="flex items-center gap-8">
          <div className="w-24 h-24 bg-bg-alt rounded-[32px] flex items-center justify-center border-2 border-border-subtle shadow-inner group hover:rotate-6 hover:border-brand-primary transition-all">
            <User className="text-brand-primary opacity-40 w-12 h-12 group-hover:scale-110 transition-transform" />
          </div>
          <div className="space-y-3">
             <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full bg-brand-primary animate-pulse" />
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-primary">Account Status: Active</span>
             </div>
             <h1 className="text-5xl font-bold text-text-main tracking-tighter uppercase italic drop-shadow-sm leading-none">
               {contact?.name || 'Statement'}
             </h1>
             <div className="flex items-center gap-4 text-text-muted text-[11px] font-bold uppercase tracking-[0.2em] italic opacity-60 ml-1">
                Statement of Accounts <span className="opacity-20">•</span> {contact?.type === 'customer' ? 'Receivable' : 'Payable'}
             </div>
          </div>
        </div>

        <div className="flex gap-4 print:hidden">
          <button onClick={() => window.print()} className="w-14 h-14 bg-bg-alt rounded-[20px] flex items-center justify-center hover:bg-brand-primary hover:text-bg-main border-2 border-border-subtle transition-all shadow-xl active:scale-95">
            <Printer className="w-6 h-6" />
          </button>
          <button className="bg-text-main text-bg-card px-10 py-5 rounded-[24px] font-bold uppercase tracking-[0.2em] italic text-[11px] flex items-center gap-4 hover:bg-brand-primary hover:text-bg-main hover:shadow-brand-primary/40 transition-all shadow-2xl active:scale-95 group">
            <Download className="w-5 h-5 group-hover:translate-y-1 transition-transform" />
            Export Statement
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 mb-20">
        <div className="space-y-6">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
             <div className="w-6 h-1 bg-brand-primary rounded-full" />
             <h3 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] italic opacity-60">Contact Information</h3>
          </div>
          <div className="bg-bg-alt/50 p-10 rounded-[40px] border-2 border-border-subtle shadow-inner space-y-4">
            <p className="text-2xl font-bold text-text-main italic uppercase tracking-tight leading-none">{contact?.name}</p>
            <div className="space-y-2 opacity-60">
               <p className="text-sm text-text-muted font-bold italic tracking-wide">{contact?.email}</p>
               <p className="text-sm text-text-muted font-bold italic tracking-wide">{contact?.phone}</p>
               <div className="mt-6 pt-6 border-t border-border-subtle/50">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-text-muted/40 mb-2">Address</p>
                  <p className="text-sm text-text-muted font-bold italic tracking-tight">{contact?.address}</p>
               </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="flex items-center gap-3 border-b border-border-subtle pb-4">
             <div className="w-6 h-1 bg-brand-rose rounded-full" />
             <h3 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] italic flex justify-between w-full opacity-60">
               Balance Summary
             </h3>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="relative bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                  {contact?.type === 'customer' ? 'Account Receivable' : 'Account Payable'}
                </span>
                <span className={cn(
                  "px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider font-mono shrink-0",
                  effectiveBalance > 0 ? "bg-amber-500/10 text-amber-600 border border-amber-500/20" : "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                )}>
                  {effectiveBalance > 0 ? 'Outstanding Due' : 'Settled / Zero'}
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-text-main break-words">
                  {formatCurrency(effectiveBalance, tenant?.currency || 'USD')}
                </div>
                <p className="text-[11px] text-text-muted font-medium">
                  {contact?.type === 'customer' ? 'Net balance receivable from customer' : 'Net balance payable to supplier/vendor'}
                </p>
              </div>
            </div>

            <div className="relative bg-bg-card border border-border-subtle p-5 rounded-2xl shadow-xs flex flex-col justify-between space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-text-muted uppercase tracking-wider">
                  {contact?.type === 'customer' ? 'Total Goods Purchased' : 'Total Supplies Volume'}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider font-mono bg-brand-primary/10 text-brand-primary border border-brand-primary/20 shrink-0">
                  Lifetime
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-2xl sm:text-3xl font-bold font-mono tracking-tight text-brand-primary break-words">
                  {formatCurrency(totalAmountGoods, tenant?.currency || 'USD')}
                </div>
                <p className="text-[11px] text-text-muted font-medium">
                  Cumulative billed volume across transactions
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-bg-alt text-text-muted uppercase font-semibold text-[11px] tracking-wider border-b border-border-subtle">
                <th className="px-6 py-4 text-left">Date & Time</th>
                <th className="px-6 py-4 text-left">Reference</th>
                <th className="px-6 py-4 text-left">Description</th>
                <th className="px-6 py-4 text-right">Debit</th>
                <th className="px-6 py-4 text-right">Credit</th>
                <th className="px-6 py-4 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle text-xs font-mono">
              {statementLines.map(line => (
                <tr key={line.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="px-6 py-3.5 text-left text-text-muted">
                    {format(line.date, 'yyyy-MM-dd HH:mm')}
                  </td>
                  <td className="px-6 py-3.5 text-left font-bold text-text-main">
                    {line.ref}
                  </td>
                  <td className="px-6 py-3.5 text-left text-text-main font-sans">
                    {line.description}
                  </td>
                  <td className="px-6 py-3.5 text-right font-medium text-text-main">
                    {line.debit ? formatCurrency(line.debit, tenant?.currency || 'USD') : '-'}
                  </td>
                  <td className="px-6 py-3.5 text-right font-medium text-emerald-600">
                    {line.credit ? formatCurrency(line.credit, tenant?.currency || 'USD') : '-'}
                  </td>
                  <td className="px-6 py-3.5 text-right font-bold text-text-main">
                    {formatCurrency(line.runningBalance, tenant?.currency || 'USD')}
                  </td>
                </tr>
              ))}
              {statementLines.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-40 text-center">
                     <div className="flex flex-col items-center gap-8 opacity-20">
                        <Database className="w-16 h-16 text-brand-primary animate-pulse" />
                        <div className="space-y-2">
                          <p className="text-2xl font-bold text-text-muted uppercase tracking-[0.2em] italic">No Transactions</p>
                          <p className="text-[10px] font-bold text-text-muted uppercase tracking-[0.1em] italic">No transaction history found for this contact.</p>
                        </div>
                     </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </ScrollArrows>
      </div>
    </div>
  );
}
