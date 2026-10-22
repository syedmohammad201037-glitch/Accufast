import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import PosFlowMockup from './PosFlowMockup';
import { FLOW_STEPS } from './landingData';
import ParallaxAbstractBg from './ParallaxAbstractBg';

export default function LandingHowItWorks() {
  const [activeStep, setActiveStep] = useState(0);

  return (
    <section id="how-it-works" className="relative w-full py-20 sm:py-24 border-t border-slate-200/80 overflow-hidden isolate transition-colors duration-200">
      <ParallaxAbstractBg variant="subtle" />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8">
        <div className="mb-12 sm:mb-14 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 text-blue-600 text-xs font-bold uppercase tracking-wider mb-3 border border-blue-500/30 font-mono">
            How It Works
          </span>
          <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mt-2 font-display leading-tight">
            From a scanned barcode to a balanced ledger
          </h2>
          <p className="mt-3 text-base sm:text-lg text-slate-600 leading-relaxed">
            Four automated steps happen in real time, in this order, every single time a sale or return occurs at the counter.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* Left Column: Interactive Screen Mockup */}
          <div className="lg:col-span-6 relative w-full overflow-hidden">
            <div className="absolute -inset-2 bg-gradient-to-r from-blue-500/15 to-indigo-500/20 rounded-3xl blur-xl -z-10" />
            <PosFlowMockup activeStep={activeStep} />
          </div>

          {/* Right Column: 4 Accordion Steps */}
          <div className="lg:col-span-6 space-y-3">
            {FLOW_STEPS.map((step, idx) => {
              const isActive = activeStep === idx;
              return (
                <div
                  key={step.number}
                  onClick={() => setActiveStep(idx)}
                  className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white border-blue-500 shadow-md shadow-blue-500/10 ring-1 ring-blue-500/30'
                      : 'bg-white/80 border-slate-200/80 hover:bg-white hover:border-blue-400/40'
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-bold transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {step.number}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] font-bold uppercase tracking-wide font-mono ${isActive ? 'text-blue-600' : 'text-slate-500'}`}>
                          {step.tag}
                        </span>
                      </div>
                      <h3
                        className={`text-sm sm:text-base font-bold font-display mt-0.5 ${
                          isActive ? 'text-slate-900 font-extrabold' : 'text-slate-700'
                        }`}
                      >
                        {step.title}
                      </h3>
                      {isActive && (
                        <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed mt-2">
                          {step.description}
                        </p>
                      )}
                    </div>
                    <ChevronRight
                      className={`w-4 h-4 flex-shrink-0 mt-1 transition-transform ${
                        isActive ? 'text-blue-600 rotate-90 sm:rotate-0 sm:translate-x-1' : 'text-slate-400'
                      }`}
                    />
                  </div>
                </div>
              );
            })}
          </div>

        </div>
      </div>
    </section>
  );
}
