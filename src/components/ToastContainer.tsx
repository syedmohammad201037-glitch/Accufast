import React from 'react';
import { useUIStore } from '../store/useUIStore';
import { motion, AnimatePresence } from 'motion/react';
import { X, AlertCircle, CheckCircle2, Info } from 'lucide-react';

export default function ToastContainer() {
  const { toasts, removeToast } = useUIStore();

  return (
    <div className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-3 pointer-events-none">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => (
          <motion.div
            key={toast.id}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
            className="pointer-events-auto"
          >
            <div className={`
              min-w-[320px] max-w-md p-4 rounded-xl shadow-2xl border flex items-start gap-3
              ${toast.type === 'error' ? 'bg-red-500/10 border-red-500/25 text-red-500' : 
                toast.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-500' : 
                'bg-brand-primary border-brand-accent text-white shadow-lg'}
            `}>
              <div className="mt-0.5">
                {toast.type === 'error' && <AlertCircle className="w-5 h-5" />}
                {toast.type === 'success' && <CheckCircle2 className="w-5 h-5" />}
                {toast.type === 'info' && <Info className="w-5 h-5" />}
              </div>
              
              <div className="flex-1">
                <p className="text-sm font-bold leading-tight">{toast.message}</p>
                {toast.action && (
                  <button
                    onClick={() => {
                      toast.action?.onClick();
                      removeToast(toast.id);
                    }}
                    className="mt-2 text-[10px] font-bold uppercase tracking-widest bg-white/20 hover:bg-white/30 px-3 py-1 rounded transition-colors"
                  >
                    {toast.action.label}
                  </button>
                )}
              </div>

              <button 
                onClick={() => removeToast(toast.id)}
                className="opacity-60 hover:opacity-100 transition-opacity"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
