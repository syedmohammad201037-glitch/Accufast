import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Building2,
  Smartphone,
  Printer,
  FileSpreadsheet,
  ShieldCheck,
  Zap,
  Sparkles,
  Cloud
} from 'lucide-react';
import { Variants } from 'motion/react';
import HeroDashboardMockup from './HeroDashboardMockup';
import ParallaxAbstractBg from './ParallaxAbstractBg';

interface LandingHeroProps {
  onOpenDemo: () => void;
}

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 22 },
  show: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, delay: i * 0.08, ease: 'easeOut' },
  }),
};

export default function LandingHero({ onOpenDemo }: LandingHeroProps) {
  const navigate = useNavigate();

  return (
    <section id="hero" className="relative w-full pt-12 pb-20 sm:pt-20 sm:pb-28 overflow-hidden isolate">
      {/* Generative Abstract Background with Mouse & Scroll Parallax (Edge-to-Edge) */}
      <ParallaxAbstractBg variant="hero" />

      <div className="relative z-10 w-full max-w-7xl mx-auto px-4 sm:px-8 text-center">
        <div className="max-w-5xl mx-auto">
          {/* Eyebrow Pill */}
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={0}
            onClick={() => navigate('/auth')}
            className="inline-flex max-w-full flex-wrap sm:flex-nowrap items-center justify-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-slate-200/80 text-[11px] sm:text-xs text-slate-700 mb-6 shadow-xs hover:shadow-sm hover:border-blue-500/50 transition-all cursor-pointer group"
          >
            <span className="flex h-2 w-2 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600" />
            </span>
            <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold tracking-wider uppercase font-mono shrink-0">
              Trusted by 100,000+
            </span>
            <span className="font-semibold text-slate-700 truncate max-w-[240px] sm:max-w-none">
              Over 100,000+ businesses run faster with AccuFast
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-blue-500 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </motion.div>

          {/* Hero Title */}
          <motion.h1
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={1}
            className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-slate-900 leading-[1.08] max-w-5xl mx-auto font-display"
          >
            Simple POS &amp; Accounting,{' '}
            <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-600 bg-clip-text text-transparent">
              Made Fast and Easy
            </span>
          </motion.h1>

          {/* Hero Subtitle */}
          <motion.p
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={2}
            className="mt-6 text-base sm:text-lg text-slate-600 max-w-2xl mx-auto font-normal leading-relaxed"
          >
            Manage sales, inventory, and accounts in one simple place. Fast checkout, clear reports, and zero math headaches.
          </motion.p>

          {/* Hero CTAs */}
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={3}
            className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5"
          >
            <button
              onClick={() => navigate('/auth')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs sm:text-[13px] uppercase tracking-wider font-bold px-8 py-3.5 rounded-xl transition-all shadow-lg shadow-blue-600/30 hover:shadow-blue-600/45 hover:-translate-y-0.5 cursor-pointer"
            >
              <span>TRY IT FREE</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={onOpenDemo}
              className="w-full sm:w-auto inline-flex items-center justify-center text-xs sm:text-[13px] font-semibold text-slate-700 border border-slate-200 bg-white/90 backdrop-blur-sm px-7 py-3.5 rounded-xl hover:bg-slate-50 hover:border-blue-400 transition-all cursor-pointer shadow-xs hover:shadow-sm"
            >
              Watch demo
            </button>
          </motion.div>

          {/* Trust Badges */}
          <motion.div
            variants={fadeUp}
            initial="hidden"
            animate="show"
            custom={4}
            className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-500 font-medium"
          >
            <div className="flex items-center gap-1.5">
              <Cloud className="w-3.5 h-3.5 text-blue-600" />
              <span>100,000+ Active Stores</span>
            </div>
            <span className="hidden sm:inline text-slate-300">•</span>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              <span>Safe &amp; Secure Cloud</span>
            </div>
            <span className="hidden sm:inline text-slate-300">•</span>
            <div className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-blue-600" />
              <span>Instant Setup</span>
            </div>
          </motion.div>
        </div>

        {/* Hero Interactive Dashboard Visual */}
        <motion.div
          initial={{ opacity: 0, y: 35 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mt-14 sm:mt-16 relative z-10"
        >
          <div className="relative mx-auto max-w-5xl">
            {/* Luminous blue halo under mockup */}
            <div className="absolute -inset-3 bg-gradient-to-r from-blue-500/15 via-indigo-500/20 to-blue-500/15 rounded-3xl blur-2xl opacity-80 -z-10" />
            <HeroDashboardMockup />
          </div>
        </motion.div>

        {/* 4 Feature Pills underneath Hero */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 text-xs relative z-10">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 backdrop-blur-sm border border-slate-200/80 font-medium text-slate-700 shadow-xs hover:border-blue-400 transition-colors">
            <Building2 className="w-3.5 h-3.5 text-blue-600" />
            <span>Complete Multi-Branch Store Management</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-blue-50/80 text-blue-900 font-medium border border-blue-200/70 backdrop-blur-sm shadow-xs">
            <Smartphone className="w-3.5 h-3.5 text-blue-600" />
            <span>WhatsApp Digital Invoicing</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 backdrop-blur-sm border border-slate-200/80 font-medium text-slate-700 shadow-xs hover:border-blue-400 transition-colors">
            <Printer className="w-3.5 h-3.5 text-blue-600" />
            <span>Thermal 80mm &amp; 58mm Slips</span>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/90 backdrop-blur-sm border border-slate-200/80 font-medium text-slate-700 shadow-xs hover:border-blue-400 transition-colors">
            <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
            <span>Excel Drag-and-Drop Ledger Export</span>
          </div>
        </div>
      </div>
    </section>
  );
}
