import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  Menu, 
  X, 
  BookOpen, 
  Download, 
  Calculator, 
  ChevronRight, 
  Sparkles,
  Sun,
  Moon,
  Store
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

export default function Resources() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useDarkMode();
  const [targetProfit, setTargetProfit] = useState(50000);
  const [marginPercent, setMarginPercent] = useState(40);

  const calculatedRevenue = Math.round((targetProfit / (marginPercent / 100)) || 0);

  return (
    <div className="min-h-screen bg-bg-main text-text-main font-sans selection:bg-brand-primary selection:text-white flex flex-col justify-between overflow-x-hidden transition-colors">
      
      {/* Navigation Header */}
      <header className="py-4 px-6 sm:px-12 bg-bg-card/90 backdrop-blur-md border-b border-border-subtle sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center cursor-pointer select-none" onClick={() => navigate('/')}>
            <Logo className="h-7" />
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-text-muted">
            <span onClick={() => navigate('/')} className="hover:text-text-main transition-colors cursor-pointer">Home</span>
            <span onClick={() => navigate('/features')} className="hover:text-text-main transition-colors cursor-pointer">Features</span>
            <span onClick={() => navigate('/how-it-works')} className="hover:text-text-main transition-colors cursor-pointer">How It Works</span>
            <span onClick={() => navigate('/about')} className="hover:text-text-main transition-colors cursor-pointer">About Us</span>
            <span onClick={() => navigate('/resources')} className="text-brand-primary font-bold cursor-pointer">Resources</span>
            <span onClick={() => navigate('/security')} className="hover:text-text-main transition-colors cursor-pointer">Security</span>
          </nav>

          <div className="flex items-center gap-3">

            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-medium text-[13px] px-5 py-2.5 rounded-xl hover:opacity-90 transition-all flex items-center gap-2 shadow-xs cursor-pointer"
            >
              Get Started
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl border border-border-subtle text-text-main hover:bg-bg-alt"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-4 bg-bg-card p-4 rounded-xl border border-border-subtle shadow-lg space-y-3">
            <span onClick={() => { navigate('/'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Home</span>
            <span onClick={() => { navigate('/features'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Features</span>
            <span onClick={() => { navigate('/how-it-works'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">How It Works</span>
            <span onClick={() => { navigate('/about'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">About Us</span>
            <span onClick={() => { navigate('/resources'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-bold text-brand-primary cursor-pointer">Resources</span>
            <span onClick={() => { navigate('/security'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Security</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-16 space-y-24">
        
        {/* Hero Section */}
        <section className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white rounded-full border border-border-subtle shadow-sm text-brand-primary font-bold text-xs uppercase tracking-wider">
            <BookOpen className="w-4 h-4" /> Educational toolkit
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-text-main font-display">
            Accounting Jargon, <span className="text-brand-primary">Decoded</span>
          </h1>
          <p className="text-sm sm:text-base text-text-muted leading-relaxed">
            We believe information is power. Here is our simple cheat-sheet translator to convert dry corporate bookkeeping terms into plain, human terms that real business owners actually use.
          </p>
        </section>

        {/* Translation cheat-sheet bento */}
        <section className="bg-white border border-border-subtle rounded-3xl overflow-hidden shadow-sm max-w-4xl mx-auto text-left">
          <div className="p-8 border-b border-border-subtle bg-bg-alt/30 flex justify-between items-center">
            <div>
              <h3 className="text-base font-bold font-display text-text-main uppercase tracking-tight">The Bookkeeping Translator</h3>
              <p className="text-[10px] font-bold text-text-muted mt-1 uppercase">Simple replacements for terms that confuse</p>
            </div>
            <span className="text-[9px] font-mono bg-brand-primary/10 text-brand-primary px-3 py-1 rounded-full font-bold">100% Plain Language</span>
          </div>

          <div className="divide-y divide-border-subtle/40 font-mono text-xs">
            {[
              { terminology: 'Accounts Receivable', translation: 'Customer Outstanding Balances / Money owed to you by customers' },
              { terminology: 'Accounts Payable', translation: 'Supplier Bills / Payments that you owe to vendors' },
              { terminology: 'Cost of Goods Sold (COGS)', translation: 'Actual purchasing price/cost of items that were sold' },
              { terminology: 'Equity', translation: 'Your own personal capital or investment in the business' },
              { terminology: 'General Ledger', translation: 'The complete chronological notebook of all transactions' },
              { terminology: 'Trial Balance', translation: 'Checklist confirming that your cash, credit, assets and liabilities are equal' }
            ].map((row, idx) => (
              <div key={idx} className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-4 items-center hover:bg-bg-main/30 transition-colors">
                <div className="md:col-span-4 font-bold text-brand-primary uppercase tracking-wide">
                  {row.terminology}
                </div>
                <div className="md:col-span-1 hidden md:block text-text-muted text-center">
                  <ChevronRight className="w-4 h-4 mx-auto" />
                </div>
                <div className="md:col-span-7 text-text-main font-sans font-medium text-xs leading-relaxed">
                  {row.translation}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Interactive Growth Calculator */}
        <section className="max-w-4xl mx-auto space-y-8 text-center pt-8">
          <div className="space-y-3">
            <span className="text-xs font-bold text-brand-primary uppercase tracking-wider">Growth Estimator</span>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-text-main">Sales Volume Calculator</h2>
            <p className="text-xs text-text-muted max-w-md mx-auto">
              Want to make a certain profit? Calculate the exact amount of overall sales volume you need based on your margin parameters.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch text-left bg-white border border-border-subtle rounded-[32px] p-6 sm:p-10 shadow-sm">
            {/* Input fields */}
            <div className="space-y-6 flex flex-col justify-center">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">Target Monthly Net Profit</label>
                <div className="relative">
                  <span className="absolute left-4 top-3.5 text-text-muted font-bold">₹</span>
                  <input
                    type="number"
                    className="w-full bg-bg-main border border-border-subtle p-3.5 pl-8 rounded-xl text-xs font-bold focus:outline-none text-text-main font-mono"
                    value={targetProfit}
                    onChange={e => setTargetProfit(parseFloat(e.target.value) || 0)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-widest text-text-muted font-display">
                  <span>Gross Profit Margin</span>
                  <span className="text-brand-primary">{marginPercent}%</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="90"
                  step="5"
                  value={marginPercent}
                  onChange={e => setMarginPercent(Number(e.target.value))}
                  className="w-full h-2 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-brand-primary"
                />
              </div>
            </div>

            {/* Calculations Card */}
            <div className="bg-brand-accent text-white p-6 sm:p-8 rounded-2xl flex flex-col justify-between">
              <div className="space-y-4">
                <span className="text-[9px] font-bold uppercase tracking-wider font-mono text-brand-cyan bg-white/10 px-2.5 py-1 rounded-full">Required Revenue Formula</span>
                <p className="text-[10px] text-white/70 leading-relaxed font-sans">
                  To secure ₹{targetProfit.toLocaleString('en-IN')} net, you must invoice at least:
                </p>
                <p className="text-3xl font-bold text-white font-mono">
                  ₹{calculatedRevenue.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="pt-4 border-t border-white/10 text-[10px] text-white/60 font-mono mt-4">
                * Assumes inventory costs map to {100 - marginPercent}% of retail sales price.
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="bg-white border border-border-subtle rounded-3xl p-8 sm:p-12 text-center space-y-6 max-w-4xl mx-auto shadow-sm">
          <h2 className="text-2xl font-bold font-display text-text-main">Ditch the spreadsheets. Claim your ledger sanity.</h2>
          <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
            Run automated invoice generation, manage your real-time cash balance, and print bills in beautiful layouts.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-bold text-xs uppercase tracking-widest px-8 py-4 rounded-xl transition-all shadow-lg inline-flex items-center gap-2 cursor-pointer"
            >
              Get Started Now <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="py-8 bg-white border-t border-border-subtle mt-16">
        <div className="max-w-7xl mx-auto px-6 sm:px-12 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-medium text-text-muted">
          <p>© 2026 Accufast Technologies. All rights reserved.</p>
          <div className="flex gap-6">
            <span onClick={() => navigate('/privacy')} className="hover:text-brand-primary cursor-pointer">Privacy</span>
            <span onClick={() => navigate('/terms')} className="hover:text-brand-primary cursor-pointer">Terms of Service</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
