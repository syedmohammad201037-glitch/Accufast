import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Shield, Eye, Lock, RefreshCw, FileText } from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';

export default function PrivacyPolicy() {
  const navigate = useNavigate();
  const { isDark } = useDarkMode();

  return (
    <div className="min-h-screen bg-bg-main text-text-main font-sans transition-colors duration-300">
      <div className="max-w-4xl mx-auto px-6 py-16 md:py-24 space-y-12">
        {/* Navigation & Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-border-subtle/50 pb-8">
          <div className="space-y-2">
            <button
              onClick={() => navigate('/')}
              className="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted hover:text-text-main transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              Back to Home
            </button>
            <h1 className="text-3xl md:text-5xl font-light tracking-tight text-text-main uppercase">
              Privacy Policy<span className="text-text-muted/40">.</span>
            </h1>
            <p className="font-mono text-xs uppercase tracking-wide text-text-muted">
              Last Updated: July 9, 2026
            </p>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-bg-card border border-border-subtle flex items-center justify-center text-text-main shadow-sm shrink-0">
            <Shield className="w-7 h-7" />
          </div>
        </div>

        {/* Introduction Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
            <Eye className="w-5 h-5 text-brand-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">Complete Isolation</h3>
            <p className="text-[11px] text-text-muted leading-relaxed font-mono uppercase">
              Each organization's tenant database is fully segmented. Your private sales, stock, and ledger data can never be crossed or leaked.
            </p>
          </div>
          <div className="p-6 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
            <Lock className="w-5 h-5 text-brand-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">Secure Encryption</h3>
            <p className="text-[11px] text-text-muted leading-relaxed font-mono uppercase">
              We encrypt all stored credentials, audit trails, and journal parameters, protecting you against unauthorized external access.
            </p>
          </div>
          <div className="p-6 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
            <RefreshCw className="w-5 h-5 text-brand-primary" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-main">Owner Governance</h3>
            <p className="text-[11px] text-text-muted leading-relaxed font-mono uppercase">
              You retain absolute legal ownership of all financial ledgers, bills, invoices, and audit histories.
            </p>
          </div>
        </div>

        {/* Document Content */}
        <div className="space-y-10 text-left font-sans text-xs sm:text-sm text-text-muted leading-relaxed max-w-3xl">
          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              1. Information We Collect
            </h2>
            <p>
              Accufast collects financial transaction details, double-entry ledgers, contact registry records (customers and suppliers), and stock levels that you voluntarily submit to the platform. We also collect account configurations, audit logs, and system preference configurations.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              2. How We Secure Your Data
            </h2>
            <p>
              Your bookkeeping data is kept private through strict cloud multi-tenancy rules. Security filters execute on every transactional save to ensure only authorized users linked to your specific Business ID or branch ID can write or read ledger records. We run continuous server-side checks to prevent injection or malicious data crossover.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              3. Data Ownership and Portability
            </h2>
            <p>
              Accufast claims no ownership over your accounting ledgers, invoices, or customer details. You can export complete trial balances, journal histories, and general ledgers as needed at any point, without artificial restrictions or lock-ins.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              4. Cookies and Local Persistence
            </h2>
            <p>
              The platform utilizes local storage and standard browser parameters solely to preserve your active organization, session token, and light/dark preference configuration, improving system rendering and navigation speed. We do not use persistent tracking cookies for cross-site behavioral marketing.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              5. Contact Us
            </h2>
            <p>
              For legal, privacy-related, or audit governance questions regarding our double-entry storage schemas, please contact us via our official Sales Inquiry Form.
            </p>
          </section>
        </div>

        {/* Bottom CTA */}
        <div className="pt-10 border-t border-border-subtle/50 flex flex-col sm:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4 text-[11px] font-mono text-text-muted">
            <span>© 2026 Accufast Finance Inc.</span>
            <span>•</span>
            <button onClick={() => navigate('/terms')} className="hover:text-text-main transition-colors cursor-pointer font-bold uppercase tracking-wider text-[10px]">Terms of Service</button>
          </div>
          <button
            onClick={() => navigate('/')}
            className="bg-text-main text-bg-main font-normal text-xs uppercase tracking-[0.15em] h-11 px-6 rounded-xl hover:opacity-90 transition-all"
          >
            Return to Home
          </button>
        </div>
      </div>
    </div>
  );
}
