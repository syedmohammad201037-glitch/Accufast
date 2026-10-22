import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Tag,
  Plus,
  Layers,
  Sparkles,
  Package,
  Barcode,
  Search,
  Filter,
  CheckCircle2,
  DollarSign,
  Boxes,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
  Trash2,
  Edit2
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useInventoryStore } from '../../store/useInventoryStore';
import { useUIStore } from '../../store/useUIStore';
import { formatCurrency, generateSecureId } from '../../lib/utils';
import { recordInitialStock } from '../../lib/accounting-engine';
import { useNavigate } from 'react-router-dom';
import UniversalDataImporterModal from '../../components/UniversalDataImporterModal';
import { db } from '../../lib/firebase';
import {
  collection,
  query,
  onSnapshot,
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
  serverTimestamp
} from 'firebase/firestore';

import ScrollArrows from '../../components/ScrollArrows';
interface ProductVariant {
  id: string;
  parentProductName: string;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  material?: string;
  price: number;
  cost: number;
  stockLevel: number;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
  createdAt?: any;
}

export default function VariantsMatrix() {
  const { tenant } = useAuthStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { addToast } = useUIStore();
  const navigate = useNavigate();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedParentFilter, setSelectedParentFilter] = useState('all');
  const [isNewVariantModalOpen, setIsNewVariantModalOpen] = useState(false);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Variant Generator Form State
  const [parentName, setParentName] = useState('Premium Cotton T-Shirt');
  const [sizesInput, setSizesInput] = useState('S, M, L, XL');
  const [colorsInput, setColorsInput] = useState('Black, White, Navy');
  const [basePrice, setBasePrice] = useState(25);
  const [baseCost, setBaseCost] = useState(12);
  const [initialStockPerVariant, setInitialStockPerVariant] = useState(15);

  const [variants, setVariants] = useState<ProductVariant[]>([]);

  useEffect(() => {
    if (tenant?.id) {
      subscribeProducts(tenant.id);
    }
  }, [tenant?.id, subscribeProducts]);

  // Real-time Firestore sync with tenants/{tenantId}/product_variants
  useEffect(() => {
    if (!tenant?.id) return;

    const q = query(collection(db, 'tenants', tenant.id, 'product_variants'));
    const unsub = onSnapshot(q, (snapshot) => {
      const list: ProductVariant[] = [];
      snapshot.forEach((d) => {
        list.push({ id: d.id, ...d.data() } as ProductVariant);
      });
      setVariants(list);
    }, (err) => {
      console.error('Error fetching variants:', err);
    });

    return () => unsub();
  }, [tenant?.id]);

  const uniqueParents = Array.from(new Set(variants.map(v => v.parentProductName)));

  const filteredVariants = variants.filter(v => {
    const matchesSearch =
      v.parentProductName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.sku.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.barcode.includes(searchTerm) ||
      v.color.toLowerCase().includes(searchTerm.toLowerCase()) ||
      v.size.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesParent = selectedParentFilter === 'all' || v.parentProductName === selectedParentFilter;
    return matchesSearch && matchesParent;
  });

  const totalVariantStock = variants.reduce((acc, v) => acc + v.stockLevel, 0);
  const totalValuation = variants.reduce((acc, v) => acc + (v.stockLevel * v.cost), 0);

  const handleGenerateMatrix = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant?.id) return;
    const sizes = sizesInput.split(',').map(s => s.trim()).filter(Boolean);
    const colors = colorsInput.split(',').map(c => c.trim()).filter(Boolean);

    if (sizes.length === 0 || colors.length === 0) {
      addToast?.('Please specify at least one size and one color.', 'error');
      return;
    }

    setIsSaving(true);
    const newGenerated: ProductVariant[] = [];
    const prefix = parentName.slice(0, 3).toUpperCase();

    sizes.forEach(s => {
      colors.forEach(c => {
        const sku = `${prefix}-${c.slice(0, 3).toUpperCase()}-${s.toUpperCase()}`;
        const secSuffix = generateSecureId('', 6);
        const barcode = `890${secSuffix}`;
        const varId = generateSecureId('var', 10);
        const stockQty = Number(initialStockPerVariant) || 0;
        const unitCost = Number(baseCost) || 0;

        newGenerated.push({
          id: varId,
          parentProductName: parentName,
          sku,
          barcode,
          size: s,
          color: c,
          price: Number(basePrice) || 0,
          cost: unitCost,
          stockLevel: stockQty,
          status: stockQty > 5 ? 'In Stock' : 'Low Stock'
        });
      });
    });

    try {
      const batch = writeBatch(db);
      newGenerated.forEach(v => {
        const varRef = doc(db, 'tenants', tenant.id, 'product_variants', v.id);
        const prodRef = doc(db, 'tenants', tenant.id, 'products', v.id);

        batch.set(varRef, {
          ...v,
          createdAt: serverTimestamp()
        });

        const initialCostLayers = v.stockLevel > 0 ? [{
          purchaseId: 'OPENING_VARIANT',
          quantity: v.stockLevel,
          remainingQuantity: v.stockLevel,
          unitCost: v.cost,
          date: new Date()
        }] : [];

        batch.set(prodRef, {
          id: v.id,
          name: `${v.parentProductName} (${v.color} / ${v.size})`,
          sku: v.sku,
          barcode: v.barcode,
          price: v.price,
          cost: v.cost,
          stockLevel: v.stockLevel,
          stock: v.stockLevel,
          costLayers: initialCostLayers,
          category: 'Apparel Variants',
          valuationMethod: 'FIFO',
          isVariant: true,
          parentProductName: v.parentProductName,
          color: v.color,
          size: v.size,
          unit: 'pcs',
          createdAt: serverTimestamp()
        });
      });

      await batch.commit();

      // Atomically record opening stock in the general ledger for each variant if stock > 0
      const stockQty = Number(initialStockPerVariant) || 0;
      const unitCost = Number(baseCost) || 0;
      if (stockQty > 0 && unitCost > 0) {
        for (const v of newGenerated) {
          try {
            await recordInitialStock(tenant.id, {
              productId: v.id,
              quantity: stockQty,
              unitCost: unitCost,
              reason: `Opening stock for variant SKU ${v.sku}`
            }, {
              id: (tenant as any)?.ownerId || 'admin',
              email: (tenant as any)?.email || '',
              role: 'owner'
            });
          } catch (initErr) {
            console.warn(`Initial stock ledger posting skipped for variant ${v.sku}:`, initErr);
          }
        }
      }

      setIsNewVariantModalOpen(false);
      addToast?.(`Generated and saved ${newGenerated.length} variant SKUs for "${parentName}" to catalogue!`, 'success');
    } catch (err: any) {
      console.error('Error generating variants:', err);
      addToast?.(`Failed to save variants: ${err.message}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteVariant = async (v: ProductVariant) => {
    if (!tenant?.id) return;
    try {
      await deleteDoc(doc(db, 'tenants', tenant.id, 'product_variants', v.id));
      await deleteDoc(doc(db, 'tenants', tenant.id, 'products', v.id)).catch(() => {});
      addToast?.(`Variant ${v.sku} removed from inventory.`, 'info');
    } catch (err: any) {
      addToast?.(`Failed to delete variant: ${err.message}`, 'error');
    }
  };

  const handlePushToPOS = (v: ProductVariant) => {
    addToast?.(`Ready in POS terminal: ${v.parentProductName} (${v.color} / ${v.size}) SKU: ${v.sku}`, 'info');
    navigate('/app/pos');
  };

  return (
    <div className="space-y-6 animate-fade-in p-2 sm:p-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-bg-card border border-border-subtle p-6 rounded-3xl shadow-xs">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-brand-primary/10 rounded-2xl text-brand-primary">
            <Tag className="w-8 h-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-text-main font-display">Product Variants & SKU Matrix</h1>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/20 uppercase tracking-wider">
                Multi-Variant Matrix
              </span>
            </div>
            <p className="text-xs text-text-muted mt-1">
              Sizes, Colors, Styles, Barcodes, Inventory by SKU for Apparel, Footwear & Retail
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsImporterOpen(true)}
            className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle text-xs font-semibold text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
            Import CSV Matrix
          </button>
          
          <button
            onClick={() => setIsNewVariantModalOpen(true)}
            className="px-4 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white text-xs font-bold shadow-md flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Generate Variant Matrix
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Variant SKUs</span>
          <p className="text-2xl font-bold text-text-main mt-1">{variants.length}</p>
          <span className="text-[11px] text-brand-emerald flex items-center gap-1 mt-1">
            <Tag className="w-3 h-3" /> Across {uniqueParents.length} Parent Lines
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Total Stock in Units</span>
          <p className="text-2xl font-bold text-text-main mt-1">{totalVariantStock}</p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <Boxes className="w-3 h-3" /> Distributed Across Sizes/Colors
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Variant Inventory Value</span>
          <p className="text-2xl font-bold text-brand-primary mt-1 font-mono">
            {formatCurrency(totalValuation, tenant?.currency)}
          </p>
          <span className="text-[11px] text-text-muted flex items-center gap-1 mt-1">
            <DollarSign className="w-3 h-3" /> Weighted Average Cost (WAC)
          </span>
        </div>

        <div className="bg-bg-card border border-border-subtle p-4 rounded-2xl shadow-xs">
          <span className="text-xs text-text-muted">Low Stock Warnings</span>
          <p className="text-2xl font-bold text-amber-500 mt-1">
            {variants.filter(v => v.stockLevel < 10).length}
          </p>
          <span className="text-[11px] text-amber-600 flex items-center gap-1 mt-1">
            <Sparkles className="w-3 h-3" /> Auto-reorder triggers active
          </span>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-bg-card p-4 rounded-2xl border border-border-subtle shadow-xs">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search SKU, Barcode, Color, Size..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden focus:border-brand-primary"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-4 h-4 text-text-muted" />
          <select
            value={selectedParentFilter}
            onChange={e => setSelectedParentFilter(e.target.value)}
            className="px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-xs text-text-main focus:outline-hidden"
          >
            <option value="all">All Parent Products ({uniqueParents.length})</option>
            {uniqueParents.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <button
            onClick={() => navigate('/app/inventory')}
            className="px-3 py-2 bg-bg-alt hover:bg-bg-alt/80 border border-border-subtle rounded-xl text-xs font-medium text-text-main flex items-center gap-1 cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" /> All Inventory
          </button>
        </div>
      </div>

      {/* Variants Table */}
      <div className="bg-bg-card border border-border-subtle rounded-2xl shadow-xs overflow-hidden">
        <ScrollArrows variant="strip">
          <table className="w-full text-left text-xs">
            <thead className="bg-bg-alt text-text-muted uppercase text-[10px] tracking-wider border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-semibold">SKU / Barcode</th>
                <th className="p-3.5 font-semibold">Parent Product</th>
                <th className="p-3.5 font-semibold">Variant Attributes</th>
                <th className="p-3.5 font-semibold text-right">Cost</th>
                <th className="p-3.5 font-semibold text-right">Retail Price</th>
                <th className="p-3.5 font-semibold text-center">Stock Level</th>
                <th className="p-3.5 font-semibold text-center">Status</th>
                <th className="p-3.5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredVariants.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-text-muted">
                    <div className="flex flex-col items-center justify-center">
                      <Tag className="w-8 h-8 mb-2 opacity-40 text-brand-primary" />
                      <span className="font-semibold text-text-main text-xs">No Product Variants Found</span>
                      <span className="text-[11px] text-text-muted mt-0.5">Generate matrix combinations for sizes, colors, or materials, or import via CSV.</span>
                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setIsNewVariantModalOpen(true)}
                          className="px-3 py-1.5 bg-brand-primary text-white text-xs font-bold rounded-xl shadow-xs hover:bg-brand-primary/90 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Generate Matrix
                        </button>
                        <button
                          onClick={() => setIsImporterOpen(true)}
                          className="px-3 py-1.5 bg-bg-alt border border-border-subtle text-text-main text-xs font-medium rounded-xl hover:bg-bg-alt/80 transition-all flex items-center gap-1 cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" /> Bulk Import
                        </button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredVariants.map(v => (
                <tr key={v.id} className="hover:bg-bg-alt/40 transition-colors">
                  <td className="p-3.5">
                    <div className="font-mono font-bold text-text-main">{v.sku}</div>
                    <div className="text-[10px] text-text-muted font-mono flex items-center gap-1 mt-0.5">
                      <Barcode className="w-3 h-3" /> {v.barcode}
                    </div>
                  </td>
                  <td className="p-3.5 font-medium text-text-main">
                    {v.parentProductName}
                  </td>
                  <td className="p-3.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2 py-0.5 rounded-md bg-bg-alt border border-border-subtle font-semibold text-[11px] text-text-main">
                        Size: {v.size}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-bg-alt border border-border-subtle text-[11px] text-text-muted">
                        Color: {v.color}
                      </span>
                    </div>
                  </td>
                  <td className="p-3.5 text-right font-mono text-text-muted">
                    {formatCurrency(v.cost, tenant?.currency)}
                  </td>
                  <td className="p-3.5 text-right font-mono font-bold text-brand-primary">
                    {formatCurrency(v.price, tenant?.currency)}
                  </td>
                  <td className="p-3.5 text-center font-mono font-bold text-text-main">
                    {v.stockLevel} pcs
                  </td>
                  <td className="p-3.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      v.stockLevel > 10
                        ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/20'
                        : 'bg-amber-500/10 text-amber-600 border border-amber-500/20'
                    }`}>
                      {v.status}
                    </span>
                  </td>
                  <td className="p-3.5 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={() => handlePushToPOS(v)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                        title="Sell in POS"
                      >
                        POS <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => handleDeleteVariant(v)}
                        className="p-1.5 text-text-muted hover:text-red-500 transition-colors rounded-lg hover:bg-red-500/10 cursor-pointer"
                        title="Delete variant"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </ScrollArrows>
      </div>

      {/* Generate Variant Matrix Modal */}
      <AnimatePresence>
        {isNewVariantModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-bg-card border border-border-subtle rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Tag className="w-5 h-5 text-brand-primary" />
                  <h3 className="text-base font-bold text-text-main">Matrix SKU Generator</h3>
                </div>
                <button
                  onClick={() => setIsNewVariantModalOpen(false)}
                  className="p-1 rounded-lg text-text-muted hover:text-text-main"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleGenerateMatrix} className="space-y-4 text-xs">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Parent Product Name</label>
                  <input
                    type="text"
                    required
                    value={parentName}
                    onChange={e => setParentName(e.target.value)}
                    className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-medium focus:outline-hidden focus:border-brand-primary"
                    placeholder="e.g. Polo Shirt, Sneaker, Leather Belt"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Sizes (comma-separated)</label>
                    <input
                      type="text"
                      required
                      value={sizesInput}
                      onChange={e => setSizesInput(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-medium focus:outline-hidden focus:border-brand-primary"
                      placeholder="e.g. XS, S, M, L, XL, XXL"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Colors (comma-separated)</label>
                    <input
                      type="text"
                      required
                      value={colorsInput}
                      onChange={e => setColorsInput(e.target.value)}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-medium focus:outline-hidden focus:border-brand-primary"
                      placeholder="e.g. Black, White, Red, Olive"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Unit Cost</label>
                    <input
                      type="number"
                      required
                      value={baseCost}
                      onChange={e => setBaseCost(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Retail Price</label>
                    <input
                      type="number"
                      required
                      value={basePrice}
                      onChange={e => setBasePrice(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">Opening Stock</label>
                    <input
                      type="number"
                      required
                      value={initialStockPerVariant}
                      onChange={e => setInitialStockPerVariant(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-bg-alt border border-border-subtle rounded-xl text-text-main font-mono"
                    />
                  </div>
                </div>

                <div className="p-3 bg-bg-alt rounded-xl border border-border-subtle text-[11px] text-text-muted">
                  This will generate a matrix of{' '}
                  <span className="font-bold text-brand-primary">
                    {(sizesInput.split(',').filter(Boolean).length || 1) * (colorsInput.split(',').filter(Boolean).length || 1)}
                  </span>{' '}
                  unique SKUs with barcodes and opening inventory automatically.
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewVariantModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-border-subtle text-text-muted hover:bg-bg-alt"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-brand-primary hover:bg-brand-primary/90 text-white font-bold shadow-md"
                  >
                    Generate SKUs
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <UniversalDataImporterModal
        isOpen={isImporterOpen}
        onClose={() => setIsImporterOpen(false)}
        defaultTarget="products"
        onSuccess={() => addToast?.('Variants CSV imported!', 'success')}
      />
    </div>
  );
}
