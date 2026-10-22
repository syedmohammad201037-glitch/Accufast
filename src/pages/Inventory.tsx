import React, { useState, useEffect, useMemo } from 'react';
import type { FormEvent } from 'react';
import { useAuthStore } from '../store/useAuthStore';
import { useInventoryStore } from '../store/useInventoryStore';
import { useUIStore } from '../store/useUIStore';
import { db } from '../lib/firebase';
import { handleFirestoreError, OperationType } from '../lib/firestore-errors';
import { collection, addDoc, setDoc, serverTimestamp, doc, updateDoc, writeBatch, query, getDocs } from 'firebase/firestore';
import { Box, Plus, Search, Tag, DollarSign, Barcode, HardDrive, Edit2, Trash2, Upload, Download, Check, X, History, AlertCircle, TrendingUp, TrendingDown, Layers, Scale, BarChart3 } from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import { ChartCard, DoughnutChart, HorizontalBarChart, ScatterPlot, FloatingRangeChart, BubbleChart, StackedBarChart, GaugeChart, sumBy, monthlySeries, C } from '../components/charts';
import Papa from 'papaparse';
import { readExcelFile } from '../lib/excel-service';
import {
  downloadProductBulkTemplate,
  parseProductRows as parseSharedProductRows
} from '../lib/bulk-import-utils';
import { motion, AnimatePresence } from 'motion/react';
import { recordStockAdjustment, postJournalEntry, recordInitialStock } from '../lib/accounting-engine';
import type { Account } from '../types';
import { STANDARD_UNITS, isDecimalUnit, formatDetailedStock } from '../lib/unit-utils';

import ScrollArrows from '../components/ScrollArrows';
export default function Inventory() {
  const { tenant, user } = useAuthStore();
  const { addToast } = useUIStore();
  const { products, movements, subscribeProducts, subscribeMovements } = useInventoryStore();
  const [activeTab, setActiveTab] = useState<'catalog' | 'history'>('catalog');
  const [isAdding, setIsAdding] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [search, setSearch] = useState('');
  const [showCharts, setShowCharts] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);

  // Bulk Product Selection & Upload State
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [previewProducts, setPreviewProducts] = useState<any[]>([]);
  const [isImporting, setIsImporting] = useState(false);

  const defaultForm = {
    name: '',
    sku: '',
    barcode: '',
    category: '',
    price: 0,
    cost: 0,
    stockLevel: 0,
    taxRate: 0,
    valuationMethod: 'WAC' as 'WAC' | 'FIFO',
    unit: 'pc',
    allowDecimals: false,
    secondaryUnit: '',
    secondaryConversionFactor: 0,
    secondaryPrice: 0,
    tertiaryUnit: '',
    tertiaryConversionFactor: 0,
    tertiaryPrice: 0
  };

  const [formData, setFormData] = useState(defaultForm);

  const [adjustData, setAdjustData] = useState({
    quantity: 0,
    reason: '',
    accountId: ''
  });

  const openEditModal = (p: any) => {
    setEditingProductId(p.id);
    setFormData({
      name: p.name || '',
      sku: p.sku || '',
      barcode: p.barcode || '',
      category: p.category || '',
      price: p.price || 0,
      cost: p.cost || 0,
      stockLevel: p.stockLevel || 0,
      taxRate: p.taxRate || 0,
      valuationMethod: p.valuationMethod || 'WAC',
      unit: p.unit || 'pc',
      allowDecimals: p.allowDecimals || isDecimalUnit(p.unit || 'pc'),
      secondaryUnit: p.secondaryUnit || '',
      secondaryConversionFactor: p.secondaryConversionFactor || 0,
      secondaryPrice: p.secondaryPrice || 0,
      tertiaryUnit: p.tertiaryUnit || '',
      tertiaryConversionFactor: p.tertiaryConversionFactor || 0,
      tertiaryPrice: p.tertiaryPrice || 0
    });
    setIsAdding(true);
  };

  useEffect(() => {
    if (tenant?.id) {
      const unsubProducts = subscribeProducts(tenant.id);
      const unsubMovements = subscribeMovements(tenant.id);
      
      // Fetch accounts for adjustments
      const fetchAccounts = async () => {
        const q = query(collection(db, `tenants/${tenant.id}/accounts`));
        const snap = await getDocs(q);
        const fetchedAccounts = snap.docs
          .map(d => ({ id: d.id, ...d.data() } as Account))
          .filter(a => !a.isDeleted && !(a as any).deleted)
          .sort((a, b) => a.code.localeCompare(b.code));
        setAccounts(fetchedAccounts);
      };
      fetchAccounts();

      return () => {
        unsubProducts();
        unsubMovements();
      };
    }
  }, [tenant?.id, subscribeProducts, subscribeMovements]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    
    const path = `tenants/${tenant.id}/products`;
    try {
      const initialStock = Number(formData.stockLevel);
      const initialCost = Number(formData.cost);
      
      const payload: any = {
        ...formData,
        price: Number(formData.price),
        cost: initialCost,
        stockLevel: initialStock,
        taxRate: Number(formData.taxRate),
        valuationMethod: formData.valuationMethod,
        unit: formData.unit || 'pc',
        allowDecimals: Boolean(formData.allowDecimals || isDecimalUnit(formData.unit || 'pc')),
        secondaryUnit: formData.secondaryUnit || '',
        secondaryConversionFactor: Number(formData.secondaryConversionFactor) || 0,
        secondaryPrice: Number(formData.secondaryPrice) || 0,
        tertiaryUnit: formData.tertiaryUnit || '',
        tertiaryConversionFactor: Number(formData.tertiaryConversionFactor) || 0,
        tertiaryPrice: Number(formData.tertiaryPrice) || 0,
        updatedAt: serverTimestamp()
      };

      if (editingProductId) {
        await updateDoc(doc(db, path, editingProductId), payload);
        addToast(`Updated resource "${formData.name}" successfully.`, 'success');
      } else {
        payload.createdAt = serverTimestamp();
        payload.isDeleted = false;
        if (initialStock > 0) {
          payload.costLayers = [{
            purchaseId: 'GENESIS',
            quantity: initialStock,
            remainingQuantity: initialStock,
            unitCost: initialCost,
            date: new Date()
          }];
        }
        const newDocRef = doc(collection(db, path));
        payload.id = newDocRef.id;
        await setDoc(newDocRef, payload);

        if (initialStock > 0 && user) {
          try {
            await recordInitialStock(tenant.id, {
              productId: newDocRef.id,
              quantity: initialStock,
              unitCost: initialCost,
              inventoryAccountId: tenant.posInventoryAccountId || '1200',
              reason: 'Initial Stock Registration'
            }, { id: user.uid, email: user.email, role: user.role });
          } catch (e) {
            console.warn("Ledger sync for initial stock failed, but product was created.", e);
          }
        }
        addToast(`Resource "${formData.name}" registered successfully.`, 'success');
      }

      setIsAdding(false);
      setEditingProductId(null);
      setFormData(defaultForm);
    } catch (err) {
      handleFirestoreError(err, editingProductId ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  };

  const handleAdjustmentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id || !user || !isAdjusting) return;

    try {
      await recordStockAdjustment(tenant.id, {
        productId: isAdjusting,
        quantity: adjustData.quantity,
        reason: adjustData.reason,
        adjustmentAccountId: adjustData.accountId,
        inventoryAccountId: tenant.posInventoryAccountId || ''
      }, { id: user.uid, email: user.email });
      
      setIsAdjusting(null);
      setAdjustData({ quantity: 0, reason: '', accountId: '' });
      addToast("Inventory adjustment registered and ledger posted successfully.", "success");
    } catch (err) {
      addToast(err instanceof Error ? err.message : 'Adjustment failed', "error");
    }
  };

  const handleRestore = async (id: string, name: string) => {
    if (!tenant?.id) return;
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/products`, id), {
        isDeleted: false,
        restoredAt: serverTimestamp()
      });
      addToast(`Restored ${name}`, 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `tenants/${tenant.id}/products/${id}`);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!tenant?.id) return;
    const path = `tenants/${tenant.id}/products/${id}`;
    
    try {
      await updateDoc(doc(db, `tenants/${tenant.id}/products`, id), {
        isDeleted: true,
        deletedAt: serverTimestamp()
      });
      
      addToast(`Resource ${name} moved to archive`, 'info', {
        label: 'Undo',
        onClick: () => handleRestore(id, name)
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [scrollMode, setScrollMode] = useState<'infinite' | 'paginated'>('infinite');
  const [displayLimit, setDisplayLimit] = useState(25);
  const itemsPerPage = 20;
  const inventorySentinelRef = React.useRef<HTMLDivElement>(null);

  const filtered = React.useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return products;
    return products.filter(p =>
      (p.name || '').toLowerCase().includes(term) ||
      (p.sku || '').toLowerCase().includes(term) ||
      (p.barcode || '').toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term)
    );
  }, [products, search]);

  const inventoryKPIs = React.useMemo(() => {
    const active = products.filter(p => !p.isDeleted);
    const totalValuation = active.reduce((sum, p) => sum + (Number(p.stockLevel || 0) * Number(p.cost || 0)), 0);
    const lowStockCount = active.filter(p => {
      const stock = Number(p.stockLevel || 0);
      const min = Number(p.minStockLevel || 5);
      return stock > 0 && stock <= min;
    }).length;
    const outOfStockCount = active.filter(p => Number(p.stockLevel || 0) <= 0).length;
    return {
      totalProducts: active.length,
      totalValuation,
      lowStockCount,
      outOfStockCount
    };
  }, [products]);

  useEffect(() => {
    setCurrentPage(1);
    setDisplayLimit(25);
  }, [search]);

  // Infinite progressive scroll loader: as user scrolls down, load more products progressively
  useEffect(() => {
    if (scrollMode !== 'infinite') return;
    const sentinel = inventorySentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        setDisplayLimit(prev => {
          if (prev < filtered.length) {
            return Math.min(prev + 25, filtered.length);
          }
          return prev;
        });
      }
    }, {
      rootMargin: '350px',
      threshold: 0.1
    });

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [filtered.length, scrollMode]);

  const totalPages = Math.ceil(filtered.length / itemsPerPage) || 1;
  const paginatedProducts = React.useMemo(() => {
    if (scrollMode === 'infinite') {
      return filtered.slice(0, displayLimit);
    }
    const start = (currentPage - 1) * itemsPerPage;
    return filtered.slice(start, start + itemsPerPage);
  }, [filtered, currentPage, itemsPerPage, scrollMode, displayLimit]);

  // Bulk Product Template Download
  const downloadTemplate = (format: 'csv' | 'excel' = 'csv') => {
    downloadProductBulkTemplate(format);
  };

  // Bulk Product Selection
  const handleSelectAll = () => {
    if (selectedProductIds.length === filtered.length) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filtered.map(p => p.id));
    }
  };

  const handleToggleSelectProduct = (id: string) => {
    setSelectedProductIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  const handleBulkDeleteProducts = async () => {
    if (!tenant?.id || selectedProductIds.length === 0) return;
    const idsToDelete = [...selectedProductIds];
    const count = idsToDelete.length;

    try {
      const batch = writeBatch(db);
      idsToDelete.forEach(id => {
        const docRef = doc(db, `tenants/${tenant.id}/products`, id);
        batch.update(docRef, {
          isDeleted: true,
          deletedAt: serverTimestamp()
        });
      });
      await batch.commit();

      setSelectedProductIds([]);
      addToast(`Moved ${count} products to archive`, 'info', {
        label: 'Undo',
        onClick: async () => {
          try {
            const restoreBatch = writeBatch(db);
            idsToDelete.forEach(id => {
              const docRef = doc(db, `tenants/${tenant.id}/products`, id);
              restoreBatch.update(docRef, { isDeleted: false, restoredAt: serverTimestamp() });
            });
            await restoreBatch.commit();
            addToast(`Restored ${count} products`, 'success');
          } catch (e) {
            addToast('Failed to restore products', 'error');
          }
        }
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `tenants/${tenant.id}/products`);
    }
  };

  // Bulk File Parsing & Modal Preview
  const parseRowsForPreview = (data: any[]) => {
    const sharedParsed = parseSharedProductRows(data);
    const parsed = sharedParsed.map(p => ({
      id: p.id,
      name: p.name,
      barcode: p.barcode,
      sku: p.sku,
      category: p.category,
      brand: p.brand,
      price: p.price,
      cost: p.cost,
      stockLevel: p.openingQty,
      minStock: p.minStock,
      unit: p.unit,
      description: p.description,
      hasError: p.hasError,
      error: p.error
    }));

    if (parsed.length === 0) {
      addToast('No valid product rows found in file', 'error');
      return;
    }

    setPreviewProducts(parsed);
    setIsBulkModalOpen(true);
  };

  const handleBulkUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.name.endsWith('.xlsx') || file.name.endsWith('.xls')) {
      readExcelFile(file)
        .then(({ data }) => parseRowsForPreview(data))
        .catch((err: any) => addToast(`Failed to parse Excel file: ${err.message}`, 'error'));
    } else {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          parseRowsForPreview(results.data);
        },
        error: (err) => {
          addToast(`CSV parse error: ${err.message}`, 'error');
        }
      });
    }
    e.target.value = '';
  };

  const confirmBulkImport = async () => {
    if (!tenant?.id) return;
    const validRows = previewProducts.filter(r => !r.hasError);
    if (validRows.length === 0) {
      addToast('No valid rows to import', 'error');
      return;
    }

    setIsImporting(true);
    const path = `tenants/${tenant.id}/products`;

    try {
      const batch = writeBatch(db);
      let count = 0;
      let totalOpeningValue = 0;

      validRows.forEach((row) => {
        const productRef = doc(collection(db, path));
        const initialStock = Number(row.stockLevel) || 0;
        const initialCost = Number(row.cost) || 0;

        const productData: any = {
          id: productRef.id,
          name: row.name,
          sku: row.sku || '',
          barcode: row.barcode || '',
          category: row.category || 'General',
          brand: row.brand || '',
          price: Number(row.price) || 0,
          cost: initialCost,
          stockLevel: initialStock,
          minStockLevel: Number(row.minStock) || 5,
          unit: row.unit || 'pc',
          description: row.description || '',
          taxRate: Number(row.tax) || 0,
          valuationMethod: 'WAC',
          createdAt: serverTimestamp(),
          isDeleted: false
        };

        if (initialStock > 0) {
          productData.costLayers = [{
            purchaseId: 'BULK_IMPORT',
            quantity: initialStock,
            remainingQuantity: initialStock,
            unitCost: initialCost,
            date: new Date()
          }];

          if (initialCost > 0) {
            totalOpeningValue += (initialStock * initialCost);
          }
        }

        batch.set(productRef, productData);
        count++;
      });

      await batch.commit();

      if (totalOpeningValue > 0) {
        const accountsQuery = query(collection(db, `tenants/${tenant.id}/accounts`));
        const accountsSnap = await getDocs(accountsQuery);
        const fetchedAccounts = accountsSnap.docs.map(d => ({ id: d.id, ...d.data() } as Account))
          .filter(a => !a.isDeleted && !(a as any).deleted);

        let openingInventoryAcc = fetchedAccounts.find(a => a.code === '1210' || a.name.toLowerCase() === 'opening inventory') ||
                                 fetchedAccounts.find(a => a.id === tenant.posInventoryAccountId) || 
                                 fetchedAccounts.find(a => a.type === 'asset' && (a.code === '1200' || a.name.toLowerCase().includes('inventory')));
        if (!openingInventoryAcc) {
          const accRef = await addDoc(collection(db, `tenants/${tenant.id}/accounts`), {
            code: '1210',
            name: 'Opening Inventory',
            type: 'asset',
            assetClass: 'current',
            balance: 0,
            isSystem: true,
            description: 'Dedicated Opening Inventory Valuation Asset',
            createdAt: serverTimestamp()
          });
          openingInventoryAcc = {
            id: accRef.id,
            code: '1210',
            name: 'Opening Inventory',
            type: 'asset' as any,
            balance: 0,
            isSystem: true
          };
        }

        let openingEquityAccount = fetchedAccounts.find(a => a.code === '3010' || (a.type === 'equity' && a.name.toLowerCase().includes('opening balance')));
        if (!openingEquityAccount) {
          const accRef = await addDoc(collection(db, `tenants/${tenant.id}/accounts`), {
            code: '3010',
            name: 'Opening Balance Equity',
            type: 'equity',
            balance: 0,
            isSystem: true,
            description: 'Opening Balance Offset & Reconciliation',
            createdAt: serverTimestamp()
          });
          openingEquityAccount = {
            id: accRef.id,
            code: '3010',
            name: 'Opening Balance Equity',
            type: 'equity' as any,
            balance: 0,
            isSystem: true
          };
        }

        const entryData = {
          date: new Date(),
          description: 'Opening Inventory Import Entry',
          reference: `OP-INV-${Date.now().toString().slice(-6)}`,
          lines: [
            {
              accountId: openingInventoryAcc.id,
              debit: Number(totalOpeningValue.toFixed(2)),
              credit: 0,
              description: 'Opening Inventory Asset Debit'
            },
            {
              accountId: openingEquityAccount.id,
              debit: 0,
              credit: Number(totalOpeningValue.toFixed(2)),
              description: 'Opening Balance Equity Credit'
            }
          ]
        };

        await postJournalEntry(tenant.id, entryData, user ? { id: user.uid, email: user.email, role: user.role } : undefined);
      }

      addToast(`Successfully imported ${count} products into catalog!`, 'success');
      setIsBulkModalOpen(false);
      setPreviewProducts([]);
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    } finally {
      setIsImporting(false);
    }
  };

  const invCharts = useMemo(() => {
    const live = products.filter((p: any) => !p.isDeleted);
    const val = (p: any) => (p.stockLevel || 0) * (p.cost || 0);
    const byCat = sumBy(live, (p: any) => p.category || 'General', val, 7);
    const top = sumBy(live, (p: any) => p.name, val, 7);
    const scatter = live.filter((p: any) => (p.cost || 0) > 0 && (p.price || 0) > 0).slice(0, 80).map((p: any) => ({ name: p.name, x: p.cost, y: p.price }));
    const bubble = live.filter((p: any) => (p.price || 0) > 0).slice(0, 40).map((p: any) => ({ name: p.name, x: p.stockLevel || 0, y: p.price, z: Math.max(1, val(p)) }));
    const range = live.filter((p: any) => (p.minStock || p.minStockLevel)).slice(0, 8).map((p: any) => { const m = p.minStock || p.minStockLevel || 0; return { name: p.name, min: Math.min(p.stockLevel || 0, m), max: Math.max(p.stockLevel || 0, m) }; });
    const low = live.filter((p: any) => (p.stockLevel || 0) <= (p.minStock || p.minStockLevel || 0)).length;
    const healthy = live.length ? ((live.length - low) / live.length) * 100 : 100;
    const flow = monthlySeries(movements as any[], (m: any) => (m.date?.toDate ? m.date.toDate() : new Date(m.date)), (m: any) => ({ In: m.quantity > 0 ? m.quantity : 0, Out: m.quantity < 0 ? -m.quantity : 0 }), 8);
    return { byCat, top, scatter, bubble, range, healthy, flow };
  }, [products, movements]);

  return (
    <div className="space-y-6 sm:space-y-8 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8 sm:mb-10 bg-bg-card p-6 rounded-2xl border border-border-subtle shadow-xs">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-text-main tracking-tight font-display">
            Inventory & Stock
          </h1>
          <p className="text-xs text-text-muted font-normal mt-0.5">
            Manage product catalog, unit costs, selling prices, and real-time stock levels.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex bg-bg-alt p-1 rounded-xl border border-border-subtle shadow-xs">
             <button 
               onClick={() => setActiveTab('catalog')}
               className={cn(
                 "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer",
                 activeTab === 'catalog' ? "bg-brand-primary text-text-contrast shadow-xs" : "text-text-muted hover:text-text-main"
               )}
             >
               Catalog
             </button>
             <button 
               onClick={() => setActiveTab('history')}
               className={cn(
                 "px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer",
                 activeTab === 'history' ? "bg-brand-primary text-text-contrast shadow-xs" : "text-text-muted hover:text-text-main"
               )}
             >
               <History className="w-3.5 h-3.5" />
               History
             </button>
          </div>

          <button
            type="button"
            onClick={() => setShowCharts(!showCharts)}
            className={cn(
              "px-3.5 py-2 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs border",
              showCharts 
                ? "bg-brand-primary text-text-contrast border-brand-primary" 
                : "bg-bg-alt border-border-subtle text-text-muted hover:text-text-main hover:bg-bg-card"
            )}
            title="Toggle inventory analytics & visual charts"
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{showCharts ? 'Hide Insights' : 'Show Insights'}</span>
          </button>

          <div className="flex items-center bg-bg-alt border border-border-subtle rounded-xl overflow-hidden p-0.5 shadow-xs">
            <button
              onClick={() => downloadTemplate('csv')}
              className="px-2.5 py-1.5 text-xs font-semibold text-text-muted hover:text-text-main hover:bg-bg-card transition-colors flex items-center gap-1 border-r border-border-subtle cursor-pointer"
              title="Download CSV product template"
            >
              <Download className="w-3.5 h-3.5 text-brand-primary" />
              CSV
            </button>
            <button
              onClick={() => downloadTemplate('excel')}
              className="px-2.5 py-1.5 text-xs font-semibold text-text-muted hover:text-text-main hover:bg-bg-card transition-colors flex items-center gap-1 cursor-pointer"
              title="Download Excel product template"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              Excel
            </button>
          </div>

          <label className="bg-bg-alt border border-border-subtle px-3.5 py-2 rounded-xl cursor-pointer hover:bg-bg-card transition-colors flex items-center gap-2 group shadow-xs">
             {isUploading ? (
               <div className="w-3.5 h-3.5 border-2 border-border-subtle border-t-brand-primary rounded-full animate-spin" />
             ) : (
               <Upload className="w-3.5 h-3.5 text-text-muted group-hover:text-brand-primary transition-colors" />
             )}
             <span className="text-xs font-semibold text-text-main">Import</span>
             <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={handleBulkUploadFile} disabled={isUploading} />
          </label>

          {selectedProductIds.length > 0 && (
            <button
              onClick={handleBulkDeleteProducts}
              className="flex items-center gap-1.5 bg-red-500 hover:bg-brand-primary text-text-contrast px-3.5 py-2 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete ({selectedProductIds.length})
            </button>
          )}

          {(user?.role === 'admin' || user?.role === 'owner') && (
            <button
              onClick={() => setIsAdding(true)}
              className="flex items-center gap-1.5 bg-brand-primary text-text-contrast px-4 py-2 rounded-xl text-xs font-semibold hover:opacity-90 transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Product
            </button>
          )}
        </div>
      </div>

      {activeTab === 'catalog' ? (
        <>
          {showCharts && products.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 animate-in fade-in duration-300">
              <ChartCard title="Stock Value by Category" subtitle="Cost × quantity" badge="Doughnut">
                <DoughnutChart data={invCharts.byCat} fmt={(v) => formatCurrency(v, tenant?.currency)} />
              </ChartCard>
              <ChartCard title="Most Valuable Items" subtitle="Top stock holdings" badge="Ranked">
                <HorizontalBarChart data={invCharts.top} yWidth={100} />
              </ChartCard>
              <ChartCard title="Stock Health" subtitle="Items above reorder level" badge="Gauge" h={190}>
                <GaugeChart value={invCharts.healthy} thresholds={[0.6, 0.85]} label="of products healthy" height={180} />
              </ChartCard>
              <ChartCard title="Stock Movement" subtitle="Units in vs out per month" badge="Stacked">
                <StackedBarChart data={invCharts.flow} series={[{ key: 'In', color: C.emerald }, { key: 'Out', color: C.rose }]} />
              </ChartCard>
              <ChartCard title="Price vs Cost" subtitle="Each dot is a product" badge="Scatter">
                <ScatterPlot data={invCharts.scatter} xName="Cost" yName="Price" />
              </ChartCard>
              <ChartCard title="Stock vs Reorder Level" subtitle="Gap per product" badge="Range">
                <FloatingRangeChart data={invCharts.range} />
              </ChartCard>
              <ChartCard className="md:col-span-2 xl:col-span-3" title="Stock, Price & Value" subtitle="Bubble size = stock value" badge="Bubble" h={280}>
                <BubbleChart data={invCharts.bubble} xName="Stock" yName="Price" zName="Value" />
              </ChartCard>
            </div>
          )}

          {/* Inventory KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 sm:p-4 rounded-xl bg-bg-card border border-border-subtle shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-medium text-text-muted truncate">Stock Valuation</span>
                <div className="w-7 h-7 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center border border-blue-500/20 shrink-0">
                  <DollarSign className="w-3.5 h-3.5" />
                </div>
              </div>
              <div 
                className="text-sm xs:text-base sm:text-xl font-semibold font-mono text-text-main tabular-nums truncate block mt-0.5"
                title={formatCurrency(inventoryKPIs.totalValuation, tenant?.currency)}
              >
                {formatCurrency(inventoryKPIs.totalValuation, tenant?.currency)}
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-1">Total inventory value</span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-bg-card border border-border-subtle shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-medium text-text-muted truncate">Total SKUs</span>
                <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center border border-emerald-500/20 shrink-0">
                  <Box className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-sm xs:text-base sm:text-xl font-semibold font-mono text-text-main tabular-nums truncate block mt-0.5">
                {inventoryKPIs.totalProducts} <span className="text-xs font-normal text-text-muted">items</span>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-1">Catalog items</span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-bg-card border border-border-subtle shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-medium text-text-muted truncate">Low Stock</span>
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center border border-amber-500/20 shrink-0">
                  <AlertCircle className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-sm xs:text-base sm:text-xl font-semibold font-mono text-amber-600 tabular-nums truncate block mt-0.5">
                {inventoryKPIs.lowStockCount} <span className="text-xs font-normal text-amber-500/80">items</span>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-1">Below minimum level</span>
            </div>

            <div className="p-3.5 sm:p-4 rounded-xl bg-bg-card border border-border-subtle shadow-xs flex flex-col justify-between overflow-hidden min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <span className="text-xs font-medium text-text-muted truncate">Out of Stock</span>
                <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center border border-rose-500/20 shrink-0">
                  <Layers className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="text-sm xs:text-base sm:text-xl font-semibold font-mono text-rose-600 tabular-nums truncate block mt-0.5">
                {inventoryKPIs.outOfStockCount} <span className="text-xs font-normal text-rose-500/80">items</span>
              </div>
              <span className="text-[10px] text-text-muted block truncate mt-1">Depleted stock</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-xl group">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted opacity-80 group-focus-within:text-brand-primary transition-colors" />
              <input 
                type="text"
                placeholder="Search products by name, barcode, SKU or category..."
                className="w-full pl-14 pr-6 py-3.5 bg-bg-card border border-border-subtle rounded-xl text-xs font-medium text-text-main focus:outline-none focus:border-brand-primary transition-all tracking-normal"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-3 self-end sm:self-auto">
              <div className="flex bg-bg-alt p-1 rounded-xl border border-border-subtle text-xs font-medium ">
                <button
                  type="button"
                  onClick={() => setScrollMode('infinite')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                    scrollMode === 'infinite' ? "bg-brand-primary text-text-contrast shadow-xs font-semibold" : "text-text-muted hover:text-text-main"
                  )}
                >
                  Continuous Scroll
                </button>
                <button
                  type="button"
                  onClick={() => setScrollMode('paginated')}
                  className={cn(
                    "px-3 py-1.5 rounded-lg transition-all cursor-pointer",
                    scrollMode === 'paginated' ? "bg-brand-primary text-text-contrast shadow-xs font-semibold" : "text-text-muted hover:text-text-main"
                  )}
                >
                  Pages
                </button>
              </div>
              <span className="text-[10px] font-mono text-text-muted hidden md:inline">
                {filtered.length} products
              </span>
            </div>
          </div>

          <div className="bg-bg-card border border-border-subtle rounded-2xl overflow-hidden relative group">
            <ScrollArrows variant="strip">
              <table className="w-full">
                <thead>
                  <tr className="bg-bg-alt border-b border-border-subtle whitespace-nowrap">
                    <th className="px-4 py-5 text-center w-12">
                      <input
                        type="checkbox"
                        checked={selectedProductIds.length === filtered.length && filtered.length > 0}
                        onChange={handleSelectAll}
                        className="rounded border-border-subtle text-brand-primary focus:ring-brand-primary w-4 h-4 cursor-pointer"
                      />
                    </th>
                    <th className="px-6 py-5 text-left text-xs font-medium text-text-main">Asset Details</th>
                    <th className="px-6 py-5 text-left text-xs font-medium text-text-main">SKU / Code</th>
                    <th className="px-6 py-5 text-left text-xs font-medium text-text-main">Category</th>
                    <th className="px-6 py-5 text-left text-xs font-medium text-text-main">Price & Cost</th>
                    <th className="px-6 py-5 text-center text-xs font-medium text-text-main">Quantity in Stock</th>
                    <th className="px-6 py-5 text-right text-xs font-medium text-text-main">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-primary/10">
                  {paginatedProducts.map(product => {
                    const isSelected = selectedProductIds.includes(product.id);
                    return (
                      <tr
                        key={product.id}
                        className={cn(
                          "transition-all group/row",
                          isSelected ? "bg-brand-primary/10" : "hover:bg-brand-primary/[0.02]"
                        )}
                      >
                        <td className="px-4 py-6 text-center">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => handleToggleSelectProduct(product.id)}
                            className="rounded border-border-subtle text-brand-primary focus:ring-brand-primary w-4 h-4 cursor-pointer"
                          />
                        </td>
                        <td className="px-6 py-6 sm:py-8">
                          <div className="flex items-center gap-3 sm:gap-5">
                            <div className="w-10 h-10 bg-bg-alt border border-border-subtle rounded-xl flex items-center justify-center text-text-muted group-hover/row:bg-brand-primary group-hover/row:text-(--on-primary) transition-all">
                              <Box className="w-5 h-5" />
                            </div>
                            <div>
                              <p className="text-[13px] font-semibold text-text-main tracking-tight ">{product.name}</p>
                              <div className="flex items-center gap-2 mt-1 opacity-60">
                                 <p className="text-xs font-medium text-text-muted ">VERIFIED_NODE</p>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-6 sm:py-8">
                           <code className="px-2 py-0.5 bg-bg-alt border border-border-subtle text-[11px] font-mono font-semibold text-brand-primary rounded-md">
                              {product.sku || 'UNNAMED_NODE'}
                           </code>
                        </td>
                        <td className="px-6 py-6 sm:py-8 whitespace-nowrap">
                          <span className="text-xs font-medium border-b border-brand-primary pb-0.5">
                            {product.category || 'General'}
                          </span>
                        </td>
                        <td className="px-6 py-6 sm:py-8">
                          <div className="flex flex-col whitespace-nowrap">
                            <span className="zb-body font-semibold">
                              {formatCurrency(product.price, tenant?.currency || 'USD')} / {product.unit || 'pc'}
                            </span>
                            {product.secondaryUnit && product.secondaryPrice ? (
                              <span className="text-[10px] text-text-muted font-semibold mt-0.5">
                                {formatCurrency(product.secondaryPrice, tenant?.currency || 'USD')} / {product.secondaryUnit} ({product.secondaryConversionFactor} {product.unit || 'pc'}s)
                              </span>
                            ) : null}
                            <span className="zb-meta mt-1">Cost: {formatCurrency(product.cost, tenant?.currency || 'USD')}</span>
                          </div>
                        </td>
                        <td className="px-6 py-6 sm:py-8 text-center">
                          <div className="flex flex-col items-center">
                            <span className={cn(
                              "font-semibold font-mono text-sm tracking-tight px-3 py-1.5 rounded-xl transition-all text-center",
                              product.stockLevel <= (product.minStock || 5) 
                                 ? "text-brand-rose bg-brand-rose/10 border border-brand-rose animate-pulse" 
                                 : "text-brand-primary bg-brand-primary/5 border border-brand-primary"
                            )}>
                              {formatDetailedStock(product)}
                            </span>
                            <button 
                              onClick={() => setIsAdjusting(product.id)}
                              className="text-xs font-medium text-brand-primary hover:underline transition-all mt-1.5 bg-bg-card px-2 py-0.5 rounded border border-border-subtle hover:border-brand-primary whitespace-nowrap cursor-pointer"
                            >
                              Adjust
                            </button>
                          </div>
                        </td>
                        <td className="px-6 py-6 sm:py-8 text-right">
                          <div className="flex justify-end gap-1.5 transition-all">
                            {(user?.role === 'admin' || user?.role === 'owner' || user?.role === 'superadmin') && (
                              <>
                                <button 
                                  onClick={() => openEditModal(product)}
                                  className="p-1.5 bg-bg-card hover:bg-brand-primary text-text-muted hover:text-(--on-primary) rounded-lg border border-border-subtle hover:border-brand-primary transition-all cursor-pointer shadow-2xs"
                                  title="Edit Product & Pricing"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button 
                                  onClick={() => handleDelete(product.id, product.name)}
                                  className="p-1.5 bg-bg-card hover:opacity-90 text-text-muted hover:text-white rounded-lg border border-border-subtle hover:border-rose-600 transition-all cursor-pointer shadow-2xs"
                                  title="Delete Product"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </ScrollArrows>

            {/* Scroll Sentinel or Pagination Bar */}
            {scrollMode === 'infinite' ? (
              <div className="p-4 border-t border-border-subtle/50 flex flex-col items-center justify-center gap-2 bg-bg-card/50 text-xs font-semibold text-text-muted">
                {displayLimit < filtered.length ? (
                  <div ref={inventorySentinelRef} className="flex items-center gap-2 py-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-brand-primary animate-ping" />
                    <span>Scrolling down loads more products... ({paginatedProducts.length} of {filtered.length} loaded)</span>
                  </div>
                ) : (
                  filtered.length > 20 && (
                    <span className="text-[10px] opacity-60">✓ All {filtered.length} products loaded</span>
                  )
                )}
              </div>
            ) : (
              totalPages > 1 && (
                <div className="p-4 border-t border-border-subtle/50 flex flex-col sm:flex-row items-center justify-between gap-4 bg-bg-card/50 text-xs font-semibold text-text-main">
                  <span>
                    Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filtered.length)} - {Math.min(currentPage * itemsPerPage, filtered.length)} of {filtered.length} products
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-alt hover:bg-bg-card disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      Previous
                    </button>
                    <span className="px-3 py-1.5 bg-brand-primary text-text-contrast rounded-xl">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1.5 rounded-xl border border-border-subtle bg-bg-alt hover:bg-bg-card disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </>
      ) : (
        <div className="bg-bg-card border border-border-subtle rounded-2xl relative group overflow-hidden">
           <div className="absolute top-0 left-0 w-full h-1.5 bg-brand-emerald opacity-20" />
           <ScrollArrows variant="strip">
             <table className="w-full min-w-[800px]">
              <thead>
                  <tr className="bg-bg-alt/30 border-b border-border-subtle">
                  <th className="px-10 py-5 text-left text-xs font-medium text-text-muted opacity-80">Date & Time</th>
                  <th className="px-10 py-5 text-left text-xs font-medium text-text-muted opacity-80">Product Name</th>
                  <th className="px-10 py-5 text-left text-xs font-medium text-text-muted opacity-80">Activity Details</th>
                  <th className="px-10 py-5 text-right text-xs font-medium text-text-muted opacity-80">Change</th>
                  <th className="px-10 py-5 text-right text-xs font-medium text-text-muted opacity-80">New Quantity</th>
                  <th className="px-10 py-5 text-right text-xs font-medium text-text-muted opacity-80">New Value</th>
                  <th className="px-10 py-5 text-center text-xs font-medium text-text-muted opacity-80">ID Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/30">
                 {movements.map(m => {
                   const product = products.find(p => p.id === m.productId);
                   return (
                     <tr key={m.id} className="hover:bg-bg-alt/20 transition-all text-text-main group/row">
                        <td className="px-10 py-6 text-[12px] font-medium text-text-muted font-mono">
                           {m.date?.toDate().toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </td>
                        <td className="px-10 py-6">
                           <p className="font-semibold text-[13px] tracking-tight">{product?.name || 'TERMINATED_NODE'}</p>
                           <p className="text-[10px] text-text-muted font-mono opacity-40 tracking-tight">{m.productId}</p>
                        </td>
                        <td className="px-10 py-6">
                           <span className={cn(
                             "px-4 py-1.5 rounded-full text-xs font-medium   border",
                             m.type === 'purchase' ? "bg-brand-emerald/10 text-brand-emerald border-brand-emerald/20" :
                             m.type === 'sale' ? "bg-brand-primary/10 text-brand-primary border-brand-primary/20" :
                             m.type === 'adjustment' ? "bg-brand-rose/10 text-brand-rose border-brand-rose/20" : "bg-bg-alt text-text-muted border-border-subtle"
                           )}>
                             {m.type}
                           </span>
                        </td>
                        <td className={cn("px-10 py-6 text-right font-mono font-semibold text-lg tracking-tight", m.quantity > 0 ? "text-brand-emerald" : "text-brand-rose")}>
                           {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                        </td>
                        <td className="px-10 py-6 text-right text-text-muted font-mono font-semibold text-[13px] opacity-70">{m.newStock}</td>
                        <td className="px-10 py-6 text-right font-mono font-semibold text-[13px] text-text-main">
                           <div className="flex flex-col items-end">
                              <span>{formatCurrency(Math.abs(m.totalValue), tenant?.currency)}</span>
                              <span className="text-[10px] text-text-muted font-semibold opacity-40 mt-0.5">@ {formatCurrency(m.unitCost, tenant?.currency)}</span>
                           </div>
                        </td>
                        <td className="px-10 py-6 text-center font-mono text-[10px] text-text-muted opacity-40">
                           {m.referenceId?.substring(0, 12).toUpperCase()}...
                        </td>
                     </tr>
                   );
                 })}
              </tbody>
           </table>
        </ScrollArrows>
      </div>
      )}

      {/* Adjust Stock Modal */}
      <AnimatePresence>
        {isAdjusting && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
             <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdjusting(null)}
              className="absolute inset-0 bg-black/70" 
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card w-full max-w-md rounded-2xl relative z-10 overflow-hidden border border-border-subtle"
            >
              <div className="p-10 border-b border-border-subtle/30 bg-bg-alt/30">
                 <h2 className="text-xl font-semibold tracking-tight text-text-main">Asset <span className="text-text-muted font-normal">Adjustment</span></h2>
                 <p className="text-xs font-medium text-text-muted mt-2 opacity-60">Update stock levels for this product</p>
              </div>
              <form onSubmit={handleAdjustmentSubmit} className="p-10 space-y-8">
                <div className="space-y-6">
                   <div className="space-y-2.5">
                      <label className="text-xs font-medium text-text-muted opacity-60 pl-1">Quantity Change</label>
                      <div className="relative group">
                         <div className="absolute left-5 top-1/2 -translate-y-1/2 text-text-muted opacity-30 font-semibold">±</div>
                         <input 
                           type="number"
                           step="any"
                           required
                           placeholder="e.g., -0.5, +2"
                           className="w-full bg-bg-alt border border-border-subtle p-5 pl-12 rounded-2xl font-mono font-semibold text-lg text-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner"
                           value={adjustData.quantity}
                           onChange={e => setAdjustData({...adjustData, quantity: Number(e.target.value)})}
                         />
                      </div>
                      <p className="text-[10px] text-text-muted opacity-50 pl-1 tracking-tight">Use negative numbers for lost or damaged items, and positive numbers for extra items found.</p>
                   </div>
   
                   <div className="space-y-2.5">
                      <label className="text-xs font-medium text-text-muted opacity-60 pl-1">Reason for Change</label>
                      <select 
                        required
                        className="w-full bg-bg-alt border border-border-subtle p-5 rounded-2xl text-sm font-semibold text-text-main appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner"
                        value={adjustData.reason}
                        onChange={e => setAdjustData({...adjustData, reason: e.target.value})}
                      >
                         <option value="">Select a reason...</option>
                         <option value="Damage">Damaged / Spoiled</option>
                         <option value="Lost">Lost / Stolen</option>
                         <option value="Found">Found during stock count</option>
                         <option value="Initial">Correction of opening balance</option>
                      </select>
                   </div>
   
                   <div className="space-y-2.5">
                      <label className="text-xs font-medium text-text-muted opacity-60 pl-1">Contra Distribution Node</label>
                      <select 
                        required
                        className="w-full bg-bg-alt border border-border-subtle p-5 rounded-2xl text-sm font-semibold text-text-main appearance-none cursor-pointer focus:outline-none focus:ring-1 focus:ring-brand-primary shadow-inner"
                        value={adjustData.accountId}
                        onChange={e => setAdjustData({...adjustData, accountId: e.target.value})}
                      >
                         <option value="">Select Destination Ledger Node...</option>
                         {accounts.map(a => <option key={a.id} value={a.id} className="font-sans font-semibold">[{a.code}] {a.name}</option>)}
                      </select>
                   </div>
                </div>

                <div className="flex gap-4 pt-4">
                   <button 
                    type="button"
                    onClick={() => setIsAdjusting(null)}
                    className="flex-1 py-5 text-xs font-medium text-text-muted hover:text-text-main transition-colors bg-bg-alt/50 rounded-2xl"
                   >
                     Abort
                   </button>
                   <button 
                    type="submit"
                    className="flex-3 bg-brand-primary text-text-contrast py-5 rounded-2xl text-[12px] font-semibold hover:bg-brand-accent active:scale-95 transition-all shadow-sm cursor-pointer"
                   >
                     Commit to Ledger
                   </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add Product Modal */}
      <AnimatePresence>
        {isAdding && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAdding(false)}
              className="absolute inset-0 bg-black/70" 
            />
            
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-bg-card w-full max-w-2xl rounded-2xl overflow-hidden border border-border-subtle relative z-10"
            >
              <div className="p-10 border-b border-border-subtle/30 bg-bg-alt/30 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl font-semibold tracking-tight text-text-main">
                    Register <span className="text-text-muted opacity-40 font-normal">New Resource</span>
                  </h2>
                  <p className="text-xs font-medium text-text-muted mt-2 opacity-60">Standard Inventory Control System</p>
                </div>
                <button 
                  onClick={() => setIsAdding(false)}
                  className="w-12 h-12 rounded-2xl bg-bg-card border border-border-subtle flex items-center justify-center text-text-muted hover:text-brand-rose transition-all hover:rotate-90"
                >
                  <Plus className="w-6 h-6 rotate-45" />
                </button>
              </div>
 
              <form onSubmit={handleAdd} className="p-10 space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
                  <div className="md:col-span-2 space-y-2.5">
                    <label className="text-xs font-medium text-text-muted flex items-center gap-2 opacity-60 pl-1">
                      <Tag className="w-3.5 h-3.5" /> Resource Designation
                    </label>
                    <input 
                      required
                      className="w-full px-6 py-4 bg-bg-alt border border-border-subtle rounded-2xl text-[15px] focus:outline-none focus:ring-1 focus:ring-brand-primary font-semibold tracking-tight transition-all placeholder:text-text-muted/20 text-text-main shadow-inner"
                      placeholder="IDENTIFY RESOURCE..."
                      value={formData.name}
                      onChange={e => setFormData({...formData, name: e.target.value})}
                    />
                  </div>
                  
                  <div className="space-y-1.5">
                    <label>
                      <Barcode className="w-3.5 h-3.5 inline mr-1" /> SKU / Product ID
                    </label>
                    <input 
                      className="zb-input w-full"
                      value={formData.sku}
                      onChange={e => setFormData({...formData, sku: e.target.value})}
                    />
                  </div>
  
                  <div className="space-y-1.5">
                    <label>
                      Categorization
                    </label>
                    <input 
                      className="zb-input w-full "
                      placeholder="GENERAL"
                      value={formData.category}
                      onChange={e => setFormData({...formData, category: e.target.value})}
                    />
                  </div>
  
                  <div className="space-y-1.5">
                    <label>
                      <DollarSign className="w-3.5 h-3.5 inline mr-1" /> External Price
                    </label>
                    <input 
                      type="number" step="0.01" required
                      className="zb-input w-full"
                      value={formData.price}
                      onChange={e => setFormData({...formData, price: Number(e.target.value)})}
                    />
                  </div>
  
                  <div className="space-y-1.5">
                    <label>
                      Internal Unit Cost
                    </label>
                    <input 
                      type="number" step="0.01" required
                      className="zb-input w-full"
                      value={formData.cost}
                      onChange={e => setFormData({...formData, cost: Number(e.target.value)})}
                    />
                  </div>
  
                  <div className="space-y-1.5">
                    <label>
                      Tax Rate (%)
                    </label>
                    <input 
                      type="number" step="0.1" required
                      className="zb-input w-full"
                      value={formData.taxRate}
                      onChange={e => setFormData({...formData, taxRate: Number(e.target.value)})}
                    />
                  </div>
  
                  <div className="space-y-1.5">
                    <label>
                      Valuation Method
                    </label>
                    <select 
                      className="zb-input w-full cursor-pointer"
                      value={formData.valuationMethod}
                      onChange={e => setFormData({...formData, valuationMethod: e.target.value as 'WAC' | 'FIFO'})}
                    >
                       <option value="WAC">Weighted Average (WAC)</option>
                       <option value="FIFO">First-In First-Out (FIFO)</option>
                    </select>
                  </div>
  
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-text-muted flex items-center gap-1.5 opacity-80">
                      <Scale className="w-3.5 h-3.5 text-brand-primary" /> Base Unit of Measure
                    </label>
                    <select 
                      className="zb-input w-full cursor-pointer font-semibold"
                      value={formData.unit}
                      onChange={e => {
                        const newUnit = e.target.value;
                        setFormData({
                          ...formData, 
                          unit: newUnit,
                          allowDecimals: isDecimalUnit(newUnit)
                        });
                      }}
                    >
                      {STANDARD_UNITS.map(u => (
                        <option key={u.value} value={u.value}>
                          {u.label} ({u.category})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-text-muted flex items-center gap-1.5 opacity-80">
                      Measurement Mode
                    </label>
                    <div className="flex items-center gap-3 pt-2">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-text-main ">
                        <input 
                          type="checkbox"
                          checked={formData.allowDecimals}
                          onChange={e => setFormData({ ...formData, allowDecimals: e.target.checked })}
                          className="w-4 h-4 rounded border-border-subtle text-brand-primary focus:ring-brand-primary"
                        />
                        Allow Fractional / Decimal Sales (e.g. 0.25 kg, 1.5 Ltr)
                      </label>
                    </div>
                  </div>

                  {/* Multi-packaging / Multi-Unit Section (Pharma & Wholesale) */}
                  <div className="md:col-span-2 p-6 bg-bg-alt/40 rounded-2xl border border-border-subtle space-y-4">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-medium text-brand-primary flex items-center gap-2">
                        <Layers className="w-4 h-4" /> Multi-Packaging & Unit Conversions (e.g., Tablets, Strips, Boxes, Packets)
                      </p>
                      <span className="text-[10px] text-text-muted font-semibold ">Optional</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                      <div>
                        <label className="text-xs font-medium text-text-muted">Secondary Unit (e.g. Strip)</label>
                        <input 
                          type="text"
                          placeholder="e.g. Strip, Packet"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.secondaryUnit}
                          onChange={e => setFormData({ ...formData, secondaryUnit: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-muted">Ratio in Base Units (e.g. 12)</label>
                        <input 
                          type="number"
                          placeholder="1 Strip = X Base Units"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.secondaryConversionFactor || ''}
                          onChange={e => setFormData({ ...formData, secondaryConversionFactor: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-muted">Secondary Price</label>
                        <input 
                          type="number" step="0.01"
                          placeholder="Price per Secondary Unit"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.secondaryPrice || ''}
                          onChange={e => setFormData({ ...formData, secondaryPrice: Number(e.target.value) })}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-border-subtle/30 pt-4">
                      <div>
                        <label className="text-xs font-medium text-text-muted">Tertiary Unit (e.g. Box, Carton)</label>
                        <input 
                          type="text"
                          placeholder="e.g. Box, Carton"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.tertiaryUnit}
                          onChange={e => setFormData({ ...formData, tertiaryUnit: e.target.value })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-muted">Ratio in Base Units (e.g. 120)</label>
                        <input 
                          type="number"
                          placeholder="1 Box = X Base Units"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.tertiaryConversionFactor || ''}
                          onChange={e => setFormData({ ...formData, tertiaryConversionFactor: Number(e.target.value) })}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-text-muted">Tertiary Price</label>
                        <input 
                          type="number" step="0.01"
                          placeholder="Price per Tertiary Unit"
                          className="zb-input w-full text-xs font-semibold mt-1"
                          value={formData.tertiaryPrice || ''}
                          onChange={e => setFormData({ ...formData, tertiaryPrice: Number(e.target.value) })}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="md:col-span-2 space-y-1.5">
                    <label className="text-xs font-medium text-text-muted flex items-center gap-1.5 opacity-80">
                      <HardDrive className="w-3.5 h-3.5 inline" /> Opening Stock Level ({formData.unit || 'pc'}s)
                    </label>
                    <input 
                      type="number" step="any" required
                      disabled={Boolean(editingProductId)}
                      className="zb-input w-full text-center font-semibold text-lg"
                      value={formData.stockLevel}
                      onChange={e => setFormData({...formData, stockLevel: Number(e.target.value)})}
                    />
                    {editingProductId && (
                      <p className="text-[10px] font-semibold text-text-muted text-center opacity-60">To adjust stock for existing products, use the "Modify Stock" button in the inventory table.</p>
                    )}
                  </div>
                </div>
 
                <div className="flex flex-col sm:flex-row gap-4 pt-6 border-t border-border-subtle/30">
                  <button 
                    type="button" 
                    onClick={() => setIsAdding(false)}
                    className="zb-btn flex-1"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    className="zb-btn-primary flex-2"
                  >
                    Save Product
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BULK UPLOAD PREVIEW MODAL */}
      <AnimatePresence>
        {isBulkModalOpen && (
          <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-2xl max-w-4xl w-full overflow-hidden shadow-sm flex flex-col max-h-[85vh]"
            >
              <div className="p-6 border-b border-border-subtle flex items-center justify-between bg-bg-alt/50">
                <div>
                  <h3 className="text-lg font-semibold text-text-main flex items-center gap-2">
                    <Upload className="w-5 h-5 text-brand-primary" /> Bulk Product Import Preview
                  </h3>
                  <p className="text-xs text-text-muted mt-0.5">
                    Review parsed product rows before committing to the inventory catalog.
                  </p>
                </div>
                <button
                  onClick={() => setIsBulkModalOpen(false)}
                  className="p-2 text-text-muted hover:text-text-main rounded-xl hover:bg-bg-alt transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 overflow-y-auto space-y-4 flex-1">
                <div className="flex items-center justify-between bg-bg-alt/30 p-3 rounded-2xl border border-border-subtle text-xs font-semibold text-text-main">
                  <span>Total Rows: {previewProducts.length}</span>
                  <span className="text-emerald-600">Valid: {previewProducts.filter(r => !r.hasError).length}</span>
                  {previewProducts.some(r => r.hasError) && (
                    <span className="text-red-500">Errors: {previewProducts.filter(r => r.hasError).length}</span>
                  )}
                </div>

                <div className="border border-border-subtle rounded-2xl overflow-hidden max-h-80 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-bg-alt text-text-muted font-semibold text-left border-b border-border-subtle">
                        <th className="p-3">Status</th>
                        <th className="p-3">Product Name</th>
                        <th className="p-3">SKU</th>
                        <th className="p-3">Barcode</th>
                        <th className="p-3">Category</th>
                        <th className="p-3 text-right">Cost</th>
                        <th className="p-3 text-right">Price</th>
                        <th className="p-3 text-center">Opening Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {previewProducts.map((p) => (
                        <tr key={p.id} className={cn("hover:bg-bg-alt/20", p.hasError && "bg-red-500/5")}>
                          <td className="p-3">
                            {p.hasError ? (
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-500/10 text-red-500 rounded-md">Missing Name</span>
                            ) : (
                              <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-500/10 text-emerald-600 rounded-md">Ready</span>
                            )}
                          </td>
                          <td className="p-3 font-semibold text-text-main">{p.name || '(Empty)'}</td>
                          <td className="p-3 font-mono text-text-muted">{p.sku || '-'}</td>
                          <td className="p-3 font-mono text-text-muted">{p.barcode || '-'}</td>
                          <td className="p-3">{p.category}</td>
                          <td className="p-3 text-right font-mono">{formatCurrency(p.cost, tenant?.currency || 'USD')}</td>
                          <td className="p-3 text-right font-mono font-semibold text-text-main">{formatCurrency(p.price, tenant?.currency || 'USD')}</td>
                          <td className="p-3 text-center font-mono font-semibold text-brand-primary">{p.stockLevel} {p.unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="p-6 border-t border-border-subtle flex items-center justify-end gap-3 bg-bg-alt/50">
                <button
                  type="button"
                  onClick={() => setIsBulkModalOpen(false)}
                  className="px-6 py-2.5 rounded-xl border border-border-subtle text-xs font-semibold text-text-main hover:bg-bg-alt transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmBulkImport}
                  disabled={isImporting || previewProducts.filter(r => !r.hasError).length === 0}
                  className="px-6 py-2.5 rounded-xl bg-brand-primary text-text-contrast text-xs font-semibold hover:bg-brand-accent transition-all shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {isImporting ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  Confirm & Import ({previewProducts.filter(r => !r.hasError).length})
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
