import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  Menu, 
  X, 
  Heart, 
  Award, 
  Eye, 
  CheckCircle2, 
  Check,
  Building2,
  Sun,
  Moon
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

export default function AboutUs() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useDarkMode();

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
            <span onClick={() => navigate('/how-it-works')} className="hover:text-text-main transition-colors cursor-pointer">How It Works</span>
            <span onClick={() => navigate('/about')} className="text-brand-primary font-bold cursor-pointer">About Us</span>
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
            <span onClick={() => { navigate('/how-it-works'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">How It Works</span>
            <span onClick={() => { navigate('/about'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-bold text-brand-primary cursor-pointer">About Us</span>
            <span onClick={() => { navigate('/resources'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Resources</span>
            <span onClick={() => { navigate('/security'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-brand-primary cursor-pointer">Security</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-16 space-y-24">
        
        {/* Story Section */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center text-left max-w-5xl mx-auto">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-bg-card rounded-full border border-border-subtle shadow-2xs text-brand-primary font-bold text-xs uppercase tracking-wider">
              <Heart className="w-4 h-4 text-rose-500 fill-rose-500" /> Born out of Frustration
            </div>
            <h1 className="text-4xl sm:text-5xl font-bold font-display text-text-main tracking-tight leading-tight">
              Accounting Tools Built for the <span className="text-brand-primary">Makers &amp; Sellers</span>
            </h1>
            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              We started Accufast because traditional bookkeeping software should not require a three-year financial degree to navigate. Small business owners, retailers, bakeries, and freelancers spend precious hours debugging confusing journal entry codes instead of serving customers.
            </p>
            <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
              Accufast is the answer: an elegant, fast, and jargon-free ledger experience that hides double-entry complexity under clean buttons, automated ledger balances, and custom printable PDF receipts.
            </p>
          </div>

          <div className="lg:col-span-5 bg-bg-card border border-border-subtle rounded-3xl p-8 shadow-md flex flex-col justify-center gap-6 relative">
            <div className="absolute -top-3 -right-3 w-10 h-10 bg-brand-primary rounded-xl flex items-center justify-center text-white font-bold text-xs uppercase shadow-md">
              Goal
            </div>
            <h3 className="text-base font-bold text-text-main font-display">Our Mission</h3>
            <p className="text-xs text-text-muted leading-relaxed">
              Empowering 100,000+ small businesses and shops worldwide to run simple billing, manage stock, and track money with ease.
            </p>
            <div className="border-t border-border-subtle/80 pt-4 flex gap-4 text-xs font-semibold text-text-main">
              <div className="flex-1 text-center bg-bg-alt/50 p-3 rounded-xl border border-border-subtle/60">
                <span className="block text-xl font-bold text-brand-primary">100,000+</span>
                <span className="text-[10px] text-text-muted">Active Users</span>
              </div>
              <div className="flex-1 text-center bg-bg-alt/50 p-3 rounded-xl border border-border-subtle/60">
                <span className="block text-xl font-bold text-brand-primary">100%</span>
                <span className="text-[10px] text-text-muted">Accurate Books</span>
              </div>
            </div>
          </div>
        </section>

        {/* Pillars / Values Section */}
        <section className="text-center space-y-12 max-w-5xl mx-auto">
          <div className="space-y-4">
            <span className="text-xs font-bold text-brand-primary uppercase tracking-wider">Accufast Values</span>
            <h2 className="text-3xl font-bold font-display text-text-main">The Pillars That Direct Our Code</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 text-left">
            {[
              {
                title: 'Absolute Simplicity First',
                desc: 'If a teenager or a 65-year-old shopkeeper cannot use a screen without help, we rewrite it. Simple lists, visual checkboxes, and clear summaries over deep ledger grids.',
                icon: Award
              },
              {
                title: 'Data Sovereignty & Security',
                desc: 'Your financial books are strictly confidential. We implement individual client row-level isolation so that no cross-tenant query can ever leak details.',
                icon: CheckCircle2
              },
              {
                title: 'Transparent Automation',
                desc: 'No hidden black boxes. You can view the precise automated journal entries created by your invoices to make sure everything lines up exactly.',
                icon: Eye
              }
            ].map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <div key={idx} className="bg-bg-card border border-border-subtle rounded-2xl p-6 sm:p-8 space-y-4 shadow-2xs hover:border-brand-primary/40 transition-all">
                  <div className="w-10 h-10 rounded-lg bg-brand-primary/15 flex items-center justify-center text-brand-primary">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-base font-bold text-text-main font-display">{pillar.title}</h3>
                  <p className="text-xs text-text-muted leading-relaxed">{pillar.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Call to Action Footer */}
        <section className="bg-bg-card border border-border-subtle rounded-3xl p-8 sm:p-12 text-center space-y-6 max-w-4xl mx-auto shadow-2xs">
          <h2 className="text-2xl font-bold font-display text-text-main">Support small businesses. Claim your ledger space.</h2>
          <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
            Create an account, set up your store, and experience modern business bookkeeping without the technical headache.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-bold text-xs uppercase tracking-widest px-8 py-4 rounded-xl transition-all shadow-md inline-flex items-center gap-2 cursor-pointer hover:opacity-90"
            >
              Start Free Trial <ArrowRight className="w-4 h-4" />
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
