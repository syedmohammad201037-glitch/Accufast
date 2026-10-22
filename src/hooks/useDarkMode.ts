import { useEffect } from 'react';

/**
 * Dark mode has been removed: the app is always light.
 * This hook is kept as a no-op shim so existing imports keep compiling.
 */
export function useDarkMode() {
  useEffect(() => {
    document.documentElement.classList.remove('dark');
    try { localStorage.removeItem('theme'); } catch { /* ignore */ }

    // Keep the browser tab favicon in sync with the brand icon
    const faviconHref = '/brand/favicon.png';
    const existingFavicon = document.getElementById('favicon-link') as HTMLLinkElement | null;
    if (existingFavicon) existingFavicon.href = faviconHref;
  }, []);

  return {
    isDark: false,
    toggle: () => {},
    theme: 'light' as const,
    setTheme: (_theme: 'light' | 'dark') => {},
  };
}
