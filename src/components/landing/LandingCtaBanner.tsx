import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import ParallaxAbstractBg from './ParallaxAbstractBg';

interface LandingCtaBannerProps {
  onOpenDemo: () => void;
}

export default function LandingCtaBanner({ onOpenDemo }: LandingCtaBannerProps) {
  const navigate = useNavigate();

  return (
    <section className="w-full pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-950 border border-blue-400/40 px-5 sm:px-14 py-14 sm:py-20 text-center text-white shadow-2xl shadow-blue-900/40">
          <ParallaxAbstractBg variant="cta" />

          <div className="relative z-10 max-w-3xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/20 backdrop-blur-md text-white text-xs font-semibold uppercase tracking-wider mb-5 border border-white/30 font-mono shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-blue-200" />
              <span>Instant Cloud Onboarding</span>
            </div>

            <h2 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight font-display leading-[1.15] text-white drop-shadow-md">
              Ready to run your store on one balanced ledger?
            </h2>

            <p className="mt-4 sm:mt-5 text-base sm:text-lg text-blue-100 max-w-xl mx-auto font-normal leading-relaxed drop-shadow-xs">
              Set up your first branch in minutes — billing, multi-warehouse inventory, and chartered accountant-ready books in one place.
            </p>

            <div className="mt-8 sm:mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
              <button
                onClick={() => navigate('/auth')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white text-blue-700 hover:bg-blue-50 text-xs sm:text-[13px] uppercase tracking-wider font-bold px-8 py-3.5 rounded-xl transition-all shadow-xl shadow-blue-950/30 cursor-pointer hover:scale-[1.02]"
              >
                <span>GET STARTED FREE</span>
                <ArrowUpRight className="w-4 h-4" />
              </button>
              <button
                onClick={onOpenDemo}
                className="w-full sm:w-auto inline-flex items-center justify-center text-xs sm:text-[13px] font-semibold text-white border border-white/40 bg-white/10 backdrop-blur-sm px-7 py-3.5 rounded-xl hover:bg-white/20 transition-all cursor-pointer"
              >
                Book a live demo
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
