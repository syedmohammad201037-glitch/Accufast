import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertTriangle, HelpCircle, X } from 'lucide-react';
import { useUIStore } from '../store/useUIStore';

export const ConfirmModalContainer: React.FC = () => {
  const { confirmDialogState, closeConfirmDialog } = useUIStore();

  if (!confirmDialogState || !confirmDialogState.isOpen) return null;

  const { title, message, confirmText = 'Confirm', cancelText = 'Cancel', isDestructive } = confirmDialogState;

  return (
    <AnimatePresence>
      <div 
        id="confirm-dialog-backdrop"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
        onClick={() => closeConfirmDialog(false)}
      >
        <motion.div
          id="confirm-dialog-modal"
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.15 }}
          className="relative w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 p-6 overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-start gap-4">
            <div className={`p-2.5 rounded-full shrink-0 ${isDestructive ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'}`}>
              {isDestructive ? <AlertTriangle className="w-6 h-6" /> : <HelpCircle className="w-6 h-6" />}
            </div>
            
            <div className="flex-1 min-w-0">
              <h3 className="text-base font-semibold text-slate-900 leading-tight">
                {title || (isDestructive ? 'Action Required' : 'Confirm Action')}
              </h3>
              <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-wrap">
                {message}
              </p>
            </div>

            <button
              id="confirm-dialog-close-btn"
              onClick={() => closeConfirmDialog(false)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-6 flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              id="confirm-dialog-cancel-btn"
              type="button"
              onClick={() => closeConfirmDialog(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
            >
              {cancelText}
            </button>
            <button
              id="confirm-dialog-proceed-btn"
              type="button"
              onClick={() => closeConfirmDialog(true)}
              className={`px-4 py-2 text-sm font-medium text-white rounded-lg transition-colors shadow-xs ${
                isDestructive
                  ? 'bg-red-600 hover:bg-red-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              {confirmText}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
