import React from 'react';

export default function LandingStats() {
  return (
    <section className="border-t border-slate-200/80 bg-white/70 backdrop-blur-sm transition-colors duration-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 sm:py-16 grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 text-center sm:text-left">
        <div>
          <p className="text-3xl sm:text-5xl font-bold text-slate-900 font-display tracking-tight">
            100,000+
          </p>
          <p className="text-xs text-slate-600 mt-2 font-medium max-w-[20ch] mx-auto sm:mx-0">
            Businesses and stores trust our platform worldwide
          </p>
        </div>
        <div>
          <p className="text-3xl sm:text-5xl font-bold text-slate-900 font-display tracking-tight">
            100%
          </p>
          <p className="text-xs text-slate-600 mt-2 font-medium max-w-[20ch] mx-auto sm:mx-0">
            Accurate ledger balances and real-time reports
          </p>
        </div>
        <div>
          <p className="text-3xl sm:text-5xl font-bold text-slate-900 font-display tracking-tight">
            0
          </p>
          <p className="text-xs text-slate-600 mt-2 font-medium max-w-[20ch] mx-auto sm:mx-0">
            Calculation mistakes or manual math needed
          </p>
        </div>
        <div>
          <p className="text-3xl sm:text-5xl font-bold text-slate-900 font-display tracking-tight">
            24/7
          </p>
          <p className="text-xs text-slate-600 mt-2 font-medium max-w-[20ch] mx-auto sm:mx-0">
            Fast and reliable cloud access anywhere
          </p>
        </div>
      </div>
    </section>
  );
}
