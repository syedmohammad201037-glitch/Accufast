import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  ChevronRight, 
  Menu, 
  X, 
  Building2, 
  Coins, 
  Layers, 
  Sparkles, 
  FileCheck,
  Sun,
  Moon
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

export default function HowItWorks() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const { theme, toggle: toggleTheme } = useDarkMode();

  const steps = [
    {
      title: '1. Register & Onboard',
      desc: 'Set up your Tenant ID and customized business name. Select your primary store currency (e.g., PKR, USD, AED) to auto-configure your personalized database.',
      icon: Building2,
      color: 'text-blue-500 bg-blue-50 border-blue-100'
    },
    {
      title: '2. Register Products',
      desc: 'Populate your inventory catalog. Log descriptions, sales prices, purchase costs, and current stock. Low stock alert flags are placed automatically.',
      icon: Layers,
      color: 'text-amber-500 bg-amber-50 border-amber-100'
    },
    {
      title: '3. Process Daily Sales',
      desc: 'Process retail invoices inside the Point of Sale panel. Accept full cash payments, partial credit, apply discounts, and instantly download print-ready receipts.',
      icon: Coins,
      color: 'text-emerald-500 bg-emerald-50 border-emerald-100'
    },
    {
      title: '4. Automated Balancing',
      desc: 'Behind the scenes, the Accufast ledger engine automatically books double-entry journal logs to balance asset, revenue, tax, and COGS accounts without manual entry.',
      icon: Sparkles,
      color: 'text-purple-500 bg-purple-50 border-purple-100'
    },
    {
      title: '5. Audit & Reconcile',
      desc: 'Keep accounts bulletproof. Verify ledger records against actual bank statements, clear pending matches, and audit metrics in real-time.',
      icon: FileCheck,
      color: 'text-rose-500 bg-rose-50 border-rose-100'
    }
  ];

  return (
    <div className="min-h-screen bg-bg-main text-text-main font-sans selection:bg-brand-primary selection:text-white flex flex-col justify-between overflow-x-hidden transition-colors">
      
      {/* Navigation Header */}
      <header className="py-4 px-6 sm:px-12 bg-bg-card/80 backdrop-blur-md border-b border-border-subtle sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center cursor-pointer select-none" onClick={() => navigate('/')}>
            <Logo className="h-7" />
          </div>

          <nav className="hidden lg:flex items-center gap-6 text-[13px] font-medium text-text-muted">
            <span onClick={() => navigate('/')} className="hover:text-text-main transition-colors cursor-pointer">Home</span>
            <span onClick={() => navigate('/features')} className="hover:text-text-main transition-colors cursor-pointer">Features</span>
            <span onClick={() => navigate('/how-it-works')} className="text-brand-primary font-bold cursor-pointer">How It Works</span>
            <span onClick={() => navigate('/about')} className="hover:text-text-main transition-colors cursor-pointer">About Us</span>
            <span onClick={() => navigate('/resources')} className="hover:text-text-main transition-colors cursor-pointer">Resources</span>
            <span onClick={() => navigate('/security')} className="hover:text-text-main transition-colors cursor-pointer">Security</span>
          </nav>

          <div className="flex items-center gap-3">

            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-bold text-[13px] px-5 py-2.5 rounded-xl hover:opacity-90 transition-all flex items-center gap-2 shadow-xs cursor-pointer"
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
            <span onClick={() => { navigate('/'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Home</span>
            <span onClick={() => { navigate('/features'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Features</span>
            <span onClick={() => { navigate('/how-it-works'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-bold text-brand-primary cursor-pointer">How It Works</span>
            <span onClick={() => { navigate('/about'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">About Us</span>
            <span onClick={() => { navigate('/resources'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Resources</span>
            <span onClick={() => { navigate('/security'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Security</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-16 space-y-24">
        
        {/* Hero Section */}
        <section className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-bg-card rounded-full border border-border-subtle shadow-2xs text-brand-primary font-bold text-xs uppercase tracking-wider">
            Onboarding Manual
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-text-main font-display">
            A Clean Journey to <span className="text-brand-primary">Balanced Books</span>
          </h1>
          <p className="text-sm sm:text-base text-text-muted leading-relaxed">
            Forget about complex accounting certifications. Here is a clear visual summary of how easily you can run, log, and reconcile your business operations on Accufast.
          </p>
        </section>

        {/* Steps Walkthrough Row */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-stretch max-w-6xl mx-auto">
          {/* Steps Left Selector */}
          <div className="lg:col-span-5 flex flex-col justify-center gap-4 text-left">
            {steps.map((step, idx) => {
              const Icon = step.icon;
              const isActive = activeStep === idx;
              return (
                <button
                  key={idx}
                  onClick={() => setActiveStep(idx)}
                  className={`w-full p-5 rounded-2xl border text-left transition-all duration-300 cursor-pointer ${
                    isActive
                      ? "bg-bg-card border-brand-primary shadow-md scale-[1.02]"
                      : "bg-bg-card/40 border-border-subtle hover:bg-bg-card/80"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center border ${step.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className={`text-sm font-bold font-display ${isActive ? 'text-text-main font-bold' : 'text-text-muted'}`}>
                      {step.title}
                    </h3>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Interactive Step Card Screen */}
          <div className="lg:col-span-7 bg-bg-card border border-border-subtle rounded-[36px] p-8 sm:p-12 shadow-xl flex flex-col justify-between min-h-[420px] text-left">
            <div className="space-y-6">
              <span className="text-[10px] font-mono tracking-widest uppercase text-brand-primary bg-brand-primary/10 px-3 py-1 rounded-full font-bold">
                Interactive Walkthrough
              </span>
              
              <motion.div
                key={activeStep}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.3 }}
                className="space-y-4"
              >
                <h3 className="text-xl font-bold font-display text-text-main uppercase tracking-tight">
                  {steps[activeStep].title.substring(3)}
                </h3>
                <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                  {steps[activeStep].desc}
                </p>

                {/* Conceptual Mock Interface visual illustration */}
                <div className="border border-border-subtle bg-bg-alt/40 p-5 rounded-2xl space-y-3 font-mono text-[10px] mt-8 text-text-muted shadow-inner">
                  <div className="flex items-center gap-1.5 border-b border-border-subtle/60 pb-2">
                    <span className="w-2 h-2 rounded-full bg-rose-400" />
                    <span className="w-2 h-2 rounded-full bg-amber-400" />
                    <span className="w-2 h-2 rounded-full bg-emerald-400" />
                    <span className="text-[8px] uppercase tracking-widest text-text-muted/60 pl-2">System Simulation Logs</span>
                  </div>
                  {activeStep === 0 && (
                    <div className="space-y-1">
                      <p className="text-emerald-500 font-bold">✓ Connected to Firestore Secure Sandbox</p>
                      <p>Creating schema paths: `tenants/apex-store` ...</p>
                      <p>Populating Chart of Accounts (GAAP compliance rules applied)</p>
                      <p className="text-text-main font-bold mt-2">Ready for incoming transactions.</p>
                    </div>
                  )}
                  {activeStep === 1 && (
                    <div className="space-y-1">
                      <p>Added Product Ref: `PROD-001` - Premium Tea Blend</p>
                      <p>Sale Price: ₨ 450.00 | Cost Price: ₨ 320.00</p>
                      <p className="text-amber-500 font-bold">✓ Margin Rate: +40.6%</p>
                      <p className="text-emerald-500 font-bold mt-2">Safe Stock warning set to &lt; 15 units.</p>
                    </div>
                  )}
                  {activeStep === 2 && (
                    <div className="space-y-1">
                      <p>POS checkout requested: CART [Tea Blend x 5 Packs]</p>
                      <p>Total amount due: ₨ 2,250.00</p>
                      <p className="text-emerald-500 font-bold">✓ Payment Mode: Cash Box selected</p>
                      <p className="text-text-main font-bold mt-2">Printable thermal receipt generated #INV-2026-004</p>
                    </div>
                  )}
                  {activeStep === 3 && (
                    <div className="space-y-1">
                      <p className="text-brand-primary">Analyzing journal mappings...</p>
                      <p className="pl-3">DEBIT Cash Account (1010): ₨ 2,250.00</p>
                      <p className="pl-3">CREDIT Revenue Account (4010): ₨ 2,250.00</p>
                      <p className="pl-3">DEBIT Cost of Goods Sold (5010): ₨ 1,600.00</p>
                      <p className="pl-3">CREDIT Inventory Assets (1200): ₨ 1,600.00</p>
                      <p className="text-emerald-500 font-bold mt-2">✓ Double-Entry Ledger Equations Balanced successfully.</p>
                    </div>
                  )}
                  {activeStep === 4 && (
                    <div className="space-y-1">
                      <p>Fetch ledger records for `Meezan bank account (1020)` ...</p>
                      <p>Compare statement ending balance with matched rows...</p>
                      <p className="text-emerald-500 font-bold">✓ Matches marked: 42 lines</p>
                      <p className="text-emerald-500 font-bold">✓ Outstanding mismatch: ₨ 0.00</p>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>

            <div className="pt-8 flex justify-between items-center border-t border-border-subtle mt-8">
              <span className="text-[10px] font-bold text-text-muted uppercase">Interactive Demo Page</span>
              <button
                onClick={() => {
                  const next = (activeStep + 1) % steps.length;
                  setActiveStep(next);
                }}
                className="text-xs font-bold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
              >
                Next Walkthrough Step <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>

        {/* CTA Banner */}
        <section className="bg-bg-card border border-border-subtle rounded-3xl p-8 sm:p-12 text-center space-y-6 max-w-5xl mx-auto shadow-2xs">
          <h2 className="text-2xl sm:text-3xl font-bold font-display text-text-main">No complex learning curves. Try it yourself.</h2>
          <p className="text-xs sm:text-sm text-text-muted max-w-lg mx-auto leading-relaxed">
            Your data is fully private. Set up your Tenant workspace ID, invite your crew, and log your accounting operations seamlessly.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-bold text-xs uppercase tracking-widest px-8 py-4 rounded-xl transition-all shadow-md inline-flex items-center gap-2 cursor-pointer hover:opacity-90"
            >
              Sign Up for Free <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="py-8 bg-bg-card border-t border-border-subtle mt-16 transition-colors">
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
