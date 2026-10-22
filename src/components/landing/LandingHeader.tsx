import React, { useState, useEffect } from 'react';
import Logo from '../Logo';
import BgImage from '../BgImage';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sun,
  Moon,
  ArrowRight,
  Menu,
  X,
  LogIn
} from 'lucide-react';
import { NAV_LINKS } from './landingData';

interface LandingHeaderProps {
  theme: string;
  toggleDarkMode: () => void;
  onOpenDemo: () => void;
}

export default function LandingHeader({
  theme,
  toggleDarkMode,
  onOpenDemo,
}: LandingHeaderProps) {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 10);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-50 w-full transition-all duration-200 ${
        scrolled
          ? 'bg-[#FAFAFA]/90 backdrop-blur-md border-b border-slate-200/90 shadow-xs py-2.5'
          : 'bg-[#FAFAFA]/75 backdrop-blur-sm border-b border-transparent py-3'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-8 flex items-center justify-between gap-4">
        
        {/* Left: Brand Identity */}
        <div
          className="flex items-center cursor-pointer select-none shrink-0"
          onClick={() => navigate('/')}
        >
          <Logo className="h-7 sm:h-8" />
        </div>

        {/* Center: Clean Minimal Navigation Links */}
        <nav className="hidden md:flex items-center gap-6 text-[13px] font-medium text-slate-600">
          {NAV_LINKS.map((link) => (
            <button
              key={link.label}
              onClick={() => navigate(link.path)}
              className="hover:text-blue-600 transition-colors duration-150 cursor-pointer"
            >
              {link.label}
            </button>
          ))}
        </nav>

        {/* Right: Minimal Actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          
          {/* Dark / Light Toggle */}

          {/* Log In Link */}
          <button
            onClick={() => navigate('/auth')}
            className="hidden sm:inline-flex text-[13px] font-medium text-slate-700 hover:text-blue-600 px-2.5 py-1.5 transition-colors cursor-pointer"
          >
            Log in
          </button>

          {/* Book Demo (Desktop) */}
          <button
            onClick={onOpenDemo}
            className="hidden lg:inline-flex text-[13px] font-medium text-slate-700 hover:text-blue-600 border border-slate-200 bg-white rounded-lg px-3 py-1.5 transition-colors cursor-pointer shadow-xs"
          >
            Book demo
          </button>

          {/* Primary CTA */}
          <button
            onClick={() => navigate('/auth')}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-xs sm:text-[13px] font-semibold px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-lg transition-all shadow-xs cursor-pointer"
          >
            <span>Get Started</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {/* Mobile Menu Hamburger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Dropdown Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="md:hidden w-full overflow-hidden bg-white border-b border-slate-200 shadow-lg"
          >
            <div className="px-4 py-3 space-y-1">
              {NAV_LINKS.map((link) => (
                <button
                  key={link.label}
                  onClick={() => {
                    navigate(link.path);
                    setMobileMenuOpen(false);
                  }}
                  className="w-full text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  {link.label}
                </button>
              ))}

              <div className="pt-3 mt-2 border-t border-slate-200 flex flex-col gap-2">
                <button
                  onClick={() => {
                    navigate('/auth');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 flex items-center justify-center gap-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Log in</span>
                </button>

                <button
                  onClick={() => {
                    onOpenDemo();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Book a demo
                </button>

                <button
                  onClick={() => {
                    navigate('/auth');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors cursor-pointer"
                >
                  Get Started Free
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
