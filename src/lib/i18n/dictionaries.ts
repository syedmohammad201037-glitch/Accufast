import type { SupportedLanguage } from './types';
import { en } from './locales/en';
import { ar } from './locales/ar';
import { ur } from './locales/ur';
import { es } from './locales/es';
import { fr } from './locales/fr';
import { de } from './locales/de';
import { zh } from './locales/zh';
import { hi } from './locales/hi';
import { pt, tr, ru, ja, id, bn, fa } from './locales/otherLocales';
import { RuleBasedTranslator } from './translatorEngine';

export const DICTIONARIES: Record<SupportedLanguage, Record<string, string>> = {
  en,
  ar,
  ur,
  es,
  fr,
  de,
  zh,
  hi,
  pt,
  tr,
  ru,
  ja,
  id,
  bn,
  fa
};

export const getTranslation = (
  lang: SupportedLanguage,
  key: string,
  fallback?: string,
  customOverrides?: Record<string, Record<string, string>>
): string => {
  if (!key) return fallback || '';

  // 1. Check custom user override for this language
  if (customOverrides?.[lang]?.[key]) {
    return customOverrides[lang][key];
  }

  // 2. Check direct language dictionary key
  const dict = DICTIONARIES[lang];
  if (dict && dict[key]) {
    return dict[key];
  }

  // 3. Check normalized / prefixed variations
  const lowerKey = key.toLowerCase();
  if (dict && dict[lowerKey]) {
    return dict[lowerKey];
  }
  if (dict && dict['nav.' + lowerKey]) {
    return dict['nav.' + lowerKey];
  }
  if (dict && dict['common.' + lowerKey]) {
    return dict['common.' + lowerKey];
  }
  if (dict && dict['header.' + lowerKey]) {
    return dict['header.' + lowerKey];
  }

  // 4. Reverse English Lookup: Check if key or fallback matches an English dictionary entry
  const searchText = (fallback || key).trim().toLowerCase();
  const matchedEnKey = Object.keys(en).find(
    k => en[k].toLowerCase() === searchText || k.toLowerCase() === searchText
  );
  if (matchedEnKey && dict && dict[matchedEnKey]) {
    return dict[matchedEnKey];
  }

  // 5. If target is non-English, dynamically translate using universal RuleBasedTranslator
  if (lang !== 'en') {
    const textToTranslate = fallback || key;
    const translated = RuleBasedTranslator.translateText(textToTranslate, 'en', lang);
    if (translated && translated.translatedText && translated.translatedText !== textToTranslate) {
      return translated.translatedText;
    }
  }

  // 6. Check English fallback dictionary
  if (en[key]) {
    return en[key];
  }
  if (en[lowerKey]) {
    return en[lowerKey];
  }

  // 7. Return provided fallback or key
  return fallback || key;
};
