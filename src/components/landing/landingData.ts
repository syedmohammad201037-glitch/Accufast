import {
  Link as LinkIcon,
  Box,
  Users,
  ShieldCheck
} from 'lucide-react';
import clientRetailCeo from '../../assets/images/client_retail_ceo_1789541908808.jpg';
import clientPharmaCoo from '../../assets/images/client_pharma_coo_1789541928207.jpg';
import clientLogisticsVp from '../../assets/images/client_logistics_vp_1789541948639.jpg';
import clientAuditorFca from '../../assets/images/client_auditor_fca_1789541966336.jpg';

export interface NavLinkItem {
  label: string;
  path: string;
}

export interface FlowStepItem {
  number: string;
  tag: string;
  title: string;
  description: string;
}

export interface FeatureHighlightItem {
  icon: typeof LinkIcon;
  title: string;
  description: string;
}

export interface ClientStoryItem {
  id: string;
  name: string;
  role: string;
  company: string;
  category: string;
  location: string;
  branches: string;
  quote: string;
  fullStory: string;
  image: string;
  stats: { label: string; value: string; subtext?: string }[];
  tags: string[];
}

export interface ReviewItem {
  name: string;
  role: string;
  company: string;
  category: string;
  location: string;
  quote: string;
  avatar: string;
  rating: number;
  metric?: string;
}

export interface FaqItem {
  q: string;
  a: string;
}

export const NAV_LINKS: NavLinkItem[] = [
  { label: 'Features', path: '/features' },
  { label: 'How It Works', path: '/how-it-works' },
  { label: 'About Us', path: '/about' },
  { label: 'Resources', path: '/resources' },
  { label: 'Security', path: '/security' }
];

export const BRAND_LOGOS: string[] = [
  'APEX RETAIL',
  'MEDICARE PHARMA',
  'SUPERIOR MART',
  'NEXUS LOGISTICS',
  'GLOBAL TRADERS',
  'AL-MADINA GROUP'
];

export const FLOW_STEPS: FlowStepItem[] = [
  {
    number: '01',
    tag: 'SCAN & BILL',
    title: 'A sale happens at the counter',
    description:
      'The cashier scans barcodes, applies a discount if needed, and splits the payment across cash and mobile wallet. A thermal receipt prints in seconds.'
  },
  {
    number: '02',
    tag: 'RECALCULATE COST',
    title: 'Stock cost updates itself',
    description:
      'The weighted average cost of the item sold recalculates instantly, so the cost of goods sold reflects what that stock actually cost you.'
  },
  {
    number: '03',
    tag: 'POST THE JOURNAL',
    title: 'A balanced entry lands in the ledger',
    description:
      'Cash, revenue, and inventory accounts update together as a proper double-entry journal — no bookkeeper has to type it in by hand.'
  },
  {
    number: '04',
    tag: 'REFRESH THE REPORTS',
    title: 'Your statements are already current',
    description:
      'Trial balance, P&L, and stock valuation reflect the sale immediately, so month-end is a formality instead of a scramble.'
  }
];

export const FEATURE_HIGHLIGHTS: FeatureHighlightItem[] = [
  {
    icon: LinkIcon,
    title: 'A ledger that writes itself',
    description:
      'Every sale, purchase, and return posts a balanced double-entry journal in the background, so there is no closing-day scramble.'
  },
  {
    icon: Box,
    title: 'Costing that stays accurate',
    description:
      'Weighted average cost recalculates automatically each time stock arrives at a new price.'
  },
  {
    icon: Users,
    title: 'Built for more than one till',
    description:
      'Run several branches from one account, with roles scoped to what each person should see.'
  },
  {
    icon: ShieldCheck,
    title: 'A dedicated, encrypted database',
    description:
      'Every business runs on its own isolated, SSL-encrypted Firestore partition.'
  }
];

export const CLIENT_STORIES: ClientStoryItem[] = [
  {
    id: 'apex-retail',
    name: 'Amina Khan',
    role: 'Founder & Managing Director',
    company: 'Apex Supermarket Chain',
    category: 'Multi-Branch Retail',
    location: 'Lahore & Islamabad',
    branches: '8 Branches • 42 POS Tills',
    quote:
      'Accufast unified our branches under a single real-time ledger without hiring extra accountants. Month-end reconciliation now takes 15 minutes instead of 4 days.',
    fullStory:
      'Before Accufast, our 8 supermarket branches were using separate offline POS tools. At the end of every week, branch managers had to email spreadsheets, and errors in stock counts were chronic. Switching to Accufast brought all 42 tills onto a single ledger with real-time double-entry posting and centralized inventory alerts.',
    image: clientRetailCeo,
    stats: [
      { label: 'Month-End Closing', value: '15 Mins', subtext: 'Down from 4 days' },
      { label: 'Daily Receipts', value: '18,400+', subtext: 'Processed smoothly' },
      { label: 'Audit Discrepancies', value: '0.00%', subtext: 'Exact GAAP balance' }
    ],
    tags: ['Multi-Branch POS', 'Real-Time Ledger', 'Consolidated P&L']
  },
  {
    id: 'medicare-pharma',
    name: 'Dr. Tariq Mehmood',
    role: 'Chief Operating Officer',
    company: 'MediCare Pharmacy Group',
    category: 'Healthcare & Pharma',
    location: 'Karachi & Rawalpindi',
    branches: '18 Pharmacy Outlets',
    quote:
      'Automated WAC valuation changed how our managers close the day. Batch costing is accurate to the rupee every single time, without a spreadsheet in sight.',
    fullStory:
      'In pharmaceutical retail, manufacturer drug prices fluctuate weekly with batches expiring constantly. Accufast automatically revalues our stock using weighted average unit costs when purchase invoices are accepted. Real-time gross margin per medicine is calculated at checkout.',
    image: clientPharmaCoo,
    stats: [
      { label: 'Batch Costing Accuracy', value: '100%', subtext: 'Dynamic WAC valuation' },
      { label: 'Outlets Connected', value: '18 Stores', subtext: 'Zero sync lag' },
      { label: 'Stockout Reduction', value: '38%', subtext: 'Predictive reorders' }
    ],
    tags: ['Batch & Expiry', 'Automated WAC', 'Multi-Store Inventory']
  },
  {
    id: 'nexus-logistics',
    name: 'Zain Qureshi',
    role: 'VP Operations & Supply Chain',
    company: 'Nexus Wholesale & Distribution',
    category: 'Wholesale & Distribution',
    location: 'Faisalabad & Multan',
    branches: '3 Central Hubs • 12,000 SKUs',
    quote:
      'We track thousands of bulk SKUs with zero manual journal entries. Credit terms, supplier bills, and automated tax withholding just work out of the box.',
    fullStory:
      'Our distribution business handles high-velocity B2B deliveries with custom credit terms for 300+ retailers. Accufast automated customer receivable aging, credit limit enforcement, and instant tax withholding slips, giving us tight cash-flow control.',
    image: clientLogisticsVp,
    stats: [
      { label: 'Active SKUs Tracked', value: '12,500', subtext: 'In 3 distribution hubs' },
      { label: 'Receivables Turnover', value: '+28%', subtext: 'Automated aging alerts' },
      { label: 'Credit Limit Violations', value: '0', subtext: 'Strict automated gate' }
    ],
    tags: ['B2B Wholesale', 'Customer Ledgers', 'Automated Withholding']
  },
  {
    id: 'beacon-audit',
    name: 'Farah Siddiqui, FCA',
    role: 'Senior Audit & Assurance Partner',
    company: 'Beacon Audit & Tax Advisory',
    category: 'Chartered Accountancy',
    location: 'Karachi Financial District',
    branches: '85+ Client Audits Managed',
    quote:
      'Our chartered audit team logs into Accufast and exports a balanced trial balance in one click. It is the closest thing to audit-ready by default.',
    fullStory:
      'As external auditors, the hardest challenge is unravelling arbitrary adjustments and out-of-balance entries from retail owners. With Accufast, every single debit has an equal credit, every fixed asset has an unalterable depreciation schedule, and period locks prevent tampering.',
    image: clientAuditorFca,
    stats: [
      { label: 'Annual Audit Prep Time', value: '-65%', subtext: 'Instant trial balance' },
      { label: 'Out-of-Balance Entries', value: '0', subtext: 'Enforced balance constraint' },
      { label: 'Tax Filing Readiness', value: 'Same-Day', subtext: 'Pre-formatted ledgers' }
    ],
    tags: ['Chartered Audit', 'Period Locking', 'Fixed Assets Register']
  }
];

export const REVIEWS: ReviewItem[] = [
  {
    name: 'Hassan Raza',
    role: 'Store Owner',
    company: 'Metro Cash & Carry Partner',
    category: 'Grocery & FMCG',
    location: 'Lahore',
    quote:
      'The speed of counter billing combined with real-time stock deductions is unmatched. Cashiers learned it in 10 minutes.',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: '10 min training time'
  },
  {
    name: 'Zubair Akhtar',
    role: 'Director of Finance',
    company: 'Prime Care Diagnostics',
    category: 'Healthcare Services',
    location: 'Islamabad',
    quote:
      'The automated double-entry ledger gives us clear balance sheets every evening. We saved over 40 hours of manual bookkeeping monthly.',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: '40+ hrs saved/mo'
  },
  {
    name: 'Khadija Mir',
    role: 'Retail Operations Manager',
    company: 'Velvet Threads Fashion',
    category: 'Apparel & Boutiques',
    location: 'Karachi',
    quote:
      'Thermal receipt printing and WhatsApp digital slips work flawlessly. Our customers love receiving their itemized invoices on their phones.',
    avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: '100% digital slips'
  },
  {
    name: 'Bilal Chaudhry',
    role: 'Supply Chain Head',
    company: 'Al-Madina Agro Traders',
    category: 'Commodity Trading',
    location: 'Multan',
    quote:
      'WAC batch valuation prevents pricing errors when purchasing bulk grains and supplies at fluctuating seasonal prices. Essential for our bottom line.',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: 'Zero pricing variance'
  },
  {
    name: 'Maryam Abbasi',
    role: 'Chief Accountant',
    company: 'Apex Logistics Hub',
    category: 'Warehousing & Freight',
    location: 'Rawalpindi',
    quote:
      'The fixed asset register and automated monthly depreciation posting saved us from endless spreadsheet reconciliations.',
    avatar: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: 'Automated depreciation'
  },
  {
    name: 'Taimoor Khan',
    role: 'Managing Partner',
    company: 'Khyber Electronics Network',
    category: 'Consumer Tech Retail',
    location: 'Peshawar',
    quote:
      'Barcode lookup is instant even with 8,000 serial numbers. The period lock feature gives us rock-solid audit security.',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=150&q=80',
    rating: 5,
    metric: 'Instant serial lookup'
  }
];

export const FAQS: FaqItem[] = [
  {
    q: 'Do I or my cashiers need an accounting background to use Accufast?',
    a: 'Not at all. Accufast is crafted specifically for shop owners, retail cashiers, and growing businesses. You perform everyday billing, barcode scanning, and simple purchasing. Our background accounting engine writes the GAAP-compliant double-entry journal entries automatically.'
  },
  {
    q: 'How does Weighted Average Cost (WAC) stock valuation work?',
    a: 'Whenever you receive new stock batches at fluctuating distributor prices, Accufast computes the exact weighted average unit cost. When an item is sold, the exact Cost of Goods Sold (COGS) is deducted from inventory assets, giving you genuine gross profit.'
  },
  {
    q: 'Can I upload my store logo for thermal receipts and invoices?',
    a: 'Yes! Our streamlined Setup Studio and Settings let you paste any image URL or upload an image file directly. It automatically appears on 80mm/58mm thermal receipts, WhatsApp invoices, and tax bills.'
  },
  {
    q: 'Can I import my existing product lists and customer ledgers from Excel?',
    a: 'Yes. Accufast includes a powerful drag-and-drop Excel/CSV importer with sample downloadable templates, automatic column matching, and 1-click error auto-correction.'
  },
  {
    q: 'Is multi-branch retail and user permission roles supported?',
    a: 'Yes. You can manage multiple store branches, assign Cashier, Accountant, Manager, or Admin roles with strict permission boundaries, and review consolidated financial statements.'
  },
  {
    q: 'Is my store and ledger data safe in the cloud?',
    a: 'Absolutely. Every business runs on its own isolated multi-tenant database partition on Google Firebase Firestore with enterprise security rules and SSL encryption.'
  }
];
