import React, { useState, useEffect, useMemo } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useUIStore } from '../store/useUIStore';
import { formatCurrency } from '../lib/utils';
import { isBankAccount } from '../lib/account-utils';
import { AccountType } from '../types';
import type { Account } from '../types';
import { db } from '../lib/firebase';
import { collection, doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { rebuildAccountBalances } from '../lib/accounting-engine';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { Scale, Lock, RefreshCw, X, ShieldAlert, CheckCircle2, DollarSign, Briefcase, Layers, AlertCircle, FileText } from 'lucide-react';

interface OpeningBalanceAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function OpeningBalanceAdjustmentModal({ isOpen, onClose }: OpeningBalanceAdjustmentModalProps) {
  const { tenant, user } = useAuthStore();
  const { accounts, entries, ensureMandatoryAccounts, subscribeAccounts, subscribeEntries } = useAccountingStore();
  const { addToast } = useUIStore();

  const [isSaving, setIsSaving] = useState(false);
  const [memo, setMemo] = useState('Controlled Opening Balance Adjustment');

  // Input states for opening balances
  const [cashBalance, setCashBalance] = useState<number>(0);
  const [openingInventoryBalance, setOpeningInventoryBalance] = useState<number>(0);
  const [receivablesBalance, setReceivablesBalance] = useState<number>(0);
  const [payablesBalance, setPayablesBalance] = useState<number>(0);
  const [customAssetBalances, setCustomAssetBalances] = useState<Record<string, number>>({});
  const [bankBalances, setBankBalances] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!tenant?.id) return;
    const unsubAcc = subscribeAccounts(tenant.id);
    const unsubEnt = subscribeEntries(tenant.id);
    ensureMandatoryAccounts(tenant.id);
    return () => {
      unsubAcc();
      unsubEnt();
    };
  }, [tenant?.id, ensureMandatoryAccounts, subscribeAccounts, subscribeEntries]);

  // Check if accounting transactions exist (locking opening balance edits)
  const hasRecordedTransactions = useMemo(() => {
    return entries.some(e => 
      e.status === 'posted' && 
      e.reference !== 'OPENING_BALANCE' && 
      e.reference !== 'OPENING_BALANCE_ADJUSTMENT' && 
      e.reference !== 'INITIAL_SETUP' &&
      !e.description?.toLowerCase().includes('opening balance')
    );
  }, [entries]);

  // Load existing account balances into form state when modal opens
  useEffect(() => {
    if (!isOpen || !accounts.length) return;

    const cashAcc = accounts.find(a => a.code === '1001' || a.name.toLowerCase() === 'cash in hand') || accounts.find(a => a.name.toLowerCase().includes('cash'));
    const openInvAcc = accounts.find(a => a.code === '1210' || a.name.toLowerCase().includes('opening inventory')) || accounts.find(a => a.code === '1200' || a.name.toLowerCase().includes('inventory'));
    const arAcc = accounts.find(a => a.code === '1100' || a.name.toLowerCase().includes('receivable'));
    const apAcc = accounts.find(a => a.code === '2000' || a.name.toLowerCase().includes('payable'));

    if (cashAcc) setCashBalance(cashAcc.balance || 0);
    if (openInvAcc) setOpeningInventoryBalance(openInvAcc.balance || 0);
    if (arAcc) setReceivablesBalance(arAcc.balance || 0);
    if (apAcc) setPayablesBalance(apAcc.balance || 0);

    const bBalances: Record<string, number> = {};
    const customAssets: Record<string, number> = {};

    accounts.forEach(a => {
      if (a.type === 'asset') {
        if (isBankAccount(a)) {
          bBalances[a.id] = a.balance || 0;
        } else if (!['1001', '1100', '1200', '1210'].includes(a.code) && !a.name.toLowerCase().includes('cash')) {
          customAssets[a.id] = a.balance || 0;
        }
      }
    });

    setBankBalances(bBalances);
    setCustomAssetBalances(customAssets);
  }, [isOpen, accounts]);

  if (!isOpen) return null;

  const totalBankBalances = Object.values(bankBalances).reduce((s, v) => s + (Number(v) || 0), 0);
  const totalCustomAssets = Object.values(customAssetBalances).reduce((s, v) => s + (Number(v) || 0), 0);

  const totalAssets = Number(cashBalance || 0) + Number(openingInventoryBalance || 0) + Number(receivablesBalance || 0) + totalBankBalances + totalCustomAssets;
  const totalLiabilities = Number(payablesBalance || 0);
  const calculatedEquityOffset = Number((totalAssets - totalLiabilities).toFixed(2));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;

    if (hasRecordedTransactions) {
      addToast("Opening balances are locked because financial transactions have already been posted. Please use Journal Entries or Stock Adjustments.", "error");
      return;
    }

    setIsSaving(true);
    try {
      await ensureMandatoryAccounts(tenant.id);

      const cashAcc = accounts.find(a => a.code === '1001') || accounts.find(a => a.name.toLowerCase().includes('cash'));
      const openInvAcc = accounts.find(a => a.code === '1210') || accounts.find(a => a.name.toLowerCase().includes('opening inventory')) || accounts.find(a => a.code === '1200' || a.name.toLowerCase().includes('inventory'));
      const arAcc = accounts.find(a => a.code === '1100') || accounts.find(a => a.name.toLowerCase().includes('receivable'));
      const apAcc = accounts.find(a => a.code === '2000') || accounts.find(a => a.name.toLowerCase().includes('payable'));
      const openEquityAcc = accounts.find(a => a.code === '3010') || accounts.find(a => a.name.toLowerCase().includes('opening balance equity')) || accounts.find(a => a.type === 'equity');

      if (!openEquityAcc) {
        throw new Error("Opening Balance Equity account could not be found.");
      }

      const journalLines: any[] = [];

      if (Number(cashBalance) > 0 && cashAcc) {
        journalLines.push({ accountId: cashAcc.id, accountName: cashAcc.name, debit: Number(cashBalance), credit: 0, description: 'Adjusted Opening Cash' });
      }

      if (Number(openingInventoryBalance) > 0 && openInvAcc) {
        journalLines.push({ accountId: openInvAcc.id, accountName: openInvAcc.name, debit: Number(openingInventoryBalance), credit: 0, description: 'Adjusted Opening Inventory Asset' });
      }

      if (Number(receivablesBalance) > 0 && arAcc) {
        journalLines.push({ accountId: arAcc.id, accountName: arAcc.name, debit: Number(receivablesBalance), credit: 0, description: 'Adjusted Opening Receivables' });
      }

      Object.entries(bankBalances).forEach(([accId, bal]) => {
        if (Number(bal) > 0) {
          const acc = accounts.find(a => a.id === accId);
          if (acc) {
            journalLines.push({ accountId: acc.id, accountName: acc.name, debit: Number(bal), credit: 0, description: 'Adjusted Opening Bank Balance' });
          }
        }
      });

      Object.entries(customAssetBalances).forEach(([accId, bal]) => {
        if (Number(bal) > 0) {
          const acc = accounts.find(a => a.id === accId);
          if (acc) {
            journalLines.push({ accountId: acc.id, accountName: acc.name, debit: Number(bal), credit: 0, description: 'Adjusted Opening Asset Balance' });
          }
        }
      });

      if (Number(payablesBalance) > 0 && apAcc) {
        journalLines.push({ accountId: apAcc.id, accountName: apAcc.name, debit: 0, credit: Number(payablesBalance), description: 'Adjusted Opening Payables' });
      }

      if (calculatedEquityOffset !== 0) {
        if (calculatedEquityOffset > 0) {
          journalLines.push({ accountId: openEquityAcc.id, accountName: openEquityAcc.name, debit: 0, credit: calculatedEquityOffset, description: 'Opening Equity Offset Balancing Line' });
        } else {
          journalLines.push({ accountId: openEquityAcc.id, accountName: openEquityAcc.name, debit: Math.abs(calculatedEquityOffset), credit: 0, description: 'Opening Equity Offset Balancing Line' });
        }
      }

      if (journalLines.length === 0) {
        addToast("No opening balances provided to post.", "info");
        setIsSaving(false);
        return;
      }

      const totDebit = journalLines.reduce((s, l) => s + (l.debit || 0), 0);
      const totCredit = journalLines.reduce((s, l) => s + (l.credit || 0), 0);

      const entryRef = doc(collection(db, `tenants/${tenant.id}/journalEntries`));
      await setDoc(entryRef, {
        id: entryRef.id,
        entryNumber: `OBA-${Date.now().toString().slice(-6)}`,
        reference: 'OPENING_BALANCE_ADJUSTMENT',
        date: new Date().toISOString(),
        description: memo || 'Controlled Opening Balance Adjustment',
        lines: journalLines,
        totalDebit: totDebit,
        totalCredit: totCredit,
        status: 'posted',
        isPosted: true,
        createdBy: user?.email || 'admin',
        createdAt: serverTimestamp()
      });

      await rebuildAccountBalances(tenant.id);

      addToast("Controlled Opening Balance Adjustment posted successfully!", "success");
      onClose();
    } catch (err: any) {
      console.error("Error updating opening balances:", err);
      handleFirestoreError(err, OperationType.WRITE, `tenants/${tenant.id}/journalEntries`);
    } finally {
      setIsSaving(false);
    }
  };

  const currency = tenant?.currency || 'USD';

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl space-y-6">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border-subtle pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-brand-primary/10 text-brand-primary rounded-xl">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-text-main">Opening balances</h3>
                {hasRecordedTransactions && (
                  <span className="inline-flex items-center gap-1 bg-amber-500/15 text-amber-700 px-2 py-0.5 rounded text-[10px] font-semibold border border-amber-500/30">
                    <Lock className="w-3 h-3" /> Locked
                  </span>
                )}
              </div>
              <p className="text-xs text-text-muted mt-0.5">Setup baseline financial balances & equity alignment</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-text-muted hover:text-text-main hover:bg-bg-alt rounded-lg transition-all cursor-pointer font-bold"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {hasRecordedTransactions ? (
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3 text-amber-700">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h4 className="text-xs font-semibold">Opening balances are locked</h4>
              <p className="text-xs leading-relaxed">
                Financial transactions (sales, purchases, payments, or receipts) have been recorded for your company. Modifying original opening balances directly is locked to preserve double-entry audit integrity.
              </p>
              <div className="pt-2 flex flex-wrap gap-2">
                <a
                  href="/app/accounting/journal-entries"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 transition-colors"
                >
                  <FileText className="w-3.5 h-3.5" /> Create journal entry
                </a>
                <a
                  href="/app/inventory"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-bg-card border border-amber-500/40 text-text-main rounded-lg text-xs font-medium hover:bg-bg-alt transition-colors"
                >
                  Stock adjustment
                </a>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex items-start gap-3 text-blue-700">
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              Opening balances reflect the starting financial position of your business before transactions begin. All entries generate double-entry lines balancing against <strong>Opening balance equity</strong>.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Adjustment Reason */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-muted block">Adjustment memo / reference</label>
            <input
              type="text"
              required
              disabled={hasRecordedTransactions}
              value={memo}
              onChange={e => setMemo(e.target.value)}
              placeholder="e.g. FY start audit balance alignment"
              className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2.5 text-xs text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
            />
          </div>

          {/* Section: Asset Opening Balances */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-semibold text-text-main">Asset opening balances</h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-muted block">Cash in hand ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasRecordedTransactions}
                  value={cashBalance}
                  onChange={e => setCashBalance(parseFloat(e.target.value) || 0)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-emerald-600 block">
                  Opening inventory asset ({currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasRecordedTransactions}
                  value={openingInventoryBalance}
                  onChange={e => setOpeningInventoryBalance(parseFloat(e.target.value) || 0)}
                  className="w-full bg-bg-alt border border-emerald-500/30 rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-emerald-500 disabled:opacity-60 disabled:cursor-not-allowed"
                />
                <span className="text-[10px] text-text-muted block">Account 1210 (Opening stock asset)</span>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-muted block">Accounts receivable (Customer balances) ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasRecordedTransactions}
                  value={receivablesBalance}
                  onChange={e => setReceivablesBalance(parseFloat(e.target.value) || 0)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>

              {Object.entries(bankBalances).map(([accId, bal]) => {
                const acc = accounts.find(a => a.id === accId);
                return (
                  <div key={accId} className="space-y-1.5">
                    <label className="text-xs font-semibold text-text-muted block">
                      {acc?.name || 'Bank account'} ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={hasRecordedTransactions}
                      value={bal}
                      onChange={e => setBankBalances(prev => ({ ...prev, [accId]: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                );
              })}

              {Object.entries(customAssetBalances).map(([accId, bal]) => {
                const acc = accounts.find(a => a.id === accId);
                return (
                  <div key={accId} className="space-y-1.5">
                    <label className="text-xs font-semibold text-text-muted block">
                      {acc?.name || 'Fixed / custom asset'} ({currency})
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      disabled={hasRecordedTransactions}
                      value={bal}
                      onChange={e => setCustomAssetBalances(prev => ({ ...prev, [accId]: parseFloat(e.target.value) || 0 }))}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Section: Liability Opening Balances */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 border-b border-border-subtle pb-2">
              <Briefcase className="w-4 h-4 text-rose-500" />
              <h4 className="text-xs font-semibold text-text-main">Liability opening balances</h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-text-muted block">Accounts payable (Supplier balances) ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  disabled={hasRecordedTransactions}
                  value={payablesBalance}
                  onChange={e => setPayablesBalance(parseFloat(e.target.value) || 0)}
                  className="w-full bg-bg-alt border border-border-subtle rounded-xl px-4 py-2 text-xs font-mono text-text-main focus:outline-none focus:border-brand-primary disabled:opacity-60 disabled:cursor-not-allowed"
                />
              </div>
            </div>
          </div>

          {/* Realtime Reconciliation Balance Card */}
          <div className="bg-bg-alt border border-border-subtle rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-text-main">
              <span className="text-text-muted">Total assets:</span>
              <span className="text-emerald-600 font-mono font-semibold">{formatCurrency(totalAssets, currency)}</span>
            </div>
            <div className="flex items-center justify-between text-xs font-medium text-text-main">
              <span className="text-text-muted">Total liabilities:</span>
              <span className="text-rose-500 font-mono font-semibold">{formatCurrency(totalLiabilities, currency)}</span>
            </div>
            <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-xs font-semibold">
              <span className="text-brand-primary flex items-center gap-1.5">
                <Layers className="w-4 h-4" /> Calculated opening equity:
              </span>
              <span className="text-brand-primary font-mono text-sm">{formatCurrency(calculatedEquityOffset, currency)}</span>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 bg-bg-alt border border-border-subtle rounded-xl text-xs font-semibold text-text-muted hover:text-text-main transition-all cursor-pointer"
            >
              Close
            </button>
            {!hasRecordedTransactions && (
              <button
                type="submit"
                disabled={isSaving}
                className="flex-1 py-2.5 bg-brand-primary hover:opacity-90 text-white rounded-xl text-xs font-semibold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Posting...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Post opening balances</span>
                  </>
                )}
              </button>
            )}
          </div>

        </form>
      </div>
    </div>
  );
}

