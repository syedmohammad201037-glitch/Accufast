import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { 
  ArrowRight, 
  Menu, 
  X, 
  Shield, 
  Lock, 
  Database, 
  Users, 
  Activity, 
  CheckCircle2,
  Sun,
  Moon,
  Store
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

export default function Security() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggle: toggleTheme } = useDarkMode();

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
            <span onClick={() => navigate('/resources')} className="hover:text-text-main transition-colors cursor-pointer">Resources</span>
            <span onClick={() => navigate('/security')} className="text-brand-primary font-bold cursor-pointer">Security</span>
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
            <span onClick={() => { navigate('/resources'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-medium text-text-muted hover:text-text-main cursor-pointer">Resources</span>
            <span onClick={() => { navigate('/security'); setMobileMenuOpen(false); }} className="block py-2 text-sm font-bold text-brand-primary cursor-pointer">Security</span>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 sm:px-12 py-16 space-y-24">
        
        {/* Hero Section */}
        <section className="text-center space-y-6 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-white rounded-full border border-border-subtle shadow-sm text-brand-primary font-bold text-xs uppercase tracking-wider">
            <Shield className="w-4 h-4" /> Bulletproof Architecture
          </div>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight text-text-main font-display">
            Your Financial Ledger, <span className="text-brand-primary">Strictly Private</span>
          </h1>
          <p className="text-sm sm:text-base text-text-muted leading-relaxed">
            We understand that financial books are the lifeblood of your company. That is why Accufast enforces bank-grade sandboxed multi-tenant isolate permissions directly within the API boundary layer.
          </p>
        </section>

        {/* Security Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto text-left">
          {/* Box 1: Isolation */}
          <div className="bg-white border border-border-subtle p-8 rounded-[32px] shadow-sm flex flex-col justify-between hover:border-brand-primary/25 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                <Database className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-text-main font-display">Row-Level Database Isolation</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                We utilize isolated tenant collection path trees (`tenants/` namespace) in Firestore. Our security rules mandate that all incoming reads and writes must match the verified user`s associated Tenant ID, guaranteeing that other companies cannot view your entries.
              </p>
            </div>
            <div className="pt-6 border-t border-border-subtle/50 mt-6 flex items-center justify-between text-[10px] font-mono tracking-widest uppercase font-bold text-text-muted">
              <span>Security Rule Boundary</span>
              <span className="text-brand-emerald">Enforced</span>
            </div>
          </div>

          {/* Box 2: Lock & Token */}
          <div className="bg-white border border-border-subtle p-8 rounded-[32px] shadow-sm flex flex-col justify-between hover:border-brand-primary/25 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-text-main font-display">Secure Token Authentication</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Logins are protected by Firebase Auth using enterprise-grade secure password hashing and Google Google OAuth endpoints. All browser session storage is isolated and automatically cleared upon logout.
              </p>
            </div>
            <div className="pt-6 border-t border-border-subtle/50 mt-6 flex items-center justify-between text-[10px] font-mono tracking-widest uppercase font-bold text-text-muted">
              <span>Identity Provider</span>
              <span className="text-brand-emerald">Firebase Auth</span>
            </div>
          </div>

          {/* Box 3: Backups */}
          <div className="bg-white border border-border-subtle p-8 rounded-[32px] shadow-sm flex flex-col justify-between hover:border-brand-primary/25 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                <Activity className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-text-main font-display">Real-Time Period Lock</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Prevent accidental edits to historic data. Lock your financial periods to freeze old sales returns, expenses, and ledger lines so that they remain audit-compliant and cannot be modified.
              </p>
            </div>
            <div className="pt-6 border-t border-border-subtle/50 mt-6 flex items-center justify-between text-[10px] font-mono tracking-widest uppercase font-bold text-text-muted">
              <span>Anti-Modification Guard</span>
              <span className="text-brand-emerald">Active</span>
            </div>
          </div>

          {/* Box 4: Integrity */}
          <div className="bg-white border border-border-subtle p-8 rounded-[32px] shadow-sm flex flex-col justify-between hover:border-brand-primary/25 transition-all">
            <div className="space-y-4">
              <div className="w-10 h-10 rounded-xl bg-brand-primary/10 flex items-center justify-center text-brand-primary">
                <Shield className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-text-main font-display">Double-Entry Audit Logs</h3>
              <p className="text-xs text-text-muted leading-relaxed">
                Our ledger entries are immutable. Any correction (void or return) generates a separate, corresponding reverse transaction, ensuring a clean history file is maintained for tax compliance.
              </p>
            </div>
            <div className="pt-6 border-t border-border-subtle/50 mt-6 flex items-center justify-between text-[10px] font-mono tracking-widest uppercase font-bold text-text-muted">
              <span>History Integrity</span>
              <span className="text-brand-emerald">Guaranteed</span>
            </div>
          </div>
        </section>

        {/* Security Checklist List */}
        <section className="bg-white border border-border-subtle rounded-[36px] p-8 sm:p-12 text-left max-w-4xl mx-auto space-y-8">
          <h3 className="text-lg font-bold font-display text-text-main uppercase tracking-tight">Enterprise Security Checklist</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs font-bold">
            {[
              'ROW-LEVEL SECURITY (RLS) FOR ALL QUERIES',
              'HTTPS SECURE TRANSIT (TLS 1.3 ENCRYPTION)',
              'IMMUTABLE DOUBLE-ENTRY AUDIT TRIALS',
              'ISOLATED MULTI-TENANT WORKSPACE ID',
              'GOOGLE OAUTH AND LOCAL AUTH FLOWS',
              'AUTOMATIC ENFORCED COMPLIANCE'
            ].map((check, idx) => (
              <div key={idx} className="flex items-center gap-3 bg-bg-main/40 p-4 rounded-xl border border-border-subtle/50">
                <span className="w-5 h-5 rounded-full bg-brand-emerald/10 text-brand-emerald flex items-center justify-center font-bold">✓</span>
                <span className="text-text-main uppercase tracking-wider font-mono text-[10px]">{check}</span>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="bg-white border border-border-subtle rounded-3xl p-8 sm:p-12 text-center space-y-6 max-w-4xl mx-auto shadow-sm">
          <h2 className="text-2xl font-bold font-display text-text-main">Pristine security you can rely on.</h2>
          <p className="text-xs text-text-muted max-w-md mx-auto leading-relaxed">
            Your credentials, customer ledgers, inventory counts, and invoices are locked under secure rule definitions. Create your free account safely.
          </p>
          <div className="pt-2">
            <button
              onClick={() => navigate('/auth')}
              className="bg-brand-primary text-white font-bold text-xs uppercase tracking-widest px-8 py-4 rounded-xl transition-all shadow-lg inline-flex items-center gap-2 cursor-pointer"
            >
              Sign Up Securely <ArrowRight className="w-4 h-4" />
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
