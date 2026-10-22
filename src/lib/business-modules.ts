export type BusinessTypeId =
  | 'retail'
  | 'supermarket'
  | 'wholesale'
  | 'restaurant'
  | 'services_agency'
  | 'services'
  | 'construction'
  | 'manufacturing'
  | 'pharmacy'
  | 'gym_salon'
  | 'gym'
  | 'salon'
  // Legacy aliases for backward compatibility
  | 'general_business'
  | 'general_store'
  | 'clothing'
  | 'shoes'
  | 'electronics'
  | 'bakery'
  | 'realestate'
  | 'car_rental'
  | 'auto_workshop'
  | 'car_dealership'
  | 'agriculture'
  | 'dairy'
  | 'it_agency'
  | 'digital_marketing'
  | 'consultancy'
  | 'school'
  | 'clinic'
  | 'hotel'
  | 'travel_agency'
  | 'logistics'
  | 'ecommerce'
  | 'custom'
  | 'distribution'
  | 'education'
  | 'healthcare'
  | 'repair';

export interface BusinessTerminology {
  itemLabel: string;
  itemsLabel: string;
  customerLabel: string;
  customersLabel: string;
  supplierLabel: string;
  suppliersLabel: string;
  salesLabel: string;
  purchaseLabel: string;
  inventoryLabel: string;
  costOfGoodsLabel: string;
}

export interface BusinessQuestionnaireAnswers {
  sellsType: 'products' | 'services' | 'both';
  hasInventory: boolean;
  needsPOS: boolean;
  hasEmployees: boolean;
  hasBranches: boolean;
  usesProjects: boolean;
  needsAppointments: boolean;
  needsMemberships: boolean;
  manufacturesProducts: boolean;
  specializedFeatures: string[];
}

export interface BusinessTypeDefinition {
  id: BusinessTypeId;
  name: string;
  category: string;
  tagline: string;
  description: string;
  iconName: string;
  recommendedModules: string[];
  sampleCategories: string[];
  featuresList: string[];
  defaultUnit: string;
  defaultQuestions: BusinessQuestionnaireAnswers;
  terminology: BusinessTerminology;
}

export interface ERPModuleDefinition {
  id: string;
  name: string;
  category: 'Core' | 'Operations' | 'Commerce & Sales' | 'Industry Specific' | 'Finance & HR' | 'Governance';
  description: string;
  iconName: string;
  isCore?: boolean;
  defaultEnabled?: boolean;
  navGroupId?: 'masters' | 'transactions' | 'accounting' | 'reporting' | 'governance' | 'industry';
  routePath: string;
  businessTypesTarget?: string[];
}

export const ERP_MODULES: ERPModuleDefinition[] = [
  // ==========================================
  // UNIVERSAL CORE MODULES (Always Active)
  // ==========================================
  {
    id: 'dashboard',
    name: 'Executive Dashboard',
    category: 'Core',
    description: 'Real-time financial health, cash vs bank liquidity, AR/AP, profit metrics & dynamic industry operations hub',
    iconName: 'LayoutDashboard',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app'
  },
  {
    id: 'accounting',
    name: 'Universal Accounting & General Ledger',
    category: 'Core',
    description: '4-digit GAAP Chart of Accounts, Double-Entry Journals, General Ledger, Day Book, Cash Book, Bank Book, and Trial Balance',
    iconName: 'BookOpen',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/accounting/ledger'
  },
  {
    id: 'sales',
    name: 'Sales & Invoices',
    category: 'Core',
    description: 'Invoices, quotations / estimates, sales orders, returns, credit notes, and print receipts',
    iconName: 'Receipt',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/sales/invoices'
  },
  {
    id: 'purchases',
    name: 'Purchases & Bills',
    category: 'Core',
    description: 'Vendor bills, purchase orders (PO), purchase returns (debit notes), and receiving slips',
    iconName: 'CreditCard',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/purchases/bills'
  },
  {
    id: 'customers',
    name: 'Customers & Receivables',
    category: 'Core',
    description: 'Customer directory, credit limits, accounts receivable (AR), aging analysis, and statements',
    iconName: 'Users',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/contacts/customers'
  },
  {
    id: 'suppliers',
    name: 'Suppliers & Payables',
    category: 'Core',
    description: 'Vendor directory, credit terms, accounts payable (AP), and purchase history',
    iconName: 'Truck',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/contacts/suppliers'
  },
  {
    id: 'expenses',
    name: 'Expenses Management',
    category: 'Core',
    description: 'Operating expenses, direct project expenses, recurring costs, and cash outflows',
    iconName: 'DollarSign',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/finance/expenses'
  },
  {
    id: 'payments',
    name: 'Cash & Bank Vouchers',
    category: 'Core',
    description: 'Receipt vouchers (inbound), payment vouchers (outbound), cash/bank accounts, and fund transfers',
    iconName: 'Wallet',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/accounting/receipts'
  },
  {
    id: 'reports',
    name: 'Financial Reports & Analytics',
    category: 'Core',
    description: 'Balance Sheet, Profit & Loss, Trial Balance, Cash Flow Statement, and Custom Report Builder',
    iconName: 'BarChart3',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/accounting/reports'
  },
  {
    id: 'settings',
    name: 'ERP Settings & Control',
    category: 'Core',
    description: 'Tenant profile, fiscal periods, tax rules, user roles, security, and data backup',
    iconName: 'Settings',
    isCore: true,
    defaultEnabled: true,
    routePath: '/app/settings'
  },

  // ==========================================
  // COMMERCE, OPERATIONS & INDUSTRY MODULES
  // ==========================================
  {
    id: 'pos',
    name: 'POS Terminal (Point of Sale)',
    category: 'Commerce & Sales',
    description: 'Fast barcode scanning, touch-grid item selection, cash drawer settlement, cashier shifts, customer credit udhaar, and thermal slips',
    iconName: 'ShoppingCart',
    defaultEnabled: true,
    navGroupId: 'transactions',
    routePath: '/app/pos'
  },
  {
    id: 'inventory',
    name: 'Inventory & Stock Control',
    category: 'Operations',
    description: 'SKU / Barcode tracking, WAC & FIFO valuation, reorder levels, multi-unit conversions, stock adjustments, and stock counts',
    iconName: 'Box',
    defaultEnabled: true,
    navGroupId: 'masters',
    routePath: '/app/inventory'
  },
  {
    id: 'warehouses',
    name: 'Warehouses & Stock Transfers',
    category: 'Operations',
    description: 'Multi-warehouse stock allocation, bin locations, and inter-warehouse inventory transfers',
    iconName: 'Building2',
    defaultEnabled: true,
    navGroupId: 'masters',
    routePath: '/app/inventory/warehouses'
  },
  {
    id: 'branches',
    name: 'Branches & Retail Outlets',
    category: 'Operations',
    description: 'Multi-branch operations, retail store locations, localized sales, and consolidated accounting',
    iconName: 'Store',
    defaultEnabled: true,
    navGroupId: 'masters',
    routePath: '/app/inventory/branches'
  },
  {
    id: 'variants',
    name: 'Product Variants & SKU Matrix',
    category: 'Commerce & Sales',
    description: 'Multi-variant SKU management for sizes, colors, brands, packaging matrices, and barcodes',
    iconName: 'Tag',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/inventory/variants'
  },
  {
    id: 'serial_imei',
    name: 'Serial Numbers & IMEI Tracking',
    category: 'Commerce & Sales',
    description: 'Unit-by-unit serial number and IMEI tracking with warranty expiration management',
    iconName: 'Smartphone',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/inventory/serials'
  },
  {
    id: 'batch_expiry',
    name: 'Batch Tracking & Expiry Alerts',
    category: 'Operations',
    description: 'Batch lot numbers, manufacturing dates, expiry alerts, FEFO dispensing, and compliance reports',
    iconName: 'Clock',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/inventory/batches'
  },
  {
    id: 'recipes_kitchen',
    name: 'Restaurant, Tables & Kitchen KDS',
    category: 'Industry Specific',
    description: 'Floor plan table management, Kitchen Display System (KDS), menu recipe costing, and ingredient deduction',
    iconName: 'UtensilsCrossed',
    defaultEnabled: false,
    navGroupId: 'transactions',
    routePath: '/app/restaurant/hub'
  },
  {
    id: 'manufacturing',
    name: 'Manufacturing & Multi-Level BOM',
    category: 'Industry Specific',
    description: 'Bill of Materials (BOM), raw materials consumption, work centers, batch production orders, yield tracking, and scrap/wastage accounting',
    iconName: 'Factory',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/manufacturing/bom'
  },
  {
    id: 'projects',
    name: 'Projects & Job Costing',
    category: 'Industry Specific',
    description: 'Project profitability, job sites, tasks, billable milestones, contractor costs, BOQ, and material requisitions',
    iconName: 'FolderKanban',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/services/projects'
  },
  {
    id: 'contractors',
    name: 'Subcontractors & Labor Tracking',
    category: 'Industry Specific',
    description: 'Subcontractor agreements, work milestones, daily wages, labor requisitions, and progress payment billing',
    iconName: 'HardHat',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/services/contractors'
  },
  {
    id: 'appointments',
    name: 'Appointments & Scheduling',
    category: 'Industry Specific',
    description: 'Calendar bookings, stylist/doctor/consultant shifts, service appointments, and client booking status',
    iconName: 'CalendarCheck',
    defaultEnabled: false,
    navGroupId: 'transactions',
    routePath: '/app/bookings/appointments'
  },
  {
    id: 'gift_cards',
    name: 'Gift Cards',
    category: 'Commerce & Sales',
    description: 'Issue prepaid gift cards, track balances, redeem or top up, and watch the outstanding liability and expiry',
    iconName: 'Gift',
    defaultEnabled: false,
    navGroupId: 'transactions',
    routePath: '/app/retail/gift-cards',
    businessTypesTarget: ['retail', 'supermarket', 'restaurant', 'gym_salon', 'gym', 'pharmacy']
  },
  {
    id: 'pharmacy_compliance',
    name: 'Controlled Medicine & Substitutes',
    category: 'Industry Specific',
    description: 'Controlled-medicine register for regulatory audit, plus brand, generic and substitute medicine cross-reference',
    iconName: 'ShieldCheck',
    defaultEnabled: false,
    navGroupId: 'industry',
    routePath: '/app/pharmacy/compliance',
    businessTypesTarget: ['pharmacy']
  },
  {
    id: 'restaurant_delivery',
    name: 'Delivery Riders & Areas',
    category: 'Industry Specific',
    description: 'Riders, delivery areas, delivery charges, minimum orders and estimated delivery time',
    iconName: 'Bike',
    defaultEnabled: false,
    navGroupId: 'industry',
    routePath: '/app/restaurant/delivery',
    businessTypesTarget: ['restaurant']
  },
  {
    id: 'gym_programs',
    name: 'Workouts & Service Packages',
    category: 'Industry Specific',
    description: 'Exercise library, member workout plans, prepaid service packages and package session balances',
    iconName: 'Dumbbell',
    defaultEnabled: false,
    navGroupId: 'industry',
    routePath: '/app/gym/programs',
    businessTypesTarget: ['gym_salon', 'gym']
  },
  {
    id: 'mfg_planning',
    name: 'Work Centers, Routing & MRP',
    category: 'Industry Specific',
    description: 'Work centers and machines, routing operations, and material requirements planning against open production orders',
    iconName: 'Factory',
    defaultEnabled: false,
    navGroupId: 'industry',
    routePath: '/app/manufacturing/planning',
    businessTypesTarget: ['manufacturing']
  },
  {
    id: 'site_management',
    name: 'BOQ, Site Reports & IPC Billing',
    category: 'Industry Specific',
    description: 'Bill of quantities, daily site reports, progress certificates (IPC) with retention, and variation orders',
    iconName: 'HardHat',
    defaultEnabled: false,
    navGroupId: 'industry',
    routePath: '/app/construction/site',
    businessTypesTarget: ['construction']
  },
  {
    id: 'memberships',
    name: 'Gym Memberships & Renewals',
    category: 'Industry Specific',
    description: 'Gym & fitness member profiles, recurring subscription packages, check-in attendance, and trainer commissions',
    iconName: 'Users',
    defaultEnabled: false,
    navGroupId: 'transactions',
    routePath: '/app/memberships'
  },
  {
    id: 'crm',
    name: 'CRM & Lead Pipeline',
    category: 'Commerce & Sales',
    description: 'Customer segmentation, lead stages, communication logs, follow-ups, and customer groups',
    iconName: 'Users2',
    defaultEnabled: true,
    navGroupId: 'masters',
    routePath: '/app/contacts/crm'
  },
  {
    id: 'payroll',
    name: 'HR & Payroll Ledger',
    category: 'Finance & HR',
    description: 'Staff directory, department allocations, salary processing, attendance, and payroll journal entries',
    iconName: 'Users',
    defaultEnabled: true,
    navGroupId: 'accounting',
    routePath: '/app/hr/payroll'
  },
  {
    id: 'budgets',
    name: 'Department Budgets',
    category: 'Finance & HR',
    description: 'Budget vs. Actual tracking, department expenditure limits, variance alerts, and fiscal controls',
    iconName: 'Scale',
    defaultEnabled: true,
    navGroupId: 'accounting',
    routePath: '/app/finance/budgets'
  },
  {
    id: 'assets',
    name: 'Fixed Assets Management',
    category: 'Finance & HR',
    description: 'Machinery, vehicles, IT equipment, straight-line depreciation schedules, and asset disposal',
    iconName: 'Layers',
    defaultEnabled: true,
    navGroupId: 'accounting',
    routePath: '/app/finance/assets'
  },
  {
    id: 'recurring_invoices',
    name: 'Recurring Invoices & Retainers',
    category: 'Commerce & Sales',
    description: 'Automated subscription cycles, monthly client retainers, scheduled invoices, and renewal notices',
    iconName: 'History',
    defaultEnabled: false,
    navGroupId: 'transactions',
    routePath: '/app/sales/recurring'
  },
  {
    id: 'time_tracking',
    name: 'Time Tracking & Billable Hours',
    category: 'Industry Specific',
    description: 'Hourly timesheets, billable client work, team task hours, and direct invoice conversion',
    iconName: 'Clock',
    defaultEnabled: false,
    navGroupId: 'masters',
    routePath: '/app/services/timesheets'
  },
  {
    id: 'approvals',
    name: 'Governance & Approvals',
    category: 'Governance',
    description: 'Multi-level approval workflows for high-value bills, journal vouchers, discounts, and payments',
    iconName: 'ShieldCheck',
    defaultEnabled: true,
    navGroupId: 'governance',
    routePath: '/app/governance/approvals'
  },
  {
    id: 'documents',
    name: 'Documents Archive',
    category: 'Governance',
    description: 'Tax certificates, contracts, delivery receipts, receipts vault, and audit compliance files',
    iconName: 'FolderArchive',
    defaultEnabled: true,
    navGroupId: 'governance',
    routePath: '/app/documents'
  },
  {
    id: 'chat',
    name: 'Store & Team Chat',
    category: 'Operations',
    description: 'Real-time internal messaging, broadcast announcements, stock alerts, and cross-branch chat',
    iconName: 'MessageSquare',
    defaultEnabled: true,
    navGroupId: 'masters',
    routePath: '/app/chat'
  }
];

// =========================================================================
// 8 CORE BUSINESS ARCHETYPES (Curated & Tailored)
// =========================================================================
const RETAIL_ARCHETYPE: BusinessTypeDefinition = {
  id: 'retail',
  name: 'Retail / Supermarket',
  category: 'Retail & Supermarket',
  tagline: 'High-speed POS, Barcode Scanner, Multi-Branch, SKU Variants & Inventory Valuation',
  description: 'Full-featured retail & supermarket ERP with cashier shifts, cash drawer opening/closing, thermal receipt printing, low-stock/expiry alerts, loyalty program, gift cards, credit limits, and day-end closing.',
  iconName: 'ShoppingCart',
  recommendedModules: [
    'gift_cards',
    'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
    'expenses', 'payments', 'reports', 'settings',
    'pos', 'inventory', 'warehouses', 'branches', 'variants', 'serial_imei', 'batch_expiry', 'crm', 'chat'
  ],
  featuresList: [
    'POS Terminal with rapid barcode scanner & thermal receipt printing',
    'Cashier shifts, cash drawer opening/closing & day-end closing',
    'Product catalog, categories, brands, units of measure & SKU management',
    'Product variants (sizes, colors) & barcode management',
    'Customer directory, credit limits, gift cards & loyalty program',
    'Suppliers management & supplier credit',
    'Sales, quotations, sales orders & sales returns',
    'Purchases, purchase orders & purchase returns with price history',
    'Inventory control, multi-warehouse & multi-branch allocation',
    'Stock transfers, stock adjustments & stock counts',
    'Batch tracking, expiry dates, near-expiry alerts & low-stock alerts',
    'Inventory valuation (WAC / FIFO), fast-moving / slow-moving stock analysis',
    'Profit margin analysis, expenses, cash & bank vouchers',
    'Accounts receivable, accounts payable, accounting / general ledger & reports'
  ],
  sampleCategories: ['Grocery & Food', 'Beverages & Snacks', 'Personal Care', 'Household & Cleaning', 'Apparel & Fashion', 'Electronics & General'],
  defaultUnit: 'pc',
  defaultQuestions: {
    sellsType: 'products',
    hasInventory: true,
    needsPOS: true,
    hasEmployees: true,
    hasBranches: true,
    usesProjects: false,
    needsAppointments: false,
    needsMemberships: false,
    manufacturesProducts: false,
    specializedFeatures: ['variants', 'batch_expiry', 'serial_imei']
  },
  terminology: {
    itemLabel: 'Product / SKU',
    itemsLabel: 'Products',
    customerLabel: 'Retail / Walk-in Customer',
    customersLabel: 'Customers',
    supplierLabel: 'FMCG Supplier / Distributor',
    suppliersLabel: 'Suppliers & Distributors',
    salesLabel: 'POS Sales & Invoices',
    purchaseLabel: 'Vendor Inward Bills',
    inventoryLabel: 'Retail Stock on Hand',
    costOfGoodsLabel: 'Cost of Goods Sold (COGS)'
  }
};

const GYM_SALON_ARCHETYPE: BusinessTypeDefinition = {
  id: 'gym_salon',
  name: 'Gym & Salon',
  category: 'Gym & Salon',
  tagline: 'Membership Packages, Check-In Attendance, Stylist Appointments, Salon POS & Service Billing',
  description: 'Shared membership & appointment engine for fitness clubs, gymnasiums, beauty salons, and spas with trainer assignments, workout plans, service billing, stylist commissions, and package expiry.',
  iconName: 'Dumbbell',
  recommendedModules: [
    'gym_programs',
    'gift_cards',
    'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
    'expenses', 'payments', 'reports', 'settings',
    'pos', 'memberships', 'appointments', 'inventory', 'crm', 'payroll', 'chat'
  ],
  featuresList: [
    'Gym: Member registration, membership plans & package renewal',
    'Freeze membership, membership expiry & member attendance history',
    'Attendance: Check-in/check-out, QR/barcode attendance & late/absent records',
    'Payments: Membership invoices, installments, renewals & payment receipts',
    'Trainers: Schedules, member assignment, personal training & commissions',
    'Fitness: Workout plans, exercise library, member goals & progress/measurement tracking',
    'Gym Inventory: Supplements, equipment, merchandise, stock & sales',
    'Salon: Customer profiles, visit history, preferences & stylist notes',
    'Services: Haircut, hair color, facial, spa, makeup, service packages & add-ons',
    'Appointments: Booking calendar, staff assignment, rescheduling, cancellation & reminders',
    'Staff: Stylists, specialists, working schedules, commissions, tips & attendance',
    'POS: Service billing, retail product sales, discounts, packages & gift cards',
    'Inventory: Cosmetics, hair products, consumables, stock usage & expiry',
    'Membership / Packages: Memberships, service packages, package balance & package expiry',
    'Reports: Daily sales, service revenue, product revenue, staff revenue, staff commissions & tips',
    'Customer retention, popular services & inventory consumption analysis'
  ],
  sampleCategories: ['Gym Memberships & Passes', 'Personal Training & Coaching', 'Haircut & Hair Color', 'Spa, Skin & Facial Treatments', 'Supplements & Hair Products'],
  defaultUnit: 'month',
  defaultQuestions: {
    sellsType: 'both',
    hasInventory: true,
    needsPOS: true,
    hasEmployees: true,
    hasBranches: false,
    usesProjects: false,
    needsAppointments: true,
    needsMemberships: true,
    manufacturesProducts: false,
    specializedFeatures: ['memberships', 'appointments', 'pos']
  },
  terminology: {
    itemLabel: 'Service / Retail Product',
    itemsLabel: 'Services & Products',
    customerLabel: 'Member / Client',
    customersLabel: 'Members & Clients',
    supplierLabel: 'Cosmetics / Equipment Supplier',
    suppliersLabel: 'Suppliers & Vendors',
    salesLabel: 'Service & Package Bills',
    purchaseLabel: 'Consumables & Stock Purchases',
    inventoryLabel: 'Salon & Gym Supplies',
    costOfGoodsLabel: 'Direct Service / Product Cost'
  }
};

export const BUSINESS_TYPES: BusinessTypeDefinition[] = [
  // 1. 🛒 Retail / Supermarket (also available under legacy id 'supermarket')
  RETAIL_ARCHETYPE,
  { ...RETAIL_ARCHETYPE, id: 'supermarket', name: 'Supermarket / Retail' },

  // 2. 📦 Wholesale / Distribution
  {
    id: 'wholesale',
    name: 'Wholesale / Distribution',
    category: 'Wholesale & Distribution',
    tagline: 'B2B Sales, Delivery Routes, Multi-Warehouse Pallets, Volume Discounts & Credit Terms',
    description: 'Advanced wholesale and distribution ERP with delivery notes, dispatch management, shipment tracking, proof of delivery, sales commissions, volume pricing, customer statements, and multi-warehouse pallets.',
    iconName: 'PackageOpen',
    recommendedModules: [
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'inventory', 'warehouses', 'branches', 'batch_expiry', 'variants', 'serial_imei', 'crm', 'recurring_invoices', 'chat'
    ],
    featuresList: [
      'Sales: Customers, customer groups, quotations, sales orders & delivery notes',
      'Commercial invoices, sales returns, credit notes, customer payments & statements',
      'Outstanding receivables aging & credit limits',
      'Purchasing: Suppliers, purchase requests, purchase orders & Goods Received Notes (GRN)',
      'Purchase bills, purchase returns, supplier payments, statements & terms',
      'Distribution: Multiple warehouses, bin locations & stock transfers',
      'Delivery routes, sales representatives, delivery drivers & dispatch management',
      'Shipment tracking & digital proof of delivery',
      'Inventory: Products, categories, brands, units & carton/box/piece hierarchies',
      'Product variants, barcodes, batch tracking, expiry tracking & serial numbers',
      'Stock adjustments, physical stock counts & inventory valuation',
      'Commercial: Wholesale price lists, customer-specific pricing & volume discounts',
      'Promotional pricing, payment terms & sales commissions',
      'Reports: Sales by customer, salesperson & territory; product & customer profitability',
      'Outstanding invoices, stock valuation, stock movement & delivery performance'
    ],
    sampleCategories: ['Master Cartons', 'Pallet Shipments', 'FMCG Distribution Goods', 'Industrial Supplies', 'Packaging Materials'],
    defaultUnit: 'carton',
    defaultQuestions: {
      sellsType: 'products',
      hasInventory: true,
      needsPOS: false,
      hasEmployees: true,
      hasBranches: true,
      usesProjects: false,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: false,
      specializedFeatures: ['batch_expiry', 'warehouses']
    },
    terminology: {
      itemLabel: 'Wholesale Line Item',
      itemsLabel: 'Wholesale Inventory',
      customerLabel: 'Retailer / B2B Client',
      customersLabel: 'Dealers & Retailers',
      supplierLabel: 'Principal / Manufacturer',
      suppliersLabel: 'Manufacturers & Importers',
      salesLabel: 'Commercial Dispatch Orders',
      purchaseLabel: 'Bulk Inward Purchases',
      inventoryLabel: 'Bulk Pallet Stock',
      costOfGoodsLabel: 'COGS (Cost of Goods Sold)'
    }
  },

  // 3. 🍽️ Restaurant / Cafe / Bakery
  {
    id: 'restaurant',
    name: 'Restaurant / Cafe / Bakery',
    category: 'Restaurant & Dining',
    tagline: 'Dine-In Floor Tables, Kitchen Display System (KDS), Recipe Costing & Bakery Batches',
    description: 'Specialized food service ERP with floor table management, Kitchen Display System (KDS), menu modifiers & combos, stock deduction by recipe, wastage tracking, bakery production batches, and delivery riders.',
    iconName: 'UtensilsCrossed',
    recommendedModules: [
      'restaurant_delivery',
      'gift_cards',
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'pos', 'inventory', 'recipes_kitchen', 'branches', 'warehouses', 'batch_expiry', 'chat'
    ],
    featuresList: [
      'POS: Dine-in, takeaway, delivery & counter orders',
      'Table orders, table merging, table splitting & hold orders',
      'Order modifications, discounts, taxes, tips & split payments',
      'Tables: Floor management, table layout & table status (occupied/free/reserved)',
      'Table transfer & merge tables',
      'Menu: Menu items, categories, variants, add-ons, modifiers & combos',
      'Recipes, raw ingredients, portion sizes & recipe costing',
      'Kitchen: Kitchen Display System (KDS) & kitchen order tickets',
      'Preparation status, ready status, cancelled items & kitchen stations',
      'Printer routing, preparation time & order priority',
      'Inventory: Raw materials, ingredients, units & recipes/BOM',
      'Automatic stock deduction by recipe consumption',
      'Waste, spoilage, expired ingredients & stock adjustments',
      'Bakery-specific: Production batches, recipes, planning, wastage & batch costing',
      'Expiry dates & finished goods tracking',
      'Delivery: Delivery orders, delivery areas, delivery charges, riders & customer addresses',
      'Reports: Daily sales, item/category/table sales, kitchen performance, food cost, recipe cost & gross profit'
    ],
    sampleCategories: ['Starters & Appetizers', 'Main Courses', 'Beverages & Mocktails', 'Baking & Pastries', 'Pantry & Raw Ingredients'],
    defaultUnit: 'portion',
    defaultQuestions: {
      sellsType: 'both',
      hasInventory: true,
      needsPOS: true,
      hasEmployees: true,
      hasBranches: false,
      usesProjects: false,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: true,
      specializedFeatures: ['recipes_kitchen', 'batch_expiry']
    },
    terminology: {
      itemLabel: 'Menu Dish / Beverage',
      itemsLabel: 'Menu Dishes & Items',
      customerLabel: 'Guest / Diner',
      customersLabel: 'Guests & Diners',
      supplierLabel: 'Food Vendor / Farm Supplier',
      suppliersLabel: 'Food Vendors & Suppliers',
      salesLabel: 'Table Dining & Takeaway Orders',
      purchaseLabel: 'Kitchen Inventory Purchases',
      inventoryLabel: 'Kitchen Pantry & Ingredients',
      costOfGoodsLabel: 'Food Cost (COGS)'
    }
  },

  // 4. 💼 Services / Agency
  {
    id: 'services_agency',
    name: 'Services / Agency',
    category: 'Services & Agency',
    tagline: 'Client CRM, Project Stages, Billable Timesheets, Retainers, Tickets & Team Payroll',
    description: 'Designed for software houses, marketing agencies, consultants, freelancers, and repair/service companies with project milestones, timesheet tracking, recurring retainers, service tickets, and client profitability.',
    iconName: 'Briefcase',
    recommendedModules: [
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'projects', 'time_tracking', 'recurring_invoices', 'crm', 'payroll', 'documents', 'chat'
    ],
    featuresList: [
      'CRM: Leads, prospects, customers, contacts & follow-ups',
      'Activities, notes & full communication history',
      'Projects: Projects, project stages, tasks, subtasks & team members',
      'Deadlines, milestones & project budgets',
      'Timesheets: Employee time, billable hours, non-billable hours & hourly rates',
      'Project time tracking & direct invoice generation',
      'Billing: Estimates, proposals, contracts, sales orders & invoices',
      'Recurring invoices, monthly retainers, credit notes & customer payments',
      'Expenses: Project expenses, employee expenses, travel expenses & reimbursements',
      'Expense approvals & budget vs actual expense tracking',
      'Team: Employees, roles, departments, attendance, leave & payroll ledger',
      'Service Management: Service requests, tickets, assignments, priority, status & SLA',
      'Resolution tracking & service history',
      'Reports: Project profitability, employee utilization, billable hours & revenue by client',
      'Client profitability, outstanding invoices & expense analysis'
    ],
    sampleCategories: ['Software & Web Development', 'Digital Marketing Retainer', 'UI/UX & Graphic Design', 'Business Consultancy & Advisory'],
    defaultUnit: 'hr',
    defaultQuestions: {
      sellsType: 'services',
      hasInventory: false,
      needsPOS: false,
      hasEmployees: true,
      hasBranches: false,
      usesProjects: true,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: false,
      specializedFeatures: ['time_tracking', 'projects', 'crm']
    },
    terminology: {
      itemLabel: 'Service Deliverable / Rate',
      itemsLabel: 'Services & Hourly Rates',
      customerLabel: 'Client / Account',
      customersLabel: 'Corporate Clients',
      supplierLabel: 'Sub-Consultant / SaaS Vendor',
      suppliersLabel: 'Vendors & Subcontractors',
      salesLabel: 'Client Fee Invoices',
      purchaseLabel: 'Vendor Bills & Subscriptions',
      inventoryLabel: 'Billable Time & Retainers',
      costOfGoodsLabel: 'Cost of Services (COS)'
    }
  },

  // 5. 🏗️ Construction
  {
    id: 'construction',
    name: 'Construction & Contracting',
    category: 'Construction',
    tagline: 'Job Costing, BOQ Estimation, Site Inventory, Subcontractors, Retention & Variations',
    description: 'Deep construction ERP with site management, Bill of Quantities (BOQ), subcontractor agreements, retention guarantees, equipment machinery usage, labor daily wages, and progress billing.',
    iconName: 'HardHat',
    recommendedModules: [
      'site_management',
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'projects', 'contractors', 'time_tracking', 'warehouses', 'crm', 'assets', 'documents', 'chat'
    ],
    featuresList: [
      'Projects: Projects, job sites, project phases, milestones, tasks & subtasks',
      'Project budgets & project timelines',
      'Estimation: BOQ (Bill of Quantities), cost estimation & material estimation',
      'Labor estimation, equipment estimation, quantity calculations & rate analysis',
      'Contracts: Client contracts, contractor contracts & subcontractors',
      'Contract values, retention guarantees, advance payments & variation orders',
      'Procurement: Material requests, purchase orders, goods receiving & supplier bills',
      'Purchase returns & supplier payments',
      'Inventory: Construction materials, site inventory, warehouse & site transfers',
      'Material consumption, stock adjustments & stock counts',
      'Labor: Workers, contractors, attendance, daily wages, overtime & advances',
      'Equipment: Machinery, rentals, usage hours, fuel, maintenance & equipment allocation',
      'Site Management: Daily site reports, material usage, labor usage & site expenses',
      'Progress tracking, site photos/documents & issue logs',
      'Billing: Progress invoices (IPC), milestone invoices, retention & variation billing',
      'Reports: Project P&L, budget vs actual, material consumption & labor cost',
      'Equipment cost, project profitability, cash flow & cost-to-complete'
    ],
    sampleCategories: ['Civil & Structural Works', 'Steel & Concrete', 'Electrical & Plumbing (MEP)', 'Finishing, Tiles & Paint', 'Site Machinery & Heavy Equipment'],
    defaultUnit: 'job',
    defaultQuestions: {
      sellsType: 'both',
      hasInventory: true,
      needsPOS: false,
      hasEmployees: true,
      hasBranches: false,
      usesProjects: true,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: false,
      specializedFeatures: ['contractors', 'time_tracking', 'assets']
    },
    terminology: {
      itemLabel: 'BOQ Item / Material',
      itemsLabel: 'Bill of Quantities (BOQ)',
      customerLabel: 'Project Client / Owner',
      customersLabel: 'Project Clients & Developers',
      supplierLabel: 'Material Supplier / Subcontractor',
      suppliersLabel: 'Suppliers & Subcontractors',
      salesLabel: 'Interim Progress Certificates (IPC)',
      purchaseLabel: 'Site Material Bills',
      inventoryLabel: 'Site Stores & Raw Stock',
      costOfGoodsLabel: 'Direct Construction Costs'
    }
  },

  // 6. 🏭 Manufacturing
  {
    id: 'manufacturing',
    name: 'Manufacturing & Production',
    category: 'Manufacturing',
    tagline: 'Multi-Level BOM, Production Work Orders, Routing, Quality QC, Maintenance & WIP',
    description: 'Flagship manufacturing ERP with Bill of Materials (BOM), work centers, production orders, scrap/wastage tracking, raw material vs WIP vs finished goods warehouses, quality inspections, and machine maintenance.',
    iconName: 'Factory',
    recommendedModules: [
      'mfg_planning',
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'manufacturing', 'inventory', 'warehouses', 'batch_expiry', 'assets', 'approvals', 'documents', 'chat'
    ],
    featuresList: [
      'Product Engineering: Products, raw materials, components & finished goods',
      'Multi-level BOM (Bill of Materials), product variants & units of measure',
      'Production: Production orders, work orders, production planning & scheduling',
      'Material requirements planning (MRP) & material consumption tracking',
      'Finished goods output, yield tracking & production wastage/scrap',
      'Manufacturing: Work centers, machines, operations & routing',
      'Labor hours, machine hours, setup time & production run time',
      'Inventory: Raw material warehouse, WIP inventory & finished goods warehouse',
      'Batch lot tracking, serial tracking, stock transfers & stock adjustments',
      'Inventory valuation (WAC / FIFO)',
      'Quality: Quality inspections (incoming, in-process & finished goods)',
      'Rejected quantity, defect tracking & quality reports',
      'Purchasing: Material requests, purchase orders, goods receiving & supplier bills',
      'Costing: Material cost, labor cost, machine cost & overhead allocation',
      'Unit production cost, actual vs standard cost variance analysis',
      'Maintenance: Machine maintenance, preventive maintenance, breakdowns & spare parts',
      'Reports: Production report, material consumption, wastage & machine utilization',
      'Manufacturing cost, BOM cost, gross margin & production variance'
    ],
    sampleCategories: ['Raw Materials & Chemicals', 'Components & Hardware', 'Work In Progress (WIP)', 'Finished Manufactured Goods', 'Packaging & Crates'],
    defaultUnit: 'unit',
    defaultQuestions: {
      sellsType: 'products',
      hasInventory: true,
      needsPOS: false,
      hasEmployees: true,
      hasBranches: true,
      usesProjects: false,
      needsAppointments: false,
      needsMemberships: false,
      manufacturesProducts: true,
      specializedFeatures: ['batch_expiry', 'warehouses', 'assets']
    },
    terminology: {
      itemLabel: 'Finished Product / Material',
      itemsLabel: 'Finished Goods & Materials',
      customerLabel: 'Commercial Buyer / Distributor',
      customersLabel: 'Industrial Buyers & Clients',
      supplierLabel: 'Raw Material Supplier',
      suppliersLabel: 'Raw Material Suppliers',
      salesLabel: 'Dispatch Invoices',
      purchaseLabel: 'Material Purchase Orders',
      inventoryLabel: 'Warehouse & Factory Stock',
      costOfGoodsLabel: 'Cost of Manufactured Goods (COGM)'
    }
  },

  // 7. 💊 Pharmacy
  {
    id: 'pharmacy',
    name: 'Pharmacy & Healthcare',
    category: 'Pharmacy & Health',
    tagline: 'Prescription POS, Medicine Generics, FEFO Batch Expiry Alerts, Patient History & Doctors',
    description: 'Pharmaceutical ERP with prescription & OTC sales, generic/brand database, batch lot manufacturing/expiry dates, FEFO stock dispensing, near-expiry alerts, patient profiles, and doctor-wise analytics.',
    iconName: 'HeartPulse',
    recommendedModules: [
      'pharmacy_compliance',
      'gift_cards',
      'dashboard', 'accounting', 'sales', 'purchases', 'customers', 'suppliers',
      'expenses', 'payments', 'reports', 'settings',
      'pos', 'inventory', 'batch_expiry', 'appointments', 'crm', 'warehouses', 'chat'
    ],
    featuresList: [
      'Pharmacy POS: Prescription sales & OTC (Over-The-Counter) sales',
      'Barcode scanning, cash/card/bank/mobile payments, discounts, returns & refunds',
      'Medicines: Medicine database, generic name, brand name & manufacturer',
      'Strength, dosage form, pack size & units of dispensing',
      'Batch / Expiry: Batch number, expiry date & manufacturing date',
      'Batch-wise stock & FEFO (First-Expired-First-Out) dispensing',
      'Expiry alerts & near-expiry reports',
      'Prescriptions: Patient, doctor, medicine, dosage, frequency, duration & quantity',
      'Prescription history & refill tracking',
      'Customers / Patients: Patient profile, contact info, medical notes & purchase history',
      'Purchasing: Suppliers, purchase orders, goods receiving, purchase invoices & returns',
      'Inventory: Stock, stock transfers, stock adjustments, stock counts & damaged/expired stock',
      'Pharmacy-specific: Controlled medicine records & regulatory audit compliance',
      'Substitute & generic medicine cross-reference database',
      'Reorder level alerts & supplier/manufacturer tracking',
      'Reports: Daily pharmacy sales, medicine sales, batch stock, expiry report & near-expiry report',
      'Prescription report, doctor-wise sales, supplier purchases & fast/slow moving medicines'
    ],
    sampleCategories: ['Antibiotics & Anti-Infectives', 'Pain Relief & Analgesics', 'Cardiovascular & Diabetes', 'Vitamins & Supplements', 'Surgical & Medical Supplies'],
    defaultUnit: 'pack',
    defaultQuestions: {
      sellsType: 'both',
      hasInventory: true,
      needsPOS: true,
      hasEmployees: true,
      hasBranches: false,
      usesProjects: false,
      needsAppointments: true,
      needsMemberships: false,
      manufacturesProducts: false,
      specializedFeatures: ['batch_expiry', 'pos']
    },
    terminology: {
      itemLabel: 'Medicine / Clinical Service',
      itemsLabel: 'Medicines & Medical Supplies',
      customerLabel: 'Patient / Customer',
      customersLabel: 'Patients & Customers',
      supplierLabel: 'Pharma Distributor / Lab',
      suppliersLabel: 'Pharmaceutical Distributors',
      salesLabel: 'Prescription Bills & OTC Sales',
      purchaseLabel: 'Pharma Batch Inward Bills',
      inventoryLabel: 'Pharmacy Dispensary Stock',
      costOfGoodsLabel: 'Medical Inventory Cost (COGS)'
    }
  },

  // 8. 💇 Gym / Salon
  GYM_SALON_ARCHETYPE,
  { ...GYM_SALON_ARCHETYPE, id: 'gym', name: 'Gym / Fitness Club' }
];

// Fallback modules for unconfigured accounts
export const DEFAULT_ENABLED_MODULES_FALLBACK = [
  'dashboard',
  'accounting',
  'sales',
  'purchases',
  'customers',
  'suppliers',
  'expenses',
  'payments',
  'reports',
  'settings',
  'pos',
  'inventory',
  'warehouses',
  'branches',
  'crm',
  'budgets',
  'payroll',
  'assets',
  'approvals',
  'documents',
  'chat'
];

/**
 * Computes recommended modules dynamically based on business type and questionnaire answers
 */
export function computeRecommendedModules(
  businessTypeId: BusinessTypeId | string,
  answers: BusinessQuestionnaireAnswers
): string[] {
  // Always active core universal modules
  const modules = new Set<string>([
    'dashboard',
    'accounting',
    'sales',
    'purchases',
    'customers',
    'suppliers',
    'expenses',
    'payments',
    'reports',
    'settings'
  ]);

  if (answers.sellsType === 'products' || answers.sellsType === 'both' || answers.hasInventory) {
    modules.add('inventory');
  }

  if (answers.needsPOS) {
    modules.add('pos');
  }

  if (answers.hasBranches) {
    modules.add('branches');
    modules.add('warehouses');
  }

  if (answers.hasEmployees) {
    modules.add('payroll');
  }

  if (answers.usesProjects) {
    modules.add('projects');
  }

  if (answers.needsAppointments) {
    modules.add('appointments');
  }

  if (answers.needsMemberships) {
    modules.add('memberships');
    modules.add('recurring_invoices');
  }

  if (answers.manufacturesProducts) {
    modules.add('manufacturing');
    if (['restaurant', 'bakery'].includes(businessTypeId)) {
      modules.add('recipes_kitchen');
    }
  }

  // Resolve business definition
  const bDef = getTenantBusinessType({ businessType: businessTypeId });
  if (bDef && Array.isArray(bDef.recommendedModules)) {
    bDef.recommendedModules.forEach(m => modules.add(m));
  }

  // Specialized feature toggles
  if (answers.specializedFeatures?.includes('variants')) modules.add('variants');
  if (answers.specializedFeatures?.includes('serial_imei')) modules.add('serial_imei');
  if (answers.specializedFeatures?.includes('batch_expiry')) modules.add('batch_expiry');
  if (answers.specializedFeatures?.includes('recipes_kitchen')) modules.add('recipes_kitchen');
  if (answers.specializedFeatures?.includes('time_tracking')) modules.add('time_tracking');
  if (answers.specializedFeatures?.includes('contractors')) modules.add('contractors');
  if (answers.specializedFeatures?.includes('budgets')) modules.add('budgets');
  if (answers.specializedFeatures?.includes('assets')) modules.add('assets');

  return Array.from(modules);
}

/**
 * Checks whether a given module is currently active for the tenant.
 */
export function isModuleActive(tenant: any, moduleId: string): boolean {
  if (!tenant) return true;

  // Universal core modules can NEVER be disabled
  const coreUniversal = [
    'dashboard',
    'accounting',
    'sales',
    'purchases',
    'customers',
    'suppliers',
    'expenses',
    'payments',
    'reports',
    'settings'
  ];
  if (coreUniversal.includes(moduleId)) return true;

  const enabled = tenant.enabledModules;
  if (!enabled || !Array.isArray(enabled) || enabled.length === 0) {
    if (tenant.businessType) {
      const matchedBiz = getTenantBusinessType(tenant);
      if (matchedBiz && Array.isArray(matchedBiz.recommendedModules) && matchedBiz.recommendedModules.length > 0) {
        if (matchedBiz.recommendedModules.includes(moduleId)) return true;
      }
    }
    return DEFAULT_ENABLED_MODULES_FALLBACK.includes(moduleId);
  }

  if (enabled.includes(moduleId)) return true;

  // Smart alias resolution for equivalent feature identifiers
  const aliases: Record<string, string[]> = {
    real_estate_units: ['projects', 'contractors'],
    properties: ['projects', 'contractors'],
    realestate: ['projects', 'contractors'],
    restaurant_tables: ['recipes_kitchen', 'restaurant', 'restaurant-hub'],
    recipes_kitchen: ['restaurant_tables', 'restaurant', 'restaurant-hub'],
    restaurant: ['recipes_kitchen', 'restaurant_tables', 'restaurant-hub'],
    'restaurant-hub': ['recipes_kitchen', 'restaurant_tables', 'restaurant'],
    'manufacturing/bom': ['manufacturing', 'bom'],
    manufacturing: ['manufacturing/bom', 'bom'],
    bom: ['manufacturing', 'manufacturing/bom'],
    'services/projects': ['projects', 'contractors', 'time_tracking', 'timesheets'],
    projects: ['services/projects', 'contractors', 'time_tracking', 'timesheets'],
    contractors: ['projects', 'services/projects'],
    'bookings/appointments': ['appointments', 'bookings'],
    appointments: ['bookings/appointments', 'bookings'],
    bookings: ['appointments', 'bookings/appointments'],
    recurring_invoices: ['recurring'],
    recurring: ['recurring_invoices'],
    purchase_orders: ['orders'],
    orders: ['purchase_orders'],
    estimates: ['quotes'],
    quotes: ['estimates'],
    time_tracking: ['timesheets', 'projects'],
    timesheets: ['time_tracking', 'projects'],
    gym_salon: ['gym', 'salon', 'memberships'],
    gym: ['gym_salon', 'memberships'],
    salon: ['gym_salon', 'appointments']
  };

  const matchedAliases = aliases[moduleId] || [];
  return matchedAliases.some(alias => enabled.includes(alias));
}

/**
 * Gets the current business type definition for the tenant, mapping legacy names to one of the 8 canonical types.
 */
export function getTenantBusinessType(tenant: any): BusinessTypeDefinition {
  const rawId = (tenant?.businessType || 'retail').toLowerCase().trim();

  const legacyMap: Record<string, BusinessTypeId> = {
    retail: 'retail',
    supermarket: 'retail',
    general_store: 'retail',
    general_business: 'retail',
    clothing: 'retail',
    shoes: 'retail',
    electronics: 'retail',
    ecommerce: 'retail',
    car_dealership: 'retail',
    custom: 'retail',
    wholesale: 'wholesale',
    distribution: 'wholesale',
    logistics: 'wholesale',
    restaurant: 'restaurant',
    bakery: 'restaurant',
    cafe: 'restaurant',
    hotel: 'restaurant',
    services_agency: 'services_agency',
    services: 'services_agency',
    it_agency: 'services_agency',
    digital_marketing: 'services_agency',
    consultancy: 'services_agency',
    school: 'services_agency',
    education: 'services_agency',
    repair: 'services_agency',
    travel_agency: 'services_agency',
    construction: 'construction',
    contracting: 'construction',
    realestate: 'construction',
    auto_workshop: 'construction',
    manufacturing: 'manufacturing',
    agriculture: 'manufacturing',
    dairy: 'manufacturing',
    production: 'manufacturing',
    pharmacy: 'pharmacy',
    clinic: 'pharmacy',
    healthcare: 'pharmacy',
    gym_salon: 'gym_salon',
    gym: 'gym_salon',
    salon: 'gym_salon',
    fitness: 'gym_salon'
  };

  const targetId = legacyMap[rawId] || 'retail';
  const matched = BUSINESS_TYPES.find(b => b.id === targetId);
  return matched || BUSINESS_TYPES[0]; // fallback to Retail / Supermarket
}
