import React, { useState } from 'react';
import {
  ScanBarcode,
  Camera,
  Search,
  Package,
  Printer,
  Plus,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  Boxes,
  DollarSign,
  Tag,
  Download
} from 'lucide-react';
import { useInventoryStore } from '../store/useInventoryStore';
import { useAuthStore } from '../store/useAuthStore';
import type { Product } from '../types';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { formatCurrency } from '../lib/utils';
import { playScanBeep } from '../lib/sound-utils';

export default function BarcodeHub() {
  const { products } = useInventoryStore();
  const { tenant } = useAuthStore();

  const [scannerOpen, setScannerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [scannedHistory, setScannedHistory] = useState<Array<{ code: string; product?: Product; time: string }>>([]);

  const handleBarcodeScanned = (code: string, product?: Product) => {
    const time = new Date().toLocaleTimeString();
    setScannedHistory((prev) => [{ code, product, time }, ...prev.slice(0, 19)]);
    if (product) {
      setSelectedProduct(product);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (!searchQuery.trim()) return false;
    const q = searchQuery.toLowerCase();
    return (
      (p.name && p.name.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.toLowerCase().includes(q)) ||
      (p.sku && p.sku.toLowerCase().includes(q))
    );
  });

  const printBarcodeLabel = (prod: Product) => {
    const printWindow = window.open('', '_blank', 'width=400,height=300');
    if (!printWindow) return;
    printWindow.document.write(`
      <html>
        <head>
          <title>Barcode Label - ${prod.name}</title>
          <style>
            body { font-family: monospace; text-align: center; margin: 10px; }
            .label { border: 1px dashed #999; padding: 12px; border-radius: 6px; max-width: 260px; margin: auto; }
            .title { font-size: 13px; font-weight: bold; margin-bottom: 4px; }
            .code { font-size: 16px; letter-spacing: 2px; font-weight: bold; margin: 8px 0; }
            .price { font-size: 14px; font-weight: bold; color: #111; }
            .meta { font-size: 10px; color: #555; }
          </style>
        </head>
        <body>
          <div class="label">
            <div class="meta">${tenant?.name || 'ACCUFAST STORE'}</div>
            <div class="title">${prod.name}</div>
            <div class="code">||| |||| || |||||| |</div>
            <div class="code">${prod.barcode || prod.sku || prod.id}</div>
            <div class="price">${formatCurrency(prod.price || 0, tenant?.currency || 'PKR')}</div>
          </div>
          <script>
            window.onload = function() { window.print(); window.close(); }
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto px-4 sm:px-8 py-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-normal text-text-main tracking-tight">
            Barcode Scanner &amp; Label Hub
          </h1>
          <p className="text-xs sm:text-sm text-text-muted mt-1">
            Real-time camera scanning, hardware gun lookup, and instant stock verification
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setScannerOpen(true)}
            className="px-4 py-2 bg-text-main text-bg-main rounded-lg text-xs font-bold transition-all flex items-center gap-2 shadow-xs cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span>Launch Camera Scanner</span>
          </button>
        </div>
      </div>

      {/* Main Grid: 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column: Quick Lookup & Scanned Details (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          
          {/* Quick Search Box */}
          <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs space-y-3">
            <h3 className="text-xs font-semibold text-text-muted">
              Live Product Search &amp; Barcode Lookup
            </h3>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Scan barcode or type item name, SKU..."
                className="w-full pl-10 pr-4 py-2.5 bg-bg-alt/60 border border-border-subtle rounded-xl text-xs font-mono text-text-main focus:border-brand-primary focus:bg-bg-card transition-colors"
              />
            </div>

            {/* Quick dropdown results */}
            {filteredProducts.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-1 pt-2 border-t border-border-subtle">
                {filteredProducts.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setSelectedProduct(p);
                      setSearchQuery('');
                    }}
                    className="w-full p-2.5 rounded-xl hover:bg-bg-alt text-left flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-semibold text-text-main">{p.name}</p>
                      <p className="text-[11px] font-mono text-text-muted">
                        Barcode: {p.barcode || 'None'} • SKU: {p.sku || '-'}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-brand-primary">
                      {formatCurrency(p.price || 0, tenant?.currency || 'PKR')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Active Product Card */}
          {selectedProduct ? (
            <div className="p-6 rounded-2xl bg-bg-card border border-border-subtle shadow-xs space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-brand-primary/10 text-brand-primary">
                    {selectedProduct.category || 'General'}
                  </span>
                  <h2 className="text-lg font-semibold text-text-main">
                    {selectedProduct.name}
                  </h2>
                  <p className="text-xs font-mono text-text-muted">
                    Barcode: <span className="font-medium text-text-main">{selectedProduct.barcode || 'N/A'}</span>
                  </p>
                </div>

                <button
                  onClick={() => printBarcodeLabel(selectedProduct)}
                  className="px-3.5 py-2 rounded-xl bg-bg-alt hover:bg-bg-card border border-border-subtle text-xs font-medium text-text-main flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Label</span>
                </button>
              </div>

              {/* Stat Boxes */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-bg-alt border border-border-subtle">
                  <span className="text-xs font-medium text-text-muted block">
                    Selling Price
                  </span>
                  <p className="text-base font-semibold text-text-main font-mono mt-0.5">
                    {formatCurrency(selectedProduct.price || 0, tenant?.currency || 'PKR')}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-bg-alt border border-border-subtle">
                  <span className="text-xs font-medium text-text-muted block">
                    Current Stock
                  </span>
                  <p className="text-base font-semibold text-text-main font-mono mt-0.5">
                    {selectedProduct.stockLevel ?? 0} {selectedProduct.unit || 'units'}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-bg-alt border border-border-subtle">
                  <span className="text-xs font-medium text-text-muted block">
                    Cost (WAC)
                  </span>
                  <p className="text-base font-semibold text-text-main font-mono mt-0.5">
                    {formatCurrency(selectedProduct.cost || 0, tenant?.currency || 'PKR')}
                  </p>
                </div>
              </div>

              {/* Barcode Visual Preview */}
              <div className="p-4 rounded-xl bg-bg-alt/50 border border-border-subtle text-center space-y-2">
                <p className="text-xs font-medium text-text-muted">
                  Generated Barcode Preview
                </p>
                <div className="font-mono text-2xl tracking-widest font-normal text-text-main select-all py-1">
                  {selectedProduct.barcode || selectedProduct.sku || selectedProduct.id}
                </div>
                <p className="text-xs text-text-muted">
                  Standard 1D EAN/UPC Code — Compatible with handheld scanners
                </p>
              </div>
            </div>
          ) : (
            <div className="p-8 rounded-2xl bg-bg-card border border-border-subtle shadow-xs text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto">
                <ScanBarcode className="w-6 h-6 stroke-[2]" />
              </div>
              <h3 className="text-base font-semibold text-text-main">No Product Selected</h3>
              <p className="text-xs text-text-muted max-w-sm mx-auto">
                Scan any barcode or search the catalog above to view stock, price, and print labels.
              </p>
            </div>
          )}

        </div>

        {/* Right Column: Scan History & Hardware Scanner Status (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          
          {/* Hardware Scanner Status */}
          <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <h4 className="text-xs font-semibold text-text-main">
                Hardware Scanner Ready
              </h4>
            </div>
            <p className="text-xs text-text-muted leading-relaxed">
              USB and Bluetooth barcode scanners automatically transmit scan data as keystrokes.
            </p>
          </div>

          {/* Recent Scans Feed */}
          <div className="p-5 rounded-2xl bg-bg-card border border-border-subtle shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-text-muted">
                Recent Scans
              </h3>
              <span className="text-[11px] font-mono text-text-muted">
                {scannedHistory.length} items
              </span>
            </div>

            {scannedHistory.length > 0 ? (
              <div className="divide-y divide-border-subtle max-h-80 overflow-y-auto">
                {scannedHistory.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => item.product && setSelectedProduct(item.product)}
                    className="py-2.5 flex items-center justify-between gap-3 hover:bg-bg-alt/50 rounded-lg px-1 transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-text-main truncate">
                        {item.product ? item.product.name : 'Unregistered Barcode'}
                      </p>
                      <p className="text-[11px] font-mono text-text-muted truncate">
                        {item.code}
                      </p>
                    </div>
                    <span className="text-[10px] text-text-muted font-mono shrink-0">
                      {item.time}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-text-muted text-center py-6">
                Scanned items will appear here in real time.
              </p>
            )}
          </div>

        </div>

      </div>

      {/* Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScanned}
        allowContinuous={true}
      />
    </div>
  );
}
