import React from 'react';
import Logo from '../Logo';
import BgImage from '../BgImage';
import { useNavigate } from 'react-router-dom';

export default function LandingFooter() {
  const navigate = useNavigate();

  return (
    <footer className="border-t border-slate-200/80 bg-slate-100 py-12 text-xs text-slate-600 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-8">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 pb-10">
          
          {/* Brand Column */}
          <div className="col-span-2 space-y-3">
            <div
              className="flex items-center cursor-pointer select-none"
              onClick={() => navigate('/')}
            >
              <Logo className="h-7" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed max-w-xs">
              Modern commerce and financial accounting engine with automated GAAP balance sheets and real-time inventory.
            </p>
            <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
              <span>Cloud Multi-Tenant</span>
              <span>•</span>
              <span>SSL Encrypted</span>
              <span>•</span>
              <span>GAAP Compliant</span>
            </div>
          </div>

          {/* Product Column */}
          <div className="space-y-2.5">
            <p className="font-bold text-slate-900 uppercase text-[11px] tracking-wider font-mono">
              Product
            </p>
            <ul className="space-y-2">
              <li>
                <span onClick={() => navigate('/features')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  POS Checkout
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/features')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  WAC Inventory
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/features')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  General Ledger
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/features')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  Financial Reports
                </span>
              </li>
            </ul>
          </div>

          {/* Resources Column */}
          <div className="space-y-2.5">
            <p className="font-bold text-slate-900 uppercase text-[11px] tracking-wider font-mono">
              Resources
            </p>
            <ul className="space-y-2">
              <li>
                <span onClick={() => navigate('/resources')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  Excel Templates
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/how-it-works')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  How It Works
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/security')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  Security Center
                </span>
              </li>
            </ul>
          </div>

          {/* Company Column */}
          <div className="space-y-2.5">
            <p className="font-bold text-slate-900 uppercase text-[11px] tracking-wider font-mono">
              Company
            </p>
            <ul className="space-y-2">
              <li>
                <span onClick={() => navigate('/about')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  About Us
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/privacy')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  Privacy Policy
                </span>
              </li>
              <li>
                <span onClick={() => navigate('/terms')} className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer">
                  Terms of Service
                </span>
              </li>
            </ul>
          </div>

        </div>

        <div className="border-t border-slate-200/80 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs font-medium text-slate-500">
          <p>© 2026 Accufast Inc. All rights reserved.</p>
        
        </div>
      </div>
    </footer>
  );
}
