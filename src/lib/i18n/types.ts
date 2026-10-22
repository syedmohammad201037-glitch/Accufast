export type SupportedLanguage = 
  | 'en' // English
  | 'ar' // Arabic (RTL)
  | 'ur' // Urdu (RTL)
  | 'es' // Spanish
  | 'fr' // French
  | 'de' // German
  | 'zh' // Chinese (Simplified)
  | 'hi' // Hindi
  | 'pt' // Portuguese
  | 'tr' // Turkish
  | 'ru' // Russian
  | 'ja' // Japanese
  | 'id' // Indonesian
  | 'bn' // Bengali
  | 'fa'; // Persian / Farsi (RTL)

export interface LanguageInfo {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  direction: 'ltr' | 'rtl';
  flag: string;
  region: string;
  defaultCountry: string;
}

export interface CountryInfo {
  code: string;
  name: string;
  nativeName?: string;
  flag: string;
  defaultLanguage: SupportedLanguage;
  currency: string;
  currencySymbol: string;
  currencyName: string;
  phoneCode: string;
  dateFormat: string;
  numberFormat: 'comma_dot' | 'dot_comma' | 'space_comma' | 'indian';
  direction?: 'ltr' | 'rtl';
}

export type TranslationDictionary = Record<string, string>;

export interface TranslationCategory {
  [key: string]: string;
}

export interface FullLanguageDictionary {
  nav: TranslationCategory;
  common: TranslationCategory;
  pos: TranslationCategory;
  accounting: TranslationCategory;
  inventory: TranslationCategory;
  purchases: TranslationCategory;
  reports: TranslationCategory;
  settings: TranslationCategory;
  contacts: TranslationCategory;
  chat: TranslationCategory;
  auth: TranslationCategory;
  translator: TranslationCategory;
}

export interface TranslationRule {
  pattern: RegExp | string;
  replacement: string;
  caseSensitive?: boolean;
}

export interface GlossaryMatch {
  sourceWord: string;
  translatedWord: string;
  category: string;
}

export interface TranslationResult {
  translatedText: string;
  matchedTerms: GlossaryMatch[];
  wordCount: number;
  direction: 'ltr' | 'rtl';
}
