import React, { useEffect, lazy, Suspense } from 'react';
import type { ReactNode } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
import Layout from './components/Layout';
import ToastContainer from './components/ToastContainer';
import { ConfirmModalContainer } from './components/ConfirmModalContainer';
import PendingApproval from './components/PendingApproval';
import AccessDenied from './components/AccessDenied';
import type { AppUser } from './types';
import { CanonicalModuleId } from './lib/module-registry';
import { isModuleActive } from './lib/business-modules';

import { Cpu } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// Lazy load all page views for code-splitting and section-by-section progressive loading
const Dashboard = lazy(() => import('./pages/Dashboard'));
const POS = lazy(() => import('./pages/POS'));
const Chat = lazy(() => import('./pages/Chat'));
const AIAssistant = lazy(() => import('./pages/AIAssistant'));
const Inventory = lazy(() => import('./pages/Inventory'));
const Warehouses = lazy(() => import('./pages/inventory/Warehouses'));
const ChartOfAccounts = lazy(() => import('./pages/accounting/ChartOfAccounts'));
const JournalEntries = lazy(() => import('./pages/accounting/JournalEntries'));
const Reports = lazy(() => import('./pages/accounting/Reports'));
const Analytics = lazy(() => import('./pages/accounting/Analytics'));
const Equity = lazy(() => import('./pages/accounting/Equity'));
const Contacts = lazy(() => import('./pages/contacts/Contacts'));
const Bills = lazy(() => import('./pages/purchases/Bills'));
const PurchaseOrders = lazy(() => import('./pages/purchases/PurchaseOrders'));
const Expenses = lazy(() => import('./pages/finance/Expenses'));
const Transfers = lazy(() => import('./pages/finance/Transfers'));
const Assets = lazy(() => import('./pages/finance/Assets'));
const Invoices = lazy(() => import('./pages/sales/Invoices'));
const Estimates = lazy(() => import('./pages/sales/Estimates'));
const RecurringInvoices = lazy(() => import('./pages/sales/RecurringInvoices'));
const SalesReturns = lazy(() => import('./pages/sales/SalesReturns'));
const PurchaseReturns = lazy(() => import('./pages/purchases/PurchaseReturns'));
const BarcodeHub = lazy(() => import('./pages/BarcodeHub'));
const GeneralLedger = lazy(() => import('./pages/accounting/GeneralLedger'));
const CashBook = lazy(() => import('./pages/accounting/CashBook'));
const BankBook = lazy(() => import('./pages/accounting/BankBook'));
const DayBook = lazy(() => import('./pages/accounting/DayBook'));
const ReportBuilder = lazy(() => import('./pages/accounting/ReportBuilder'));
const Budgets = lazy(() => import('./pages/finance/Budgets'));
const Payroll = lazy(() => import('./pages/hr/Payroll'));
const CRM = lazy(() => import('./pages/contacts/CRM'));
const Approvals = lazy(() => import('./pages/governance/Approvals'));
const Documents = lazy(() => import('./pages/documents/Documents'));
const Branches = lazy(() => import('./pages/inventory/Branches'));
const StockAdjustments = lazy(() => import('./pages/inventory/StockAdjustments'));
const CashTransactions = lazy(() => import('./pages/accounting/CashTransactions'));
const ContactStatement = lazy(() => import('./pages/contacts/ContactStatement'));
const ReceivingPayingAccounts = lazy(() => import('./pages/accounting/ReceivingPayingAccounts'));
const Receivables = lazy(() => import('./pages/accounting/Receivables'));
const Payables = lazy(() => import('./pages/accounting/Payables'));
const BOMProduction = lazy(() => import('./pages/manufacturing/BOMProduction'));
const ProjectsManagement = lazy(() => import('./pages/services/ProjectsManagement'));
const RestaurantHub = lazy(() => import('./pages/restaurant/RestaurantHub'));
const AppointmentsBookings = lazy(() => import('./pages/bookings/AppointmentsBookings'));
const PropertiesUnits = lazy(() => import('./pages/realestate/PropertiesUnits'));
const VariantsMatrix = lazy(() => import('./pages/inventory/VariantsMatrix'));
const SerialIMEITracking = lazy(() => import('./pages/inventory/SerialIMEITracking'));
const BatchExpiryTracker = lazy(() => import('./pages/inventory/BatchExpiryTracker'));
const MembershipsHub = lazy(() => import('./pages/memberships/MembershipsHub'));
const GiftCards = lazy(() => import('./pages/retail/GiftCards'));
const PharmacyCompliance = lazy(() => import('./pages/pharmacy/PharmacyCompliance'));
const DeliveryManagement = lazy(() => import('./pages/restaurant/DeliveryManagement'));
const WellnessPrograms = lazy(() => import('./pages/gym/WellnessPrograms'));
const ProductionPlanning = lazy(() => import('./pages/manufacturing/ProductionPlanning'));
const SiteManagement = lazy(() => import('./pages/construction/SiteManagement'));
const TimesheetsTracking = lazy(() => import('./pages/services/TimesheetsTracking'));
const ContractorsManagement = lazy(() => import('./pages/services/ContractorsManagement'));
const Settings = lazy(() => import('./pages/Settings'));
const Profile = lazy(() => import('./pages/Profile'));
const Auth = lazy(() => import('./pages/Auth'));
const ForgotPassword = lazy(() => import('./pages/auth/ForgotPassword'));
const AuthAction = lazy(() => import('./pages/auth/AuthAction'));
const VerifyEmail = lazy(() => import('./pages/auth/VerifyEmail'));
const SuccessPage = lazy(() => import('./pages/auth/Success'));
const AccountSecurity = lazy(() => import('./pages/settings/AccountSecurity'));
const NotFound = lazy(() => import('./pages/auth/StatusPages').then(m => ({ default: m.NotFound })));
const ServerError = lazy(() => import('./pages/auth/StatusPages').then(m => ({ default: m.ServerError })));
const Maintenance = lazy(() => import('./pages/auth/StatusPages').then(m => ({ default: m.Maintenance })));
const ComingSoon = lazy(() => import('./pages/auth/StatusPages').then(m => ({ default: m.ComingSoon })));
const LandingPage = lazy(() => import('./pages/LandingPage'));
const GlobalAdmin = lazy(() => import('./pages/GlobalAdmin'));
const PrivacyPolicy = lazy(() => import('./pages/PrivacyPolicy'));
const TermsOfService = lazy(() => import('./pages/TermsOfService'));
const Features = lazy(() => import('./pages/Features'));
const HowItWorks = lazy(() => import('./pages/HowItWorks'));
const AboutUs = lazy(() => import('./pages/AboutUs'));
const Resources = lazy(() => import('./pages/Resources'));
const Security = lazy(() => import('./pages/Security'));
const SetupWizard = lazy(() => import('./components/SetupWizard'));

function LoadingScreen({ title = "Loading Accufast...", status = "Synchronizing Ledger..." }: { title?: string; status?: string }) {
  return (
    <div className="flex h-screen w-screen items-center justify-center bg-bg-main overflow-hidden select-none">
      <div className="relative flex flex-col items-center max-w-xs text-center px-4">
        {/* Sleek Dual Glowing Ring Animation (No Logo) */}
        <div className="relative w-16 h-16 mb-4 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-brand-primary/20 blur-md animate-pulse" />
          <div className="w-14 h-14 rounded-full border-2 border-brand-primary/20 border-t-brand-primary border-r-brand-primary animate-spin" />
          <div className="absolute w-8 h-8 rounded-full border-2 border-brand-cyan/30 border-b-brand-cyan animate-[spin_1.5s_linear_infinite_reverse]" />
          <div className="absolute w-2.5 h-2.5 rounded-full bg-brand-primary shadow-[0_0_12px_rgba(128,128,128,0.8)] animate-ping" />
        </div>

        {/* Title */}
        <h2 className="text-base font-semibold text-text-main font-sans tracking-tight">
          {title}
        </h2>

        {/* Status Badge */}
        <div className="flex items-center gap-2 mt-2.5 px-3 py-1 bg-bg-card border border-border-subtle rounded-full text-xs text-text-muted shadow-2xs">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-emerald animate-ping shrink-0" />
          <span className="font-medium">{status}</span>
        </div>

        {/* Shimmer Line Bar */}
        <div className="w-40 h-1 bg-border-subtle/80 rounded-full mt-3.5 overflow-hidden relative">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-brand-primary to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]" />
        </div>
      </div>
    </div>
  );
}

function FullscreenLoader() {
  return <LoadingScreen title="Loading Application..." status="Optimized Engine Active" />;
}

export function hasPagePermission(user: AppUser | null, pageId?: string): boolean {
  if (!user) return false;
  
  // Owners, admins, and superadmins have full system override
  if (user.role === 'owner' || user.role === 'admin' || user.role === 'superadmin') return true;
  
  // Guest business owner has full bypass
  if (user.uid === 'guest') return true;

  if (!pageId) return true; // Global layouts or public components

  // Allowed pages array from user document
  const allowedPages = user.allowedPages || [];

  // Map route-level pageIds to manageable permission categories
  const permissionMapping: Record<string, string> = {
    dashboard: 'dashboard',
    pos: 'pos',
    invoices: 'invoices',
    estimates: 'invoices',
    recurring: 'invoices',
    customers: 'contacts',
    suppliers: 'contacts',
    'receiving-paying': 'contacts',
    receivables: 'contacts',
    payables: 'contacts',
    bills: 'bills',
    orders: 'bills',
    inventory: 'inventory',
    accounts: 'accounts',
    ledger: 'ledger',
    'cash-book': 'ledger',
    'bank-book': 'ledger',
    receipts: 'ledger',
    payments: 'ledger',
    journal: 'ledger',
    transfers: 'ledger',
    assets: 'ledger',
    expenses: 'ledger',
    reports: 'reports',
    'report-builder': 'reports',
    'day-book': 'ledger',
    budgets: 'ledger',
    payroll: 'ledger',
    crm: 'contacts',
    approvals: 'settings',
    documents: 'reports',
    branches: 'inventory',
    adjustments: 'inventory',
    'manufacturing/bom': 'inventory',
    'services/projects': 'ledger',
    'restaurant/hub': 'pos',
    'retail/gift-cards': 'pos',
    'pharmacy/compliance': 'inventory',
    'restaurant/delivery': 'pos',
    'gym/programs': 'customers',
    'manufacturing/planning': 'inventory',
    'construction/site': 'expenses',
    'bookings/appointments': 'pos',
    'realestate/units': 'inventory',
    memberships: 'contacts',
    settings: 'settings',
    chat: 'chat',
    'ai-assistant': 'dashboard',
  };

  const category = permissionMapping[pageId] || pageId;

  // 1. If explicit allowedPages list is populated by the Business Owner, strictly honor it
  if (user.allowedPages && user.allowedPages.length > 0) {
    return allowedPages.includes(pageId) || allowedPages.includes(category);
  }

  // 2. Fallback to default role-based profiles if no explicit allowedPages list has been saved yet
  if (user.role === 'accountant') {
    const accountantAllowed = ['dashboard', 'accounts', 'ledger', 'reports', 'contacts', 'inventory', 'bills', 'invoices', 'chat'];
    return accountantAllowed.includes(category);
  }

  if (user.role === 'cashier') {
    const cashierAllowed = ['dashboard', 'pos', 'invoices', 'chat'];
    return cashierAllowed.includes(category);
  }

  return false;
}

interface AuthGuardProps {
  children: React.ReactNode;
  pageId?: string;
  moduleId?: CanonicalModuleId;
  requireGlobalAdmin?: boolean;
}

/**
 * Unified Multi-Tenant Authorization Guard:
 * 1. Authentication
 * 2. User Approval
 * 3. Global Admin Claim Check
 * 4. Tenant Membership Check
 * 5. Role / Page Permission
 * 6. Module Entitlement (isModuleActive)
 * 7. Render
 */
function AuthGuard({ children, pageId, moduleId, requireGlobalAdmin }: AuthGuardProps) {
  const { user, tenant, loading, initialized, isGlobalAdmin } = useAuthStore();
  
  // 1. Session Initialization
  if (!initialized || loading) {
    return <LoadingScreen title="Synchronizing Session..." status="Validating Permissions..." />;
  }

  // 2. Authentication
  if (!user) {
    return <Navigate to="/auth" />;
  }

  // 3. User Approval Status
  if (user.approved === false) {
    return <PendingApproval />;
  }

  // 4. Global Admin Authorization (via Custom Claims / server verification)
  if (requireGlobalAdmin) {
    if (!isGlobalAdmin) {
      return (
        <AccessDenied 
          pageId="global-admin" 
          message="Security Alert: Global Admin console requires verified server-side claims. Access denied." 
        />
      );
    }
  }

  // 5. Tenant Membership Check (Except guest and global admin mode)
  if (!isGlobalAdmin && !user.tenantId && user.role !== 'owner' && user.uid !== 'guest') {
    return (
      <AccessDenied 
        pageId="tenant" 
        message="Your account is not assigned to an active organization tenant. Please contact your organization administrator." 
      />
    );
  }

  // 5b. Suspended Workspace Check
  if (!isGlobalAdmin && (tenant as any)?.isSuspended === true) {
    return (
      <AccessDenied
        pageId="tenant"
        message="This business workspace has been suspended by the platform administrator."
      />
    );
  }

  // 6. Role & Page Permission Enforcement
  if (!isGlobalAdmin && pageId && !hasPagePermission(user, pageId)) {
    return <AccessDenied pageId={pageId} />;
  }

  // 7. Canonical Module Entitlement Enforcement (prevents URL-based circumvention)
  if (!isGlobalAdmin && moduleId && tenant) {
    if (!isModuleActive(tenant, moduleId)) {
      return <AccessDenied pageId={pageId || moduleId} isModuleDisabled={true} />;
    }
  }

  // 8. Authorized: render children
  return <>{children}</>;
}

function IndexRoute() {
  const { user, isGlobalAdmin, adminViewMode, tenant } = useAuthStore();

  if (isGlobalAdmin && adminViewMode === 'global') {
    return (
      <AuthGuard requireGlobalAdmin={true}>
        <GlobalAdmin />
      </AuthGuard>
    );
  }

  // If user is owner/admin and tenant setup has not been completed, Layout handles full-screen SetupWizard overlay
  if ((user?.role === 'owner' || user?.role === 'admin') && tenant && tenant.setupCompleted === false) {
    return null;
  }

  return (
    <AuthGuard pageId="dashboard" moduleId="dashboard">
      <Dashboard />
    </AuthGuard>
  );
}

export default function App() {
  const { init, user } = useAuthStore();

  useEffect(() => {
    init();
  }, [init]);

  return (
    <BrowserRouter>
      <ToastContainer />
      <ConfirmModalContainer />
      <Routes>
        <Route path="/" element={<Suspense fallback={<FullscreenLoader />}>{user ? <Navigate to="/app" /> : <LandingPage />}</Suspense>} />
        <Route path="/auth" element={<Suspense fallback={<FullscreenLoader />}>{user ? <Navigate to="/app" /> : <Auth />}</Suspense>} />
        <Route path="/login" element={<Navigate to="/auth" replace />} />
        <Route path="/forgot-password" element={<Suspense fallback={<FullscreenLoader />}><ForgotPassword /></Suspense>} />
        <Route path="/account-recovery" element={<Suspense fallback={<FullscreenLoader />}><ForgotPassword recovery /></Suspense>} />
        <Route path="/auth/action" element={<Suspense fallback={<FullscreenLoader />}><AuthAction /></Suspense>} />
        <Route path="/auth/action-done" element={<Suspense fallback={<FullscreenLoader />}><SuccessPage /></Suspense>} />
        <Route path="/verify-email" element={<Suspense fallback={<FullscreenLoader />}><VerifyEmail /></Suspense>} />
        <Route path="/success" element={<Suspense fallback={<FullscreenLoader />}><SuccessPage /></Suspense>} />
        <Route path="/500" element={<Suspense fallback={<FullscreenLoader />}><ServerError /></Suspense>} />
        <Route path="/maintenance" element={<Suspense fallback={<FullscreenLoader />}><Maintenance /></Suspense>} />
        <Route path="/coming-soon" element={<Suspense fallback={<FullscreenLoader />}><ComingSoon /></Suspense>} />
        <Route path="/privacy" element={<Suspense fallback={<FullscreenLoader />}><PrivacyPolicy /></Suspense>} />
        <Route path="/terms" element={<Suspense fallback={<FullscreenLoader />}><TermsOfService /></Suspense>} />
        <Route path="/features" element={<Suspense fallback={<FullscreenLoader />}><Features /></Suspense>} />
        <Route path="/how-it-works" element={<Suspense fallback={<FullscreenLoader />}><HowItWorks /></Suspense>} />
        <Route path="/about" element={<Suspense fallback={<FullscreenLoader />}><AboutUs /></Suspense>} />
        <Route path="/resources" element={<Suspense fallback={<FullscreenLoader />}><Resources /></Suspense>} />
        <Route path="/security" element={<Suspense fallback={<FullscreenLoader />}><Security /></Suspense>} />
        <Route path="/setup" element={<Suspense fallback={<FullscreenLoader />}><SetupWizard onComplete={() => window.location.href = '/app'} onSkip={() => window.location.href = '/app'} /></Suspense>} />
        
        <Route
          path="/app"
          element={
            <AuthGuard>
              <Suspense fallback={<FullscreenLoader />}>
                <Layout />
              </Suspense>
            </AuthGuard>
          }
        >
          <Route index element={<IndexRoute />} />
            
            {/* Sales */}
            <Route path="pos" element={<AuthGuard pageId="pos" moduleId="pos"><POS /></AuthGuard>} />
            <Route path="invoices" element={<AuthGuard pageId="invoices" moduleId="sales"><Invoices /></AuthGuard>} />
            <Route path="sales/invoices" element={<AuthGuard pageId="invoices" moduleId="sales"><Invoices /></AuthGuard>} />
            <Route path="sales/estimates" element={<AuthGuard pageId="estimates" moduleId="sales"><Estimates /></AuthGuard>} />
            <Route path="sales/recurring" element={<AuthGuard pageId="recurring" moduleId="recurring_invoices"><RecurringInvoices /></AuthGuard>} />
            <Route path="sales/returns" element={<AuthGuard pageId="invoices" moduleId="sales"><SalesReturns /></AuthGuard>} />
            <Route path="contacts/customers" element={<AuthGuard pageId="customers" moduleId="customers"><Contacts type="customer" /></AuthGuard>} />
            
            {/* Purchases */}
            <Route path="purchases/bills" element={<AuthGuard pageId="bills" moduleId="purchases"><Bills /></AuthGuard>} />
            <Route path="purchases/orders" element={<AuthGuard pageId="orders" moduleId="purchases"><PurchaseOrders /></AuthGuard>} />
            <Route path="purchases/returns" element={<AuthGuard pageId="bills" moduleId="purchases"><PurchaseReturns /></AuthGuard>} />
            <Route path="contacts/suppliers" element={<AuthGuard pageId="suppliers" moduleId="suppliers"><Contacts type="supplier" /></AuthGuard>} />
            
            {/* Inventory & Barcode */}
            <Route path="inventory" element={<AuthGuard pageId="inventory" moduleId="inventory"><Inventory /></AuthGuard>} />
            <Route path="inventory/variants" element={<AuthGuard pageId="inventory" moduleId="variants"><VariantsMatrix /></AuthGuard>} />
            <Route path="inventory/serials" element={<AuthGuard pageId="inventory" moduleId="serial_imei"><SerialIMEITracking /></AuthGuard>} />
            <Route path="inventory/batches" element={<AuthGuard pageId="inventory" moduleId="batch_expiry"><BatchExpiryTracker /></AuthGuard>} />
            <Route path="inventory/warehouses" element={<AuthGuard pageId="inventory" moduleId="warehouses"><Warehouses /></AuthGuard>} />
            <Route path="inventory/branches" element={<AuthGuard pageId="branches" moduleId="branches"><Branches /></AuthGuard>} />
            <Route path="inventory/adjustments" element={<AuthGuard pageId="adjustments" moduleId="inventory"><StockAdjustments /></AuthGuard>} />
            <Route path="barcode-scanner" element={<AuthGuard pageId="inventory" moduleId="inventory"><BarcodeHub /></AuthGuard>} />
            
            {/* Industry Specific Modules */}
            <Route path="manufacturing/bom" element={<AuthGuard pageId="manufacturing/bom" moduleId="manufacturing"><BOMProduction /></AuthGuard>} />
            <Route path="services/projects" element={<AuthGuard pageId="services/projects" moduleId="projects"><ProjectsManagement /></AuthGuard>} />
            <Route path="services/timesheets" element={<AuthGuard pageId="services/projects" moduleId="projects"><TimesheetsTracking /></AuthGuard>} />
            <Route path="services/contractors" element={<AuthGuard pageId="services/projects" moduleId="projects"><ContractorsManagement /></AuthGuard>} />
            <Route path="restaurant/hub" element={<AuthGuard pageId="restaurant/hub" moduleId="restaurant"><RestaurantHub /></AuthGuard>} />
            <Route path="bookings/appointments" element={<AuthGuard pageId="bookings/appointments" moduleId="appointments"><AppointmentsBookings /></AuthGuard>} />
            <Route path="realestate/units" element={<AuthGuard pageId="realestate/units" moduleId="properties"><PropertiesUnits /></AuthGuard>} />
            <Route path="memberships" element={<AuthGuard pageId="customers" moduleId="memberships"><MembershipsHub /></AuthGuard>} />
            <Route path="retail/gift-cards" element={<AuthGuard pageId="retail/gift-cards" moduleId="gift_cards"><GiftCards /></AuthGuard>} />
            <Route path="pharmacy/compliance" element={<AuthGuard pageId="pharmacy/compliance" moduleId="pharmacy_compliance"><PharmacyCompliance /></AuthGuard>} />
            <Route path="restaurant/delivery" element={<AuthGuard pageId="restaurant/delivery" moduleId="restaurant_delivery"><DeliveryManagement /></AuthGuard>} />
            <Route path="gym/programs" element={<AuthGuard pageId="gym/programs" moduleId="gym_programs"><WellnessPrograms /></AuthGuard>} />
            <Route path="manufacturing/planning" element={<AuthGuard pageId="manufacturing/planning" moduleId="mfg_planning"><ProductionPlanning /></AuthGuard>} />
            <Route path="construction/site" element={<AuthGuard pageId="construction/site" moduleId="site_management"><SiteManagement /></AuthGuard>} />

            {/* Contacts & CRM */}
            <Route path="contacts/crm" element={<AuthGuard pageId="crm" moduleId="crm"><CRM /></AuthGuard>} />

            {/* Finance & HR */}
            <Route path="finance/accounts" element={<AuthGuard pageId="accounts" moduleId="accounting"><ChartOfAccounts /></AuthGuard>} />
            <Route path="finance/assets" element={<AuthGuard pageId="assets" moduleId="assets"><Assets /></AuthGuard>} />
            <Route path="finance/expenses" element={<AuthGuard pageId="expenses" moduleId="expenses"><Expenses /></AuthGuard>} />
            <Route path="finance/budgets" element={<AuthGuard pageId="budgets" moduleId="budgets"><Budgets /></AuthGuard>} />
            <Route path="hr/payroll" element={<AuthGuard pageId="payroll" moduleId="payroll"><Payroll /></AuthGuard>} />
            <Route path="finance/journal" element={<AuthGuard pageId="journal" moduleId="accounting"><JournalEntries /></AuthGuard>} />
            <Route path="finance/transfers" element={<AuthGuard pageId="transfers" moduleId="payments"><Transfers /></AuthGuard>} />
            
            {/* Accounting Extensions */}
            <Route path="accounting/day-book" element={<AuthGuard pageId="day-book" moduleId="accounting"><DayBook /></AuthGuard>} />
            <Route path="accounting/ledger" element={<AuthGuard pageId="ledger" moduleId="accounting"><GeneralLedger /></AuthGuard>} />
            <Route path="accounting/cash-book" element={<AuthGuard pageId="cash-book" moduleId="accounting"><CashBook /></AuthGuard>} />
            <Route path="accounting/bank-book" element={<AuthGuard pageId="bank-book" moduleId="accounting"><BankBook /></AuthGuard>} />
            <Route path="accounting/receipts" element={<AuthGuard pageId="receipts" moduleId="payments"><CashTransactions defaultType="receipt" /></AuthGuard>} />
            <Route path="accounting/payments" element={<AuthGuard pageId="payments" moduleId="payments"><CashTransactions defaultType="payment" /></AuthGuard>} />
            <Route path="accounting/receiving-paying" element={<AuthGuard pageId="receiving-paying" moduleId="accounting"><ReceivingPayingAccounts /></AuthGuard>} />
            <Route path="accounting/receivables" element={<AuthGuard pageId="receivables" moduleId="accounting"><Receivables /></AuthGuard>} />
            <Route path="accounting/payables" element={<AuthGuard pageId="payables" moduleId="accounting"><Payables /></AuthGuard>} />
            <Route path="accounting/equity" element={<AuthGuard pageId="journal" moduleId="accounting"><Equity /></AuthGuard>} />
            
            {/* Governance & Documents */}
            <Route path="governance/approvals" element={<AuthGuard pageId="approvals" moduleId="approvals"><Approvals /></AuthGuard>} />
            <Route path="documents" element={<AuthGuard pageId="documents" moduleId="documents"><Documents /></AuthGuard>} />
            
            <Route path="contacts/:contactId/statement" element={<AuthGuard pageId="reports" moduleId="reports"><ContactStatement /></AuthGuard>} />
  
            {/* Settings */}
            <Route path="chat" element={<AuthGuard pageId="chat" moduleId="chat"><Chat /></AuthGuard>} />
            <Route path="settings" element={<AuthGuard pageId="settings" moduleId="settings"><Settings /></AuthGuard>} />
            <Route path="setup" element={<AuthGuard><SetupWizard onComplete={() => window.location.href = '/app'} onSkip={() => window.location.href = '/app'} /></AuthGuard>} />
            <Route path="profile" element={<AuthGuard><Profile /></AuthGuard>} />
            <Route path="account-security" element={<AuthGuard><AccountSecurity /></AuthGuard>} />
            
            {/* Global Admin - Strictly requires verified Custom Claim or server verification */}
            <Route path="global-admin" element={<AuthGuard requireGlobalAdmin={true}><GlobalAdmin /></AuthGuard>} />
  
            {/* Reports */}
            <Route path="accounting/reports" element={<AuthGuard pageId="reports" moduleId="reports"><Reports /></AuthGuard>} />
            <Route path="accounting/report-builder" element={<AuthGuard pageId="report-builder" moduleId="reports"><ReportBuilder /></AuthGuard>} />
            <Route path="accounting/analytics" element={<AuthGuard pageId="reports" moduleId="reports"><Analytics /></AuthGuard>} />
            <Route path="accu-insights" element={<Navigate to="/app/accounting/reports" replace />} />
            <Route path="ai-advisor" element={<Navigate to="/app/ai-assistant" replace />} />
            <Route path="ai-assistant" element={<AuthGuard pageId="ai-assistant"><AIAssistant /></AuthGuard>} />

            {/* Fallback for unknown /app routes */}
            <Route path="*" element={<Suspense fallback={<FullscreenLoader />}><NotFound embedded /></Suspense>} />
          </Route>

          {/* Global catch-all fallback */}
          <Route path="*" element={<Suspense fallback={<FullscreenLoader />}><NotFound /></Suspense>} />
      </Routes>
    </BrowserRouter>
  );
}
