import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, Scale, CheckCircle2, AlertCircle, ShieldAlert } from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';

export default function TermsOfService() {
  const navigate = useNavigate();
  const { isDark } = useDarkMode();

  return (
    <div className="min-h-screen bg-bg-main text-text-main font-sans transition-colors duration-300">
      <div className="max-w-4xl mx-auto px-6 py-16 md:py-24 space-y-12">
        {/* Navigation & Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-b-border-subtle/50 pb-8">
          <div className="space-y-2">
            <button
              onClick={() => navigate('/')}
              className="group inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted hover:text-text-main transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
              Back to Home
            </button>
            <h1 className="text-3xl md:text-5xl font-light tracking-tight text-text-main uppercase">
              Terms of Service<span className="text-text-muted/40">.</span>
            </h1>
            <p className="font-mono text-xs uppercase tracking-wide text-text-muted">
              Last Updated: July 9, 2026
            </p>
          </div>
          <div className="w-16 h-16 rounded-2xl bg-bg-card border border-border-subtle flex items-center justify-center text-text-main shadow-sm shrink-0">
            <Scale className="w-7 h-7" />
          </div>
        </div>

        {/* Guiding Rules Section */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-left">
          <div className="p-6 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-emerald-500 font-bold text-xs uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4" />
              <span>Permitted Use</span>
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed font-mono uppercase">
              Accufast is provided for double-entry financial bookkeeping, purchase and sales invoicing, and point-of-sale operations. Standard branches and legitimate users are fully authorized.
            </p>
          </div>

          <div className="p-6 bg-bg-card border border-border-subtle rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-amber-500 font-bold text-xs uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4" />
              <span>Prohibited Use</span>
            </div>
            <p className="text-[11px] text-text-muted leading-relaxed font-mono uppercase">
              You are strictly forbidden from attempting to bypass multi-tenant isolation, forge transaction credits, upload malicious SQL code, or utilize bots for fake registrations.
            </p>
          </div>
        </div>

        {/* Terms Content */}
        <div className="space-y-10 text-left font-sans text-xs sm:text-sm text-text-muted leading-relaxed max-w-3xl">
          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              1. Acceptance of Terms
            </h2>
            <p>
              By accessing the Accufast ledger platform, you accept and agree to be bound by these Terms of Service. If you are entering into these terms on behalf of a registered business, you warrant that you possess the necessary organizational authority.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              2. Mathematical Accuracy & Double-Entry Compliance
            </h2>
            <p>
              To protect the structural integrity of your legal financial records, the Accufast engine forces double-entry ledger balancing on every write. You agree to utilize standard account classifications truthfully. We are not liable for user-input errors, misclassified journal items, or incorrect weighted average cost inventories derived from manual billing mistakes.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              3. Tenant Isolation and Multi-User Responsibilities
            </h2>
            <p>
              Your user credentials and Business Tenant configuration must be kept confidential. You agree to monitor active branches, assign permissions carefully, and authorize only legitimate staff members. Accufast claims no liability for unauthorized actions resulting from compromised auth tokens.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              4. Termination & Export
            </h2>
            <p>
              You can terminate your workspace registration at any time. Upon workspace termination, we recommend exporting your general ledger, balance sheets, and audit histories to ensure compliance with local corporate tax frameworks.
            </p>
          </section>

          <section className="space-y-3">
            <h2 className="text-lg font-bold uppercase text-text-main tracking-tight font-sans">
              5. Disclaimer of Liability
            </h2>
            <p>
              ACUFAST IS PROVIDED "AS IS" WITHOUT ANY WARRANTY. WHILE WE ENFORCE STRICT DESIGN CONTROLS AND REAL-TIME BALANCE CHECKS, WE CANNOT BE RESPONSIBLE FOR INDIVIDUAL TAX INACCURACIES, COMPLIANCE PENALTIES, OR LOCAL REGULATORY COMPLIANCE OBLIGATIONS.
            </p>
          </section>
        </div>

        {/* Bottom CTA */}
        <div className="pt-10 border-t border-border-subtle/50 flex flex-col sm:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-4 text-[11px] font-mono text-text-muted">
            <span>© 2026 Accufast Finance Inc.</span>
            <span>•</span>
            <button onClick={() => navigate('/privacy')} className="hover:text-text-main transition-colors cursor-pointer font-bold uppercase tracking-wider text-[10px]">Privacy Policy</button>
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
