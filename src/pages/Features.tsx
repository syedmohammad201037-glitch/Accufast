import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  Menu, 
  X, 
  Sun, 
  Moon, 
  Receipt, 
  Package, 
  Workflow, 
  BarChart3, 
  ShieldCheck, 
  Users, 
  Printer, 
  Sparkles, 
  CheckCircle2,
  FileSpreadsheet,
  Coins,
  Store
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

export default function Features() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useDarkMode();

  const features = [
    {
      icon: Receipt,
      tag: "POS & Billing",
      title: "Fast Counter Checkout",
      desc: "Barcode scanning, split cash/bank tenders, custom discounts, and one-click 80mm/58mm thermal receipt printing.",
      points: ["Split Cash & Digital Wallets", "Automated Day Book Journaling", "Offline Resilience"]
    },
    {
      icon: Package,
      tag: "Inventory Management",
      title: "WAC Batch Valuation",
      desc: "Weighted Average Costing automatically recalibrates item values across distributor batches to protect true gross margins.",
      points: ["Multi-Warehouse Stock", "Low-Stock Alerts", "Batch-Wise Cost Tracking"]
    },
    {
      icon: Workflow,
      tag: "Accounting Core",
      title: "Automated Double-Entry",
      desc: "Four-digit GAAP Chart of Accounts maps sales, purchases, and expenses into general ledgers without manual debit/credit inputs.",
      points: ["GAAP 4-Digit Standard", "Balanced Day Books", "Instant Trial Balance"]
    },
    {
      icon: BarChart3,
      tag: "Reports & Audits",
      title: "Real-Time Statements",
      desc: "Audit-ready Profit & Loss, Balance Sheets, Cash Flow, and Tax Summaries refresh with zero month-end crunch.",
      points: ["1-Click Tax Exporters", "Customer Aging Reports", "Vendor Payables Schedule"]
    },
    {
      icon: Users,
      tag: "Team & Security",
      title: "Role-Based Access (RBAC)",
      desc: "Granular permissions for Cashiers, Store Managers, Accountants, and Owners protect sensitive profit data.",
      points: ["Cashier Shift Locking", "Multi-Tenant Isolation", "Immutable Audit Logs"]
    },
    {
      icon: FileSpreadsheet,
      tag: "Data Tools",
      title: "Excel Import & Migration",
      desc: "Easily import existing products, suppliers, customers, and opening balances with downloadable CSV/Excel templates.",
      points: ["Bulk Product Importer", "Customer Ledger Upload", "One-Click Full Backup"]
    }
  ];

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
            <span onClick={() => navigate('/features')} className="text-brand-primary font-bold cursor-pointer">Features</span>
            <span onClick={() => navigate('/how-it-works')} className="hover:text-text-main transition-colors cursor-pointer">How It Works</span>
            <span onClick={() => navigate('/about')} className="hover:text-text-main transition-colors cursor-pointer">About Us</span>
            <span onClick={() => navigate('/resources')} className="hover:text-text-main transition-colors cursor-pointer">Resources</span>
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
            <span onClick={() => { navigate('/features'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-bold text-brand-primary cursor-pointer">Features</span>
            <span onClick={() => { navigate('/how-it-works'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">How It Works</span>
            <span onClick={() => { navigate('/about'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">About Us</span>
            <span onClick={() => { navigate('/resources'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Resources</span>
            <span onClick={() => { navigate('/security'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Security</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-16 space-y-20">
        
        {/* Hero Section */}
        <section className="text-center space-y-5 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-bg-card rounded-full border border-border-subtle shadow-2xs text-brand-primary font-medium text-xs uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-brand-primary" /> Platform Capabilities
          </div>
          <h1 className="text-4xl sm:text-5xl font-bold font-display text-text-main tracking-tight leading-tight">
            Engineered for <span className="text-brand-primary">Precision &amp; Speed</span>
          </h1>
          <p className="text-sm sm:text-base text-text-muted leading-relaxed">
            Everything your store, warehouse, and accounting department needs to operate synchronously without data fragmentation.
          </p>
        </section>

        {/* Feature Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-6xl mx-auto">
          {features.map((feat, idx) => {
            const Icon = feat.icon;
            return (
              <div
                key={idx}
                className="bg-bg-card border border-border-subtle rounded-2xl p-6 space-y-4 hover:border-brand-primary/40 transition-all flex flex-col justify-between shadow-2xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-10 h-10 rounded-xl bg-brand-primary/10 border border-brand-primary/20 flex items-center justify-center text-brand-primary">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-text-muted uppercase tracking-wider px-2 py-0.5 bg-bg-main border border-border-subtle rounded-md">
                      {feat.tag}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-text-main font-display">{feat.title}</h3>
                  <p className="text-xs text-text-muted leading-relaxed">{feat.desc}</p>
                </div>

                <div className="pt-4 border-t border-border-subtle space-y-2">
                  {feat.points.map((pt, pIdx) => (
                    <div key={pIdx} className="flex items-center gap-2 text-xs text-text-main font-medium">
                      <CheckCircle2 className="w-3.5 h-3.5 text-brand-emerald shrink-0" />
                      <span>{pt}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </section>

        {/* Bottom CTA */}
        <section className="bg-bg-card border border-border-subtle rounded-3xl p-8 sm:p-12 text-center space-y-6 max-w-4xl mx-auto shadow-2xs">
          <h2 className="text-2xl sm:text-3xl font-bold font-display text-text-main">
            Ready to upgrade your store's ledger engine?
          </h2>
          <p className="text-xs sm:text-sm text-text-muted max-w-md mx-auto leading-relaxed">
            Create your account in 30 seconds and experience complete accounting clarity.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-medium text-xs uppercase tracking-widest px-8 py-3.5 rounded-xl transition-all shadow-md inline-flex items-center gap-2 cursor-pointer hover:opacity-90"
            >
              Start Free Workspace <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="py-8 bg-bg-card border-t border-border-subtle mt-16 transition-colors">
        <div className="max-w-7xl mx-auto px-6 sm:px-12 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs font-medium text-text-muted">
          <p>© 2026 Accufast Technologies. All rights reserved.</p>
          <div className="flex gap-6">
            <span onClick={() => navigate('/privacy')} className="hover:text-text-main cursor-pointer">Privacy</span>
            <span onClick={() => navigate('/terms')} className="hover:text-text-main cursor-pointer">Terms of Service</span>
          </div>
        </div>
      </footer>

    </div>
  );
}
