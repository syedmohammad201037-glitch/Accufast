import React, { useEffect, useRef, useState } from 'react';
import BgImage from '../components/BgImage';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  Sun, Moon, ArrowRight, Menu, X, ChevronDown, Check, ShoppingCart, Truck, Boxes, Receipt, Users, Building2,
  BookOpen, Wallet, BarChart3, Sparkles, ShieldCheck, DatabaseBackup, FileSpreadsheet, Lock,
} from 'lucide-react';
import { useDarkMode } from '../hooks/useDarkMode';
import Logo from '../components/Logo';

/* ───────────── data ───────────── */
const NAV = [['Home', '#home'], ['Features', '#features'], ['Solutions', '#solutions'], ['How It Works', '#how'], ['AI & Insights', '#insights'], ['Resources', '#faq']];

const FEATURES = [
  [ShoppingCart, 'Sales', 'Invoices, discounts, partial payments, returns and full invoice history.'],
  [Truck, 'Purchases', 'Purchase invoices, credit purchases, supplier bills and purchase returns.'],
  [Boxes, 'Inventory', 'Live stock levels, low-stock alerts, movements and inventory valuation.'],
  [Receipt, 'Expenses', 'Record and categorise every expense and see where money goes.'],
  [Users, 'Customers', 'Customer accounts, balances, statements and payment tracking.'],
  [Building2, 'Suppliers', 'Supplier accounts, payables and clear payment records.'],
  [BookOpen, 'Accounting', 'Journal entries, ledgers and chart of accounts, posted automatically.'],
  [Wallet, 'Payments', 'Cash, bank, Easypaisa and JazzCash payments in one place.'],
  [BarChart3, 'Reports', 'Profit & Loss, Balance Sheet, Cash Flow, sales and inventory reports.'],
  [Sparkles, 'AI Insights', 'Ask questions about your own business data and get clear answers.'],
] as const;

const PROBLEMS = ['Scattered business records', 'Manual calculations', 'Difficult inventory tracking', 'Unclear profit', 'Unpaid customer balances', 'Supplier payment confusion', 'Time-consuming reports'];

const MODULES = [
  ['Sell Faster. Track Every Transaction.', 'Sales', ['Sales invoices', 'Discounts', 'Multiple payment methods', 'Partial payments', 'Customer balances', 'Sales returns', 'Payment tracking', 'Invoice history']],
  ['Know What You Have. Know What You Need.', 'Inventory', ['Stock levels', 'Product management', 'Stock movements', 'Low-stock indicators', 'Inventory valuation', 'Purchase/sales effects', 'Returns']],
  ['Stay in Control of Every Purchase.', 'Purchases & Suppliers', ['Purchase invoices', 'Credit purchases', 'Supplier accounts', 'Purchase returns', 'Payables', 'Payment tracking']],
  ['Accounting That Works Behind the Scenes.', 'Accounting', ['Accounts', 'Journal entries', 'Ledgers', 'Receivables & payables', 'Assets, liabilities, equity', 'Profit & Loss', 'Balance Sheet', 'Cash Flow']],
] as const;

const FLOWS = [['Purchase', 'Inventory', 'Supplier', 'Payable'], ['Sale', 'Payment', 'Customer Balance', 'Revenue', 'Inventory / Cost', 'Profit']];

const ASK = ['Which products are selling slowly?', 'What were my most profitable products?', 'Are my expenses increasing?', 'Who owes me money?', 'How are my sales performing?', 'What changed compared with last month?'];

const SOLUTIONS = [
  ['Retail / Supermarket', 'Fast POS billing, barcodes and live stock.'], ['Wholesale / Distribution', 'Bulk invoicing, credit customers and supplier payables.'],
  ['Restaurant / Cafe / Bakery', 'Track ingredients, sales and daily expenses.'], ['Services / Agency', 'Invoice clients, track projects and expenses.'],
  ['Construction', 'Manage material purchases, contractors and project costs.'], ['Manufacturing', 'Raw materials, production costs and finished stock.'],
  ['Pharmacy', 'Batch and expiry tracking with quick sales.'], ['Gym & Fitness', 'Memberships, recurring payments and expenses.'],
  ['Electronics', 'Serial/IMEI tracking, warranty-friendly stock records.'], ['Clothing', 'Variants by size and colour with clear margins.'],
  ['Hardware', 'Large item catalogues, units and supplier credit.'], ['Auto Parts', 'Part-level stock, suppliers and customer balances.'],
];

const PK = ['PKR / Rs. everywhere', 'Cash-based workflows', 'Bank payments', 'Easypaisa', 'JazzCash', 'Sales tax', 'Local business workflows', 'Multi-language, multi-currency ready'];
const STEPS = ['Set up your business', 'Add products, customers and suppliers', 'Record transactions', 'ACCUFAST organizes your financial data', 'Monitor reports and performance', 'Make better business decisions'];
const SECURITY = ['Secure authentication', 'Role-based access', 'Access controls', 'Security logs', 'Data export', 'Backup & restore'];
const VS = [['Scattered spreadsheets', 'One platform'], ['Manual calculations', 'Automated calculations'], ['Unclear reports', 'Clear financial reports'], ['Separate records', 'Centralized business data'], ['Manual tracking', 'Organized workflows'], ['Limited visibility', 'Business insights']];

const FAQ = [
  ['What is ACCUFAST?', 'A full-stack accounting and business management platform covering sales, purchases, inventory, expenses, customers, suppliers, payments and financial reports.'],
  ['Who is ACCUFAST for?', 'Shops, wholesalers, restaurants, service businesses and other small and growing businesses that want accurate books without needing an accountant.'],
  ['Can ACCUFAST manage inventory?', 'Yes. Track stock levels, movements, low-stock items, returns and inventory valuation.'],
  ['Can I manage customers and suppliers?', 'Yes. Each has its own account, balance, statement and payment history.'],
  ['Can I track cash and bank payments?', 'Yes. Record cash, bank and mobile-wallet payments and see your cash position.'],
  ['Can I generate financial reports?', 'Yes. Profit & Loss, Balance Sheet, Cash Flow and sales, expense, inventory, customer and supplier reports.'],
  ['Does ACCUFAST support PKR?', 'Yes, PKR (Rs.) is supported, along with other currencies.'],
  ['Can I export my business data?', 'Yes. Export to Excel and use backup and restore to keep control of your data.'],
  ['Does ACCUFAST provide AI insights?', 'Yes. ACCUINSIGHTS answers questions about your own business data with charts and explanations.'],
  ['Can ACCUFAST work for different types of businesses?', 'Yes. It adapts to retail, wholesale, food, services, manufacturing and more.'],
];

const FOOTER: Record<string, string[]> = {
  Product: ['Features', 'Sales', 'Inventory', 'Accounting', 'Reports', 'ACCUINSIGHTS'],
  Solutions: ['Retail', 'Wholesale', 'Restaurant', 'Services', 'Construction', 'Manufacturing', 'Pharmacy'],
  Company: ['About', 'Contact', 'Security'], Resources: ['Help', 'Documentation', 'FAQ'], Legal: ['Privacy', 'Terms', 'Data Policy'],
};
const FOOT_PATH: Record<string, string> = { Features: '/features', About: '/about', Resources: '/resources', Help: '/resources', Documentation: '/resources', Privacy: '/privacy', Terms: '/terms', 'Data Policy': '/privacy' };

/* ───────────── laptop with scrollable screenshot ───────────── */
function Laptop({ start = 0, className = '' }: { start?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const place = () => { const el = ref.current; if (el) el.scrollTop = start * (el.scrollHeight - el.clientHeight); };
  useEffect(place, [start]);
  return (
    <div className={`mx-auto w-full ${className}`}>
      <div className="rounded-t-2xl sm:rounded-t-3xl border-[7px] sm:border-[11px] border-[#111111] bg-[#111111] shadow-2xl">
        <div className="mx-auto -mt-[5px] mb-[2px] h-1 w-1 rounded-full bg-[#555555]" />
        {/* the screen: scroll here and the screenshot scrolls inside the laptop */}
        <div ref={ref} data-laptop-screen className="aspect-[16/10] overflow-y-auto overscroll-contain rounded-md bg-bg-main [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <BgImage src="/landing/dash-dark.webp" alt="ACCUFAST dashboard" ratio={1366 / 3538} fit="100% 100%" className="block w-full" onLoad={place} />
        </div>
      </div>
      <div className="relative mx-auto h-3 sm:h-4 w-[108%] -translate-x-[4%] rounded-b-[18px] bg-gradient-to-b from-[#D4D4D4] to-[#A3A3A3] shadow-lg">
        <div className="mx-auto h-1.5 w-24 rounded-b-md bg-black/20" />
      </div>
    </div>
  );
}

const Reveal = ({ children, className = '' }: { children: React.ReactNode; className?: string; key?: React.Key }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-60px' }} transition={{ duration: 0.6, ease: 'easeInOut' }}>{children}</motion.div>
);
const Head = ({ title, sub }: { title: string; sub?: string }) => (
  <Reveal className="mx-auto mb-12 max-w-3xl text-center">
    <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{title}</h2>
    {sub && <p className="mt-4 text-text-muted">{sub}</p>}
  </Reveal>
);
const Sec = ({ id, alt, dark, children }: { id?: string; alt?: boolean; dark?: boolean; children: React.ReactNode; key?: React.Key }) => (
  <section id={id} className={`scroll-mt-20 py-20 sm:py-28 ${dark ? 'tone-dark' : alt ? 'bg-bg-card border-y border-border-subtle' : ''}`}><div className="mx-auto max-w-7xl px-4 sm:px-8">{children}</div></section>
);

/* Moving card rows (pause on hover) */
function MarqueeRow({ items, reverse }: { items: ReadonlyArray<readonly [React.ComponentType<{ className?: string }>, string, string]>; reverse?: boolean }) {
  const doubled = [...items, ...items];
  return (
    <div className="marquee-wrap overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]">
      <div className={`marquee-track ${reverse ? 'reverse' : ''}`}>
        {doubled.map(([I, t, d], i) => (
          <div key={i} className="card-move w-72 shrink-0 rounded-2xl border border-border-subtle bg-bg-card p-5">
            <span className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-bg-alt"><I className="h-4.5 w-4.5" /></span>
            <h3 className="font-bold">{t}</h3>
            <p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{d}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
const Card = 'card-move rounded-2xl border border-border-subtle bg-bg-main p-6';
const BtnP = 'inline-flex items-center justify-center gap-2 rounded-xl bg-brand-primary px-6 py-3 text-sm font-semibold transition-all duration-200 hover:opacity-90 active:scale-[0.98]';
const BtnS = 'inline-flex items-center justify-center gap-2 rounded-xl border border-border-subtle bg-bg-main px-6 py-3 text-sm font-semibold text-text-main transition-all duration-200 hover:bg-bg-alt active:scale-[0.98]';

const FLOAT = [['Today\'s Sales', 'Rs. 129,024.97', 'lg:-left-6 top-[8%]'], ['Net Profit', 'Rs. 23,743.97', 'lg:-right-6 top-[14%]'], ['Total Expenses', 'Rs. 105,281.00', 'lg:-left-10 top-[48%]'], ['Inventory Value', 'Rs. 10,760,279', 'lg:-right-10 top-[52%]'], ['Outstanding Receivables', 'Rs. 782,337.00', 'lg:left-[6%] bottom-[2%]']];

/* ───────────── page ───────────── */
export default function LandingPage() {
  const navigate = useNavigate();
  const { theme, toggle } = useDarkMode();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState<number | null>(0);
  const [stuck, setStuck] = useState(false);
  useEffect(() => { const f = () => setStuck(window.scrollY > 8); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  const start = () => navigate('/auth');
  const explore = () => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-bg-main font-sans text-text-main antialiased">
      {/* 1. Navbar */}
      <header className={`sticky top-0 z-50 border-b transition-all duration-300 ease-in-out ${stuck ? 'border-border-subtle bg-bg-main/90 backdrop-blur-md' : 'border-transparent bg-bg-main/70 backdrop-blur-sm'}`}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
          <a href="#home" aria-label="Accufast home"><Logo className="h-7" /></a>
          <nav className="hidden items-center gap-7 text-[13px] font-bold text-text-muted lg:flex">
            {NAV.map(([l, h]) => <a key={l} href={h} className="transition-colors hover:text-text-main">{l}</a>)}
          </nav>
          <div className="flex items-center gap-2">
            <button onClick={start} className="hidden rounded-lg px-3 py-2 text-[13px] font-semibold hover:bg-bg-alt sm:inline-flex">Log In</button>
            <button onClick={start} className={`${BtnP} !px-4 !py-2 !text-[13px]`}>Get Started</button>
            <button aria-label="Menu" onClick={() => setMenu(m => !m)} className="grid h-9 w-9 place-items-center rounded-lg border border-border-subtle lg:hidden">{menu ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}</button>
          </div>
        </div>
        {menu && <nav className="border-t border-border-subtle bg-bg-main px-4 py-3 lg:hidden">{NAV.map(([l, h]) => <a key={l} href={h} onClick={() => setMenu(false)} className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-bg-alt">{l}</a>)}<a href="/auth" onClick={e => { e.preventDefault(); start(); }} className="block rounded-lg px-3 py-2.5 text-sm font-medium hover:bg-bg-alt">Log In</a></nav>}
      </header>

      {/* 2. Hero */}
      <section id="home" className="scroll-mt-20 pt-14 sm:pt-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <Reveal className="mx-auto max-w-4xl text-center [&_h1]:relative [&_h1]:left-1/2 [&_h1]:w-[min(96vw,1500px)] [&_h1]:-translate-x-1/2">
            {/* <p className="mx-auto mt-6 max-w-2xl text-base text-text-muted sm:text-lg">Super Simple System</p> */}
<h1 className="text-5xl font-semibold leading-[1.12] tracking-tight text-text-main sm:whitespace-nowrap sm:text-6xl lg:text-7xl">
              AI<sup className="ml-0.5  text-[0.60em] font-semibold">+</sup> Accounting Software
            </h1>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.2] tracking-tight text-[#4A4A4A] sm:text-6xl lg:text-6xl">Fast and Accurate System</h2>
            <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-[#4a4a4a] sm:text-lg">ACCUFAST helps businesses to manage accounting, sales, purchases, inventory, expenses, customers, suppliers, payments, financial reports and business insights from one platform.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={start} className={BtnP}>Get Started <ArrowRight className="h-4 w-4" /></button>
              <button onClick={explore} className={BtnS}>Explore ACCUFAST</button>
            </div>
            <p className="mt-5 text-xs font-medium text-text-muted">Fast · Accurate · Simple · Complete business accounting</p>
          </Reveal>
          <Reveal className="relative mx-auto mt-14 max-w-5xl pb-10">
            <Laptop />
            {FLOAT.map(([t, v, pos], idx) => (
              <motion.div key={t} drag dragElastic={0.18} dragMomentum={false} whileDrag={{ scale: 1.05, cursor: 'grabbing' }} whileHover={{ scale: 1.04 }}
                className={`absolute hidden cursor-grab touch-none lg:block ${pos}`}>
                <div style={{ animationDelay: `${-idx * 1.3}s`, animationDuration: `${5.5 + idx * 0.7}s` }} className="card-float rounded-xl border border-border-subtle bg-bg-main/95 px-4 py-3 shadow-xl backdrop-blur">
                  <div className="text-[11px] font-medium text-text-muted">{t}</div><div className="text-sm font-semibold tabular-nums">{v}</div>
                </div>
              </motion.div>
            ))}
            <p className="mt-4 text-center text-xs text-text-muted">Scroll inside the laptop to explore the dashboard. Drag the floating cards to move them.</p>
          </Reveal>
        </div>
      </section>

      {/* 2b. Moving cards (dark) */}
      <section className="tone-dark overflow-hidden py-16 sm:py-20">
        <div className="mx-auto mb-10 max-w-3xl px-4 text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">One platform. Every part of your business.</h2>
          <p className="mt-3 text-text-muted">Sales, stock, accounts and insights - always in motion, always in sync.</p>
        </div>
        <div className="space-y-4">
          <MarqueeRow items={FEATURES.map(([I, t, d]) => [I, t, d] as const)} />
          <MarqueeRow reverse items={SOLUTIONS.map(([t, d]) => [Boxes, t, d] as const)} />
        </div>
      </section>

      {/* 3. Core capabilities */}
      <Sec id="features">
        <Head title="Everything Your Business Needs. In One Place." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {FEATURES.map(([I, t, d]) => <Reveal key={t}><div className={`${Card} h-full`}><I className="mb-4 h-5 w-5" /><h3 className="font-bold">{t}</h3><p className="mt-1.5 text-[13px] leading-relaxed text-text-muted">{d}</p></div></Reveal>)}
        </div>
      </Sec>

      {/* 4. Problem */}
      <Sec dark>
        <Head title="Stop Managing Your Business Across Spreadsheets." />
        <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2.5">
          {PROBLEMS.map(p => <span key={p} className="rounded-full border border-border-subtle bg-bg-main px-4 py-2 text-sm text-text-muted">{p}</span>)}
        </div>
        <p className="mt-10 text-center text-2xl font-bold">ACCUFAST brings everything together.</p>
      </Sec>

      {/* 5. Dashboard showcase */}
      <Sec>
        <Head title="Your Entire Business at a Glance." sub="Revenue, expenses, gross and net profit, sales trends, inventory, receivables, payables and cash position, live on one screen." />
        <Reveal><div className="mx-auto max-w-6xl"><Laptop start={0.18} /></div></Reveal>
      </Sec>

      {/* 6–9. Modules */}
      {MODULES.map(([title, tag, items], i) => (
        <Sec key={tag} alt={i % 2 === 0}>
          <div className={`grid items-center gap-10 lg:grid-cols-2 ${i % 2 ? 'lg:[&>*:first-child]:order-2' : ''}`}>
            <Reveal><Laptop start={[0.05, 0.62, 0.33, 0.8][i]} /></Reveal>
            <Reveal>
              <span className="text-xs font-bold uppercase tracking-widest text-text-muted">{tag}</span>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">{title}</h2>
              <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">{items.map(x => <li key={x} className="flex items-center gap-2 text-sm"><Check className="h-4 w-4 shrink-0" />{x}</li>)}</ul>
              {i === 2 && <Flow steps={FLOWS[0]} />}
              {i === 3 && <Flow steps={FLOWS[1]} />}
            </Reveal>
          </div>
        </Sec>
      ))}

      {/* 11. ACCUINSIGHTS */}
      <Sec id="insights" dark>
        <Head title="Meet ACCUINSIGHTS" sub="Understand what is happening in your business. Ask questions about your own data and get clear answers backed by your records." />
        <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ASK.map(q => <Reveal key={q}><div className={`${Card} flex items-start gap-3 !p-4`}><Sparkles className="mt-0.5 h-4 w-4 shrink-0" /><span className="text-sm font-medium">{q}</span></div></Reveal>)}
        </div>
      </Sec>

      {/* 13. Solutions */}
      <Sec id="solutions" alt>
        <Head title="Built Around Your Business." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SOLUTIONS.map(([t, d]) => <Reveal key={t}><div className={`${Card} h-full`}><h3 className="font-bold">{t}</h3><p className="mt-1.5 text-[13px] text-text-muted">{d}</p></div></Reveal>)}
        </div>
      </Sec>

      {/* 14. Pakistan */}
      <Sec>
        <Head title="Built With Modern Pakistani Businesses in Mind." sub="Local workflows, with the flexibility to run a business anywhere." />
        <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2.5">{PK.map(p => <span key={p} className="flex items-center gap-2 rounded-full border border-border-subtle px-4 py-2 text-sm font-medium"><Check className="h-3.5 w-3.5" />{p}</span>)}</div>
      </Sec>

      {/* 15. How it works */}
      <Sec id="how" dark>
        <Head title="From Setup to Insight in Simple Steps." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map((s, i) => <Reveal key={s}><div className={`${Card} flex items-center gap-4`}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-brand-primary text-sm font-bold">{i + 1}</span><span className="font-semibold">{s}</span></div></Reveal>)}
        </div>
      </Sec>

      {/* 16–17. Security & data */}
      <Sec>
        <div className="grid gap-12 lg:grid-cols-2">
          <Reveal><h2 className="text-3xl font-bold tracking-tight">Your Business Data Matters.</h2>
            <ul className="mt-6 grid gap-3 sm:grid-cols-2">{SECURITY.map(s => <li key={s} className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 shrink-0" />{s}</li>)}</ul></Reveal>
          <Reveal><h2 className="text-3xl font-bold tracking-tight">Your Data. Your Business. Your Control.</h2>
            <div className="mt-6 grid grid-cols-2 gap-3">{[[FileSpreadsheet, 'Excel export'], [DatabaseBackup, 'Backup'], [DatabaseBackup, 'Restore'], [Lock, 'Business data management']].map(([I, t]: any) => <div key={t} className={`${Card} flex items-center gap-3 !p-4`}><I className="h-4 w-4 shrink-0" /><span className="text-sm font-medium">{t}</span></div>)}</div></Reveal>
        </div>
      </Sec>

      {/* 18. Why */}
      <Sec alt>
        <Head title="Less Time Managing Numbers. More Time Running Your Business." />
        <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-border-subtle bg-bg-main">
          <div className="grid grid-cols-2 bg-bg-alt text-xs font-bold uppercase tracking-wider"><div className="p-4 text-text-muted">Traditional</div><div className="p-4">ACCUFAST</div></div>
          {VS.map(([a, b]) => <div key={a} className="grid grid-cols-2 border-t border-border-subtle text-sm"><div className="p-4 text-text-muted line-through decoration-border-subtle">{a}</div><div className="flex items-center gap-2 p-4 font-semibold"><Check className="h-4 w-4 shrink-0" />{b}</div></div>)}
        </div>
      </Sec>

      {/* 19. FAQ */}
      <Sec id="faq">
        <Head title="Frequently Asked Questions" />
        <div className="mx-auto max-w-3xl space-y-3">
          {FAQ.map(([q, a], i) => (
            <div key={q} className="overflow-hidden rounded-xl border border-border-subtle">
              <button onClick={() => setOpen(open === i ? null : i)} className="!flex w-full !justify-between !rounded-none bg-bg-main px-5 py-4 text-left text-sm font-semibold" aria-expanded={open === i}>{q}<ChevronDown className={`h-4 w-4 shrink-0 transition-transform duration-300 ease-in-out ${open === i ? 'rotate-180' : ''}`} /></button>
              <div className={`grid transition-all duration-300 ease-in-out ${open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}><div className="overflow-hidden"><p className="px-5 pb-4 text-sm text-text-muted">{a}</p></div></div>
            </div>
          ))}
        </div>
      </Sec>

      {/* 20. Final CTA */}
      <section className="px-4 pb-20 sm:px-8">
        <div className="mx-auto max-w-5xl rounded-3xl bg-[#111111] px-6 py-16 text-center text-white sm:px-12">
          <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">Ready to Take Control of Your Business?</h2>
          <p className="mx-auto mt-4 max-w-xl text-[#BDBDBD]">Bring your sales, inventory, expenses and financial data together with ACCUFAST.</p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <button onClick={start} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFFFFF] px-6 py-3 text-sm font-semibold text-[#111111] hover:opacity-90">Get Started <ArrowRight className="h-4 w-4" /></button>
            <button onClick={explore} className="inline-flex items-center justify-center rounded-xl border border-white/25 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10">Explore Features</button>
          </div>
        </div>
      </section>

      {/* 21. Footer */}
      <footer className="tone-dark border-t border-border-subtle py-14">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-8 sm:grid-cols-3 lg:grid-cols-6">
          <div className="sm:col-span-3 lg:col-span-1"><Logo tone="light" className="h-7" /><p className="mt-2 text-xs text-text-muted">Accounting and business management in one platform.</p></div>
          {Object.entries(FOOTER).map(([h, ls]) => (
            <div key={h}><h4 className="mb-3 text-xs font-bold uppercase tracking-wider">{h}</h4>
              <ul className="space-y-2">{ls.map(l => <li key={l}><a href={FOOT_PATH[l] || '#home'} onClick={e => { if (FOOT_PATH[l]) { e.preventDefault(); navigate(FOOT_PATH[l]); } }} className="text-[13px] text-text-muted transition-colors hover:text-text-main">{l}</a></li>)}</ul></div>
          ))}
        </div>
        <p className="mt-12 text-center text-xs text-text-muted">© {new Date().getFullYear()} ACCUFAST. All rights reserved.</p>
      </footer>
    </div>
  );
}

function Flow({ steps }: { steps: readonly string[] }) {
  return (
    <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-semibold">
      {steps.map((s, i) => <React.Fragment key={s}><span className="rounded-lg border border-border-subtle bg-bg-alt px-3 py-1.5">{s}</span>{i < steps.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-text-muted" />}</React.Fragment>)}
    </div>
  );
}
