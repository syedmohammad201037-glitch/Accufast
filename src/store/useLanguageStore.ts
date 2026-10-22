import { create } from 'zustand';
import type { SupportedLanguage, CountryInfo, LanguageInfo } from '../lib/i18n/types';
import { SUPPORTED_LANGUAGES, COUNTRIES_CATALOG, getCountryByCode, getLanguageByCode } from '../lib/i18n/countries';
import { getTranslation } from '../lib/i18n/dictionaries';

interface LanguageState {
  currentLanguage: SupportedLanguage;
  currentCountry: string; // Country code e.g. 'US', 'PK', 'AE'
  direction: 'ltr' | 'rtl';
  numberFormat: 'comma_dot' | 'dot_comma' | 'space_comma' | 'indian';
  dateFormat: string;
  customOverrides: Record<string, Record<string, string>>; // lang -> { key -> customValue }
  
  // Actions
  t: (key: string, fallback?: string) => string;
  setLanguage: (lang: SupportedLanguage) => void;
  setCountry: (countryCode: string, syncCurrencyCallback?: (currency: string, symbol: string) => void) => void;
  setNumberFormat: (format: 'comma_dot' | 'dot_comma' | 'space_comma' | 'indian') => void;
  setDateFormat: (format: string) => void;
  setDirection: (dir: 'ltr' | 'rtl') => void;
  addCustomOverride: (lang: SupportedLanguage, key: string, customValue: string) => void;
  removeCustomOverride: (lang: SupportedLanguage, key: string) => void;
  resetCustomOverrides: () => void;
  importOverrides: (jsonString: string) => boolean;
  exportOverrides: () => string;
  getActiveLanguageInfo: () => LanguageInfo;
  getActiveCountryInfo: () => CountryInfo;
}

const STORAGE_LANG_KEY = 'sys_app_language';
const STORAGE_COUNTRY_KEY = 'sys_app_country';
const STORAGE_OVERRIDES_KEY = 'sys_app_custom_overrides';
const STORAGE_NUM_FORMAT_KEY = 'sys_app_num_format';
const STORAGE_DATE_FORMAT_KEY = 'sys_app_date_format';

// Initial Load helper
const getInitialLang = (): SupportedLanguage => {
  const saved = localStorage.getItem(STORAGE_LANG_KEY) as SupportedLanguage;
  if (saved && SUPPORTED_LANGUAGES.some(l => l.code === saved)) {
    return saved;
  }
  return 'en';
};

const getInitialCountry = (): string => {
  const saved = localStorage.getItem(STORAGE_COUNTRY_KEY);
  if (saved && COUNTRIES_CATALOG.some(c => c.code === saved)) {
    return saved;
  }
  return 'US';
};

const getInitialOverrides = (): Record<string, Record<string, string>> => {
  try {
    const saved = localStorage.getItem(STORAGE_OVERRIDES_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch {
    return {};
  }
};

export const useLanguageStore = create<LanguageState>((set, get) => {
  const initialLang = getInitialLang();
  const initialCountryCode = getInitialCountry();
  const initialCountry = getCountryByCode(initialCountryCode);
  const initialLangInfo = getLanguageByCode(initialLang);
  const initialOverrides = getInitialOverrides();

  // Apply initial HTML attributes
  if (typeof document !== 'undefined') {
    document.documentElement.dir = initialLangInfo.direction;
    document.documentElement.lang = initialLang;
  }

  return {
    currentLanguage: initialLang,
    currentCountry: initialCountryCode,
    direction: initialLangInfo.direction,
    numberFormat: (localStorage.getItem(STORAGE_NUM_FORMAT_KEY) as any) || initialCountry.numberFormat || 'comma_dot',
    dateFormat: localStorage.getItem(STORAGE_DATE_FORMAT_KEY) || initialCountry.dateFormat || 'MM/DD/YYYY',
    customOverrides: initialOverrides,

    t: (key: string, fallback?: string): string => {
      const state = get();
      return getTranslation(state.currentLanguage, key, fallback, state.customOverrides);
    },

    setLanguage: (lang: SupportedLanguage) => {
      const langInfo = getLanguageByCode(lang);
      if (typeof document !== 'undefined') {
        document.documentElement.dir = langInfo.direction;
        document.documentElement.lang = lang;
      }
      localStorage.setItem(STORAGE_LANG_KEY, lang);
      set({
        currentLanguage: lang,
        direction: langInfo.direction
      });
    },

    setCountry: (countryCode: string, syncCurrencyCallback?: (currency: string, symbol: string) => void) => {
      const countryInfo = getCountryByCode(countryCode);
      localStorage.setItem(STORAGE_COUNTRY_KEY, countryCode);
      localStorage.setItem(STORAGE_NUM_FORMAT_KEY, countryInfo.numberFormat);
      localStorage.setItem(STORAGE_DATE_FORMAT_KEY, countryInfo.dateFormat);

      if (syncCurrencyCallback) {
        syncCurrencyCallback(countryInfo.currency, countryInfo.currencySymbol);
      }

      set({
        currentCountry: countryCode,
        numberFormat: countryInfo.numberFormat,
        dateFormat: countryInfo.dateFormat
      });
    },

    setNumberFormat: (format) => {
      localStorage.setItem(STORAGE_NUM_FORMAT_KEY, format);
      set({ numberFormat: format });
    },

    setDateFormat: (format) => {
      localStorage.setItem(STORAGE_DATE_FORMAT_KEY, format);
      set({ dateFormat: format });
    },

    setDirection: (dir) => {
      if (typeof document !== 'undefined') {
        document.documentElement.dir = dir;
      }
      set({ direction: dir });
    },

    addCustomOverride: (lang, key, customValue) => {
      const overrides = { ...get().customOverrides };
      if (!overrides[lang]) {
        overrides[lang] = {};
      }
      overrides[lang][key] = customValue;
      localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides));
      set({ customOverrides: overrides });
    },

    removeCustomOverride: (lang, key) => {
      const overrides = { ...get().customOverrides };
      if (overrides[lang]) {
        delete overrides[lang][key];
        localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(overrides));
        set({ customOverrides: overrides });
      }
    },

    resetCustomOverrides: () => {
      localStorage.removeItem(STORAGE_OVERRIDES_KEY);
      set({ customOverrides: {} });
    },

    importOverrides: (jsonString: string): boolean => {
      try {
        const parsed = JSON.parse(jsonString);
        if (typeof parsed === 'object' && parsed !== null) {
          localStorage.setItem(STORAGE_OVERRIDES_KEY, JSON.stringify(parsed));
          set({ customOverrides: parsed });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },

    exportOverrides: (): string => {
      return JSON.stringify(get().customOverrides, null, 2);
    },

    getActiveLanguageInfo: (): LanguageInfo => {
      return getLanguageByCode(get().currentLanguage);
    },

    getActiveCountryInfo: (): CountryInfo => {
      return getCountryByCode(get().currentCountry);
    }
  };
});
