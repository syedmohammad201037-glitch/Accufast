import React, { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../store/useAuthStore';
import { useAccountingStore } from '../../store/useAccountingStore';
import { useUIStore } from '../../store/useUIStore';
import { 
  TrendingUp, Building2, Landmark, Wallet, Box, Calculator, ArrowUpRight, 
  Settings, Plus, X, Search, Edit3, Trash2, RotateCcw, ShieldCheck, Filter,
  Tag, Calendar, Layers, CheckCircle2, AlertCircle, Wrench, DollarSign,
  ChevronRight, HardHat, Monitor, Truck, Compass, Home, Scale
} from 'lucide-react';
import { formatCurrency, cn, localDateStr } from '../../lib/utils';
import { ChartCard, DoughnutChart, HorizontalBarChart, WaterfallChart, GaugeChart, StackedBarChart, C } from '../../components/charts';
import { AccountType } from '../../types';
import type { Account, FixedAsset, DepreciationMethod } from '../../types';
import { 
  deduplicateAccounts, isLiquidPaymentAccount, isFixedAssetAccount, 
  isCurrentAssetAccount, isInventoryAccount, isARAccount 
} from '../../lib/account-utils';
import { Link } from 'react-router-dom';
import { db } from '../../lib/firebase';
import { collection, addDoc, doc, updateDoc, setDoc, deleteDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { postJournalEntry, recordFixedAssetAcquisition, recordFixedAssetDepreciation, recordFixedAssetDisposal } from '../../lib/accounting-engine';
import { motion, AnimatePresence } from 'motion/react';
import { handleFirestoreError, OperationType } from '../../lib/firestore-errors';

import ScrollArrows from '../../components/ScrollArrows';
const AssetIcons: Record<string, any> = {
  'Cash': Wallet,
  'Bank': Landmark,
  'Inventory': Box,
  'Receivable': ArrowUpRight,
  'Fixed': Building2,
  'Equipment': HardHat,
  'Vehicle': Truck,
  'Property': Home,
  'Computer': Monitor,
  'IT': Monitor,
  'Machinery': Wrench,
  'default': TrendingUp
};

export default function Assets() {
  const { tenant, user } = useAuthStore();
  const { accounts, subscribeAccounts } = useAccountingStore();
  const { addToast } = useUIStore();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState<'register' | 'all' | 'fixed' | 'current' | 'liquid'>('register');
  const [isAddingAsset, setIsAddingAsset] = useState(false);
  const [editingAsset, setEditingAsset] = useState<FixedAsset | null>(null);
  const [isAddingAccount, setIsAddingAccount] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Registered Fixed Assets from Firestore
  const [fixedAssets, setFixedAssets] = useState<FixedAsset[]>([]);

  // Fixed Asset Form State
  const [assetName, setAssetName] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [assetCategory, setAssetCategory] = useState('Machinery & Equipment');
  const [assetAcquisitionCost, setAssetAcquisitionCost] = useState('0');
  const [assetAcquisitionDate, setAssetAcquisitionDate] = useState(() => localDateStr(new Date()));
  const [assetUsefulYears, setAssetUsefulYears] = useState('5');
  const [assetDepreciationMethod, setAssetDepreciationMethod] = useState<DepreciationMethod>('Straight-Line');
  const [assetResidualValue, setAssetResidualValue] = useState('0');
  const [assetSerialNumber, setAssetSerialNumber] = useState('');
  const [assetLocation, setAssetLocation] = useState('');
  const [assetDescription, setAssetDescription] = useState('');
  const [assetStatus, setAssetStatus] = useState<'active' | 'under_maintenance' | 'disposed' | 'fully_depreciated'>('active');
  const [assetPaymentAccountId, setAssetPaymentAccountId] = useState('');

  // Depreciation Modal State
  const [depreciatingAsset, setDepreciatingAsset] = useState<FixedAsset | null>(null);
  const [depreciationAmount, setDepreciationAmount] = useState('');
  const [depreciationDate, setDepreciationDate] = useState(() => localDateStr(new Date()));
  const [depreciationNotes, setDepreciationNotes] = useState('');

  // Disposal Modal State
  const [disposingAsset, setDisposingAsset] = useState<FixedAsset | null>(null);
  const [disposalDate, setDisposalDate] = useState(() => localDateStr(new Date()));
  const [disposalProceeds, setDisposalProceeds] = useState('0');
  const [disposalPaymentAccountId, setDisposalPaymentAccountId] = useState('');

  // GL Account Form State
  const [newAccountName, setNewAccountName] = useState('');
  const [newAccountCode, setNewAccountCode] = useState('');
  const [newAccountClass, setNewAccountClass] = useState<'current' | 'other'>('other');
  const [accountOpeningBalance, setAccountOpeningBalance] = useState('0');

  useEffect(() => {
    if (tenant?.id) {
      return subscribeAccounts(tenant.id);
    }
  }, [tenant?.id, subscribeAccounts]);

  // Real-time subscription to tenants/{tenantId}/fixedAssets
  useEffect(() => {
    if (!tenant?.id) return;
    const unsub = onSnapshot(collection(db, 'tenants', tenant.id, 'fixedAssets'), (snapshot) => {
      const items: FixedAsset[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        if (!data.isDeleted) {
          items.push({
            id: docSnap.id,
            ...data,
            acquisitionCost: Number(data.acquisitionCost ?? data.cost ?? 0),
            currentBookValue: Number(data.currentBookValue ?? data.bookValue ?? data.acquisitionCost ?? data.cost ?? 0),
            accumulatedDepreciation: Number(data.accumulatedDepreciation ?? 0),
            usefulYears: Number(data.usefulYears ?? data.usefulLife ?? 5),
            name: data.name || 'Unnamed Asset',
            category: data.category || 'Machinery & Equipment',
            acquisitionDate: data.acquisitionDate || localDateStr(new Date())
          } as FixedAsset);
        }
      });
      setFixedAssets(items);
    }, (err) => {
      console.error('Error fetching fixed assets:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const assetAccounts = useMemo(() => {
    return deduplicateAccounts(accounts)
      .filter(a => a.type === AccountType.ASSET && !a.isDeleted)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [accounts]);

  const liabilityAccounts = useMemo(() => {
    return deduplicateAccounts(accounts).filter(a => a.type === AccountType.LIABILITY && !a.isDeleted);
  }, [accounts]);

  const fixedAssetAccounts = useMemo(() => {
    return assetAccounts.filter(isFixedAssetAccount);
  }, [assetAccounts]);

  const currentAssetAccounts = useMemo(() => {
    return assetAccounts.filter(isCurrentAssetAccount);
  }, [assetAccounts]);

  const liquidAssetAccounts = useMemo(() => {
    return assetAccounts.filter(isLiquidPaymentAccount);
  }, [assetAccounts]);

  // Total registered fixed assets valuation
  const totalRegisteredFixedAssets = useMemo(() => {
    return fixedAssets.reduce((sum, f) => sum + (f.currentBookValue ?? f.acquisitionCost ?? 0), 0);
  }, [fixedAssets]);

  const totalFixedAssetsCost = useMemo(() => {
    return fixedAssets.reduce((sum, f) => sum + (f.acquisitionCost ?? 0), 0);
  }, [fixedAssets]);

  const totalFixedAssetsAccumDepr = useMemo(() => {
    return fixedAssets.reduce((sum, f) => sum + (f.accumulatedDepreciation ?? 0), 0);
  }, [fixedAssets]);

  const totalFixedAssets = useMemo(() => {
    const glTotal = fixedAssetAccounts.reduce((sum, a) => sum + a.balance, 0);
    return Math.max(glTotal, totalRegisteredFixedAssets);
  }, [fixedAssetAccounts, totalRegisteredFixedAssets]);

  const totalCurrentAssets = useMemo(() => {
    return currentAssetAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [currentAssetAccounts]);

  const totalAssets = useMemo(() => {
    return totalCurrentAssets + totalFixedAssets;
  }, [totalCurrentAssets, totalFixedAssets]);

  const totalLiabilities = useMemo(() => {
    return liabilityAccounts.reduce((sum, a) => sum + a.balance, 0);
  }, [liabilityAccounts]);

  const liquidityRatio = totalLiabilities > 0 
    ? (totalAssets / totalLiabilities).toFixed(2) 
    : (totalAssets > 0 ? '∞' : '0.00');

  // Filtered Fixed Assets
  const filteredFixedAssets = useMemo(() => {
    if (!searchQuery.trim()) return fixedAssets;
    const q = searchQuery.toLowerCase();
    return fixedAssets.filter(f => 
      f.name.toLowerCase().includes(q) ||
      (f.code && f.code.toLowerCase().includes(q)) ||
      f.category.toLowerCase().includes(q) ||
      (f.serialNumber && f.serialNumber.toLowerCase().includes(q)) ||
      (f.location && f.location.toLowerCase().includes(q))
    );
  }, [fixedAssets, searchQuery]);

  // Filtered GL Accounts
  const filteredAccounts = useMemo(() => {
    let list = assetAccounts;
    if (selectedTab === 'fixed') list = fixedAssetAccounts;
    if (selectedTab === 'current') list = currentAssetAccounts;
    if (selectedTab === 'liquid') list = liquidAssetAccounts;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(a => a.name.toLowerCase().includes(q) || a.code.toLowerCase().includes(q));
    }
    return list;
  }, [assetAccounts, fixedAssetAccounts, currentAssetAccounts, liquidAssetAccounts, selectedTab, searchQuery]);

  const getAssetIcon = (name: string) => {
    const key = Object.keys(AssetIcons).find(k => name.toLowerCase().includes(k.toLowerCase()));
    return AssetIcons[key || 'default'];
  };

  // Reset Fixed Asset Form
  const resetAssetForm = () => {
    setAssetName('');
    setAssetCode(`FA-${String(fixedAssets.length + 1).padStart(3, '0')}`);
    setAssetCategory('Machinery & Equipment');
    setAssetAcquisitionCost('0');
    setAssetAcquisitionDate(localDateStr(new Date()));
    setAssetUsefulYears('5');
    setAssetDepreciationMethod('Straight-Line');
    setAssetResidualValue('0');
    setAssetSerialNumber('');
    setAssetLocation('');
    setAssetDescription('');
    setAssetStatus('active');
    setAssetPaymentAccountId('');
    setEditingAsset(null);
    setIsAddingAsset(false);
  };

  // Open Depreciation Modal
  const handleOpenDepreciation = (asset: FixedAsset) => {
    setDepreciatingAsset(asset);
    const residual = asset.residualValue || 0;
    const cost = asset.acquisitionCost || 0;
    const years = asset.usefulYears || 5;
    const currentAccum = asset.accumulatedDepreciation || 0;
    const remainingBook = Math.max(0, cost - residual - currentAccum);

    const annualDep = (cost - residual) / years;
    const monthlyDep = Number((annualDep / 12).toFixed(2));
    const suggested = Math.min(remainingBook, monthlyDep > 0 ? monthlyDep : remainingBook);

    setDepreciationAmount(String(suggested));
    setDepreciationDate(localDateStr(new Date()));
    setDepreciationNotes(`Depreciation for ${asset.name}`);
  };

  // Post Depreciation to Accounting Ledger
  const handlePostDepreciation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !depreciatingAsset) return;
    const amount = Number(depreciationAmount);
    if (isNaN(amount) || amount <= 0) {
      addToast('Please enter a valid depreciation amount greater than zero', 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await recordFixedAssetDepreciation(tenant.id, {
        assetId: depreciatingAsset.id,
        amount,
        date: depreciationDate,
        notes: depreciationNotes
      }, {
        id: user?.uid || 'system',
        email: user?.email || 'system'
      });

      addToast(`Depreciation of ${formatCurrency(amount, tenant.currency)} posted to GL (Journal: ${res.journalId})`, 'success');
      setDepreciatingAsset(null);
    } catch (err: any) {
      addToast(`Failed to post depreciation: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Disposal Modal
  const handleOpenDisposal = (asset: FixedAsset) => {
    setDisposingAsset(asset);
    setDisposalDate(localDateStr(new Date()));
    setDisposalProceeds('0');
    const defaultBank = deduplicateAccounts(accounts).filter(isLiquidPaymentAccount)[0];
    setDisposalPaymentAccountId(defaultBank?.id || '');
  };

  // Confirm Disposal and Post Gain/Loss to Accounting Ledger
  const handleConfirmDisposal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !disposingAsset) return;
    const proceeds = Number(disposalProceeds) || 0;

    setIsSubmitting(true);
    try {
      const res = await recordFixedAssetDisposal(tenant.id, {
        assetId: disposingAsset.id,
        disposalDate,
        proceeds,
        paymentAccountId: disposalPaymentAccountId || undefined
      }, {
        id: user?.uid || 'system',
        email: user?.email || 'system'
      });

      const gainLossText = res.gainLoss >= 0 ? `Gain: ${formatCurrency(res.gainLoss, tenant.currency)}` : `Loss: ${formatCurrency(Math.abs(res.gainLoss), tenant.currency)}`;
      addToast(`Asset disposed successfully (${gainLossText}, Journal: ${res.journalId})`, 'success');
      setDisposingAsset(null);
    } catch (err: any) {
      addToast(`Failed to dispose asset: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Fixed Asset
  const handleOpenEditAsset = (asset: FixedAsset) => {
    setEditingAsset(asset);
    setAssetName(asset.name);
    setAssetCode(asset.code || '');
    setAssetCategory(asset.category || 'Machinery & Equipment');
    setAssetAcquisitionCost(String(asset.acquisitionCost ?? 0));
    setAssetAcquisitionDate(asset.acquisitionDate || localDateStr(new Date()));
    setAssetUsefulYears(String(asset.usefulYears ?? 5));
    setAssetDepreciationMethod(asset.depreciationMethod || 'Straight-Line');
    setAssetResidualValue(String(asset.residualValue ?? 0));
    setAssetSerialNumber(asset.serialNumber || '');
    setAssetLocation(asset.location || '');
    setAssetDescription(asset.description || '');
    setAssetStatus(asset.status || 'active');
    setIsAddingAsset(true);
  };

  // Save / Update Fixed Asset
  const handleSaveFixedAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!assetName.trim()) {
      addToast('Please enter an asset name', 'error');
      return;
    }

    const costVal = Number(assetAcquisitionCost) || 0;
    if (!editingAsset && Number(costVal.toFixed(2)) <= 0) {
      addToast('Acquisition cost must be greater than zero', 'error');
      return;
    }
    const usefulLifeVal = Number(assetUsefulYears) || 5;
    const residualVal = Number(assetResidualValue) || 0;

    setIsSubmitting(true);
    try {
      if (editingAsset) {
        const assetData: Partial<FixedAsset> = {
          name: assetName.trim(),
          code: assetCode.trim() || `FA-${Date.now().toString().slice(-4)}`,
          category: assetCategory,
          acquisitionCost: costVal,
          acquisitionDate: assetAcquisitionDate,
          usefulYears: usefulLifeVal,
          depreciationMethod: assetDepreciationMethod,
          residualValue: residualVal,
          currentBookValue: Math.max(0, costVal - (editingAsset.accumulatedDepreciation || 0)),
          serialNumber: assetSerialNumber.trim(),
          location: assetLocation.trim(),
          description: assetDescription.trim(),
          status: assetStatus,
          updatedAt: serverTimestamp()
        };

        await updateDoc(doc(db, 'tenants', tenant.id, 'fixedAssets', editingAsset.id), assetData);
        addToast(`Fixed Asset "${assetName}" updated successfully`, 'success');
      } else {
        const res = await recordFixedAssetAcquisition(tenant.id, {
          name: assetName.trim(),
          code: assetCode.trim() || `FA-${Date.now().toString().slice(-4)}`,
          category: assetCategory,
          acquisitionCost: costVal,
          acquisitionDate: assetAcquisitionDate,
          usefulYears: usefulLifeVal,
          depreciationMethod: assetDepreciationMethod,
          residualValue: residualVal,
          serialNumber: assetSerialNumber.trim(),
          location: assetLocation.trim(),
          description: assetDescription.trim(),
          paymentAccountId: assetPaymentAccountId || undefined
        }, {
          id: user?.uid || 'system',
          email: user?.email || 'system'
        });

        addToast(`Fixed Asset "${assetName}" registered and capitalized in GL (Journal: ${res.journalId})`, 'success');
      }

      resetAssetForm();
    } catch (err: any) {
      addToast(`Failed to save fixed asset: ${err.message}`, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Delete Fixed Asset
  const handleDeleteFixedAsset = async (asset: FixedAsset) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, 'tenants', tenant.id, 'fixedAssets', asset.id), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });

      addToast(`Asset "${asset.name}" removed from register`, 'info', {
        label: 'Undo',
        onClick: async () => {
          await updateDoc(doc(db, 'tenants', tenant.id, 'fixedAssets', asset.id), { isDeleted: false });
          addToast(`Restored Asset: ${asset.name}`, 'success');
        }
      });
    } catch (err: any) {
      handleFirestoreError(err, OperationType.DELETE, `tenants/${tenant.id}/fixedAssets/${asset.id}`);
    }
  };

  // Handle Create GL Account
  const handleAddAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    if (!newAccountName.trim() || !newAccountCode.trim()) {
      addToast('Please enter both account name and code', 'error');
      return;
    }

    const codeExists = accounts.some(a => a.code === newAccountCode.trim() && !a.isDeleted);
    if (codeExists) {
      addToast(`Account code ${newAccountCode} is already in use`, 'error');
      return;
    }

    setIsSubmitting(true);
    try {
      const balanceVal = Number(accountOpeningBalance) || 0;
      const path = `tenants/${tenant.id}/accounts`;

      const newAccRef = await addDoc(collection(db, path), {
        name: newAccountName.trim(),
        code: newAccountCode.trim(),
        type: AccountType.ASSET,
        assetClass: newAccountClass,
        balance: 0,
        createdAt: serverTimestamp()
      });

      if (balanceVal > 0) {
        const equityAcc = accounts.find(a => a.code === '3000' || a.type === 'equity');
        if (equityAcc) {
          await postJournalEntry(tenant.id, {
            description: `Opening balance for ${newAccountName.trim()}`,
            reference: `OPEN-${newAccountCode.trim()}`,
            date: new Date(),
            lines: [
              { accountId: newAccRef.id, debit: balanceVal, credit: 0, description: `Opening asset balance` },
              { accountId: equityAcc.id, debit: 0, credit: balanceVal, description: `Offset equity balance` }
            ]
          }, { id: user?.uid || 'system', email: user?.email || 'system' });
        } else {
          await updateDoc(doc(db, path, newAccRef.id), {
            balance: balanceVal
          });
        }
      }

      addToast(`Asset account ${newAccountName} created successfully`, 'success');
      setIsAddingAccount(false);
      setNewAccountName('');
      setNewAccountCode('');
      setNewAccountClass('other');
      setAccountOpeningBalance('0');
    } catch (error: any) {
      handleFirestoreError(error, OperationType.CREATE, `tenants/${tenant.id}/accounts`);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Edit GL Account
  const handleOpenEditAccount = (acc: Account) => {
    setEditingAccount(acc);
    setNewAccountName(acc.name);
    setNewAccountCode(acc.code);
    setNewAccountClass(acc.assetClass || 'other');
    setAccountOpeningBalance(String(acc.balance || 0));
  };

  const handleUpdateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !editingAccount) return;
    setIsSubmitting(true);
    try {
      const balanceVal = Number(accountOpeningBalance) || 0;
      const path = `tenants/${tenant.id}/accounts/${editingAccount.id}`;

      await updateDoc(doc(db, path), {
        name: newAccountName.trim(),
        code: newAccountCode.trim(),
        assetClass: newAccountClass,
        balance: balanceVal,
        updatedAt: serverTimestamp()
      });

      addToast(`Account ${newAccountName} updated successfully`, 'success');
      setEditingAccount(null);
    } catch (error: any) {
      handleFirestoreError(error, OperationType.UPDATE, `tenants/${tenant.id}/accounts/${editingAccount.id}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const assetCharts = useMemo(() => {
    const sum = (arr: any[]) => arr.reduce((s, a) => s + (a.balance || 0), 0);
    const fixed = sum(fixedAssetAccounts), current = sum(currentAssetAccounts), liquid = sum(liquidAssetAccounts), liab = sum(liabilityAccounts);
    const total = sum(assetAccounts);
    return {
      mix: [{ name: 'Fixed', value: Math.max(0, fixed), color: C.indigo }, { name: 'Current', value: Math.max(0, current - liquid), color: C.amber }, { name: 'Liquid', value: Math.max(0, liquid), color: C.emerald }],
      top: assetAccounts.filter((a: any) => (a.balance || 0) > 0).sort((a: any, b: any) => b.balance - a.balance).slice(0, 7).map((a: any) => ({ name: a.name, value: a.balance })),
      bridge: [{ name: 'Assets', value: total }, { name: 'Liabilities', value: -liab }, { name: 'Net worth', value: 0, total: true }],
      cover: liab > 0 ? Math.min(300, (total / liab) * 100) : 300,
    };
  }, [assetAccounts, fixedAssetAccounts, currentAssetAccounts, liquidAssetAccounts, liabilityAccounts]);

  return (
    <div className="space-y-6 pb-16 animate-in fade-in duration-300">
      {/* Header */}
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-6 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-text-main tracking-tight font-display">
            Fixed & Capital Assets
          </h1>

        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => { resetAssetForm(); setIsAddingAsset(true); }}
            className="flex items-center gap-1.5 px-4 py-2 bg-brand-primary text-white rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Asset</span>
          </button>
        </div>
      </header>

      {assetAccounts.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-3.5 mb-6">
          <ChartCard title="Asset Mix" subtitle="Fixed, current and liquid" badge="Doughnut">
            <DoughnutChart data={assetCharts.mix} fmt={(v) => formatCurrency(v, tenant?.currency)} />
          </ChartCard>
          <ChartCard title="Largest Assets" subtitle="By balance" badge="Ranked">
            <HorizontalBarChart data={assetCharts.top} yWidth={100} />
          </ChartCard>
          <ChartCard title="Assets → Net Worth" subtitle="After liabilities" badge="Waterfall">
            <WaterfallChart data={assetCharts.bridge} />
          </ChartCard>
          <ChartCard title="Asset Cover" subtitle="Assets as % of liabilities" badge="Gauge" h={190}>
            <GaugeChart value={assetCharts.cover} max={300} thresholds={[0.33, 0.5]} label="coverage" height={180} />
          </ChartCard>
        </div>
      )}

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Fixed Assets</span>
              <div className="p-1.5 bg-brand-primary/10 text-brand-primary rounded-lg shrink-0">
                <Building2 className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block"
              title={formatCurrency(totalFixedAssets, tenant?.currency)}
            >
              {formatCurrency(totalFixedAssets, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">{fixedAssets.length} registered items</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Current Assets</span>
              <div className="p-1.5 bg-blue-500/10 text-blue-600 rounded-lg shrink-0">
                <Wallet className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-blue-600 tabular-nums truncate block"
              title={formatCurrency(totalCurrentAssets, tenant?.currency)}
            >
              {formatCurrency(totalCurrentAssets, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Liquid and stock assets</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Total Valuation</span>
              <div className="p-1.5 bg-emerald-500/10 text-emerald-600 rounded-lg shrink-0">
                <TrendingUp className="w-3.5 h-3.5" />
              </div>
            </div>
            <p 
              className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-emerald-600 tabular-nums truncate block"
              title={formatCurrency(totalAssets, tenant?.currency)}
            >
              {formatCurrency(totalAssets, tenant?.currency)}
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Combined balance</span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-xl shadow-xs flex flex-col justify-between min-w-0">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-text-muted truncate">Solvency Ratio</span>
              <div className="p-1.5 bg-purple-500/10 text-purple-600 rounded-lg shrink-0">
                <Scale className="w-3.5 h-3.5" />
              </div>
            </div>
            <p className="text-sm xs:text-base sm:text-xl font-bold font-mono tracking-tight text-text-main tabular-nums truncate block">
              {liquidityRatio}x
            </p>
          </div>
          <span className="text-[10px] text-text-muted block truncate mt-2">Liquid coverage index</span>
        </div>
      </div>

      {/* Control Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-3 bg-bg-card border border-border-subtle rounded-xl">
        <ScrollArrows className="flex items-center gap-1.5 pb-1 md:pb-0">
          {[
            { id: 'register', label: `Fixed Assets Register (${fixedAssets.length})` },
            { id: 'all', label: `All Asset Accounts (${assetAccounts.length})` },
            { id: 'fixed', label: `Fixed Accounts (${fixedAssetAccounts.length})` },
            { id: 'current', label: `Current & Stock (${currentAssetAccounts.length})` },
            { id: 'liquid', label: `Liquid & Banks (${liquidAssetAccounts.length})` },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setSelectedTab(tab.id as any)}
              className={cn(
                "px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer",
                selectedTab === tab.id
                  ? "bg-brand-primary text-white shadow-xs"
                  : "bg-bg-alt text-text-muted hover:text-text-main hover:bg-bg-card"
              )}
            >
              {tab.label}
            </button>
          ))}
        </ScrollArrows>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 md:w-56">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder={selectedTab === 'register' ? "Search register..." : "Search accounts..."}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-bg-alt border border-border-subtle rounded-lg pl-8 pr-3 py-1.5 text-xs font-bold text-text-main focus:outline-none focus:border-brand-primary"
            />
          </div>

          {selectedTab === 'register' ? (
            <button
              onClick={() => {
                resetAssetForm();
                setIsAddingAsset(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:opacity-90 shadow-xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Fixed Asset
            </button>
          ) : (
            <button
              onClick={() => {
                setEditingAccount(null);
                setNewAccountName('');
                setNewAccountCode('');
                setNewAccountClass('other');
                setAccountOpeningBalance('0');
                setIsAddingAccount(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-brand-primary text-white rounded-lg text-xs font-bold uppercase tracking-wider hover:opacity-90 shadow-xs transition-all cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Account
            </button>
          )}
        </div>
      </div>

      {/* VIEW: REGISTERED FIXED ASSETS TABLE & CARDS */}
      {selectedTab === 'register' && (
        <div className="space-y-4">
          {filteredFixedAssets.length === 0 ? (
            <div className="p-12 text-center bg-bg-card border border-border-subtle rounded-2xl">
              <Building2 className="w-12 h-12 text-text-muted/40 mx-auto mb-3" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-text-main">No Fixed Assets Found</h3>

              <button
                onClick={() => {
                  resetAssetForm();
                  setIsAddingAsset(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs hover:opacity-90"
              >
                <Plus className="w-4 h-4" /> Add First Fixed Asset
              </button>
            </div>
          ) : (
            <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden shadow-xs">
              <ScrollArrows variant="strip">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-alt/70 border-b border-border-subtle text-[9px] uppercase tracking-wider text-text-muted font-bold">
                    <tr>
                      <th className="py-3 px-4">Tag / Code</th>
                      <th className="py-3 px-4">Asset Name & Category</th>
                      <th className="py-3 px-4">Acquisition Date</th>
                      <th className="py-3 px-4 text-right">Cost Price</th>
                      <th className="py-3 px-4 text-center">Life</th>
                      <th className="py-3 px-4 text-right">Acc. Depr.</th>
                      <th className="py-3 px-4 text-right">Net Book Value</th>
                      <th className="py-3 px-4 text-center">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/50 font-medium">
                    {filteredFixedAssets.map((asset) => {
                      const Icon = getAssetIcon(asset.category || asset.name);
                      return (
                        <tr key={asset.id} className="hover:bg-bg-alt/40 transition-colors group">
                          <td className="py-3.5 px-4 font-mono font-bold text-brand-primary">
                            {asset.code || 'FA-AUTO'}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <div className="p-2 rounded-lg bg-bg-alt border border-border-subtle text-text-muted group-hover:text-brand-primary">
                                <Icon className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-text-main uppercase tracking-tight">{asset.name}</div>
                                <div className="text-[10px] text-text-muted flex items-center gap-1.5">
                                  <span>{asset.category}</span>
                                  {asset.location && <span>• {asset.location}</span>}
                                  {asset.serialNumber && <span className="font-mono">({asset.serialNumber})</span>}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono text-text-muted">
                            {asset.acquisitionDate || '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-text-main">
                            {formatCurrency(asset.acquisitionCost, tenant?.currency)}
                          </td>
                          <td className="py-3.5 px-4 text-center font-mono text-text-muted">
                            {asset.usefulYears}y
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono text-rose-500">
                            {formatCurrency(asset.accumulatedDepreciation || 0, tenant?.currency)}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600">
                            {formatCurrency(asset.currentBookValue ?? asset.acquisitionCost, tenant?.currency)}
                          </td>
                          <td className="py-3.5 px-4 text-center">
                            <span className={cn(
                              "px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider font-mono",
                              asset.status === 'active' 
                                ? "bg-emerald-500/10 text-emerald-600 border border-emerald-500/20"
                                : asset.status === 'under_maintenance'
                                ? "bg-amber-500/10 text-amber-600 border border-amber-500/20"
                                : "bg-zinc-500/10 text-zinc-600 border border-zinc-500/20"
                            )}>
                              {asset.status === 'under_maintenance' ? 'Maintenance' : (asset.status || 'Active')}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {asset.status !== 'disposed' && (asset.currentBookValue ?? asset.acquisitionCost) > 0 && (
                                <button
                                  onClick={() => handleOpenDepreciation(asset)}
                                  className="p-1.5 text-text-muted hover:text-amber-500 rounded-lg hover:bg-bg-alt transition-colors"
                                  title="Post Depreciation to GL"
                                >
                                  <Calculator className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {asset.status !== 'disposed' && (
                                <button
                                  onClick={() => handleOpenDisposal(asset)}
                                  className="p-1.5 text-text-muted hover:text-indigo-500 rounded-lg hover:bg-bg-alt transition-colors"
                                  title="Dispose Asset"
                                >
                                  <DollarSign className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                onClick={() => handleOpenEditAsset(asset)}
                                className="p-1.5 text-text-muted hover:text-brand-primary rounded-lg hover:bg-bg-alt transition-colors"
                                title="Edit Asset"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteFixedAsset(asset)}
                                className="p-1.5 text-text-muted hover:text-rose-500 rounded-lg hover:bg-bg-alt transition-colors"
                                title="Delete Asset"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </ScrollArrows>
            </div>
          )}
        </div>
      )}

      {/* VIEW: GENERAL LEDGER ACCOUNTS LIST */}
      {selectedTab !== 'register' && (
        <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
          <ScrollArrows variant="strip">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-bg-alt/60 border-b border-border-subtle text-[11px] font-semibold text-text-muted">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Account Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4 text-right">GL Balance</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {filteredAccounts.map(account => {
                  const Icon = getAssetIcon(account.name);
                  const isFixed = isFixedAssetAccount(account);
                  const isLiquid = isLiquidPaymentAccount(account);
                  const isInv = isInventoryAccount(account);
                  const isAR = isARAccount(account);

                  let badgeText = 'Current Asset';
                  let badgeClass = 'bg-blue-500/10 text-blue-600 border-blue-500/20';

                  if (isFixed) {
                    badgeText = 'Fixed Asset';
                    badgeClass = 'bg-amber-500/10 text-amber-600 border-amber-500/20';
                  } else if (isLiquid) {
                    badgeText = 'Cash & Bank';
                    badgeClass = 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20';
                  } else if (isInv) {
                    badgeText = 'Inventory';
                    badgeClass = 'bg-purple-500/10 text-purple-600 border-purple-500/20';
                  } else if (isAR) {
                    badgeText = 'Receivable';
                    badgeClass = 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20';
                  }

                  return (
                    <tr key={account.id} className="hover:bg-bg-alt/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-semibold text-text-muted">{account.code}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 bg-brand-primary/10 rounded-lg flex items-center justify-center text-brand-primary shrink-0">
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="font-semibold text-text-main">{account.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={cn("px-2 py-0.5 rounded-md text-[10px] font-semibold border", badgeClass)}>
                          {badgeText}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-text-main">
                        {formatCurrency(account.balance, tenant?.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleOpenEditAccount(account)}
                            className="p-1.5 text-text-muted hover:text-brand-primary rounded-lg hover:bg-bg-alt transition-colors cursor-pointer"
                            title="Edit Account"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <Link
                            to={`/app/accounting/ledger?account=${account.id}`}
                            className="p-1.5 text-text-muted hover:text-brand-primary rounded-lg hover:bg-bg-alt transition-colors"
                            title="View Ledger"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ScrollArrows>
        </div>
      )}

      {/* ADD / EDIT FIXED ASSET MODAL */}
      <AnimatePresence>
        {isAddingAsset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-lg bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative my-8"
            >
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-border-subtle">
                <div>
                  <h3 className="text-base font-bold text-text-main uppercase tracking-tight">
                    {editingAsset ? 'Edit Fixed Asset' : 'Register Fixed Asset'}
                  </h3>

                </div>
                <button
                  onClick={resetAssetForm}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveFixedAsset} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Asset Name *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Delivery Van, CNC Machine, Laptop"
                      value={assetName}
                      onChange={(e) => setAssetName(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Asset Tag / Code</label>
                    <input
                      type="text"
                      placeholder="e.g. FA-001"
                      value={assetCode}
                      onChange={(e) => setAssetCode(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Asset Category</label>
                    <select
                      value={assetCategory}
                      onChange={(e) => setAssetCategory(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="Machinery & Equipment">Machinery & Equipment</option>
                      <option value="Vehicles">Vehicles</option>
                      <option value="IT & Computer Hardware">IT & Computer Hardware</option>
                      <option value="Furniture & Fixtures">Furniture & Fixtures</option>
                      <option value="Buildings & Improvements">Buildings & Improvements</option>
                      <option value="Office Equipment">Office Equipment</option>
                      <option value="Other">Other Fixed Asset</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Operational Status</label>
                    <select
                      value={assetStatus}
                      onChange={(e) => setAssetStatus(e.target.value as any)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="active">Active / In Service</option>
                      <option value="under_maintenance">Under Maintenance</option>
                      <option value="disposed">Disposed / Decommissioned</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Acquisition Cost ({tenant?.currency || 'PKR'}) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      min="0"
                      value={assetAcquisitionCost}
                      onChange={(e) => setAssetAcquisitionCost(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Purchase Date</label>
                    <input
                      type="date"
                      value={assetAcquisitionDate}
                      onChange={(e) => setAssetAcquisitionDate(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Useful Life, years</label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      value={assetUsefulYears}
                      onChange={(e) => setAssetUsefulYears(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Depreciation Method</label>
                    <select
                      value={assetDepreciationMethod}
                      onChange={(e) => setAssetDepreciationMethod(e.target.value as DepreciationMethod)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="Straight-Line">Straight-Line</option>
                      <option value="Reducing-Balance">Reducing-Balance</option>
                      <option value="None">None</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Scrap Value</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={assetResidualValue}
                      onChange={(e) => setAssetResidualValue(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Serial Number / Reg #</label>
                    <input
                      type="text"
                      placeholder="e.g. SN-8891002"
                      value={assetSerialNumber}
                      onChange={(e) => setAssetSerialNumber(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Physical Location</label>
                    <input
                      type="text"
                      placeholder="e.g. Plant 1, HQ Floor 2, Warehouse"
                      value={assetLocation}
                      onChange={(e) => setAssetLocation(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>
                </div>

                {!editingAsset && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Funding / Payment Account</label>
                    <select
                      value={assetPaymentAccountId}
                      onChange={(e) => setAssetPaymentAccountId(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="">Default</option>
                      <optgroup label="Cash & Bank Accounts (1010)">
                        {accounts.filter(a => a.type === 'asset' && !a.isDeleted && (a.code === '1010' || a.code === '1000' || a.name.toLowerCase().includes('cash') || a.name.toLowerCase().includes('bank'))).map(acc => (
                          <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Accounts Payable / Liabilities (2000)">
                        {accounts.filter(a => a.type === 'liability' && !a.isDeleted).map(acc => (
                          <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                        ))}
                      </optgroup>
                      <optgroup label="Owner's Equity / Opening Capital (3000)">
                        {accounts.filter(a => a.type === 'equity' && !a.isDeleted).map(acc => (
                          <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                )}

                <div className="pt-3 border-t border-border-subtle flex gap-2.5">
                  <button
                    type="button"
                    onClick={resetAssetForm}
                    className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-2.5 bg-brand-primary text-white hover:opacity-90 text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Saving...' : editingAsset ? 'Save Changes' : 'Register Asset'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* FIXED ASSET DEPRECIATION MODAL */}
      <AnimatePresence>
        {depreciatingAsset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-500 flex items-center justify-center">
                    <Calculator className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-text-main uppercase tracking-tight">Post Depreciation</h3>
                    <p className="text-[11px] text-text-muted">{depreciatingAsset.name} ({depreciatingAsset.code || 'Asset'})</p>
                  </div>
                </div>
                <button
                  onClick={() => setDepreciatingAsset(null)}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-bg-alt p-3 rounded-xl mb-4 text-center">
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Cost</span>
                  <span className="text-xs font-mono font-bold text-text-main">
                    {formatCurrency(depreciatingAsset.acquisitionCost, tenant?.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Accum. Depr</span>
                  <span className="text-xs font-mono font-bold text-rose-500">
                    {formatCurrency(depreciatingAsset.accumulatedDepreciation || 0, tenant?.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Book Value</span>
                  <span className="text-xs font-mono font-bold text-emerald-500">
                    {formatCurrency(depreciatingAsset.currentBookValue ?? depreciatingAsset.acquisitionCost, tenant?.currency)}
                  </span>
                </div>
              </div>

              <form onSubmit={handlePostDepreciation} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Depreciation Amount ({tenant?.currency || 'PKR'}) *</label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    max={depreciatingAsset.currentBookValue ?? depreciatingAsset.acquisitionCost}
                    required
                    value={depreciationAmount}
                    onChange={(e) => setDepreciationAmount(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                  />
                  <span className="text-[10px] text-text-muted">
                    Straight-line formula: (Cost − Residual) ÷ Useful Life ({depreciatingAsset.usefulYears || 5} yrs).
                  </span>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Posting Date *</label>
                  <input
                    type="date"
                    required
                    value={depreciationDate}
                    onChange={(e) => setDepreciationDate(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Journal Description / Memo</label>
                  <input
                    type="text"
                    value={depreciationNotes}
                    onChange={(e) => setDepreciationNotes(e.target.value)}
                    placeholder="e.g. Monthly depreciation"
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="pt-3 border-t border-border-subtle flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDepreciatingAsset(null)}
                    className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-2.5 bg-amber-600 text-white hover:bg-amber-700 text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Posting...' : 'Post to Ledger'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* FIXED ASSET DISPOSAL / RETIREMENT MODAL */}
      <AnimatePresence>
        {disposingAsset && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative"
            >
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-border-subtle">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-indigo-500/10 text-indigo-500 flex items-center justify-center">
                    <DollarSign className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-text-main uppercase tracking-tight">Dispose Asset</h3>
                    <p className="text-[11px] text-text-muted">{disposingAsset.name} ({disposingAsset.code || 'Asset'})</p>
                  </div>
                </div>
                <button
                  onClick={() => setDisposingAsset(null)}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2 bg-bg-alt p-3 rounded-xl mb-4 text-center">
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Original Cost</span>
                  <span className="text-xs font-mono font-bold text-text-main">
                    {formatCurrency(disposingAsset.acquisitionCost, tenant?.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Accum. Depr</span>
                  <span className="text-xs font-mono font-bold text-rose-500">
                    {formatCurrency(disposingAsset.accumulatedDepreciation || 0, tenant?.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-[9px] uppercase font-bold text-text-muted block">Net Book Value</span>
                  <span className="text-xs font-mono font-bold text-emerald-500">
                    {formatCurrency(disposingAsset.currentBookValue ?? disposingAsset.acquisitionCost, tenant?.currency)}
                  </span>
                </div>
              </div>

              <form onSubmit={handleConfirmDisposal} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Sale / Salvage Proceeds ({tenant?.currency || 'PKR'})</label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={disposalProceeds}
                    onChange={(e) => setDisposalProceeds(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                  />
                  <div className="text-[10px] font-mono mt-1">
                    {(() => {
                      const proceeds = Number(disposalProceeds) || 0;
                      const bookVal = disposingAsset.currentBookValue ?? (disposingAsset.acquisitionCost - (disposingAsset.accumulatedDepreciation || 0));
                      const diff = proceeds - bookVal;
                      if (diff >= 0) {
                        return <span className="text-emerald-500 font-bold">Estimated Gain on Disposal: +{formatCurrency(diff, tenant?.currency)}</span>;
                      } else {
                        return <span className="text-rose-500 font-bold">Estimated Loss on Disposal: -{formatCurrency(Math.abs(diff), tenant?.currency)}</span>;
                      }
                    })()}
                  </div>
                </div>

                {Number(disposalProceeds) > 0 && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Receiving Bank / Cash Account *</label>
                    <select
                      value={disposalPaymentAccountId}
                      onChange={(e) => setDisposalPaymentAccountId(e.target.value)}
                      required
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="">Select Account to receive proceeds</option>
                      {accounts.filter(a => a.type === 'asset' && !a.isDeleted && (a.code === '1010' || a.code === '1000' || a.name.toLowerCase().includes('cash') || a.name.toLowerCase().includes('bank'))).map(acc => (
                        <option key={acc.id} value={acc.id}>{acc.code} - {acc.name}</option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Disposal Date *</label>
                  <input
                    type="date"
                    required
                    value={disposalDate}
                    onChange={(e) => setDisposalDate(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="pt-3 border-t border-border-subtle flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDisposingAsset(null)}
                    className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-2.5 bg-rose-600 text-white hover:bg-rose-700 text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Processing...' : 'Confirm Disposal & Post GL'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ADD / EDIT GL ACCOUNT MODAL */}
      <AnimatePresence>
        {(isAddingAccount || editingAccount) && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70">
            <motion.div
              initial={{ scale: 0.98, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.98, opacity: 0 }}
              className="w-full max-w-md bg-bg-card border border-border-subtle rounded-2xl p-6 shadow-xl relative"
            >
              <div className="flex items-center justify-between mb-5 pb-3 border-b border-border-subtle">
                <div>
                  <h3 className="text-base font-bold text-text-main uppercase tracking-tight">
                    {editingAccount ? 'Edit Asset Account' : 'Add New Asset Account'}
                  </h3>
                  <p className="text-xs text-text-muted">Configure ledger code and asset classification.</p>
                </div>
                <button
                  onClick={() => {
                    setIsAddingAccount(false);
                    setEditingAccount(null);
                  }}
                  className="p-1.5 text-text-muted hover:text-text-main rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={editingAccount ? handleUpdateAccount : handleAddAccount} className="space-y-4 text-xs">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Machinery & Equipment, Office Furniture"
                    value={newAccountName}
                    onChange={(e) => setNewAccountName(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Account Code *</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 1510"
                      value={newAccountCode}
                      onChange={(e) => setNewAccountCode(e.target.value)}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">Classification</label>
                    <select
                      value={newAccountClass}
                      onChange={(e) => setNewAccountClass(e.target.value as 'current' | 'other')}
                      className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-bold text-text-main focus:outline-none focus:border-brand-primary"
                    >
                      <option value="other">Fixed Asset</option>
                      <option value="current">Current Asset</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                    Opening Balance ({tenant?.currency || 'PKR'})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={accountOpeningBalance}
                    onChange={(e) => setAccountOpeningBalance(e.target.value)}
                    className="w-full bg-bg-alt border border-border-subtle rounded-xl p-2.5 font-mono font-bold text-text-main focus:outline-none focus:border-brand-primary"
                  />
                </div>

                <div className="pt-3 border-t border-border-subtle flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingAccount(false);
                      setEditingAccount(null);
                    }}
                    className="flex-1 py-2.5 border border-border-subtle hover:bg-bg-alt text-xs font-bold uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 py-2.5 bg-brand-primary text-white hover:opacity-90 text-xs font-bold uppercase tracking-wider rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? 'Saving...' : editingAccount ? 'Save Changes' : 'Create Account'}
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
