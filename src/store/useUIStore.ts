import { create } from 'zustand';
import { generateSecureId } from '../lib/utils';

export interface Toast {
  id: string;
  message: string;
  type: 'error' | 'success' | 'info';
  action?: {
    label: string;
    onClick: () => void;
  };
}

export interface ConfirmDialogOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  isDestructive?: boolean;
}

interface ConfirmDialogState extends ConfirmDialogOptions {
  isOpen: boolean;
  resolve: (value: boolean) => void;
}

interface UIState {
  toasts: Toast[];
  addToast: (message: string, type?: 'error' | 'success' | 'info', action?: { label: string, onClick: () => void }) => void;
  removeToast: (id: string) => void;
  confirmDialogState: ConfirmDialogState | null;
  showConfirmDialog: (options: ConfirmDialogOptions) => Promise<boolean>;
  closeConfirmDialog: (result: boolean) => void;
}

export const useUIStore = create<UIState>((set) => ({
  toasts: [],
  addToast: (message, type = 'info', action) => {
    const id = generateSecureId(8);
    set((state) => ({
      toasts: [...state.toasts, { id, message, type, action }]
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id)
      }));
    }, 8000); // Longer duration for actions
  },
  removeToast: (id) => set((state) => ({
    toasts: state.toasts.filter((t) => t.id !== id)
  })),

  confirmDialogState: null,
  showConfirmDialog: (options: ConfirmDialogOptions) => {
    return new Promise<boolean>((resolve) => {
      set({
        confirmDialogState: {
          ...options,
          isOpen: true,
          resolve
        }
      });
    });
  },
  closeConfirmDialog: (result: boolean) => {
    set((state) => {
      if (state.confirmDialogState?.resolve) {
        state.confirmDialogState.resolve(result);
      }
      return { confirmDialogState: null };
    });
  }
}));

/**
 * Universal async confirmation dialog replacement for window.confirm()
 */
export async function confirmAction(
  message: string, 
  title?: string, 
  isDestructive: boolean = false
): Promise<boolean> {
  return useUIStore.getState().showConfirmDialog({
    message,
    title: title || 'Confirmation',
    isDestructive,
    confirmText: isDestructive ? 'Confirm & Proceed' : 'Confirm',
    cancelText: 'Cancel'
  });
}

/**
 * Universal non-blocking notification replacement for window.alert()
 */
export function showAlert(message: string, type: 'error' | 'info' | 'success' = 'info'): void {
  useUIStore.getState().addToast(message, type);
}
