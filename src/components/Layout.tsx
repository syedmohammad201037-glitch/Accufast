import type { MouseEvent as ReactMouseEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ShoppingCart, Box, BookOpen, BarChart3, Settings, LogOut, ChevronRight, Cpu, Link2, Bell, Users, Receipt, Truck, Users2, Wallet, ArrowRightLeft, Search, Command, Zap, Globe, Ghost, Sparkles, Sun, Moon, Database, FileText, DollarSign, History, FileCheck, Scale, Coins, CreditCard, Activity, Keyboard, ShieldCheck, Building2, ArrowDownLeft, ArrowUpRight, CheckCheck, Trash2, X, Gauge, MessageSquare, Store, Boxes, FileSpreadsheet, FolderArchive, PieChart, Calendar, Factory, FolderKanban, UtensilsCrossed, CalendarCheck, Building, RotateCcw, ScanBarcode, ExternalLink, Tag, Smartphone, Clock, HardHat, Timer, Dumbbell, Star, Gift, Bike, Lock } from 'lucide-react';
import LockScreenGate from './auth/LockScreenGate';
import VerifyBanner from './auth/VerifyBanner';
import { useLockStore } from '../store/useLockStore';
import { isModuleActive } from '../lib/business-modules';
import { getBusinessTerminology } from '../lib/business-terminology';
import GraphicsOptimizerModal from './GraphicsOptimizerModal';
import ChatDrawer from './chat/ChatDrawer';
import SystemTranslatorModal from './i18n/SystemTranslatorModal';
import BarcodeScannerModal from './BarcodeScannerModal';
import { useLanguageStore } from '../store/useLanguageStore';
import { SUPPORTED_LANGUAGES } from '../lib/i18n/countries';
import { useAuthStore } from '../store/useAuthStore';
import { useRealtimeStore } from '../store/useRealtimeStore';
import { useChatStore } from '../store/useChatStore';
import { usePerformanceStore } from '../store/usePerformanceStore';
import { useFavoritesStore } from '../store/useFavoritesStore';
import { useUIStore } from '../store/useUIStore';
import { useAccountingStore } from '../store/useAccountingStore';
import { useContactStore } from '../store/useContactStore';
import { useInventoryStore } from '../store/useInventoryStore';
import { useSalesStore } from '../store/useSalesStore';
import StockAlertNotifier from './StockAlertNotifier';
import ShortcutManager from './ShortcutManager';
import PageLoader from './PageLoader';
import SetupWizard from './SetupWizard';
import { cn, toDate, formatCurrency } from '../lib/utils';
import { hasPagePermission } from '../App';
import { Suspense, useEffect, useState, useCallback, useMemo } from 'react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { useDarkMode } from '../hooks/useDarkMode';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import Logo from './Logo';

const getNavItems = (tenant?: any) => {
  const terminology = getBusinessTerminology(tenant);

  const mastersChildren = [
    { id: 'accounts', path: '/app/finance/accounts', label: 'Accounts & Categories', icon: Database, always: true },
    { id: 'customers', path: '/app/contacts/customers', label: terminology.customersLabel || 'Customers & Clients', icon: Users, module: 'customers' },
    { id: 'crm', path: '/app/contacts/crm', label: 'CRM & Customer Groups', icon: Users2, module: 'crm' },
    { id: 'suppliers', path: '/app/contacts/suppliers', label: terminology.suppliersLabel || 'Suppliers & Vendors', icon: Truck, module: 'suppliers' },
    { id: 'receivables', path: '/app/accounting/receivables', label: 'Customer Receivables', icon: ArrowDownLeft, always: true },
    { id: 'payables', path: '/app/accounting/payables', label: 'Supplier Payables', icon: ArrowUpRight, always: true },
    { id: 'receiving-paying', path: '/app/accounting/receiving-paying', label: 'Party Balances', icon: Users2, always: true },
    { id: 'inventory', path: '/app/inventory', label: terminology.itemsLabel || 'Inventory & Stock', icon: Box, module: 'inventory' },
    { id: 'variants', path: '/app/inventory/variants', label: 'Product Variants', icon: Tag, module: 'variants' },
    { id: 'serial_imei', path: '/app/inventory/serials', label: 'Serial & IMEI', icon: Smartphone, module: 'serial_imei' },
    { id: 'batch_expiry', path: '/app/inventory/batches', label: 'Batch & Expiry', icon: Clock, module: 'batch_expiry' },
    { id: 'manufacturing', path: '/app/manufacturing/bom', label: 'Production & Recipes', icon: Factory, module: 'manufacturing' },
    { id: 'projects', path: '/app/services/projects', label: 'Projects & Contracts', icon: FolderKanban, module: 'projects' },
    { id: 'contractors', path: '/app/services/contractors', label: 'Subcontractors & Labor', icon: HardHat, module: 'contractors' },
    { id: 'timesheets', path: '/app/services/timesheets', label: 'Timesheets & Hours', icon: Timer, module: 'time_tracking' },
    { id: 'appointments', path: '/app/bookings/appointments', label: 'Appointments & Booking', icon: CalendarCheck, module: 'appointments' },
    { id: 'memberships', path: '/app/memberships', label: 'Gym & Memberships', icon: Dumbbell, module: 'memberships' },
    { id: 'gym-programs', path: '/app/gym/programs', label: 'Workouts & Packages', icon: Dumbbell, module: 'gym_programs' },
    { id: 'gift-cards', path: '/app/retail/gift-cards', label: 'Gift Cards', icon: Gift, module: 'gift_cards' },
    { id: 'pharmacy-compliance', path: '/app/pharmacy/compliance', label: 'Controlled Meds & Substitutes', icon: ShieldCheck, module: 'pharmacy_compliance' },
    { id: 'restaurant-delivery', path: '/app/restaurant/delivery', label: 'Delivery Riders & Areas', icon: Bike, module: 'restaurant_delivery' },
    { id: 'mfg-planning', path: '/app/manufacturing/planning', label: 'Planning & MRP', icon: Factory, module: 'mfg_planning' },
    { id: 'site-management', path: '/app/construction/site', label: 'BOQ, Site & IPC', icon: HardHat, module: 'site_management' },
    { id: 'realestate', path: '/app/realestate/units', label: 'Properties & Units', icon: Building, module: 'properties' },
    { id: 'warehouses', path: '/app/inventory/warehouses', label: 'Warehouses & Locations', icon: Building2, module: 'warehouses' },
    { id: 'branches', path: '/app/inventory/branches', label: 'Branches & Outlets', icon: Store, module: 'branches' },
    { id: 'chat', path: '/app/chat', label: 'Store & Team Chat', icon: MessageSquare, module: 'chat' },
  ].filter(item => item.always || isModuleActive(tenant, item.module || item.id));

  const transactionsChildren = [
    { id: 'pos', path: '/app/pos', label: `Point of Sale (${terminology.salesLabel || 'POS'})`, icon: ShoppingCart, module: 'pos' },
    { id: 'restaurant-hub', path: '/app/restaurant/hub', label: 'Restaurant & Kitchen', icon: UtensilsCrossed, module: 'recipes_kitchen' },
    { id: 'invoices', path: '/app/sales/invoices', label: 'Sales Invoices', icon: Receipt, always: true },
    { id: 'sales-returns', path: '/app/sales/returns', label: 'Sales Returns', icon: RotateCcw, always: true },
    { id: 'estimates', path: '/app/sales/estimates', label: 'Estimates & Quotes', icon: FileCheck, module: 'estimates' },
    { id: 'recurring', path: '/app/sales/recurring', label: 'Subscriptions', icon: History, module: 'recurring_invoices' },
    { id: 'orders', path: '/app/purchases/orders', label: 'Purchase Orders', icon: FileText, module: 'purchase_orders' },
    { id: 'bills', path: '/app/purchases/bills', label: 'Supplier Bills', icon: CreditCard, module: 'purchases' },
    { id: 'purchase-returns', path: '/app/purchases/returns', label: 'Purchase Returns', icon: RotateCcw, always: true },
    { id: 'expenses', path: '/app/finance/expenses', label: 'Expenses', icon: DollarSign, module: 'expenses' },
    { id: 'adjustments', path: '/app/inventory/adjustments', label: 'Stock Adjustments', icon: Boxes, module: 'inventory' },
    { id: 'barcode-scanner', path: '/app/barcode-scanner', label: 'Barcode Scanner', icon: ScanBarcode, always: true },
    { id: 'receipts', path: '/app/accounting/receipts', label: 'Customer Receipts', icon: Coins, module: 'payments' },
    { id: 'payments', path: '/app/accounting/payments', label: 'Supplier Payments', icon: Wallet, module: 'payments' },
    { id: 'transfers', path: '/app/finance/transfers', label: 'Fund Transfers', icon: ArrowRightLeft, always: true },
  ].filter(item => item.always || isModuleActive(tenant, item.module || item.id));

  // Accounting Core: MUST include Chart of Accounts, Journal, Ledger, Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, Opening Balances. NEVER include Bank Reconciliation.
  const accountingChildren = [
    { id: 'day-book', path: '/app/accounting/day-book', label: 'Day Book', icon: FileSpreadsheet, module: 'accounting' },
    { id: 'journal', path: '/app/finance/journal', label: 'Journal Entries', icon: BookOpen, module: 'accounting' },
    { id: 'transfers', path: '/app/finance/transfers', label: 'Fund Transfers', icon: ArrowRightLeft, module: 'accounting' },
    { id: 'ledger', path: '/app/accounting/ledger', label: 'General Ledger', icon: History, module: 'accounting' },
    { id: 'cash-book', path: '/app/accounting/cash-book', label: 'Cash Book', icon: Coins, module: 'accounting' },
    { id: 'bank-book', path: '/app/accounting/bank-book', label: 'Bank Book', icon: Wallet, module: 'accounting' },
    { id: 'budgets', path: '/app/finance/budgets', label: 'Monthly Budgets', icon: DollarSign, module: 'budgets' },
    { id: 'payroll', path: '/app/hr/payroll', label: 'Staff & Payroll', icon: Users, module: 'payroll' },
    { id: 'assets', path: '/app/finance/assets', label: 'Fixed Assets', icon: Building2, module: 'assets' },
    { id: 'equity', path: '/app/accounting/equity', label: 'Owner Equity', icon: Scale, module: 'accounting' },
  ].filter(item => isModuleActive(tenant, item.module || item.id));

  const reportingChildren = [
    { id: 'reports', path: '/app/accounting/reports', label: 'Financial Statements', icon: BarChart3, module: 'reports' },
    { id: 'report-builder', path: '/app/accounting/report-builder', label: 'Custom Reports', icon: FileSpreadsheet, module: 'reports' },
    { id: 'analytics', path: '/app/accounting/analytics', label: 'Financial Analytics', icon: Activity, module: 'reports' },
    { id: 'trial-balance', path: '/app/accounting/reports?type=trial', label: 'Trial Balance', icon: Scale, module: 'reports' },
  ].filter(item => isModuleActive(tenant, item.module || item.id));

  const governanceChildren = [
    { id: 'approvals', path: '/app/governance/approvals', label: 'Approvals & Permissions', icon: ShieldCheck, module: 'approvals' },
    { id: 'documents', path: '/app/documents', label: 'Document Archive', icon: FolderArchive, module: 'documents' },
  ].filter(item => isModuleActive(tenant, item.module || item.id));

  return [
    { id: 'dashboard', path: '/app', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'ai-assistant', path: '/app/ai-assistant', label: 'AI Assistant', icon: Sparkles },
    { id: 'masters', label: 'Contacts & Stock', icon: Users2, children: mastersChildren },
    { id: 'transactions', label: 'Sales & Billing', icon: ArrowRightLeft, children: transactionsChildren },
    { id: 'accounting', label: 'Accounting & Ledger', icon: BookOpen, children: accountingChildren },
    { id: 'reporting', label: 'Reports & Analytics', icon: BarChart3, children: reportingChildren },
    { id: 'governance', label: 'Governance & Docs', icon: ShieldCheck, children: governanceChildren },
    { id: 'settings', path: '/app/settings', label: 'Settings', icon: Settings },
  ];
};

const ACCENT_THEMES = [
  { id: 'theme-emerald', color: 'bg-emerald-500 border border-emerald-300', label: 'Official Emerald' },
  { id: 'theme-blue', color: 'bg-neutral-900 border border-neutral-700', label: 'Midnight Obsidian' },
  { id: 'theme-graphite', color: 'bg-slate-700 border border-slate-500', label: 'Graphite Sapphire' },
  { id: 'theme-coal', color: 'bg-neutral-700 border border-neutral-500', label: 'Industrial Coal' },
  { id: 'theme-bronze', color: 'bg-stone-800 border border-stone-600', label: 'Bronze Charcoal' },
  { id: 'theme-velvet', color: 'bg-purple-900 border border-purple-700', label: 'Amethyst Night' },
  { id: 'theme-forest', color: 'bg-emerald-950 border border-emerald-800', label: 'Forest Shadow' },
];

/* ---------- Minimal dark sidebar building blocks ---------- */
interface SideRowProps {
  key?: string;
  to: string;
  label: string;
  icon?: any;
  active: boolean;
  expanded: boolean;
  starred: boolean;
  onStar: (e: ReactMouseEvent) => void;
  indent?: boolean;
}

function SideRow({ to, label, icon: Icon, active, expanded, starred, onStar, indent }: SideRowProps) {
  return (
    <motion.div whileHover={{ x: expanded ? 2 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="relative group">
      <Link
        to={to}
        title={label}
        className={cn(
          "flex items-center h-10 rounded-lg text-[14px] font-medium transition-colors duration-150",
          expanded ? (indent ? "gap-2.5 pl-6 pr-8" : "gap-3 px-3 pr-8") : "justify-center px-0 mx-1",
          active 
            ? "bg-brand-primary/10 text-brand-primary font-semibold" 
            : "text-slate-600 hover:text-brand-primary hover:bg-brand-primary/5"
        )}
      >
        {Icon ? (
          <Icon className={cn("w-4 h-4 shrink-0 transition-colors", active ? "text-brand-primary" : "text-slate-500 group-hover:text-brand-primary")} />
        ) : indent ? (
          <span className={cn("w-1.5 h-1.5 rounded-full shrink-0 transition-colors", active ? "bg-brand-primary" : "bg-slate-300 group-hover:bg-brand-primary")} />
        ) : null}
        {expanded && <span className="truncate">{label}</span>}
      </Link>
      {expanded && (
        <button
          type="button"
          onClick={onStar}
          aria-label={starred ? 'Remove from favorites' : 'Add to favorites'}
          className={cn(
            "absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md transition-opacity cursor-pointer",
            starred 
              ? "opacity-100 text-amber-500" 
              : "opacity-0 group-hover:opacity-100 text-slate-400 hover:text-amber-500"
          )}
        >
          <Star className={cn("w-3.5 h-3.5", starred ? "fill-amber-400 text-amber-500" : "text-slate-400")} />
        </button>
      )}
    </motion.div>
  );
}

export default function Layout() {
  const { user, firebaseUser, tenant, setTenant, logout, adminViewMode, setAdminViewMode, isGlobalAdmin } = useAuthStore();
  const { addToast } = useUIStore();
  const { isDark, toggle } = useDarkMode();

  const [accentTheme, setAccentTheme] = useState(() => {
    return localStorage.getItem('accentTheme') || 'theme-emerald';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    const themes = ['theme-blue', 'theme-emerald', 'theme-nordic', 'theme-amber', 'theme-editorial', 'theme-violet', 'theme-graphite', 'theme-coal', 'theme-bronze', 'theme-velvet', 'theme-forest'];
    themes.forEach(t => root.classList.remove(t));
    if (accentTheme !== 'theme-blue') {
      root.classList.add(accentTheme);
    }
    localStorage.setItem('accentTheme', accentTheme);
  }, [accentTheme]);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const stored = localStorage.getItem('sidebar_expanded_groups');
    if (stored) {
      try { return JSON.parse(stored); } catch (e) { }
    }
    return { masters: true, transactions: true, accounting: true, reporting: true, governance: true };
  });

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => {
      const updated = { ...prev, [groupId]: !prev[groupId] };
      localStorage.setItem('sidebar_expanded_groups', JSON.stringify(updated));
      return updated;
    });
  };
  const {
    notifications,
    presence,
    unreadCount,
    subscribeNotifications,
    subscribePresence,
    updatePresence,
    forceNavigate,
    clearForcedNav,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAllNotifications
  } = useRealtimeStore();

  const { accounts, subscribeAccounts } = useAccountingStore();
  const { contacts, subscribeContacts } = useContactStore();
  const { products, subscribeProducts } = useInventoryStore();
  const { sales, subscribeSales } = useSalesStore();

  const location = useLocation();
  const navigate = useNavigate();
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPresence, setShowPresence] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showGraphicsModal, setShowGraphicsModal] = useState(false);
  const [showChatDrawer, setShowChatDrawer] = useState(false);
  const [showTranslatorModal, setShowTranslatorModal] = useState(false);
  const [showBarcodeScanner, setShowBarcodeScanner] = useState(false);

  const { currentLanguage, direction, t } = useLanguageStore();
  const currentLangObj = SUPPORTED_LANGUAGES.find(l => l.code === currentLanguage);

  const { unreadTotal, subscribeChannels } = useChatStore();
  const { graphicsQuality, setGraphicsQuality } = usePerformanceStore();

  useEffect(() => {
    setActiveIndex(0);
  }, [searchQuery]);

  // Close mobile sidebar on navigation
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  // Global Keyboard Shortcuts
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      setIsSearchOpen(true);
    }
    if (e.key === 'F2') {
      e.preventDefault();
      setShowBarcodeScanner(prev => !prev);
    }
    if (e.key === 'Escape') {
      setIsSearchOpen(false);
    }
  }, []);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  // Persistent workspace data subscriptions (stable across page navigation)
  useEffect(() => {
    if (!tenant?.id) return;

    const unsubN = subscribeNotifications(tenant.id);
    const unsubP = subscribePresence(tenant.id);
    const unsubAccounts = subscribeAccounts(tenant.id);
    const unsubContacts = subscribeContacts(tenant.id);
    const unsubProducts = subscribeProducts(tenant.id);
    const unsubSales = subscribeSales(tenant.id);
    const unsubChat = user ? subscribeChannels(tenant.id, user) : () => {};

    return () => {
      unsubN();
      unsubP();
      unsubAccounts();
      unsubContacts();
      unsubProducts();
      unsubSales();
      unsubChat();
    };
  }, [
    tenant?.id,
    user,
    subscribeNotifications,
    subscribePresence,
    subscribeAccounts,
    subscribeContacts,
    subscribeProducts,
    subscribeSales,
    subscribeChannels
  ]);

  // Presence tracker (updates on route changes or periodic interval)
  useEffect(() => {
    if (!tenant?.id || !user?.name) return;

    updatePresence(tenant.id, user.name, location.pathname);
    const interval = setInterval(() => {
      updatePresence(tenant.id, user.name, location.pathname);
    }, 60000);

    return () => clearInterval(interval);
  }, [tenant?.id, user?.name, location.pathname, updatePresence]);

  // Single-fire session entry notice
  useEffect(() => {
    if (!tenant?.id || !user?.name) return;
    const sessionKey = `notified_join_${tenant.id}_${user.uid}`;
    if (!sessionStorage.getItem(sessionKey)) {
      useRealtimeStore.getState().sendNotification(tenant.id, {
        type: 'system',
        title: 'Team Activity',
        message: `${user.name} is active in the workspace.`,
        readBy: []
      });
      try {
        sessionStorage.setItem(sessionKey, 'true');
      } catch (e) {
        // ignore
      }
    }
  }, [tenant?.id, user?.name, user?.uid]);

  useEffect(() => {
    if (tenant?.id && user?.uid) {
      const myPresence = presence.find(p => p.uid === user.uid);
      if (myPresence?.forcedPath && myPresence.forcedPath !== location.pathname) {
        navigate(myPresence.forcedPath);
        clearForcedNav(tenant.id);
      }
    }
  }, [presence, user?.uid, tenant?.id, location.pathname, navigate, clearForcedNav]);

  const activeUsers = presence.filter(p => {
    const lastSeen = toDate(p.lastSeen);
    const diff = Date.now() - lastSeen.getTime();
    return diff < 300000; // 5 minutes
  });

  const [showSetupWizardManually, setShowSetupWizardManually] = useState(false);
  const [wizardDismissed, setWizardDismissed] = useState(() => {
    if (typeof window !== 'undefined' && tenant?.id) {
      return localStorage.getItem(`accufast_wizard_completed_${tenant.id}`) === 'true' ||
             sessionStorage.getItem(`accufast_wizard_dismissed_${tenant.id}`) === 'true';
    }
    return false;
  });

  const needsSetup = Boolean(
    tenant &&
    tenant.setupCompleted === false &&
    !wizardDismissed &&
    !(isGlobalAdmin && adminViewMode === 'global')
  );
  const isWizardOpen = (!wizardDismissed && needsSetup) || showSetupWizardManually;

  const handleDismissWizard = async () => {
    setWizardDismissed(true);
    setShowSetupWizardManually(false);
    const currentTenant = useAuthStore.getState().tenant;
    const tid = currentTenant?.id || tenant?.id;
    if (tid) {
      if (typeof window !== 'undefined') {
        localStorage.setItem(`accufast_wizard_completed_${tid}`, 'true');
        sessionStorage.setItem(`accufast_wizard_dismissed_${tid}`, 'true');
      }
      try {
        await useAuthStore.getState().updateTenant({
          setupCompleted: true
        });
      } catch (err) {
        console.warn('Could not persist setupCompleted flag:', err);
      }
    }
  };

  useEffect(() => {
    const handleOpenWizard = () => setShowSetupWizardManually(true);
    window.addEventListener('open-setup-wizard', handleOpenWizard);
    return () => window.removeEventListener('open-setup-wizard', handleOpenWizard);
  }, []);

  const isSuperUser = user?.role === 'owner' || user?.role === 'admin' || user?.role === 'superadmin';

  // Automatic redirect if visiting a forbidden page
  const currentNavItems = getNavItems(tenant);

  useEffect(() => {
    if (!user || isSuperUser) return;

    const pathParts = location.pathname.split('/');
    const pageId = pathParts[pathParts.length - 1] || 'dashboard';

    // Ignore non-app layout and root paths
    if (!location.pathname.startsWith('/app') || location.pathname === '/app') return;

    if (!hasPagePermission(user, pageId)) {
      // Find the first allowed item
      const firstAllowedItem = currentNavItems.find(item => {
        if (item.path) {
          const id = item.id || (item.path === '/app' ? 'dashboard' : item.path.split('/').pop());
          return hasPagePermission(user, id);
        }
        if (item.children) {
          return item.children.some(child => {
            const id = child.id || child.path.split('/').pop();
            return hasPagePermission(user, id);
          });
        }
        return false;
      });

      if (firstAllowedItem) {
        if (firstAllowedItem.path) {
          navigate(firstAllowedItem.path);
        } else if (firstAllowedItem.children && firstAllowedItem.children.length > 0) {
          navigate(firstAllowedItem.children[0].path);
        }
      } else {
        // Fallback to POS if nothing else matches or is allowed
        navigate('/app/pos');
      }
    }
  }, [location.pathname, user, isSuperUser, navigate, currentNavItems]);

  let baseNavItems = [...currentNavItems];
  if (isGlobalAdmin) {
    baseNavItems.push({ id: 'global-admin', path: '/app/global-admin', label: 'Whole-App Admin', icon: ShieldCheck });
  }

  if (isGlobalAdmin && adminViewMode === 'global') {
    baseNavItems = [{ id: 'global-admin', path: '/app/global-admin', label: 'Whole-App Admin', icon: ShieldCheck }];
  }

  const filteredNavItems = baseNavItems.map(item => {
    const translatedLabel = t(item.id || item.label, item.label);
    // If it's a direct path item
    if (item.path) {
      const pageId = item.id || (item.path === '/app' ? 'dashboard' : item.path.split('/').pop());
      if (hasPagePermission(user, pageId)) return { ...item, label: translatedLabel };
      return null;
    }
    // If it has children
    if (item.children) {
      const filteredChildren = item.children.filter(child => {
        const childId = child.id || child.path.split('/').pop();
        return hasPagePermission(user, childId);
      }).map(child => ({
        ...child,
        label: t(child.id || child.label, child.label)
      }));
      if (filteredChildren.length > 0) {
        return { ...item, label: translatedLabel, children: filteredChildren };
      }
      return null;
    }
    return null;
  }).filter(Boolean);

  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(() => {
    return localStorage.getItem('isSidebarExpanded') !== 'false';
  });

  const toggleSidebar = () => {
    setIsSidebarExpanded(prev => {
      const next = !prev;
      localStorage.setItem('isSidebarExpanded', String(next));
      return next;
    });
  };

  // Starred / Favorite pages management
  const starredPaths = useFavoritesStore(s => s.paths);
  const toggleStarInStore = useFavoritesStore(s => s.toggle);

  const toggleStar = useCallback((path: string, e?: ReactMouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const nowStarred = toggleStarInStore(path);
    addToast(nowStarred ? 'Pinned to favorites' : 'Removed from favorites', 'info');
  }, [addToast, toggleStarInStore]);

  const allNavLinks = useMemo(() => {
    const links: { path: string; label: string; icon: any; id: string }[] = [];
    filteredNavItems.forEach((item: any) => {
      if (!item) return;
      if (item.path) {
        links.push({ path: item.path, label: item.label, icon: item.icon, id: item.id || item.path });
      }
      if (item.children) {
        item.children.forEach((child: any) => {
          if (child.path) {
            links.push({ path: child.path, label: child.label, icon: child.icon, id: child.id || child.path });
          }
        });
      }
    });
    return links;
  }, [filteredNavItems]);

  const starredItems = useMemo(() => {
    return starredPaths
      .map(p => allNavLinks.find(link => link.path === p))
      .filter(Boolean) as { path: string; label: string; icon: any; id: string }[];
  }, [starredPaths, allNavLinks]);

  const getSearchResults = () => {
    const results = [];
    const query = searchQuery.trim().toLowerCase();
    if (!query) return results;

    // 1. Pages/Navigation matching
    filteredNavItems.forEach((item: any) => {
      if (item.path) {
        if (item.label.toLowerCase().includes(query)) {
          results.push({
            id: `page-${item.id || item.path}`,
            type: 'page',
            label: item.label,
            subtitle: 'Navigation Module',
            path: item.path,
            category: 'Pages & Tools',
            icon: item.icon || Globe,
          });
        }
      }
      if (item.children) {
        item.children.forEach((child: any) => {
          if (child.label.toLowerCase().includes(query)) {
            results.push({
              id: `page-${child.id || child.path}`,
              type: 'page',
              label: child.label,
              subtitle: `Navigation > ${item.label}`,
              path: child.path,
              category: 'Pages & Tools',
              icon: child.icon || Globe,
            });
          }
        });
      }
    });

    // 2. Accounts matching (name or code)
    if (accounts) {
      accounts
        .filter(acc => acc.name.toLowerCase().includes(query) || acc.code.toLowerCase().includes(query))
        .slice(0, 10)
        .forEach(acc => {
          results.push({
            id: `account-${acc.id}`,
            type: 'account',
            label: acc.name,
            subtitle: `Account Code: ${acc.code} • Type: ${acc.type.toUpperCase()}`,
            path: '/app/finance/accounts',
            category: 'Chart of Accounts',
            icon: Database,
            badge: formatCurrency(acc.balance, tenant?.currency || 'PKR')
          });
        });
    }

    // 3. Products matching (name or sku or category)
    if (products) {
      products
        .filter(p => p.name.toLowerCase().includes(query) || p.sku.toLowerCase().includes(query) || (p.category && p.category.toLowerCase().includes(query)))
        .slice(0, 10)
        .forEach(p => {
          results.push({
            id: `product-${p.id}`,
            type: 'product',
            label: p.name,
            subtitle: `SKU: ${p.sku} • Category: ${p.category || 'General'}`,
            path: '/app/inventory',
            category: 'Products & Inventory',
            icon: Box,
            badge: `${p.stockLevel} in stock • ${formatCurrency(p.price, tenant?.currency || 'PKR')}`
          });
        });
    }

    // 4. Contacts matching (name, email, or phone)
    if (contacts) {
      contacts
        .filter(c => c.name.toLowerCase().includes(query) || (c.email && c.email.toLowerCase().includes(query)) || (c.phone && c.phone.includes(query)))
        .slice(0, 10)
        .forEach(c => {
          results.push({
            id: `contact-${c.id}`,
            type: 'contact',
            label: c.name,
            subtitle: `Partner Type: ${c.type.toUpperCase()} • ${c.email || 'No email'}`,
            path: c.type === 'customer' ? '/app/contacts/customers' : '/app/contacts/suppliers',
            category: 'Contacts & Partners',
            icon: Users,
            badge: `Balance: ${formatCurrency(c.balance, tenant?.currency || 'PKR')}`
          });
        });
    }

    // 5. Sales matching (invoiceNumber or customerName)
    if (sales) {
      sales
        .filter(s => s.invoiceNumber.toLowerCase().includes(query) || (s.customerName && s.customerName.toLowerCase().includes(query)))
        .slice(0, 10)
        .forEach(s => {
          results.push({
            id: `sale-${s.id}`,
            type: 'sale',
            label: `Invoice #${s.invoiceNumber}`,
            subtitle: `Customer: ${s.customerName || 'Walk-in'} • Status: ${s.paymentStatus.toUpperCase()}`,
            path: '/app/sales/invoices',
            category: 'Sales Transactions',
            icon: Receipt,
            badge: formatCurrency(s.totalAmount, s.currency || tenant?.currency || 'PKR')
          });
        });
    }

    return results;
  };

  const searchResults = getSearchResults();

  return (
    <div className="flex flex-col h-screen bg-bg-main text-text-main font-sans overflow-hidden">
      <StockAlertNotifier />
      <ShortcutManager />

      {/* Universal Command Palette */}
      <AnimatePresence>
        {isSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh] px-4"
          >
            <div className="absolute inset-0 bg-black/60" onClick={() => setIsSearchOpen(false)} />
            <motion.div
              initial={{ scale: 0.95, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 10 }}
              className="relative w-full max-w-xl bg-bg-card rounded-2xl shadow-2xl overflow-hidden border border-border-subtle"
            >
              <div className="flex items-center gap-3 px-6 py-5 border-b border-border-subtle">
                <Search className="w-5 h-5 text-text-muted" />
                <input
                  autoFocus
                  placeholder="Search ledger, pages, accounts, products, sales..."
                  className="flex-1 bg-transparent border-none outline-none text-[15px] font-medium text-text-main placeholder:text-text-muted/40"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      setActiveIndex(prev => (prev + 1) % Math.max(1, searchResults.length));
                    } else if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      setActiveIndex(prev => (prev - 1 + searchResults.length) % Math.max(1, searchResults.length));
                    } else if (e.key === 'Enter') {
                      e.preventDefault();
                      if (searchResults[activeIndex]) {
                        const item = searchResults[activeIndex];
                        navigate(item.path);
                        setIsSearchOpen(false);
                      }
                    }
                  }}
                />
                <div className="flex bg-bg-alt px-2 py-1 rounded text-[10px] font-bold text-text-muted gap-1 border border-border-subtle">
                  <Command className="w-2.5 h-2.5" /> K
                </div>
              </div>

              <div className="p-4 max-h-[400px] overflow-y-auto">
                {searchQuery.trim() === '' ? (
                  <>
                    <div className="mb-4">
                      <h4 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] px-3 mb-2">Quick Actions</h4>
                      <div className="space-y-1">
                        {[
                          { icon: Zap, label: 'POS Cash Register', path: '/app/pos' },
                          { icon: BookOpen, label: 'Journal Entry', path: '/app/finance/journal' },
                          { icon: Globe, label: 'Organization Settings', path: '/app/settings' },
                        ].map(act => (
                          <button
                            key={act.label}
                            onClick={() => { navigate(act.path); setIsSearchOpen(false); }}
                            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-bg-alt text-[13px] font-bold text-text-main transition-colors group text-left"
                          >
                            <div className="p-2 bg-bg-alt rounded-lg group-hover:bg-brand-primary group-hover:text-(--on-primary) transition-all">
                              <act.icon className="w-3.5 h-3.5" />
                            </div>
                            {act.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-[10px] font-bold text-text-muted uppercase tracking-[0.2em] px-3 mb-2">Accounting Modules</h4>
                      <div className="grid grid-cols-2 gap-2 p-1">
                        {filteredNavItems.flatMap(i => (i as any).children || []).slice(0, 8).map((child: any) => (
                          <button
                            key={child.label}
                            onClick={() => { navigate(child.path); setIsSearchOpen(false); }}
                            className="flex items-center gap-2 p-3 rounded-lg border border-border-subtle hover:border-brand-primary/40 hover:bg-bg-alt transition-all text-left"
                          >
                            <div className="w-1.5 h-1.5 rounded-full bg-brand-primary" />
                            <span className="text-[11.5px] font-bold text-text-muted group-hover:text-text-main">{child.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-4">
                    {searchResults.length === 0 ? (
                      <div className="py-12 text-center text-text-muted/60">
                        <Ghost className="w-10 h-10 mx-auto mb-3 opacity-20 animate-bounce" />
                        <p className="text-[12px] font-bold uppercase tracking-wider italic">No matches found for "{searchQuery}"</p>
                        <p className="text-[10px] text-text-muted/65 mt-1">Try searching for a different name, category, or code.</p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {searchResults.map((item, index) => {
                          const IconComp = item.icon || FileText;
                          const isActive = index === activeIndex;
                          return (
                            <button
                              key={item.id}
                              onMouseEnter={() => setActiveIndex(index)}
                              onClick={() => {
                                navigate(item.path);
                                setIsSearchOpen(false);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between p-3 rounded-xl transition-all text-left group border border-transparent",
                                isActive ? "bg-bg-alt border-border-subtle/50" : "hover:bg-bg-alt/30"
                              )}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <div className={cn(
                                  "p-2.5 rounded-xl transition-all shadow-sm",
                                  isActive ? "bg-brand-primary text-(--on-primary) scale-105" : "bg-bg-alt text-text-muted"
                                )}>
                                  <IconComp className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[12.5px] font-bold text-text-main group-hover:text-brand-primary transition-colors truncate">
                                      {item.label}
                                    </span>
                                    <span className="text-[9px] bg-bg-alt/80 text-text-muted border border-border-subtle/50 px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider">
                                      {item.category}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-text-muted font-bold truncate mt-0.5">
                                    {item.subtitle}
                                  </p>
                                </div>
                              </div>

                              {item.badge && (
                                <span className={cn(
                                  "text-[10.5px] font-mono font-bold px-2.5 py-1 rounded-lg border",
                                  isActive ? "bg-brand-primary/10 text-brand-primary border-brand-primary/20" : "bg-bg-alt/50 text-text-muted border-border-subtle/55"
                                )}>
                                  {item.badge}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="bg-bg-alt/50 px-6 py-3 border-t border-border-subtle flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold uppercase tracking-widest">
                    <span className="bg-bg-card border border-border-subtle px-1.5 py-0.5 rounded shadow-sm text-text-main italic">Enter</span> to select
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-text-muted font-bold uppercase tracking-widest">
                    <span className="bg-bg-card border border-border-subtle px-1.5 py-0.5 rounded shadow-sm text-text-main italic">ESC</span> to dismiss
                  </div>
                </div>
                <Command className="w-3.5 h-3.5 text-text-muted opacity-40" />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Navbar Header - Minimal, Sleek & Clean */}
      <header className="bg-bg-card/95 backdrop-blur-md border-b border-border-subtle sticky top-0 z-40 w-full select-none transition-colors">
        <div className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3">
          
          {/* Left: Sidebar Toggle & Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => {
                if (window.innerWidth >= 1024) {
                  toggleSidebar();
                } else {
                  setIsMobileMenuOpen(!isMobileMenuOpen);
                }
              }}
              aria-label="Toggle sidebar"
              className="w-7 h-7 rounded-full flex items-center justify-center bg-brand-primary text-white hover:bg-brand-bright transition-colors cursor-pointer shrink-0"
            >
              <Box className="w-4 h-4 text-white" />
            </button>

            <div 
              className="flex items-center gap-2 select-none cursor-pointer shrink-0" 
              onClick={() => navigate('/app')}
            >
              <Logo className="h-6.5 sm:h-7" />
            </div>
          </div>

          {/* Center: Global Search Button */}
          <div className="flex-1 max-w-sm hidden md:block">
            <button
              onClick={() => setIsSearchOpen(true)}
              className="w-full flex items-center justify-between bg-white hover:bg-white border border-border-subtle hover:border-brand-primary px-3 py-2 rounded-lg text-text-muted hover:text-text-main transition-all cursor-pointer text-xs font-medium shadow-2xs"
            >
              <span className="flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 text-text-muted shrink-0" />
                <span className="truncate">{t('header.search_placeholder', 'Search or Jump to...')}</span>
              </span>
              <kbd className="text-[10px] bg-bg-card border border-border-subtle px-1.5 py-0.5 rounded font-mono text-text-muted shrink-0 ml-2">⌘K</kbd>
            </button>
          </div>

          {/* Right: Minimal Quick Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {isGlobalAdmin && (
              <div className="hidden sm:flex items-center bg-bg-alt p-0.5 rounded-xl border border-border-subtle shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setAdminViewMode('global');
                    navigate('/app/global-admin');
                  }}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1.5 cursor-pointer",
                    adminViewMode === 'global'
                      ? "bg-brand-primary text-white shadow-xs"
                      : "text-text-muted hover:text-text-main"
                  )}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdminViewMode('ledger');
                    navigate('/app');
                  }}
                  className={cn(
                    "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all cursor-pointer",
                    adminViewMode === 'ledger'
                      ? "bg-bg-card text-brand-primary shadow-xs"
                      : "text-text-muted hover:text-text-main"
                  )}
                >
                  Store
                </button>
              </div>
            )}
            
            {/* Lock screen */}
            <button
              onClick={() => useLockStore.getState().lock()}
              className="w-9 h-9 rounded-lg flex items-center justify-center transition-colors cursor-pointer border border-border-subtle bg-white text-text-muted hover:text-brand-primary hover:border-brand-primary shrink-0"
              title="Lock screen"
              aria-label="Lock screen"
            >
              <Lock className="w-4 h-4" />
            </button>

            {/* Star / Favorite Current Page Button */}
            <button
              onClick={(e) => toggleStar(location.pathname, e)}
              className={cn(
                "w-9 h-9 rounded-xl flex items-center justify-center transition-all cursor-pointer border shrink-0",
                starredPaths.includes(location.pathname)
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-500 hover:bg-amber-500/20 shadow-2xs"
                  : "border-border-subtle/60 bg-bg-alt/50 text-text-muted hover:text-amber-500 hover:bg-bg-alt"
              )}
              title={starredPaths.includes(location.pathname) ? "Remove page from Favorites" : "Pin page to Favorites"}
              aria-label="Star page"
            >
              <Star className={cn("w-4 h-4 transition-transform", starredPaths.includes(location.pathname) && "fill-amber-400 text-amber-500 scale-105")} />
            </button>

            {/* Mobile Search Button */}
            <button
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search"
              className="md:hidden w-9 h-9 rounded-xl flex items-center justify-center text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors cursor-pointer border border-border-subtle/40 shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>

            {/* Language / Region Selector Button */}
            <button
              onClick={() => setShowTranslatorModal(true)}
              className="flex h-9 px-2 sm:px-2.5 rounded-xl transition-all cursor-pointer items-center gap-1 sm:gap-1.5 text-xs font-semibold border border-border-subtle/60 bg-bg-alt/50 text-text-main hover:bg-bg-alt shrink-0"
              title="International Language & Regional Settings"
            >
              <span className="text-sm leading-none">{currentLangObj?.flag || '🌐'}</span>
              <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider">
                {currentLangObj?.code || 'EN'}
              </span>
            </button>

            {/* Dark / Light Theme Toggle */}

            {/* Open in New Tab Link */}
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-9 h-9 rounded-xl items-center justify-center hover:bg-bg-alt transition-colors relative cursor-pointer text-text-muted hover:text-brand-primary border border-border-subtle/60 bg-bg-alt/50 shrink-0"
              title="Open App in New Tab"
              aria-label="Open App in New Tab"
            >
              <ExternalLink className="w-4 h-4" />
            </a>

            {/* Quick Barcode Scanner Button */}
            <button
              onClick={() => setShowBarcodeScanner(true)}
              className="hidden sm:flex w-9 h-9 rounded-xl items-center justify-center hover:bg-bg-alt transition-colors relative cursor-pointer text-text-muted hover:text-brand-primary border border-border-subtle/60 bg-bg-alt/50 shrink-0"
              title="Quick Barcode Scanner"
            >
              <ScanBarcode className="w-4 h-4" />
            </button>

            {/* Store & Team Chat */}
            <button
              onClick={() => setShowChatDrawer(true)}
              className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-bg-alt transition-colors relative cursor-pointer text-text-muted hover:text-brand-primary border border-border-subtle/60 bg-bg-alt/50 shrink-0"
              title="Store & Team Chat"
            >
              <MessageSquare className="w-4 h-4" />
              {unreadTotal > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 bg-brand-primary text-white text-[9px] font-bold rounded-full flex items-center justify-center shadow-xs">
                  {unreadTotal > 99 ? '99+' : unreadTotal}
                </span>
              )}
            </button>

            {/* Notifications Bell */}
            <div className="relative shrink-0">
              <button
                onClick={() => setShowNotifications(!showNotifications)}
                className="w-9 h-9 rounded-xl flex items-center justify-center hover:bg-bg-alt transition-colors relative cursor-pointer text-text-muted hover:text-text-main border border-border-subtle/60 bg-bg-alt/50"
                title="Notifications"
              >
                <Bell className="w-4 h-4 text-text-muted hover:text-text-main" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-brand-primary rounded-full" />
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      className="absolute right-0 mt-2 w-[340px] bg-bg-card border border-border-subtle shadow-xl rounded-2xl z-50 overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-border-subtle bg-bg-card flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs font-semibold text-text-main">{t('header.notifications', 'Notifications')}</h3>
                          {unreadCount > 0 && (
                            <span className="text-[10px] bg-brand-primary/10 text-brand-primary px-1.5 py-0.5 rounded-full font-medium">
                              {unreadCount} {t('common.new', 'new')}
                            </span>
                          )}
                        </div>
                        {notifications.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            {unreadCount > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (tenant?.id && user?.uid) markAllAsRead(tenant.id, user.uid);
                                }}
                                className="text-[11px] text-brand-primary hover:underline px-1.5 py-0.5 rounded font-medium cursor-pointer"
                              >
                                {t('header.mark_all_read', 'Mark all read')}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (tenant?.id) clearAllNotifications(tenant.id);
                              }}
                              className="text-[11px] text-text-muted hover:text-rose-500 px-1.5 py-0.5 rounded font-medium cursor-pointer"
                            >
                              {t('header.clear_all', 'Clear')}
                            </button>
                          </div>
                        )}
                      </div>
                      <div className="max-h-[340px] overflow-y-auto custom-scrollbar divide-y divide-border-subtle">
                        {notifications.length === 0 ? (
                          <div className="p-8 text-center text-text-muted">
                            <Bell className="w-6 h-6 mx-auto mb-2 opacity-30 text-text-muted" />
                            <p className="text-xs font-medium text-text-main">{t('header.no_notifications', 'No notifications')}</p>
                            <p className="text-[11px] text-text-muted mt-0.5">{t('header.all_caught_up', "You're all caught up!")}</p>
                          </div>
                        ) : (
                          notifications.map(n => {
                            const isUnread = !n.readBy?.includes(user?.uid || '');
                            return (
                              <div
                                key={n.id}
                                className={cn(
                                  "p-3 hover:bg-bg-alt/50 transition-colors flex items-start justify-between gap-3 group relative",
                                  isUnread && "bg-brand-primary/[0.03]"
                                )}
                              >
                                <div 
                                  className="flex-1 min-w-0 cursor-pointer"
                                  onClick={() => {
                                    if (tenant?.id && user?.uid && isUnread) {
                                      markAsRead(tenant.id, n.id, user.uid);
                                    }
                                  }}
                                >
                                  <div className="flex items-center justify-between gap-2 mb-0.5">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      {isUnread && (
                                        <span className="w-1.5 h-1.5 rounded-full bg-brand-primary shrink-0" />
                                      )}
                                      <p className={cn("text-xs truncate", isUnread ? "text-text-main font-semibold" : "text-text-muted")}>
                                        {n.title}
                                      </p>
                                    </div>
                                    <span className="text-[10px] text-text-muted font-mono shrink-0">
                                      {format(toDate(n.timestamp), 'HH:mm')}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-text-muted line-clamp-2 leading-tight">
                                    {n.message}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (tenant?.id) deleteNotification(tenant.id, n.id);
                                  }}
                                  className="opacity-0 group-hover:opacity-100 text-text-muted hover:text-rose-600 p-1 rounded-md transition-all shrink-0 cursor-pointer"
                                  title="Dismiss"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Avatar Dropdown Trigger */}
            <div className="relative flex items-center pl-2 ml-1 border-l border-border-subtle/60 shrink-0">
              <button
                onClick={() => setShowProfileMenu(!showProfileMenu)}
                className="flex items-center gap-2 hover:opacity-90 active:scale-95 transition-all text-left focus:outline-none cursor-pointer"
              >
                <div className="w-8 h-8 rounded-xl bg-brand-primary text-white flex items-center justify-center text-xs font-bold shadow-2xs">
                  {user?.name?.[0] || 'U'}
                </div>
              </button>

              <AnimatePresence>
                {showProfileMenu && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowProfileMenu(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.96 }}
                      className="absolute right-0 top-11 w-[260px] bg-bg-card border border-border-subtle shadow-2xl rounded-2xl z-50 overflow-hidden py-2"
                    >
                      {/* User & Store Details */}
                      <div className="px-4 py-2 border-b border-border-subtle mb-2">
                        <p className="text-xs font-bold text-text-main truncate">{user?.name || 'Store Manager'}</p>
                        <p className="text-[11px] text-text-muted truncate">{user?.email || 'admin@store.pk'}</p>
                        <div className="mt-2 flex items-center justify-between bg-bg-alt px-2 py-1 rounded-lg border border-border-subtle">
                          <span className="text-[10px] font-bold text-brand-primary uppercase tracking-wider truncate">{tenant?.name || 'V-Space'}</span>
                          <span className="flex items-center gap-1">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span className="text-[9px] font-semibold text-emerald-600 uppercase">{t('common.active', 'Active')}</span>
                          </span>
                        </div>
                      </div>

                      {/* Menu Tools */}
                      <div className="px-2 space-y-0.5">
                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            setShowGraphicsModal(true);
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Gauge className="w-3.5 h-3.5 text-text-muted" />
                            <span>Performance / Graphics</span>
                          </span>
                          <span className="text-[10px] text-brand-primary font-bold">{graphicsQuality}</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            setShowPresence(true);
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center justify-between cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <Users className="w-3.5 h-3.5 text-text-muted" />
                            <span>Online Team</span>
                          </span>
                          <span className="text-[9px] font-bold bg-emerald-500/10 text-emerald-600 px-1.5 py-0.5 rounded-full">{activeUsers.length} online</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            window.dispatchEvent(new CustomEvent('open-shortcut-help'));
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <Keyboard className="w-3.5 h-3.5 text-text-muted" />
                          <span>Keyboard Shortcuts</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            navigate('/app/setup');
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5 text-brand-primary" />
                          <span>Store Setup Wizard</span>
                        </button>
                      </div>

                      {/* Admin Toggle */}
                      {isGlobalAdmin && (
                        <div className="mt-2 px-2 border-t border-border-subtle pt-2">
                          <div className="bg-bg-alt p-0.5 rounded-lg border border-border-subtle flex">
                            <button
                              onClick={() => {
                                setAdminViewMode('global');
                                navigate('/app/global-admin');
                              }}
                              className={cn(
                                "flex-1 py-1 rounded text-[10px] font-bold uppercase transition-all text-center",
                                adminViewMode === 'global' ? "bg-bg-card text-brand-primary shadow-xs" : "text-text-muted hover:text-text-main"
                              )}
                            >
                              Admin
                            </button>
                            <button
                              onClick={() => {
                                setAdminViewMode('ledger');
                                navigate('/app');
                              }}
                              className={cn(
                                "flex-1 py-1 rounded text-[10px] font-bold uppercase transition-all text-center",
                                adminViewMode === 'ledger' ? "bg-bg-card text-brand-primary shadow-xs" : "text-text-muted hover:text-text-main"
                              )}
                            >
                              Store
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="border-t border-border-subtle my-2" />

                      {/* Navigation Links */}
                      <div className="px-2 space-y-0.5">
                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            navigate('/app/profile');
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <Users2 className="w-3.5 h-3.5 text-text-muted" />
                          <span>My Profile</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            navigate('/app/account-security');
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-text-muted" />
                          <span>Account security</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            navigate('/app/settings');
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-text-muted hover:text-text-main hover:bg-bg-alt transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <Settings className="w-3.5 h-3.5 text-text-muted" />
                          <span>Store Settings</span>
                        </button>

                        <button
                          onClick={() => {
                            setShowProfileMenu(false);
                            logout();
                          }}
                          className="w-full text-left px-3 py-1.5 rounded-lg text-xs font-medium text-rose-500 hover:bg-rose-500/10 transition-colors flex items-center gap-2 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </header>
      <VerifyBanner />
      <LockScreenGate />

      {/* Online Users List Dropdown Container */}
      <AnimatePresence>
        {showPresence && (
          <>
            <div className="fixed inset-0 z-[45]" onClick={() => setShowPresence(false)} />
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="absolute right-10 top-16 mt-2 w-[280px] bg-bg-card border border-border-subtle shadow-2xl rounded-2xl p-4 z-50 max-h-[350px] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle/40 mb-3">
                <span className="text-[12px] font-bold uppercase tracking-wider text-text-muted">Users Connected</span>
                <span className="inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </div>
              <div className="space-y-3">
                {activeUsers.map(u => (
                  <div key={u.uid} className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center text-[12px] font-bold uppercase">
                      {u.name?.[0]}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold text-text-main truncate leading-tight">{u.name}</p>
                      <p className="text-[11px] text-text-muted truncate mt-0.5 italic">Viewing: {u.currentPath?.replace('/app', '') || 'Overview'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Mobile Menu Slide-Out Navigation */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="fixed inset-0 bg-black/60 z-40 lg:hidden"
            />
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 220 }}
              className="fixed inset-y-0 left-0 w-[280px] bg-bg-card border-r border-border-subtle z-50 flex flex-col shadow-2xl lg:hidden"
            >
              {/* Brand Header */}
              <div className="p-6 border-b border-border-subtle/45 flex items-center justify-between">
                <Logo className="h-6.5" />
                <button
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="p-1 rounded-lg hover:bg-bg-alt text-text-muted hover:text-text-main transition-colors"
                >
                  <Box className="w-5 h-5" />
                </button>
              </div>

              {/* Navigation Menu Links */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {/* Mobile Starred / Favorites */}
                {starredItems.length > 0 && (
                  <div className="space-y-1 pb-3 mb-2 border-b border-border-subtle/50">
                    <p className="px-4 text-[11px] font-bold text-amber-500 uppercase tracking-wider flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                      <span>Favorites ({starredItems.length})</span>
                    </p>
                    <div className="space-y-1 pt-1">
                      {starredItems.map((item: any) => (
                        <div key={`mob-starred-${item.path}`} className="flex items-center justify-between">
                          <Link
                            to={item.path}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={cn(
                              "flex-1 flex items-center gap-3 px-4 py-2.5 rounded-xl text-[14px] font-semibold transition-all",
                              location.pathname === item.path
                                ? "bg-brand-primary/10 text-brand-primary font-bold"
                                : "text-text-main hover:bg-bg-alt/60"
                            )}
                          >
                            <item.icon className="w-4 h-4 text-brand-primary" />
                            <span>{item.label}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => toggleStar(item.path, e)}
                            className="p-2 text-amber-400 hover:text-amber-500"
                            title="Remove from favorites"
                          >
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {filteredNavItems.map((item: any) => {
                  return (
                    <div key={item.label} className="space-y-1">
                      {item.path ? (
                        <div className="flex items-center justify-between group rounded-xl hover:bg-bg-alt/40 transition-colors pr-2">
                          <Link
                            to={item.path}
                            onClick={() => setIsMobileMenuOpen(false)}
                            className={cn(
                              "flex-1 flex items-center gap-3 px-4 py-3 rounded-xl text-[14.5px] font-bold transition-all border border-transparent",
                              location.pathname === item.path
                                ? "bg-brand-primary/5 text-brand-primary font-bold border-l-4 border-l-brand-primary pl-3"
                                : "text-text-muted hover:text-text-main"
                            )}
                          >
                            <item.icon className="w-4 h-4" />
                            <span>{item.label}</span>
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => toggleStar(item.path, e)}
                            className="p-2 text-text-muted/40 hover:text-amber-500 transition-colors cursor-pointer rounded-lg"
                            title={starredPaths.includes(item.path) ? "Remove from favorites" : "Add to favorites"}
                          >
                            <Star className={cn("w-4 h-4", starredPaths.includes(item.path) ? "fill-amber-400 text-amber-500" : "text-text-muted/40")} />
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-1.5 pt-1">
                          <p className="px-4 text-[11px] font-bold text-text-muted uppercase tracking-wider">{item.label}</p>
                          <div className="space-y-0.5 border-l border-border-subtle pl-4 ml-4">
                            {item.children?.map((child: any) => (
                              <div key={child.path} className="flex items-center justify-between group rounded-xl hover:bg-bg-alt/40 transition-colors pr-2">
                                <Link
                                  to={child.path}
                                  onClick={() => setIsMobileMenuOpen(false)}
                                  className={cn(
                                    "flex-1 flex items-center gap-3 py-2 px-2 rounded-xl text-[14px] font-medium transition-all",
                                    location.pathname === child.path
                                      ? "text-brand-primary font-bold"
                                      : "text-text-muted hover:text-text-main"
                                  )}
                                >
                                  {child.icon ? (
                                    <child.icon className="w-3.5 h-3.5" />
                                  ) : (
                                    <div className="w-1 h-1 rounded-full bg-text-muted/60" />
                                  )}
                                  <span>{child.label}</span>
                                </Link>
                                <button
                                  type="button"
                                  onClick={(e) => toggleStar(child.path, e)}
                                  className="p-2 text-text-muted/40 hover:text-amber-500 transition-colors cursor-pointer rounded-lg"
                                  title={starredPaths.includes(child.path) ? "Remove from favorites" : "Add to favorites"}
                                >
                                  <Star className={cn("w-3.5 h-3.5", starredPaths.includes(child.path) ? "fill-amber-400 text-amber-500" : "text-text-muted/40")} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Mobile Quick Utility Actions */}
              <div className="px-4 py-2 border-t border-border-subtle/50 grid grid-cols-2 gap-2">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setShowTranslatorModal(true);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-bg-alt/70 text-text-main hover:bg-bg-alt border border-border-subtle"
                >
                  <span>{currentLangObj?.flag || '🌐'}</span>
                  <span>{currentLangObj?.code || 'EN'}</span>
                </button>
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    setShowBarcodeScanner(true);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold bg-bg-alt/70 text-text-main hover:bg-bg-alt border border-border-subtle"
                >
                  <ScanBarcode className="w-3.5 h-3.5" />
                  <span>Scanner</span>
                </button>
              </div>

              {/* Mobile Footer Sign Out */}
              <div className="p-4 border-t border-border-subtle/50">
                <button
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center justify-center gap-3 px-4 py-3 bg-red-50 hover:bg-red-100 text-red-600 transition-colors font-bold rounded-xl text-[14px]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t('header.sign_out', 'Sign Out')}</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Under Header Layout: Sidebar + Main Area */}
      <div className="flex-1 flex overflow-hidden">
        {/* Desktop Sidebar - minimal, white, clean and modern */}
        <aside className={cn(
          "hidden lg:flex flex-col bg-white text-slate-700 border-r border-slate-200/90 select-none h-full transition-all duration-300 shrink-0 relative overflow-x-hidden shadow-2xs",
          isSidebarExpanded ? "w-60" : "w-[68px]"
        )}>
          <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3 px-2 space-y-0.5 scrollbar-none">
            {/* Favorites */}
            {starredItems.length > 0 && (
              <div className="pb-2.5 mb-2.5 border-b border-slate-200/80 space-y-0.5">
                {isSidebarExpanded && (
                  <p className="px-3 pb-1 text-[13px] font-bold text-text-main">Favorites</p>
                )}
                {starredItems.map((item: any) => (
                  <SideRow
                    key={`starred-${item.path}`}
                    to={item.path}
                    label={item.label}
                    icon={item.icon}
                    active={location.pathname === item.path}
                    expanded={isSidebarExpanded}
                    starred
                    onStar={(e) => toggleStar(item.path, e)}
                  />
                ))}
              </div>
            )}

            {filteredNavItems.map((item: any) => {
              if (item.path) {
                const isNavActive =
                  location.pathname === item.path ||
                  (item.id === 'global-admin' && location.pathname === '/app' && adminViewMode === 'global');
                return (
                  <SideRow
                    key={item.id || item.label}
                    to={item.path}
                    label={item.label}
                    icon={item.icon}
                    active={isNavActive}
                    expanded={isSidebarExpanded}
                    starred={starredPaths.includes(item.path)}
                    onStar={(e) => toggleStar(item.path, e)}
                  />
                );
              }

              const isGroupOpen = !!expandedGroups[item.id];
              const hasActiveChild = item.children?.some((child: any) => location.pathname === child.path);
              const Icon = item.icon;

              return (
                <div key={item.id || item.label}>
                  <button
                    onClick={() => toggleGroup(item.id)}
                    title={item.label}
                    className={cn(
                      "w-full flex items-center h-10 rounded-lg text-[14px] font-medium transition-colors duration-150 cursor-pointer",
                      isSidebarExpanded ? "gap-3 px-3 justify-between" : "justify-center px-0 mx-1",
                      hasActiveChild 
                        ? "text-brand-primary font-semibold bg-brand-primary/10" 
                        : "text-slate-600 hover:text-brand-primary hover:bg-brand-primary/5"
                    )}
                  >
                    <span className={cn("flex items-center gap-3 min-w-0", !isSidebarExpanded && "justify-center w-full")}>
                      <Icon className={cn("w-4 h-4 shrink-0 transition-colors", hasActiveChild ? "text-brand-primary" : "text-slate-500")} />
                      {isSidebarExpanded && <span className="truncate">{item.label}</span>}
                    </span>
                    {isSidebarExpanded && (
                      <ChevronRight className={cn("w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform duration-200", isGroupOpen && "rotate-90")} />
                    )}
                  </button>

                  <AnimatePresence initial={false}>
                    {isSidebarExpanded && isGroupOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.18, ease: 'easeInOut' }}
                        className="overflow-hidden space-y-0.5 mt-0.5"
                      >
                        {item.children?.map((child: any) => (
                          <SideRow
                            key={child.path}
                            to={child.path}
                            label={child.label}
                            icon={child.icon}
                            active={location.pathname === child.path}
                            expanded={isSidebarExpanded}
                            starred={starredPaths.includes(child.path)}
                            onStar={(e) => toggleStar(child.path, e)}
                            indent
                          />
                        ))}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>

          {/* Collapse / expand */}
          <button
            onClick={toggleSidebar}
            aria-label={isSidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className="m-2 h-9 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-all cursor-pointer shadow-2xs"
          >
            <ChevronRight className={cn("w-4 h-4 transition-transform duration-300", isSidebarExpanded && "rotate-180")} />
          </button>
        </aside>

         {/* Main Page Area Container */}
        <main className={cn(
          "flex-1 flex flex-col min-w-0 w-full max-w-full bg-bg-main overflow-x-hidden",
          location.pathname.includes('/pos') ? "overflow-hidden" : "overflow-y-auto"
        )}>
          <div className={cn(
            "flex-1 bg-bg-main w-full max-w-full min-w-0 overflow-x-hidden",
            location.pathname.includes('/pos') && "h-full flex flex-col min-h-0 overflow-hidden"
          )}>
            <div className={cn(
              location.pathname.includes('/pos')
                ? "w-full max-w-full h-full p-2 sm:p-3 sm:px-4 relative flex flex-col min-h-0 overflow-x-hidden"
                : (location.pathname.includes('/inventory') || location.pathname.includes('/restaurant') || location.pathname.includes('/products') || location.pathname.includes('/sales') || location.pathname.includes('/purchases') || location.pathname.includes('/accounting') || location.pathname.includes('/finance') || location.pathname.includes('/services') || location.pathname.includes('/manufacturing') || location.pathname.includes('/bookings') || location.pathname.includes('/memberships') || location.pathname.includes('/realestate') || location.pathname.includes('/hr') || location.pathname.includes('/settings'))
                  ? "w-full max-w-full min-w-0 px-2.5 sm:px-6 lg:px-8 py-4 sm:py-6 relative overflow-x-hidden"
                  : "w-full max-w-7xl min-w-0 mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 relative overflow-x-hidden"
            )}>
              <Suspense fallback={<PageLoader />}>
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className={cn("w-full max-w-full min-w-0", location.pathname.includes('/pos') && "h-full flex flex-col min-h-0")}
                >
                  <Outlet />
                </motion.div>
              </Suspense>
            </div>
          </div>
        </main>
      </div>

      {/* Setup Wizard Overlay */}
      {isWizardOpen && (
        <SetupWizard
          onComplete={handleDismissWizard}
          onSkip={handleDismissWizard}
        />
      )}

      {/* Graphics & Speed Optimizer Modal */}
      <GraphicsOptimizerModal
        isOpen={showGraphicsModal}
        onClose={() => setShowGraphicsModal(false)}
      />

      {/* Quick Team & Store Chat Drawer */}
      <ChatDrawer
        isOpen={showChatDrawer}
        onClose={() => setShowChatDrawer(false)}
      />

      {/* System Translator & Regional Settings Modal */}
      <SystemTranslatorModal
        isOpen={showTranslatorModal}
        onClose={() => setShowTranslatorModal(false)}
      />

      {/* Universal Quick Barcode Scanner Modal */}
      <BarcodeScannerModal
        isOpen={showBarcodeScanner}
        onClose={() => setShowBarcodeScanner(false)}
        onScan={(code, prod) => {
          navigate('/app/barcode-scanner');
          setShowBarcodeScanner(false);
        }}
        title="Quick Barcode Scanner"
        subtitle="Press F2 anywhere to scan and inspect catalog items"
      />
    </div>
  );
}