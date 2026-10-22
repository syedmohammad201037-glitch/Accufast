import { useState } from 'react';
import { 
  Globe, 
  Check, 
  ArrowRightLeft, 
  Copy, 
  CheckCheck, 
  RotateCcw, 
  FileText, 
  Search, 
  Download, 
  Upload, 
  Sparkles, 
  X, 
  Sliders, 
  BookOpen, 
  Settings2,
  Calendar,
  DollarSign
} from 'lucide-react';
import { useLanguageStore } from '../../store/useLanguageStore';
import { SUPPORTED_LANGUAGES, COUNTRIES_CATALOG } from '../../lib/i18n/countries';
import type { SupportedLanguage } from '../../lib/i18n/types';
import { RuleBasedTranslator, QUICK_TRANSLATE_PHRASES } from '../../lib/i18n/translatorEngine';
import { DICTIONARIES } from '../../lib/i18n/dictionaries';
import { useAuthStore } from '../../store/useAuthStore';
import { useUIStore, confirmAction } from '../../store/useUIStore';
import { cn } from '../../lib/utils';

import ScrollArrows from '../ScrollArrows';
interface SystemTranslatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SystemTranslatorModal({ isOpen, onClose }: SystemTranslatorModalProps) {
  const { 
    currentLanguage, 
    currentCountry, 
    direction, 
    numberFormat, 
    dateFormat, 
    customOverrides, 
    setLanguage, 
    setCountry, 
    setNumberFormat, 
    setDateFormat, 
    setDirection, 
    addCustomOverride, 
    removeCustomOverride, 
    resetCustomOverrides, 
    exportOverrides, 
    importOverrides, 
    t 
  } = useLanguageStore();

  const { tenant, updateTenant } = useAuthStore();
  const { addToast } = useUIStore();

  const [activeTab, setActiveTab] = useState<'picker' | 'translator' | 'overrides' | 'formats'>('picker');
  
  // Quick Translator Tab State
  const [sourceLang, setSourceLang] = useState<SupportedLanguage>('en');
  const [targetLang, setTargetLang] = useState<SupportedLanguage>(currentLanguage === 'en' ? 'ar' : currentLanguage);
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);

  // Terminology Overrides Tab State
  const [overrideSearch, setOverrideSearch] = useState('');
  const [selectedOverrideKey, setSelectedOverrideKey] = useState<string | null>(null);
  const [overrideCustomValue, setOverrideCustomValue] = useState('');
  const [overrideLang, setOverrideLang] = useState<SupportedLanguage>(currentLanguage);

  if (!isOpen) return null;

  // Compute live rule-based translation
  const translationResult = RuleBasedTranslator.translateText(inputText, sourceLang, targetLang);

  const handleCopyResult = () => {
    if (!translationResult.translatedText) return;
    navigator.clipboard.writeText(translationResult.translatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSwapLanguages = () => {
    const temp = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(temp);
    if (translationResult.translatedText) {
      setInputText(translationResult.translatedText);
    }
  };

  const handleApplyCountryLocale = async (countryCode: string) => {
    const country = COUNTRIES_CATALOG.find(c => c.code === countryCode);
    if (!country) return;

    setCountry(countryCode, async (currency, symbol) => {
      if (tenant?.id) {
        try {
          await updateTenant({
            country: country.name,
            currency: currency,
            currencySymbol: symbol
          });
        } catch (e) {
          console.error(e);
        }
      }
    });

    if (country.defaultLanguage) {
      setLanguage(country.defaultLanguage);
    }

    addToast(`Applied regional defaults for ${country.name} (${country.currency})`, 'success');
  };

  const handleSaveOverride = () => {
    if (!selectedOverrideKey || !overrideCustomValue.trim()) return;
    addCustomOverride(overrideLang, selectedOverrideKey, overrideCustomValue.trim());
    addToast('Terminology override saved!', 'success');
    setSelectedOverrideKey(null);
    setOverrideCustomValue('');
  };

  const handleExportJSON = () => {
    const jsonStr = exportOverrides();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `translations-override-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content && importOverrides(content)) {
        addToast('Custom glossary imported successfully!', 'success');
      } else {
        addToast('Failed to parse JSON file.', 'error');
      }
    };
    reader.readAsText(file);
  };

  // Filter dictionary keys for override manager
  const currentDict = DICTIONARIES[overrideLang] || DICTIONARIES['en'];
  const filteredKeys = Object.keys(currentDict).filter(k => 
    k.toLowerCase().includes(overrideSearch.toLowerCase()) || 
    currentDict[k].toLowerCase().includes(overrideSearch.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div 
        className="bg-bg-card border border-border-subtle rounded-2xl w-full max-w-4xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden text-text-main"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-border-subtle flex items-center justify-between bg-bg-alt/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-primary/10 text-brand-primary flex items-center justify-center border border-brand-primary/20">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-text-main">
                  {t('i18n.system_translator', 'System Translator & Regional Localizer')}
                </h2>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                  {t('i18n.no_ai_badge', '100% Deterministic • Offline Ready')}
                </span>
              </div>
              <p className="text-xs text-text-muted">
                Multi-country localization, rule-based translations, custom vocabulary & RTL support.
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 hover:bg-bg-alt text-text-muted hover:text-text-main rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <ScrollArrows className="flex border-b border-border-subtle bg-bg-card px-4 pt-2 gap-2">
          <button
            onClick={() => setActiveTab('picker')}
            className={cn(
              "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === 'picker'
                ? "border-brand-primary text-brand-primary bg-bg-alt/50"
                : "border-transparent text-text-muted hover:text-text-main"
            )}
          >
            <Globe className="w-4 h-4" />
            Language & Region
          </button>
          <button
            onClick={() => setActiveTab('translator')}
            className={cn(
              "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === 'translator'
                ? "border-brand-primary text-brand-primary bg-bg-alt/50"
                : "border-transparent text-text-muted hover:text-text-main"
            )}
          >
            <ArrowRightLeft className="w-4 h-4" />
            Instant Translator
          </button>
          <button
            onClick={() => setActiveTab('overrides')}
            className={cn(
              "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === 'overrides'
                ? "border-brand-primary text-brand-primary bg-bg-alt/50"
                : "border-transparent text-text-muted hover:text-text-main"
            )}
          >
            <BookOpen className="w-4 h-4" />
            Custom Glossary Overrides
          </button>
          <button
            onClick={() => setActiveTab('formats')}
            className={cn(
              "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
              activeTab === 'formats'
                ? "border-brand-primary text-brand-primary bg-bg-alt/50"
                : "border-transparent text-text-muted hover:text-text-main"
            )}
          >
            <Sliders className="w-4 h-4" />
            Number & Date Formats
          </button>
        </ScrollArrows>

        {/* Content Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-6">
          
          {/* TAB 1: LANGUAGE & COUNTRY PICKER */}
          {activeTab === 'picker' && (
            <div className="space-y-6">
              {/* Language Selection Grid */}
              <div>
                <h3 className="text-sm font-bold text-text-main mb-3 flex items-center gap-2">
                  <Globe className="w-4 h-4 text-brand-primary" />
                  {t('i18n.select_language', 'Select System Language')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                  {SUPPORTED_LANGUAGES.map((lang) => {
                    const isSelected = currentLanguage === lang.code;
                    return (
                      <button
                        key={lang.code}
                        onClick={() => {
                          setLanguage(lang.code);
                          addToast(`System language set to ${lang.name}`, 'info');
                        }}
                        className={cn(
                          "p-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer",
                          isSelected
                            ? "border-brand-primary bg-brand-primary/10 shadow-xs ring-1 ring-brand-primary/30"
                            : "border-border-subtle bg-bg-card hover:bg-bg-alt"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-2xl">{lang.flag}</span>
                          <div>
                            <div className="font-bold text-sm text-text-main leading-tight flex items-center gap-1.5">
                              {lang.name}
                              {lang.direction === 'rtl' && (
                                <span className="text-[9px] px-1.5 py-0.2 bg-amber-500/10 text-amber-600 rounded font-semibold border border-amber-500/20">
                                  RTL
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-text-muted">{lang.nativeName}</div>
                          </div>
                        </div>
                        {isSelected && (
                          <div className="w-5 h-5 rounded-full bg-brand-primary text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Country & Regional Preset Selector */}
              <div className="pt-4 border-t border-border-subtle">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
                      <Settings2 className="w-4 h-4 text-brand-primary" />
                      {t('i18n.select_country', 'Select Country Locale & Currency Standards')}
                    </h3>
                    <p className="text-xs text-text-muted mt-0.5">
                      Configures national currency symbol, phone formats, date standards, and number separators.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {COUNTRIES_CATALOG.map((c) => {
                    const isSelected = currentCountry === c.code;
                    return (
                      <button
                        key={c.code}
                        onClick={() => handleApplyCountryLocale(c.code)}
                        className={cn(
                          "p-2.5 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer",
                          isSelected
                            ? "border-brand-primary bg-brand-primary/10 ring-1 ring-brand-primary/20"
                            : "border-border-subtle bg-bg-card hover:bg-bg-alt"
                        )}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-xl">{c.flag}</span>
                          <div className="truncate">
                            <div className="font-semibold text-xs text-text-main truncate">{c.name}</div>
                            <div className="text-[11px] text-text-muted">{c.currency} ({c.currencySymbol})</div>
                          </div>
                        </div>
                        {isSelected && (
                          <Check className="w-4 h-4 text-brand-primary shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: INSTANT RULE-BASED TRANSLATOR */}
          {activeTab === 'translator' && (
            <div className="space-y-4">
              {/* Language Selection Row */}
              <div className="flex items-center justify-between gap-3 bg-bg-alt p-3 rounded-xl border border-border-subtle">
                <div className="flex items-center gap-2 flex-1">
                  <label className="text-xs font-semibold text-text-muted">{t('i18n.source_lang', 'From')}:</label>
                  <select
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value as SupportedLanguage)}
                    className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs font-semibold text-text-main w-full"
                  >
                    {SUPPORTED_LANGUAGES.map(l => (
                      <option key={l.code} value={l.code}>{l.flag} {l.name} ({l.nativeName})</option>
                    ))}
                  </select>
                </div>

                <button
                  onClick={handleSwapLanguages}
                  className="p-2 rounded-lg bg-bg-card border border-border-subtle text-text-muted hover:text-brand-primary hover:bg-bg-alt transition-colors cursor-pointer"
                  title="Swap Languages"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                </button>

                <div className="flex items-center gap-2 flex-1">
                  <label className="text-xs font-semibold text-text-muted">{t('i18n.target_lang', 'To')}:</label>
                  <select
                    value={targetLang}
                    onChange={(e) => setTargetLang(e.target.value as SupportedLanguage)}
                    className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1.5 text-xs font-semibold text-text-main w-full"
                  >
                    {SUPPORTED_LANGUAGES.map(l => (
                      <option key={l.code} value={l.code}>{l.flag} {l.name} ({l.nativeName})</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Translation Panels Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Source Input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-text-main">Source Text</span>
                    {inputText && (
                      <button
                        onClick={() => setInputText('')}
                        className="text-[11px] text-text-muted hover:text-rose-500 cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <textarea
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Type or paste business terms, invoices, products, or financial phrases..."
                    rows={6}
                    className="w-full bg-bg-card border border-border-subtle rounded-xl p-3 text-sm text-text-main focus:outline-hidden focus:ring-2 focus:ring-brand-primary/50 resize-none font-sans"
                  />
                  <div className="text-[11px] text-text-muted">
                    Word count: {inputText.split(/\s+/).filter(Boolean).length}
                  </div>
                </div>

                {/* Translation Output */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-text-main">Translated Result (Rule-Based)</span>
                    {translationResult.translatedText && (
                      <button
                        onClick={handleCopyResult}
                        className="text-[11px] font-semibold text-brand-primary hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        {copied ? <CheckCheck className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    )}
                  </div>
                  <div
                    dir={translationResult.direction}
                    className="w-full h-[152px] bg-bg-alt/60 border border-border-subtle rounded-xl p-3 text-sm text-text-main overflow-y-auto font-sans leading-relaxed select-text"
                  >
                    {translationResult.translatedText ? (
                      <span>{translationResult.translatedText}</span>
                    ) : (
                      <span className="text-text-muted italic text-xs">
                        Translation will appear automatically here as you type...
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-text-muted">
                    <span>Direction: {translationResult.direction.toUpperCase()}</span>
                    <span>Matched terms: {translationResult.matchedTerms.length}</span>
                  </div>
                </div>
              </div>

              {/* Matched Commercial Glossary Terms */}
              {translationResult.matchedTerms.length > 0 && (
                <div className="p-3 bg-brand-primary/5 border border-brand-primary/15 rounded-xl space-y-1.5">
                  <div className="text-xs font-bold text-brand-primary flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5" />
                    Matched Business Glossary Terms
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {translationResult.matchedTerms.map((term, i) => (
                      <span 
                        key={i}
                        className="text-xs px-2 py-0.5 bg-bg-card border border-border-subtle rounded-md text-text-main flex items-center gap-1 shadow-2xs"
                      >
                        <span className="text-text-muted">{term.sourceWord}</span>
                        <span className="text-brand-primary">➔</span>
                        <span className="font-semibold">{term.translatedWord}</span>
                        <span className="text-[10px] text-text-muted/70 bg-bg-alt px-1 rounded">
                          {term.category}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Sample Business Sentences */}
              <div className="space-y-2 pt-2 border-t border-border-subtle">
                <div className="text-xs font-bold text-text-muted">Quick Test Sentences (Click to test):</div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_TRANSLATE_PHRASES.map((item, idx) => (
                    <button
                      key={idx}
                      onClick={() => setInputText(item.text)}
                      className="text-xs px-2.5 py-1 rounded-lg bg-bg-alt hover:bg-brand-primary/10 hover:text-brand-primary border border-border-subtle transition-colors cursor-pointer text-left"
                    >
                      "{item.text}" <span className="text-[10px] opacity-60">({item.category})</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: CUSTOM GLOSSARY OVERRIDES */}
          {activeTab === 'overrides' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-bg-alt p-3 rounded-xl border border-border-subtle">
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <label className="text-xs font-bold text-text-main">Language:</label>
                  <select
                    value={overrideLang}
                    onChange={(e) => setOverrideLang(e.target.value as SupportedLanguage)}
                    className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1 text-xs font-semibold text-text-main"
                  >
                    {SUPPORTED_LANGUAGES.map(l => (
                      <option key={l.code} value={l.code}>{l.flag} {l.name}</option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    onClick={handleExportJSON}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-bg-card border border-border-subtle hover:bg-bg-alt text-text-main flex items-center gap-1.5 cursor-pointer"
                    title="Export Custom Vocabulary JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>

                  <label className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-bg-card border border-border-subtle hover:bg-bg-alt text-text-main flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Import
                    <input 
                      type="file" 
                      accept=".json" 
                      onChange={handleImportJSON} 
                      className="hidden" 
                    />
                  </label>

                  <button
                    onClick={async () => {
                      if (await confirmAction('Reset all custom dictionary overrides?', 'Reset Glossary', true)) {
                        resetCustomOverrides();
                        addToast('Custom glossary reset to defaults', 'info');
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset
                  </button>
                </div>
              </div>

              {/* Edit Modal / Inline Editor */}
              {selectedOverrideKey && (
                <div className="p-4 bg-brand-primary/10 border border-brand-primary/30 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-brand-primary">
                      Customize Term: <code className="text-xs text-text-main bg-bg-card px-1.5 py-0.5 rounded">{selectedOverrideKey}</code>
                    </span>
                    <button 
                      onClick={() => setSelectedOverrideKey(null)}
                      className="text-text-muted hover:text-text-main cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[11px] text-text-muted mb-1">Standard Default Value:</div>
                      <div className="p-2 bg-bg-card border border-border-subtle rounded-lg text-xs font-semibold text-text-muted">
                        {currentDict[selectedOverrideKey] || 'N/A'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] font-bold text-text-main mb-1">Your Custom Replacement:</div>
                      <input
                        type="text"
                        value={overrideCustomValue}
                        onChange={(e) => setOverrideCustomValue(e.target.value)}
                        placeholder="Enter custom business term..."
                        className="w-full bg-bg-card border border-brand-primary/50 rounded-lg p-2 text-xs font-bold text-text-main focus:outline-hidden"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setSelectedOverrideKey(null)}
                      className="px-3 py-1 text-xs font-semibold text-text-muted hover:bg-bg-card rounded-lg cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveOverride}
                      className="px-4 py-1 text-xs font-bold bg-brand-primary text-white rounded-lg shadow-xs hover:bg-brand-primary/90 cursor-pointer"
                    >
                      Save Override
                    </button>
                  </div>
                </div>
              )}

              {/* Search Bar */}
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                <input
                  type="text"
                  value={overrideSearch}
                  onChange={(e) => setOverrideSearch(e.target.value)}
                  placeholder="Search system dictionary keys or phrases (e.g. customer, invoice, debit)..."
                  className="w-full bg-bg-card border border-border-subtle rounded-xl pl-9 pr-4 py-2 text-xs text-text-main focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
                />
              </div>

              {/* Key List Table */}
              <div className="border border-border-subtle rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-alt/80 border-b border-border-subtle text-text-muted sticky top-0">
                    <tr>
                      <th className="p-2.5 font-bold">Key</th>
                      <th className="p-2.5 font-bold">Active Translation</th>
                      <th className="p-2.5 font-bold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {filteredKeys.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-4 text-center text-text-muted">
                          No matching translation keys found.
                        </td>
                      </tr>
                    ) : (
                      filteredKeys.slice(0, 50).map(key => {
                        const customVal = customOverrides?.[overrideLang]?.[key];
                        const standardVal = currentDict[key];
                        return (
                          <tr key={key} className="hover:bg-bg-alt/40 transition-colors">
                            <td className="p-2.5 font-mono text-[11px] text-text-muted">{key}</td>
                            <td className="p-2.5">
                              <span className={cn(
                                "font-semibold",
                                customVal ? "text-amber-500 font-bold" : "text-text-main"
                              )}>
                                {customVal || standardVal}
                              </span>
                              {customVal && (
                                <span className="ml-2 text-[10px] bg-amber-500/10 text-amber-600 px-1 py-0.5 rounded font-semibold">
                                  Customized
                                </span>
                              )}
                            </td>
                            <td className="p-2.5 text-right space-x-1.5">
                              {customVal && (
                                <button
                                  onClick={() => removeCustomOverride(overrideLang, key)}
                                  className="text-rose-500 hover:underline text-[11px] cursor-pointer"
                                  title="Revert to standard"
                                >
                                  Revert
                                </button>
                              )}
                              <button
                                onClick={() => {
                                  setSelectedOverrideKey(key);
                                  setOverrideCustomValue(customVal || standardVal);
                                }}
                                className="px-2 py-1 bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20 rounded font-semibold text-[11px] cursor-pointer"
                              >
                                Edit
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: FORMATS & PREVIEWS */}
          {activeTab === 'formats' && (
            <div className="space-y-6">
              {/* Direction LTR vs RTL */}
              <div>
                <h3 className="text-xs font-bold text-text-main mb-2">Text Direction Layout</h3>
                <div className="grid grid-cols-2 gap-3 max-w-md">
                  <button
                    onClick={() => setDirection('ltr')}
                    className={cn(
                      "p-3 rounded-xl border text-center transition-all cursor-pointer font-bold text-xs",
                      direction === 'ltr'
                        ? "border-brand-primary bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary"
                        : "border-border-subtle bg-bg-card hover:bg-bg-alt text-text-muted"
                    )}
                  >
                    Left-to-Right (LTR)
                  </button>
                  <button
                    onClick={() => setDirection('rtl')}
                    className={cn(
                      "p-3 rounded-xl border text-center transition-all cursor-pointer font-bold text-xs",
                      direction === 'rtl'
                        ? "border-brand-primary bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary"
                        : "border-border-subtle bg-bg-card hover:bg-bg-alt text-text-muted"
                    )}
                  >
                    Right-to-Left (RTL - العربية / اردو)
                  </button>
                </div>
              </div>

              {/* Number Format Presets */}
              <div className="pt-4 border-t border-border-subtle">
                <h3 className="text-xs font-bold text-text-main mb-2 flex items-center gap-1.5">
                  <DollarSign className="w-4 h-4 text-brand-primary" />
                  Number & Currency Separator Formats
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    { id: 'comma_dot', label: 'Standard Western', preview: '1,234,567.89' },
                    { id: 'dot_comma', label: 'European Standard', preview: '1.234.567,89' },
                    { id: 'space_comma', label: 'French / ISO', preview: '1 234 567,89' },
                    { id: 'indian', label: 'South Asian (Lakhs/Crores)', preview: '12,34,567.89' }
                  ].map(fmt => (
                    <button
                      key={fmt.id}
                      onClick={() => setNumberFormat(fmt.id as any)}
                      className={cn(
                        "p-3 rounded-xl border text-left flex items-center justify-between transition-all cursor-pointer",
                        numberFormat === fmt.id
                          ? "border-brand-primary bg-brand-primary/10 text-brand-primary ring-1 ring-brand-primary"
                          : "border-border-subtle bg-bg-card hover:bg-bg-alt text-text-main"
                      )}
                    >
                      <div>
                        <div className="font-bold text-xs">{fmt.label}</div>
                        <div className="font-mono text-[11px] opacity-75">{fmt.preview}</div>
                      </div>
                      {numberFormat === fmt.id && <Check className="w-4 h-4 text-brand-primary" />}
                    </button>
                  ))}
                </div>
              </div>

              {/* Date Format Presets */}
              <div className="pt-4 border-t border-border-subtle">
                <h3 className="text-xs font-bold text-text-main mb-2 flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-brand-primary" />
                  Date Display Format
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  {['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD.MM.YYYY'].map(fmt => (
                    <button
                      key={fmt}
                      onClick={() => setDateFormat(fmt)}
                      className={cn(
                        "p-2.5 rounded-xl border text-center transition-all cursor-pointer font-mono text-xs",
                        dateFormat === fmt
                          ? "border-brand-primary bg-brand-primary/10 text-brand-primary font-bold ring-1 ring-brand-primary"
                          : "border-border-subtle bg-bg-card hover:bg-bg-alt text-text-muted"
                      )}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border-subtle bg-bg-alt/50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-text-muted">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            <span>Deterministic engine ready</span>
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-brand-primary text-white font-bold hover:bg-brand-primary/90 transition-colors shadow-xs cursor-pointer"
          >
            {t('common.close', 'Done')}
          </button>
        </div>
      </div>
    </div>
  );
}
