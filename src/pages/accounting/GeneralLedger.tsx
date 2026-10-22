import React, { useState, useEffect, useMemo } from 'react';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useAuthStore } from '../../store/useAuthStore';
import { formatCurrency, cn, toDate } from '../../lib/utils';
import { isCashAccount, isBankAccount, getAccountDisplayName } from '../../lib/account-utils';
import { exportToCSV } from '../../lib/export-utils';
import { Search, Filter, ArrowUpDown, Calendar, Download, CheckCircle2 } from 'lucide-react';
import { format } from 'date-fns';

import ScrollArrows from '../../components/ScrollArrows';
interface GeneralLedgerProps {
  type?: 'all' | 'cash' | 'bank';
  title?: string;
}

export default function GeneralLedger({ type = 'all', title = 'General Ledger' }: GeneralLedgerProps) {
  const { tenant } = useAuthStore();
  const { accounts, entries, subscribeAccounts, subscribeEntries } = useAccountingStore();
  
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAccount, setSelectedAccount] = useState<string>('all');
  const [dateRange, setDateRange] = useState({ start: '', end: '' });

  useEffect(() => {
    if (tenant?.id) {
      subscribeAccounts(tenant.id);
      subscribeEntries(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts, subscribeEntries]);

  const filteredAccounts = useMemo(() => {
    if (type === 'cash') return accounts.filter(a => isCashAccount(a));
    if (type === 'bank') return accounts.filter(a => isBankAccount(a));
    return accounts;
  }, [accounts, type]);

  const ledgerData = useMemo(() => {
    // Combine journal entries and other transactions into a unified ledger view
    const ledgerEntries: any[] = [];

    entries.forEach(je => {
      // ONLY show posted and non-voided transactions in the general ledger
      if (je.status !== 'posted' || je.isVoided) return;

      je.lines.forEach(line => {
        ledgerEntries.push({
          date: je.date,
          reference: je.reference,
          description: je.description,
          accountId: line.accountId,
          debit: line.debit,
          credit: line.credit,
          type: 'Journal'
        });
      });
    });

    return ledgerEntries
      .filter(e => {
        const matchesAccount = selectedAccount === 'all' 
          ? filteredAccounts.some(fa => fa.id === e.accountId)
          : e.accountId === selectedAccount;
        
        const matchesSearch = e.description.toLowerCase().includes(searchTerm.toLowerCase()) || 
                             e.reference.toLowerCase().includes(searchTerm.toLowerCase());
        
        let matchesDate = true;
        if (e.date) {
          const entryDate = toDate(e.date);
          if (dateRange.start) {
            const startDate = new Date(dateRange.start);
            startDate.setHours(0, 0, 0, 0);
            if (entryDate < startDate) matchesDate = false;
          }
          if (dateRange.end) {
            const endDate = new Date(dateRange.end);
            endDate.setHours(23, 59, 59, 999);
            if (entryDate > endDate) matchesDate = false;
          }
        }
        
        return matchesAccount && matchesSearch && matchesDate;
      })
      .sort((a, b) => {
        const dateA = a.date ? toDate(a.date).getTime() : 0;
        const dateB = b.date ? toDate(b.date).getTime() : 0;
        return dateB - dateA;
      });
  }, [entries, selectedAccount, filteredAccounts, searchTerm, dateRange]);

  const summaryMetrics = useMemo(() => {
    let totalDebit = 0;
    let totalCredit = 0;
    ledgerData.forEach(item => {
      totalDebit += Number(item.debit) || 0;
      totalCredit += Number(item.credit) || 0;
    });
    return {
      totalDebit,
      totalCredit,
      netDifference: totalDebit - totalCredit,
      count: ledgerData.length
    };
  }, [ledgerData]);

  return (
    <div className="animate-in fade-in duration-500 pb-32">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
            {title}
          </h1>
          <p className="text-xs text-text-muted mt-0.5">
            Audit trail and ledger entries for financial verification and reporting.
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          <button 
            onClick={() => {
              const exportRows = ledgerData.map(e => {
                const acc = accounts.find(a => a.id === e.accountId || a.code === e.accountId);
                const dateVal = toDate(e.date);
                return {
                  Date: dateVal ? format(dateVal, 'yyyy-MM-dd HH:mm:ss') : '',
                  Reference: e.reference || '',
                  AccountCode: acc?.code || e.accountId || '',
                  AccountName: acc?.name || getAccountDisplayName(e.accountId, accounts),
                  Description: e.description || '',
                  Debit: e.debit || 0,
                  Credit: e.credit || 0
                };
              });
              exportToCSV(exportRows, `${title.replace(/\s+/g, '_')}_Extract`);
            }}
            className="px-4 py-2 bg-bg-alt border border-border-subtle hover:bg-bg-card text-text-main rounded-xl text-xs font-semibold transition-all flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-brand-primary" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Debits</span>
              <div className="p-1.5 bg-blue-500/10 text-blue-600 rounded-lg shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(summaryMetrics.totalDebit, tenant?.currency || 'USD')}
            >
              {formatCurrency(summaryMetrics.totalDebit, tenant?.currency || 'USD')}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Inflows & asset additions</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Credits</span>
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5 rotate-180" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(summaryMetrics.totalCredit, tenant?.currency || 'USD')}
            >
              {formatCurrency(summaryMetrics.totalCredit, tenant?.currency || 'USD')}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Outflows & deductions</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Net Movement</span>
              <div className="p-1.5 bg-purple-500/10 text-purple-600 rounded-lg shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className={cn(
                "text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight tabular-nums truncate block",
                summaryMetrics.netDifference >= 0 ? "text-emerald-600" : "text-rose-600"
              )}
              title={formatCurrency(summaryMetrics.netDifference, tenant?.currency || 'USD')}
            >
              {formatCurrency(summaryMetrics.netDifference, tenant?.currency || 'USD')}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Net change balance</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Ledger Entries</span>
              <div className="p-1.5 bg-amber-500/10 text-amber-600 rounded-lg shrink-0">
                <Filter className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block">
              {summaryMetrics.count} <span className="text-xs font-normal text-text-muted">lines</span>
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Filtered journal lines</span>
        </div>
      </div>
 
      <div className="card-minimal overflow-hidden mb-8">
        <div className="p-6 border-b border-border-subtle flex flex-wrap items-center gap-4 bg-bg-alt/30">
          <div className="relative flex-1 min-w-[260px] group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted group-focus-within:text-brand-primary transition-colors" />
            <input 
              className="w-full bg-bg-card border border-border-subtle rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-brand-primary transition-all text-text-main placeholder:text-text-muted/60 tracking-normal"
              placeholder="Search by bill number, note, party name or details..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
            />
          </div>
 
          <div className="relative min-w-[240px]">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-muted" />
            <select 
              className="w-full bg-bg-card border border-border-subtle rounded-xl pl-9 pr-8 py-2.5 text-xs font-bold focus:outline-none focus:border-brand-primary appearance-none transition-all text-text-main cursor-pointer tracking-wider"
              value={selectedAccount}
              onChange={e => setSelectedAccount(e.target.value)}
            >
              <option value="all">ALL ACCOUNTS & CATEGORIES</option>
              {filteredAccounts.map(a => (
                <option key={a.id} value={a.id}>{a.code} — {a.name.toUpperCase()}</option>
              ))}
            </select>
          </div>
 
          <div className="flex items-center gap-3 bg-bg-card border border-border-subtle rounded-xl px-4 py-2.5">
            <Calendar className="w-4 h-4 text-brand-primary" />
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
              <input 
                type="date" 
                className="bg-transparent border-none p-0 focus:ring-0 text-text-main cursor-pointer text-xs" 
                value={dateRange.start}
                onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))}
              />
              <span className="opacity-40">TO</span>
              <input 
                type="date" 
                className="bg-transparent border-none p-0 focus:ring-0 text-text-main cursor-pointer text-xs" 
                value={dateRange.end}
                onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))}
              />
            </div>
          </div>
        </div>
 
        <ScrollArrows variant="strip">
          <table className="w-full border-collapse">
            <thead>
              <tr className="bg-bg-alt/50 border-b border-border-subtle text-text-muted">
                <th className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider">DATE</th>
                <th className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider">REFERENCE</th>
                <th className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider">ACCOUNT</th>
                <th className="px-6 py-4 text-left text-xs font-bold uppercase tracking-wider">DESCRIPTION / MEMO</th>
                <th className="px-6 py-4 text-right text-xs font-bold uppercase tracking-wider">DEBIT</th>
                <th className="px-6 py-4 text-right text-xs font-bold uppercase tracking-wider">CREDIT</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle/20 font-mono">
              {ledgerData.map((entry, idx) => {
                const account = accounts.find(a => a.id === entry.accountId || a.code === entry.accountId);
                const displayName = account?.name || getAccountDisplayName(entry.accountId, accounts);
                const displayCode = account?.code || entry.accountId;
                return (
                  <tr key={idx} className="hover:bg-bg-alt/50 transition-colors group">
                    <td className="px-6 py-4">
                      <span className="text-xs font-bold text-text-muted tracking-tight">
                        {entry.date ? format(toDate(entry.date), 'dd.MM.yyyy') : '--. --. ----'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="inline-block whitespace-nowrap px-2.5 py-1 bg-bg-alt border border-border-subtle text-text-main rounded text-[10px] font-bold uppercase tracking-tight">
                        {entry.reference}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-xs font-bold text-text-main group-hover:text-brand-primary transition-colors uppercase leading-tight tracking-tight">{displayName}</p>
                        <p className="text-[9px] text-text-muted font-bold tracking-widest mt-0.5 uppercase">{displayCode}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4 max-w-xs">
                      <p className="text-xs text-text-muted font-bold uppercase leading-relaxed truncate">{entry.description}</p>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {entry.debit > 0 ? (
                        <span className="text-xs font-bold text-text-main font-mono">
                          {formatCurrency(entry.debit, tenant?.currency || 'USD')}
                        </span>
                      ) : (
                        <span className="text-xs text-text-muted/20">-</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {entry.credit > 0 ? (
                        <span className="text-xs font-bold text-brand-emerald font-mono">
                          {formatCurrency(entry.credit, tenant?.currency || 'USD')}
                        </span>
                      ) : (
                        <span className="text-xs text-text-muted/20">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          
          {ledgerData.length === 0 && (
            <div className="py-40 text-center bg-bg-alt/10">
               <div className="inline-flex flex-col items-center gap-6">
                 <Search className="w-16 h-16 text-text-muted opacity-10 stroke-[1]" />
                 <div>
                    <p className="text-3xl font-bold text-text-muted uppercase tracking-widest opacity-20">NO_DATA_STREAM</p>
                    <p className="text-[11px] font-bold text-text-muted uppercase tracking-wider mt-4 opacity-40">Query parameters yielded zero transactional results</p>
                 </div>
               </div>
            </div>
          )}
        </ScrollArrows>
 
        <div className="p-10 border-t-2 border-text-main bg-bg-alt/30 flex flex-col md:flex-row justify-between items-center gap-10">
           <div className="flex gap-16">
              <div className="space-y-1">
                 <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">Editing Status</p>
                 <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-brand-emerald" />
                    <span className="text-sm font-bold text-text-main uppercase tracking-wider">OPEN</span>
                 </div>
              </div>
              <div className="space-y-1">
                 <p className="text-[10px] font-bold text-text-muted uppercase tracking-widest">System Version</p>
                 <span className="text-sm font-bold text-brand-primary uppercase font-mono tracking-tight">V4.2</span>
              </div>
           </div>
           <div className="text-[10px] font-bold text-text-muted uppercase tracking-widest opacity-30">
              Company ID: {tenant?.id?.slice(0, 24).toUpperCase()}
           </div>
        </div>
      </div>
    </div>
  );
}
