import { create } from 'zustand';

/**
 * Starred / favourite pages. Stored as a plain JSON array in localStorage under
 * 'accufast_starred_pages' and protected from logout/reset purges (see storage-cleanup.ts),
 * so favourites stay exactly as the user left them until they change them.
 */
const KEY = 'accufast_starred_pages';
const DEFAULTS = ['/app', '/app/pos', '/app/sales/invoices', '/app/accounting/receivables'];

function load(): string[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed.filter(p => typeof p === 'string');
    }
  } catch { /* fall through to defaults */ }
  return DEFAULTS;
}

function save(paths: string[]) {
  try { localStorage.setItem(KEY, JSON.stringify(paths)); } catch { /* storage full / blocked */ }
}

interface FavoritesState {
  paths: string[];
  toggle: (path: string) => boolean; // returns true when the page is now starred
}

export const useFavoritesStore = create<FavoritesState>((set, get) => ({
  paths: load(),
  toggle: (path) => {
    const current = get().paths;
    const isStarred = current.includes(path);
    const next = isStarred ? current.filter(p => p !== path) : [...current, path];
    save(next);
    set({ paths: next });
    return !isStarred;
  },
}));

// Keep several open tabs in sync
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) useFavoritesStore.setState({ paths: load() });
  });
}
