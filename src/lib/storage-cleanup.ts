/**
 * Application-specific storage cleanup utility.
 * Replaces indiscriminate localStorage.clear() and sessionStorage.clear()
 * to protect unrelated website/browser data while thoroughly resetting
 * all Accufast ERP cached preferences, draft states, and session tokens.
 */
/**
 * Device preferences that must survive logout, errors and account resets "forever until changed":
 * favourite (starred) pages, graphics / performance mode and sidebar layout.
 */
export const PERSISTENT_DEVICE_KEYS = [
  'accufast_starred_pages',
  'accufast_performance_settings',
  'sidebar_expanded_groups',
  'accufast_sidebar_expanded'
];

export function purgeAccufastStorage(): void {
  const specificKeys = [
    'is_guest',
    'guest_user',
    'guest_tenant',
    'admin_view_mode',
    'sidebar_expanded_groups',
    'pos_cart_width',
    'chat_color_theme',
    'theme',
    'business_type',
    'tenant_id',
    'accufast_token',
    'active_branch_id'
  ];

  try {
    if (typeof localStorage !== 'undefined') {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && !PERSISTENT_DEVICE_KEYS.includes(key) && (
          key.startsWith('accufast_') ||
          key.startsWith('wizard_') ||
          key.startsWith('draft_') ||
          key.startsWith('guest_') ||
          key.startsWith('pos_') ||
          specificKeys.includes(key)
        )) {
          localStorage.removeItem(key);
        }
      }
    }
  } catch (err) {
    console.warn('Accufast localStorage purge notice:', err);
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key && !PERSISTENT_DEVICE_KEYS.includes(key) && (
          key.startsWith('accufast_') ||
          key.startsWith('wizard_') ||
          key.startsWith('draft_') ||
          key.startsWith('guest_') ||
          key.startsWith('pos_') ||
          specificKeys.includes(key)
        )) {
          sessionStorage.removeItem(key);
        }
      }
    }
  } catch (err) {
    console.warn('Accufast sessionStorage purge notice:', err);
  }
}
