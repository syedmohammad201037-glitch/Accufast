import React from 'react';
import BgImage from '../BgImage';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShoppingCart,
  CreditCard,
  Barcode,
  Check,
  Package,
  Layers,
  FileCheck,
  DollarSign,
  ArrowRight,
  Printer
} from 'lucide-react';

interface PosFlowMockupProps {
  activeStep: number;
}

export default function PosFlowMockup({ activeStep }: PosFlowMockupProps) {
  return (
    <div className="relative rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-200/50 overflow-hidden text-slate-800 min-h-[460px] sm:min-h-[490px] flex flex-col justify-between select-none transition-colors duration-200">
      
      {/* Top OS / Mockup Bar */}
      <div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
          </div>
          <span className="text-[11px] font-bold tracking-tight text-slate-700 pl-2">
            RetailPOS <span className="text-[10px] text-blue-600 font-mono">v4.2</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
            Branch 01 • Main Register
          </span>
        </div>
      </div>

      {/* Dynamic Content based on Active Step */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {activeStep === 0 && (
            <motion.div
              key="step-0"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-12 gap-4 h-full"
            >
              {/* Product Catalog Grid */}
              <div className="md:col-span-7 space-y-3">
                <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                  <span className="text-xs font-bold text-slate-800">Catalog</span>
                  <span className="text-[10px] text-blue-600 font-medium">124 Items in Stock</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="p-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-center flex flex-col items-center">
                    <BgImage src="https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=150&q=80" alt="iPhone" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">iPhone 15 Pro</p>
                    <p className="text-[10px] text-blue-600 font-bold">$999.00</p>
                  </div>
                  <div className="p-2 rounded-xl border border-blue-500/40 bg-blue-50/20 text-center flex flex-col items-center ring-1 ring-blue-500/20">
                    <BgImage src="https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=150&q=80" alt="Watch" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">Galaxy Watch 6</p>
                    <p className="text-[10px] text-blue-600 font-bold">$299.00</p>
                  </div>
                  <div className="p-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-center flex flex-col items-center">
                    <BgImage src="https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=150&q=80" alt="Headphones" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">Sony XM5</p>
                    <p className="text-[10px] text-blue-600 font-bold">$349.00</p>
                  </div>
                  <div className="p-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-center flex flex-col items-center">
                    <BgImage src="https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=150&q=80" alt="Bag" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">Leather Bag</p>
                    <p className="text-[10px] text-blue-600 font-bold">$125.00</p>
                  </div>
                  <div className="p-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-center flex flex-col items-center">
                    <BgImage src="https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=150&q=80" alt="Shoes" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">Air Sneakers</p>
                    <p className="text-[10px] text-blue-600 font-bold">$180.00</p>
                  </div>
                  <div className="p-2 rounded-xl border border-slate-200/80 bg-slate-50/50 text-center flex flex-col items-center">
                    <BgImage src="https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?auto=format&fit=crop&w=150&q=80" alt="Coffee" className="w-12 h-12 rounded mb-1" fit="contain" />
                    <p className="text-[10px] font-bold text-slate-800 truncate w-full">Espresso Roast</p>
                    <p className="text-[10px] text-blue-600 font-bold">$22.50</p>
                  </div>
                </div>
              </div>

              {/* Order Cart Checkout */}
              <div className="md:col-span-5 p-3 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/80">
                    <span className="text-[11px] font-bold text-slate-800">Sale #12458</span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 font-bold">
                      Scanned
                    </span>
                  </div>
                  
                  {/* Cart Items */}
                  <div className="space-y-1.5 pt-2 text-[10px]">
                    <div className="flex justify-between font-medium">
                      <span className="truncate max-w-[120px]">1x iPhone 15 Pro</span>
                      <span>$999.00</span>
                    </div>
                    <div className="flex justify-between font-medium">
                      <span className="truncate max-w-[120px]">1x Galaxy Watch 6</span>
                      <span>$299.00</span>
                    </div>
                    <div className="flex justify-between font-medium">
                      <span className="truncate max-w-[120px]">1x Leather Bag</span>
                      <span>$125.00</span>
                    </div>
                  </div>

                  {/* Pricing Breakdown */}
                  <div className="border-t border-slate-200/60 mt-3 pt-2 space-y-1 text-[10px] text-slate-500">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="font-mono text-slate-800">$1,423.00</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Tax (2.3%)</span>
                      <span className="font-mono text-slate-800">$32.84</span>
                    </div>
                    <div className="flex justify-between text-xs font-bold text-slate-900 pt-1 border-t border-slate-200/80">
                      <span>Total</span>
                      <span className="text-blue-600 font-mono">$1,455.84</span>
                    </div>
                  </div>
                </div>

                {/* Big Action Button */}
                <div className="pt-3">
                  <button className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-blue-500/20">
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>Pay $1,455.84</span>
                  </button>
                  <div className="flex justify-center gap-3 pt-2 text-[9px] text-slate-400 font-mono">
                    <span>Split Cash</span>
                    <span>•</span>
                    <span>Visa</span>
                    <span>•</span>
                    <span>Mastercard</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {activeStep === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="p-4 rounded-xl border border-blue-500/20 bg-blue-50/20 space-y-4"
            >
              <div className="flex items-center gap-2 pb-2 border-b border-blue-200/50">
                <Package className="w-4 h-4 text-blue-600" />
                <span className="text-xs font-bold text-slate-900 font-display">
                  Weighted Average Cost (WAC) Engine Execution
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Existing Stock Batch</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">45 Units @ $820.00</p>
                  <p className="text-[10px] text-slate-500">Asset Value: $36,900</p>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Incoming Batch</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">30 Units @ $810.00</p>
                  <p className="text-[10px] text-slate-500">Asset Value: $24,300</p>
                </div>
                <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                  <p className="text-[10px] text-emerald-600 uppercase font-bold">New Dynamic Unit WAC</p>
                  <p className="text-base font-bold text-emerald-600 mt-1">$816.00 / unit</p>
                  <p className="text-[10px] text-emerald-700">Recalculated in 0.04s</p>
                </div>
              </div>
              <div className="p-3 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                ✓ Cost of Goods Sold (COGS) for this receipt is debited at exact WAC rate: <span className="font-mono font-bold text-blue-600">$816.00</span>. Margin verified at <span className="font-bold text-emerald-600">18.3%</span>.
              </div>
            </motion.div>
          )}

          {activeStep === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3 font-mono text-xs"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  <span className="font-bold text-slate-900 font-sans text-xs">
                    Double-Entry Journal Posting #JE-8492
                  </span>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 text-[10px] font-bold">
                  Balanced (Δ 0.00)
                </span>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between py-1 border-b border-slate-200/40 text-[11px]">
                  <span className="text-slate-700">1010 • Till Cash Register Drawer</span>
                  <span className="text-emerald-600 font-bold">DR $1,455.84</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/40 text-[11px]">
                  <span className="text-slate-700">4010 • Retail Merchandising Sales</span>
                  <span className="text-blue-600 font-bold">CR $1,423.00</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/40 text-[11px]">
                  <span className="text-slate-700">2020 • Sales Tax Payable (Govt)</span>
                  <span className="text-blue-600 font-bold">CR $32.84</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/40 text-[11px]">
                  <span className="text-slate-700">5010 • Cost of Goods Sold (COGS)</span>
                  <span className="text-emerald-600 font-bold">DR $1,192.50</span>
                </div>
                <div className="flex justify-between py-1 text-[11px]">
                  <span className="text-slate-700">1200 • Inventory Asset Account</span>
                  <span className="text-blue-600 font-bold">CR $1,192.50</span>
                </div>
              </div>

              <div className="pt-2 text-[10px] text-slate-400 font-sans flex items-center justify-between">
                <span>Automated GAAP Ledger Engine</span>
                <span className="text-emerald-600 font-bold">✓ Zero manual journal entry needed</span>
              </div>
            </motion.div>
          )}

          {activeStep === 3 && (
            <motion.div
              key="step-3"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-50/20 space-y-3"
            >
              <div className="flex items-center justify-between pb-2 border-b border-emerald-200/50">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-900 font-display">
                    Real-Time Financial Statements Refreshed
                  </span>
                </div>
                <span className="text-[10px] text-emerald-600 font-mono font-bold">Live Synchronized</span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Trial Balance</p>
                  <p className="text-sm font-bold text-slate-800 mt-1">$148,220.50</p>
                  <p className="text-[10px] text-emerald-600 font-medium mt-0.5">Debits = Credits 100%</p>
                </div>
                <div className="p-3 bg-white rounded-xl border border-slate-200">
                  <p className="text-[10px] text-slate-400 uppercase font-bold">Gross Margin</p>
                  <p className="text-sm font-bold text-emerald-600 mt-1">21.4% (Live)</p>
                  <p className="text-[10px] text-slate-500 mt-0.5">Updated with every scan</p>
                </div>
              </div>

              <div className="p-3 bg-white rounded-xl border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
                Audit-ready reporting by default: Balance Sheet, Income Statement, Stock Movement ledger, and Tax summaries require zero manual reconciliation.
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Step Indicator Bar */}
      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white font-bold text-[10px]">
            Stage 0{activeStep + 1}
          </span>
          <span className="font-semibold text-slate-700">
            {activeStep === 0 && 'Scan & Bill'}
            {activeStep === 1 && 'Recalculate Cost'}
            {activeStep === 2 && 'Post the Journal'}
            {activeStep === 3 && 'Refresh the Reports'}
          </span>
        </div>
        <span className="text-[10px] text-slate-400 font-mono">Real-Time Cloud Event</span>
      </div>

    </div>
  );
}
