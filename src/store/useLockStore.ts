import { create } from 'zustand';

const KEY = 'accufast.locked';
const MIN_KEY = 'accufast.autoLockMin';

interface LockState {
  locked: boolean;
  lock: () => void;
  unlock: () => void;
}

export const useLockStore = create<LockState>((set) => ({
  locked: typeof sessionStorage !== 'undefined' && sessionStorage.getItem(KEY) === '1',
  lock: () => { try { sessionStorage.setItem(KEY, '1'); } catch { /* ignore */ } set({ locked: true }); },
  unlock: () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } set({ locked: false }); },
}));

export const getAutoLockMinutes = (): number => {
  try { return Math.max(0, Number(localStorage.getItem(MIN_KEY)) || 0); } catch { return 0; }
};
export const setAutoLockMinutes = (m: number) => {
  try { localStorage.setItem(MIN_KEY, String(m)); } catch { /* ignore */ }
  window.dispatchEvent(new Event('accufast:autolock'));
};
