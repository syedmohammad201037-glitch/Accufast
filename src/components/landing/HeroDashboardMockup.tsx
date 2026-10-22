import React from 'react';
import BgImage from '../BgImage';
import {
  LayoutDashboard,
  FileText,
  LineChart,
  FileSpreadsheet,
  Settings,
  Search,
  Plus,
  Download,
  Receipt,
  CheckCircle2,
  TrendingUp,
  MoreHorizontal
} from 'lucide-react';

export default function HeroDashboardMockup() {
  return (
    <div className="relative w-full max-w-5xl mx-auto select-none overflow-hidden sm:overflow-visible">
      {/* Floating Tag Top Right: Receipt Printed (hidden on small mobile to prevent overflow) */}
      <div className="hidden sm:flex absolute -top-4 right-4 sm:right-8 z-20 items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-xl">
        <div className="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center text-blue-600">
          <Receipt className="w-3.5 h-3.5" />
        </div>
        <div className="text-left leading-tight">
          <p className="text-[9px] font-bold tracking-wider uppercase text-slate-400">RECEIPT PRINTED</p>
          <p className="text-xs font-bold text-slate-800">INV-2026-8492</p>
        </div>
      </div>

      {/* Floating Tag Bottom Left: Trial Balance (hidden on small mobile to prevent overflow) */}
      <div className="hidden sm:flex absolute -bottom-4 left-4 sm:left-8 z-20 items-center gap-2.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 shadow-xl">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
        <div className="text-left leading-tight">
          <p className="text-[9px] font-bold tracking-wider uppercase text-slate-400">TRIAL BALANCE</p>
          <p className="text-xs font-bold text-emerald-600">Balanced to Rs 0.00</p>
        </div>
      </div>

      {/* Main Window Frame */}
      <div className="rounded-2xl sm:rounded-3xl border border-slate-200/80 bg-white shadow-2xl shadow-slate-200/50 overflow-hidden text-slate-800 transition-colors duration-200">
        
        {/* Mockup Internal Layout */}
        <div className="grid grid-cols-12 min-h-[580px] sm:min-h-[620px]">
          
          {/* Left Mini Sidebar */}
          <div className="hidden md:flex md:col-span-2 border-r border-slate-100 p-3.5 flex-col justify-between bg-slate-50/50">
            <div className="space-y-4">
              {/* Brand */}
              <div className="flex items-center gap-2 px-2 py-1">
                <div className="w-6 h-6 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold text-xs">
                  F
                </div>
                <span className="font-bold text-xs tracking-tight text-slate-900 font-display">FinHub</span>
              </div>

              {/* Navigation Items */}
              <nav className="space-y-1">
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg bg-blue-600/10 text-blue-600 text-xs font-semibold">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Dashboard</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium cursor-pointer transition-colors">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Invoices</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium cursor-pointer transition-colors">
                  <LineChart className="w-3.5 h-3.5" />
                  <span>Analytics</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium cursor-pointer transition-colors">
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Reports</span>
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-slate-500 hover:bg-slate-100 text-xs font-medium cursor-pointer transition-colors">
                  <Settings className="w-3.5 h-3.5" />
                  <span>Settings</span>
                </div>
              </nav>
            </div>

            {/* Bottom Profile */}
            <div className="pt-3 border-t border-slate-200/60 flex items-center gap-2 px-2">
              <div className="w-6 h-6 rounded-full bg-slate-200 overflow-hidden">
                <BgImage src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=100&q=80" alt="Alex R." className="w-full h-full" />
              </div>
              <div className="text-left text-[11px] leading-tight">
                <p className="font-semibold text-slate-800">Alex R.</p>
                <p className="text-[10px] text-slate-400">Store Admin</p>
              </div>
            </div>
          </div>

          {/* Main Dashboard Panel */}
          <div className="col-span-12 md:col-span-10 p-4 sm:p-6 space-y-5 bg-white">
            
            {/* Top Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base sm:text-lg text-slate-900">Dashboard</h3>
                <span className="text-[11px] font-medium text-slate-400 px-2 py-0.5 rounded-md bg-slate-100">
                  November 2023 ▾
                </span>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative hidden sm:block">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search..."
                    readOnly
                    className="pl-8 pr-3 py-1 text-xs rounded-lg border border-slate-200 bg-slate-50 text-slate-700 w-36"
                  />
                </div>
                <button className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold shadow-xs">
                  <Plus className="w-3 h-3" />
                  <span>Create Invoice</span>
                </button>
                <button className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs font-medium hover:bg-slate-50">
                  <Download className="w-3 h-3" />
                  <span className="hidden sm:inline">Export Data</span>
                </button>
              </div>
            </div>

            {/* 4 Metric Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              {/* Card 1 */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50">
                <p className="text-[11px] font-medium text-slate-500">Revenue this Month</p>
                <div className="flex items-baseline justify-between mt-1">
                  <p className="text-base sm:text-lg font-bold text-slate-900">$45,280.50</p>
                  <span className="text-[10px] font-bold text-emerald-600 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                    +12.3%
                  </span>
                </div>
              </div>

              {/* Card 2 */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50">
                <p className="text-[11px] font-medium text-slate-500">Outstanding Invoices</p>
                <div className="flex items-baseline justify-between mt-1">
                  <p className="text-base sm:text-lg font-bold text-slate-900">$18,450.00</p>
                  <span className="text-[10px] font-medium text-amber-600 bg-amber-500/10 px-1.5 py-0.5 rounded">
                    9 Pending
                  </span>
                </div>
              </div>

              {/* Card 3 */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50">
                <p className="text-[11px] font-medium text-slate-500">Net Profit</p>
                <div className="flex items-baseline justify-between mt-1">
                  <p className="text-base sm:text-lg font-bold text-slate-900">$21,110.15</p>
                  <span className="w-1.5 h-1.5 rounded-full bg-blue-500" />
                </div>
              </div>

              {/* Card 4 */}
              <div className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50">
                <p className="text-[11px] font-medium text-slate-500">Expense Overview</p>
                <div className="flex items-baseline justify-between mt-1">
                  <p className="text-base sm:text-lg font-bold text-slate-900">$24,170.35</p>
                  <span className="text-[10px] font-bold text-rose-500 bg-rose-500/10 px-1.5 py-0.5 rounded">
                    +4.8%
                  </span>
                </div>
              </div>
            </div>

            {/* Middle Section: Revenue vs Expenses Graph */}
            <div className="p-4 rounded-xl border border-slate-100 bg-slate-50/30">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-bold text-slate-800">Revenue vs Expenses</span>
                  <div className="flex items-center gap-3 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" /> Revenue
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-blue-500" /> Expenses
                    </span>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400">Nov 01 – Nov 30</span>
              </div>

              {/* SVG Line Graph */}
              <div className="w-full h-32 sm:h-36 relative">
                <svg className="w-full h-full overflow-visible" viewBox="0 0 700 120" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10B981" stopOpacity="0.2" />
                      <stop offset="100%" stopColor="#10B981" stopOpacity="0.0" />
                    </linearGradient>
                    <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.15" />
                      <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid lines */}
                  <line x1="0" y1="20" x2="700" y2="20" stroke="currentColor" className="text-slate-200/50" strokeDasharray="3 3" />
                  <line x1="0" y1="60" x2="700" y2="60" stroke="currentColor" className="text-slate-200/50" strokeDasharray="3 3" />
                  <line x1="0" y1="100" x2="700" y2="100" stroke="currentColor" className="text-slate-200/50" strokeDasharray="3 3" />

                  {/* Revenue Area & Line */}
                  <path
                    d="M 0,80 Q 70,55 140,65 T 280,35 T 420,50 T 560,25 T 700,40 L 700,120 L 0,120 Z"
                    fill="url(#revenueGrad)"
                  />
                  <path
                    d="M 0,80 Q 70,55 140,65 T 280,35 T 420,50 T 560,25 T 700,40"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {/* Expense Area & Line */}
                  <path
                    d="M 0,95 Q 70,85 140,90 T 280,75 T 420,80 T 560,65 T 700,70 L 700,120 L 0,120 Z"
                    fill="url(#expenseGrad)"
                  />
                  <path
                    d="M 0,95 Q 70,85 140,90 T 280,75 T 420,80 T 560,65 T 700,70"
                    fill="none"
                    stroke="#3B82F6"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  {/* Active Point on Revenue */}
                  <circle cx="560" cy="25" r="4.5" fill="#10B981" stroke="#ffffff" strokeWidth="2" />
                </svg>
                {/* Horizontal Date Ticks */}
                <div className="flex justify-between text-[9px] text-slate-400 pt-2 font-mono">
                  <span>Nov 01</span>
                  <span>Nov 05</span>
                  <span>Nov 09</span>
                  <span>Nov 13</span>
                  <span>Nov 17</span>
                  <span>Nov 22</span>
                  <span>Nov 26</span>
                  <span>Nov 30</span>
                </div>
              </div>
            </div>

            {/* Bottom Row: 3 Widgets (Invoice Overview, Expense Donut, Monthly Growth) */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              
              {/* Widget 1: Invoice Overview Table */}
              <div className="md:col-span-6 p-3.5 rounded-xl border border-slate-100 bg-slate-50/50">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-800">Invoice Overview</span>
                  <MoreHorizontal className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div className="w-full overflow-x-auto -mx-1 px-1">
                  <table className="w-full text-left text-[11px] min-w-[340px]">
                    <thead>
                      <tr className="text-slate-400 border-b border-slate-200/60">
                        <th className="pb-1.5 font-medium">Invoice #</th>
                        <th className="pb-1.5 font-medium">Client</th>
                        <th className="pb-1.5 font-medium">Date</th>
                        <th className="pb-1.5 font-medium">Amount</th>
                        <th className="pb-1.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-[10px]">
                      <tr>
                        <td className="py-2 text-slate-700 font-semibold">INV-0125</td>
                        <td className="py-2 font-sans text-slate-600">Acme Corp</td>
                        <td className="py-2 text-slate-400">Nov 29</td>
                        <td className="py-2 font-semibold text-slate-800">$4,500.00</td>
                        <td className="py-2">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/10 text-emerald-600">
                            Paid
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 text-slate-700 font-semibold">INV-0126</td>
                        <td className="py-2 font-sans text-slate-600">Acme Corp</td>
                        <td className="py-2 text-slate-400">Nov 29</td>
                        <td className="py-2 font-semibold text-slate-800">$4,500.00</td>
                        <td className="py-2">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/10 text-amber-600">
                            Pending
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 text-slate-700 font-semibold">INV-0127</td>
                        <td className="py-2 font-sans text-slate-600">Acme Corp</td>
                        <td className="py-2 text-slate-400">Nov 29</td>
                        <td className="py-2 font-semibold text-slate-800">$4,500.00</td>
                        <td className="py-2">
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/10 text-rose-500">
                            Overdue
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Widget 2: Expense Breakdown Donut */}
              <div className="md:col-span-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex flex-col justify-between">
                <span className="text-xs font-bold text-slate-800 mb-2">Expense Breakdown</span>
                <div className="flex items-center justify-center py-2">
                  <div className="relative w-20 h-20 flex items-center justify-center">
                    <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                      <circle cx="18" cy="18" r="14" fill="none" stroke="#2563EB" strokeWidth="4.5" strokeDasharray="40 100" />
                      <circle cx="18" cy="18" r="14" fill="none" stroke="#10B981" strokeWidth="4.5" strokeDasharray="25 100" strokeDashoffset="-40" />
                      <circle cx="18" cy="18" r="14" fill="none" stroke="#F59E0B" strokeWidth="4.5" strokeDasharray="20 100" strokeDashoffset="-65" />
                      <circle cx="18" cy="18" r="14" fill="none" stroke="#EC4899" strokeWidth="4.5" strokeDasharray="15 100" strokeDashoffset="-85" />
                    </svg>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9px] text-slate-500 pt-1">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600" /> Staff
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> Software
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> Marketing
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-pink-500" /> Ops
                  </div>
                </div>
              </div>

              {/* Widget 3: Monthly Growth Bars */}
              <div className="md:col-span-3 p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex flex-col justify-between">
                <span className="text-xs font-bold text-slate-800 mb-2">Monthly Growth</span>
                <div className="flex items-end justify-between h-20 px-2 pt-2">
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-500/40 h-8" />
                    <span className="text-[9px] text-slate-400">Jan</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-500/50 h-10" />
                    <span className="text-[9px] text-slate-400">Feb</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-500/60 h-12" />
                    <span className="text-[9px] text-slate-400">Mar</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-500/70 h-14" />
                    <span className="text-[9px] text-slate-400">Apr</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-500/80 h-16" />
                    <span className="text-[9px] text-slate-400">May</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-3 rounded-t bg-blue-600 h-18 shadow-xs" />
                    <span className="text-[9px] font-bold text-blue-600">Nov</span>
                  </div>
                </div>
                <div className="text-center text-[10px] font-semibold text-emerald-600 pt-1">
                  ▲ +28% Q4 Expansion
                </div>
              </div>

            </div>

          </div>

        </div>

      </div>
    </div>
  );
}
