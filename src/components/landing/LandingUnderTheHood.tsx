import React, { useState } from 'react';
import BgImage from '../BgImage';
import { motion } from 'motion/react';
import { FEATURE_HIGHLIGHTS } from './landingData';
import ParallaxAbstractBg from './ParallaxAbstractBg';
import posCheckoutImg from '../../assets/images/pos_checkout_ui_1787890805277.jpg';
import inventoryWacImg from '../../assets/images/inventory_wac_ui_1787890820286.jpg';
import saasDashboardImg from '../../assets/images/saas_dashboard_1783759675438.jpg';
import saasInvoiceImg from '../../assets/images/saas_invoice_1783759694516.jpg';

const FEATURE_VISUALS = [
  {
    title: 'Automated Real-Time Ledger',
    subtitle: 'Audit-ready journal vouchers generated on every sale & return',
    img: saasDashboardImg,
    badge: 'DOUBLE ENTRY',
    badgeColor: 'bg-black/5 text-slate-900 border-slate-300'
  },
  {
    title: 'Weighted Average Costing (WAC)',
    subtitle: 'Dynamic inventory revaluation upon supplier invoice intake',
    img: inventoryWacImg,
    badge: 'INVENTORY VALUATION',
    badgeColor: 'bg-black/5 text-slate-900 border-slate-300'
  },
  {
    title: 'Ultra-Fast Point of Sale',
    subtitle: 'Barcode scanner & touchscreen optimized counter billing',
    img: posCheckoutImg,
    badge: 'POS TERMINAL',
    badgeColor: 'bg-black/5 text-slate-900 border-slate-300'
  },
  {
    title: 'Tax-Ready Digital Invoicing',
    subtitle: 'FBR/GST compliant tax breakdown with thermal & WhatsApp slips',
    img: saasInvoiceImg,
    badge: 'GST COMPLIANT',
    badgeColor: 'bg-black/5 text-slate-900 border-slate-300'
  }
];

export default function LandingUnderTheHood() {
  const [selectedVisual, setSelectedVisual] = useState(0);

  return (
    <section id="under-the-hood" className="relative w-full py-20 sm:py-24 border-t border-slate-200/80 overflow-hidden isolate transition-colors duration-200">
      <ParallaxAbstractBg variant="section" />

      <div id="features" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="mb-12 sm:mb-14 max-w-3xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 text-blue-600 text-xs font-bold uppercase tracking-wider mb-3 border border-blue-500/30 font-mono">
            Under The Hood
          </span>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 font-display leading-tight">
            Enterprise power behind a streamlined retail interface
          </h2>
          <p className="mt-4 text-base sm:text-lg text-slate-600 leading-relaxed">
            Everything a growing retail chain, pharmacy, or distribution warehouse needs to operate with absolute mathematical certainty.
          </p>
        </div>

        {/* Interactive Visual Showcase Bento */}
        <div className="mb-16 rounded-3xl border border-slate-200/80 bg-white backdrop-blur-xl shadow-xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
            {/* Visual Navigation Tabs */}
            <div className="lg:col-span-4 p-5 sm:p-7 space-y-2.5 bg-slate-50/70">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2 font-mono">
                System Architecture Modules
              </p>
              {FEATURE_VISUALS.map((vis, idx) => {
                const isCurrent = selectedVisual === idx;
                return (
                  <button
                    key={vis.title}
                    onClick={() => setSelectedVisual(idx)}
                    className={`w-full text-left p-3.5 sm:p-4 rounded-2xl transition-all cursor-pointer border ${
                      isCurrent
                        ? 'bg-white border-blue-500 shadow-sm ring-1 ring-blue-500/30'
                        : 'bg-transparent border-transparent hover:bg-slate-200/50'
                    }`}
                  >
                    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide border mb-2 font-mono ${
                      isCurrent
                        ? 'bg-blue-500/15 text-blue-600 border-blue-500/30'
                        : vis.badgeColor
                    }`}>
                      {vis.badge}
                    </span>
                    <h4 className={`text-sm sm:text-base font-bold font-display ${isCurrent ? 'text-slate-900 font-extrabold' : 'text-slate-700'}`}>
                      {vis.title}
                    </h4>
                    <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                      {vis.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Visual Preview Screen */}
            <div className="lg:col-span-8 p-4 sm:p-8 flex flex-col justify-center bg-slate-100/40">
              <motion.div
                key={selectedVisual}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.4 }}
                className="relative rounded-2xl border border-slate-200 shadow-xl overflow-hidden bg-slate-900 aspect-[16/10]"
              >
                <BgImage src={FEATURE_VISUALS[selectedVisual].img} alt={FEATURE_VISUALS[selectedVisual].title} className="w-full h-full" position="top" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between text-white">
                  <span className="text-xs font-semibold backdrop-blur-md bg-black/60 px-3 py-1.5 rounded-xl border border-white/20">
                    {FEATURE_VISUALS[selectedVisual].title}
                  </span>
                  <span className="text-[11px] font-mono font-bold backdrop-blur-md bg-blue-600/90 text-white px-2.5 py-1 rounded-lg border border-blue-400/30">
                    LIVE INTERFACE
                  </span>
                </div>
              </motion.div>
            </div>
          </div>
        </div>

        {/* 4 Architectural Highlight Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {FEATURE_HIGHLIGHTS.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="p-5 sm:p-6 rounded-2xl border border-slate-200/80 bg-white/90 backdrop-blur-sm hover:border-blue-500 hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 group"
              >
                <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-blue-500/15 text-blue-600 flex items-center justify-center mb-4 group-hover:scale-105 group-hover:bg-blue-600 group-hover:text-white transition-all">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900 mb-2 font-display">
                  {feat.title}
                </h3>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                  {feat.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
