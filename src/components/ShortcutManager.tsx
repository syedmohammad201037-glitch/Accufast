import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Keyboard, 
  Search, 
  X, 
  LayoutDashboard, 
  ShoppingCart, 
  Receipt, 
  CreditCard, 
  DollarSign, 
  Database, 
  Box, 
  BookOpen, 
  Sun, 
  Moon, 
  HelpCircle,
  Sparkles
} from 'lucide-react';
import { useAuthStore } from '../store/useAuthStore';
import { useUIStore } from '../store/useUIStore';
import { useDarkMode } from '../hooks/useDarkMode';

interface Shortcut {
  keys: string[];
  label: string;
  description: string;
  category: 'Navigation' | 'Actions' | 'System';
  icon: React.ComponentType<any>;
  path?: string;
  pageId?: string; // used for AuthGuard page permission checks
  action?: (ctx: { toggleTheme: () => void, addToast: any }) => void;
}

export default function ShortcutManager() {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const { addToast } = useUIStore();
  const { isDark, toggle: toggleTheme } = useDarkMode();
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const isSuperUser = true; // Always true to bypass page control as per user request
  const allowedPages = undefined;

  // Verify if a user has access to a specific pageId
  const hasPageAccess = useCallback((pageId?: string) => {
    if (!pageId) return true;
    if (isSuperUser) return true;
    if (!allowedPages) return true;
    return allowedPages.includes(pageId);
  }, [isSuperUser, allowedPages]);

  // Define shortcut definitions
  const shortcuts: Shortcut[] = useMemo(() => [
    {
      keys: ['Alt', 'D'],
      label: 'Dashboard Overview',
      description: 'Navigate to the main financial overview and dashboard',
      category: 'Navigation',
      icon: LayoutDashboard,
      path: '/app',
      pageId: 'dashboard'
    },
    {
      keys: ['Alt', 'P'],
      label: 'Point of Sale (POS)',
      description: 'Open the sales checkout cash register register',
      category: 'Navigation',
      icon: ShoppingCart,
      path: '/app/pos',
      pageId: 'pos'
    },
    {
      keys: ['Alt', 'I'],
      label: 'Invoices Screen',
      description: 'Create and view client invoices',
      category: 'Navigation',
      icon: Receipt,
      path: '/app/sales/invoices',
      pageId: 'invoices'
    },
    {
      keys: ['Alt', 'B'],
      label: 'Vendor Bills',
      description: 'Record purchase bills and inventory intake',
      category: 'Navigation',
      icon: CreditCard,
      path: '/app/purchases/bills',
      pageId: 'bills'
    },
    {
      keys: ['Alt', 'E'],
      label: 'Record Expense',
      description: 'Record business expenditures and petty cash outlays',
      category: 'Navigation',
      icon: DollarSign,
      path: '/app/finance/expenses',
      pageId: 'expenses'
    },
    {
      keys: ['Alt', 'A'],
      label: 'Chart of Accounts',
      description: 'View ledger structural accounts and current balances',
      category: 'Navigation',
      icon: Database,
      path: '/app/finance/accounts',
      pageId: 'accounts'
    },
    {
      keys: ['Alt', 'V'],
      label: 'Products & Inventory',
      description: 'Manage inventory items, valuations, and service catalogs',
      category: 'Navigation',
      icon: Box,
      path: '/app/inventory',
      pageId: 'inventory'
    },
    {
      keys: ['Alt', 'K'],
      label: 'Journal Entries',
      description: 'Perform and review double-entry journal transactions',
      category: 'Navigation',
      icon: BookOpen,
      path: '/app/finance/journal',
      pageId: 'journal'
    },

    {
      keys: ['Ctrl', 'K'],
      label: 'Command Palette',
      description: 'Search accounts, general ledger, and access pages directly',
      category: 'System',
      icon: Search
    },
    {
      keys: ['?'],
      label: 'Shortcut Shortcuts Manual',
      description: 'Toggle this interactive shortcuts guide dialog',
      category: 'System',
      icon: HelpCircle,
      action: () => setIsOpen(prev => !prev)
    }
  ], [isDark]);

  // Handle global shortcut key listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check if user is inside a form control or editable element
      const activeEl = document.activeElement;
      const isTyping = activeEl && (
        activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.hasAttribute('contenteditable') ||
        (activeEl as HTMLElement).isContentEditable
      );

      // If user presses Escape, close the help modal if it's open
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
        e.preventDefault();
        return;
      }

      // Check for '?' key to open the help modal (only when not typing)
      if (e.key === '?' && !isTyping) {
        setIsOpen(prev => !prev);
        e.preventDefault();
        return;
      }

      // If the key pressed is a modifier itself, ignore it to prevent triggering on sole Alt presses
      if (e.key === 'Alt' || e.key === 'Control' || e.key === 'Shift' || e.key === 'Meta') {
        return;
      }

      // If typing, we ignore Alt-based navigation shortcuts so we do not interfere with typing.
      // But we let Alt combinations run if the user holds Alt. Let's process Alt key.
      const isAltPressed = e.altKey;
      if (!isAltPressed) return;

      const keyChar = e.key.toUpperCase();

      // Find if there is an Alt + key combination (excluding matching 'Alt' as the character)
      const match = shortcuts.find(s => 
        s.keys.includes('Alt') && 
        s.keys.some(k => k.toUpperCase() !== 'ALT' && k.toUpperCase() === keyChar)
      );

      if (match) {
        e.preventDefault();
        
        // Check Page permissions
        if (match.pageId && !hasPageAccess(match.pageId)) {
          addToast('Access Denied: Insufficient privilege level', 'error');
          return;
        }

        // Execute action if exists, else navigate
        if (match.action) {
          match.action({ toggleTheme, addToast });
        } else if (match.path) {
          navigate(match.path);
          addToast(`Navigated to ${match.label}`, 'success');
          setIsOpen(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, shortcuts, navigate, toggleTheme, addToast, hasPageAccess]);

  // Listen to custom 'open-shortcut-help' event to support header button
  useEffect(() => {
    const handleOpenHelp = () => setIsOpen(true);
    window.addEventListener('open-shortcut-help', handleOpenHelp);
    return () => window.removeEventListener('open-shortcut-help', handleOpenHelp);
  }, []);

  // Filter shortcuts based on query
  const filteredShortcuts = useMemo(() => {
    if (!searchQuery) return shortcuts;
    const query = searchQuery.toLowerCase();
    return shortcuts.filter(s => 
      s.label.toLowerCase().includes(query) || 
      s.description.toLowerCase().includes(query) ||
      s.category.toLowerCase().includes(query)
    );
  }, [searchQuery, shortcuts]);

  // Group shortcuts by category
  const categories = useMemo(() => {
    const groups: Record<string, Shortcut[]> = {};
    filteredShortcuts.forEach(s => {
      if (!groups[s.category]) {
        groups[s.category] = [];
      }
      groups[s.category].push(s);
    });
    return groups;
  }, [filteredShortcuts]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
          {/* Backdrop blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsOpen(false)}
            className="absolute inset-0 bg-neutral-950/80 backdrop-blur-md"
          />

          {/* Modal Container */}
          <motion.div
            initial={{ scale: 0.95, y: 15, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.95, y: 15, opacity: 0 }}
            transition={{ type: 'spring', duration: 0.5 }}
            className="relative w-full max-w-2xl bg-bg-card border-2 border-border-subtle/80 rounded-[28px] shadow-2xl overflow-hidden font-sans text-text-main flex flex-col max-h-[85vh]"
          >
            {/* Header */}
            <div className="px-8 py-6 border-b border-border-subtle flex items-center justify-between bg-bg-alt/30">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-brand-primary/10 rounded-xl text-brand-primary">
                  <Keyboard className="w-5 h-5 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-bold uppercase tracking-[0.15em] text-text-main leading-tight flex items-center gap-2">
                    Keyboard Shortcuts Guide
                  </h3>
                  <p className="text-[11px] text-text-muted font-medium mt-1">Accelerate your workflow with system hotkeys</p>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-2 hover:bg-bg-alt rounded-full transition-all text-text-muted hover:text-text-main active:scale-95"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search/Filter Bar */}
            <div className="px-8 py-4 border-b border-border-subtle bg-bg-card flex items-center gap-3">
              <Search className="w-4 h-4 text-text-muted" />
              <input
                type="text"
                placeholder="Filter commands or shortcuts..."
                className="flex-1 bg-transparent border-none outline-none text-[13px] font-bold text-text-main placeholder:text-text-muted/40 focus:ring-0"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                autoFocus
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="text-[10px] uppercase font-bold tracking-widest text-brand-primary hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Shortcuts Bento list */}
            <div className="flex-1 overflow-y-auto px-8 py-6 space-y-6 scrollbar-thin">
              {Object.keys(categories).length === 0 ? (
                <div className="py-12 text-center text-text-muted/60">
                  <HelpCircle className="w-10 h-10 mx-auto mb-4 opacity-20 text-brand-primary animate-bounce" />
                  <p className="text-[12px] font-bold uppercase tracking-widest italic">No shortcuts match your filter</p>
                </div>
              ) : (
                Object.entries(categories).map(([category, items]) => (
                  <div key={category} className="space-y-3">
                    <h4 className="text-[10.5px] font-bold text-brand-primary uppercase tracking-[0.2em] px-1">
                      {category}
                    </h4>
                    <div className="grid gap-2">
                      {items.map((shortcut) => {
                        const Icon = shortcut.icon;
                        const allowed = hasPageAccess(shortcut.pageId);

                        return (
                          <div
                            key={shortcut.label}
                            onClick={() => {
                              if (!allowed) return;
                              if (shortcut.action) {
                                shortcut.action({ toggleTheme, addToast });
                              } else if (shortcut.path) {
                                navigate(shortcut.path);
                                addToast(`Navigated to ${shortcut.label}`, 'success');
                                setIsOpen(false);
                              }
                            }}
                            className={`flex items-center justify-between p-3.5 rounded-2xl border transition-all group ${
                              allowed 
                                ? 'bg-bg-alt/40 border-border-subtle/40 hover:bg-bg-alt hover:border-brand-primary/30 cursor-pointer' 
                                : 'opacity-40 bg-bg-alt/10 border-transparent cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className={`p-2 rounded-xl transition-all ${
                                allowed 
                                  ? 'bg-bg-card group-hover:bg-brand-primary group-hover:text-bg-main text-text-muted' 
                                  : 'bg-transparent text-text-muted'
                              }`}>
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-[12.5px] font-bold text-text-main tracking-tight flex items-center gap-2">
                                  {shortcut.label}
                                  {!allowed && (
                                    <span className="text-[8px] uppercase tracking-wider font-bold bg-rose-500/15 text-rose-500 border border-rose-500/25 px-1.5 py-0.5 rounded-full">
                                      Locked
                                    </span>
                                  )}
                                </p>
                                <p className="text-[11px] text-text-muted leading-tight font-medium mt-0.5 truncate max-w-[340px]">
                                  {shortcut.description}
                                </p>
                              </div>
                            </div>

                            {/* Hotkey tag rendering */}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {shortcut.keys.map((key, kIdx) => (
                                <React.Fragment key={key}>
                                  {kIdx > 0 && <span className="text-[10px] text-text-muted font-bold">+</span>}
                                  <kbd className="min-w-[24px] h-6 flex items-center justify-center bg-bg-card border border-border-subtle rounded-md px-2 text-[10px] font-mono font-normal text-text-main shadow-xs tracking-wide">
                                    {key === 'Alt' ? '⌥ Alt' : key === 'Ctrl' ? '⌃ Ctrl' : key}
                                  </kbd>
                                </React.Fragment>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer tips */}
            <div className="bg-bg-alt/50 px-8 py-4 border-t border-border-subtle flex items-center justify-between">
              <div className="flex items-center gap-5 text-[10px] text-text-muted font-bold uppercase tracking-widest">
                <div className="flex items-center gap-1.5">
                  <span className="bg-bg-card border border-border-subtle px-1.5 py-0.5 rounded-md shadow-sm text-text-main font-mono">?</span> Help Guide
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="bg-bg-card border border-border-subtle px-1.5 py-0.5 rounded-md shadow-sm text-text-main font-mono">ESC</span> Dismiss
                </div>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-brand-primary font-bold uppercase tracking-widest italic">
                <Sparkles className="w-3.5 h-3.5 text-brand-primary" />
                <span>AccuFast Hotkeys</span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
