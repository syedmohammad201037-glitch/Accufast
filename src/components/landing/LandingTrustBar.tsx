import React from 'react';
import { BRAND_LOGOS } from './landingData';

export default function LandingTrustBar() {
  return (
    <section className="w-full py-10 border-t border-slate-200/80 bg-slate-100/50 text-center transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <p className="text-[10.5px] font-bold text-slate-500 uppercase tracking-widest mb-6 font-mono">
          TRUSTED BY MODERN RETAIL STORES &amp; HIGH-VOLUME COMMERCE TEAMS
        </p>
        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10 text-xs sm:text-sm font-extrabold text-slate-500 font-mono tracking-wider">
          {BRAND_LOGOS.map((brand) => (
            <span key={brand} className="hover:text-slate-900 transition-colors select-none">
              {brand}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
