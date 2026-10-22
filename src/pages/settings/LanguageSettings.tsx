import { useState } from 'react';
import { 
  Globe, 
  Check, 
  ArrowRightLeft, 
  Copy, 
  CheckCheck, 
  RotateCcw, 
  Search, 
  Download, 
  Upload, 
  Sparkles, 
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

import ScrollArrows from '../../components/ScrollArrows';
export default function LanguageSettings() {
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

  const [activeSubTab, setActiveSubTab] = useState<'languages' | 'translator' | 'glossary' | 'formats'>('languages');
  
  // Translator state
  const [sourceLang, setSourceLang] = useState<SupportedLanguage>('en');
  const [targetLang, setTargetLang] = useState<SupportedLanguage>(currentLanguage === 'en' ? 'ar' : currentLanguage);
  const [inputText, setInputText] = useState('');
  const [copied, setCopied] = useState(false);

  // Glossary overrides state
  const [overrideSearch, setOverrideSearch] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [customValue, setCustomValue] = useState('');
  const [glossaryLang, setGlossaryLang] = useState<SupportedLanguage>(currentLanguage);

  const translationResult = RuleBasedTranslator.translateText(inputText, sourceLang, targetLang);

  const handleCopy = () => {
    if (!translationResult.translatedText) return;
    navigator.clipboard.writeText(translationResult.translatedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSwap = () => {
    const temp = sourceLang;
    setSourceLang(targetLang);
    setTargetLang(temp);
    if (translationResult.translatedText) {
      setInputText(translationResult.translatedText);
    }
  };

  const handleApplyCountry = async (code: string) => {
    const c = COUNTRIES_CATALOG.find(item => item.code === code);
    if (!c) return;

    setCountry(code, async (curr, sym) => {
      if (tenant?.id) {
        try {
          await updateTenant({
            country: c.name,
            currency: curr,
            currencySymbol: sym
          });
        } catch (e) {
          console.error(e);
        }
      }
    });

    if (c.defaultLanguage) {
      setLanguage(c.defaultLanguage);
    }

    addToast(`Applied regional defaults for ${c.name} (${c.currency})`, 'success');
  };

  const handleSaveOverride = () => {
    if (!selectedKey || !customValue.trim()) return;
    addCustomOverride(glossaryLang, selectedKey, customValue.trim());
    addToast('Terminology override saved successfully!', 'success');
    setSelectedKey(null);
    setCustomValue('');
  };

  const currentDict = DICTIONARIES[glossaryLang] || DICTIONARIES['en'];
  const filteredKeys = Object.keys(currentDict).filter(k => 
    k.toLowerCase().includes(overrideSearch.toLowerCase()) || 
    currentDict[k].toLowerCase().includes(overrideSearch.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-brand-primary/10 text-brand-primary flex items-center justify-center border border-brand-primary/20">
            <Globe className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-text-main">
                {t('i18n.system_translator', 'System Translator & Regional Localizer')}
              </h2>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
                100% Deterministic • Offline Ready
              </span>
            </div>
            <p className="text-xs text-text-muted mt-0.5">
              Configure system UI languages, international country standards, dictionary overrides, and rule-based translations.
            </p>
          </div>
        </div>

        {/* Quick Language Indicator */}
        <div className="flex items-center gap-2 bg-bg-alt px-3.5 py-2 rounded-xl border border-border-subtle self-start md:self-auto">
          <span className="text-xl">
            {SUPPORTED_LANGUAGES.find(l => l.code === currentLanguage)?.flag}
          </span>
          <div className="text-left">
            <div className="text-xs font-bold text-text-main leading-tight">
              {SUPPORTED_LANGUAGES.find(l => l.code === currentLanguage)?.name}
            </div>
            <div className="text-[10px] text-text-muted uppercase tracking-wider">
              {direction.toUpperCase()} Mode
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tabs */}
      <ScrollArrows className="flex border-b border-border-subtle gap-2">
        <button
          onClick={() => setActiveSubTab('languages')}
          className={cn(
            "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
            activeSubTab === 'languages'
              ? "border-brand-primary text-brand-primary bg-bg-card font-bold"
              : "border-transparent text-text-muted hover:text-text-main"
          )}
        >
          <Globe className="w-4 h-4" />
          Languages & Countries
        </button>
        <button
          onClick={() => setActiveSubTab('translator')}
          className={cn(
            "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
            activeSubTab === 'translator'
              ? "border-brand-primary text-brand-primary bg-bg-card font-bold"
              : "border-transparent text-text-muted hover:text-text-main"
          )}
        >
          <ArrowRightLeft className="w-4 h-4" />
          Instant Rule-Based Translator
        </button>
        <button
          onClick={() => setActiveSubTab('glossary')}
          className={cn(
            "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
            activeSubTab === 'glossary'
              ? "border-brand-primary text-brand-primary bg-bg-card font-bold"
              : "border-transparent text-text-muted hover:text-text-main"
          )}
        >
          <BookOpen className="w-4 h-4" />
          Custom Glossary & Overrides
        </button>
        <button
          onClick={() => setActiveSubTab('formats')}
          className={cn(
            "px-4 py-2.5 text-xs font-semibold rounded-t-xl border-b-2 transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap",
            activeSubTab === 'formats'
              ? "border-brand-primary text-brand-primary bg-bg-card font-bold"
              : "border-transparent text-text-muted hover:text-text-main"
          )}
        >
          <Sliders className="w-4 h-4" />
          Regional Formats
        </button>
      </ScrollArrows>

      {/* Subtab 1: Languages & Countries */}
      {activeSubTab === 'languages' && (
        <div className="space-y-6">
          {/* Languages Grid */}
          <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl space-y-4">
            <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
              <Globe className="w-4 h-4 text-brand-primary" />
              Supported System Languages
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
              {SUPPORTED_LANGUAGES.map(lang => {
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
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{lang.flag}</span>
                      <div>
                        <div className="font-bold text-xs text-text-main flex items-center gap-1">
                          {lang.name}
                          {lang.direction === 'rtl' && (
                            <span className="text-[8px] px-1 py-0.2 bg-amber-500/10 text-amber-600 rounded font-semibold">
                              RTL
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted">{lang.nativeName}</div>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-brand-primary" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Countries Grid */}
          <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl space-y-4">
            <h3 className="text-sm font-bold text-text-main flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-brand-primary" />
              Country Standards & Currency Presets (50+ Countries)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {COUNTRIES_CATALOG.map(c => {
                const isSelected = currentCountry === c.code;
                return (
                  <button
                    key={c.code}
                    onClick={() => handleApplyCountry(c.code)}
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
                        <div className="font-bold text-xs text-text-main truncate">{c.name}</div>
                        <div className="text-[10px] text-text-muted">{c.currency} ({c.currencySymbol})</div>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-brand-primary shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Subtab 2: Rule-Based Instant Translator */}
      {activeSubTab === 'translator' && (
        <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl space-y-5">
          <div className="flex items-center justify-between gap-3 bg-bg-alt p-3 rounded-xl border border-border-subtle">
            <div className="flex items-center gap-2 flex-1">
              <label className="text-xs font-semibold text-text-muted">Source:</label>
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
              onClick={handleSwap}
              className="p-2 rounded-lg bg-bg-card border border-border-subtle text-text-muted hover:text-brand-primary hover:bg-bg-alt transition-colors cursor-pointer"
              title="Swap Languages"
            >
              <ArrowRightLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 flex-1">
              <label className="text-xs font-semibold text-text-muted">Target:</label>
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-main">Input Phrase / Terms</span>
                {inputText && (
                  <button onClick={() => setInputText('')} className="text-[11px] text-text-muted hover:text-rose-500 cursor-pointer">
                    Clear
                  </button>
                )}
              </div>
              <textarea
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Type or paste invoices, products, or financial terms..."
                rows={6}
                className="w-full bg-bg-card border border-border-subtle rounded-xl p-3 text-sm text-text-main focus:outline-hidden focus:ring-2 focus:ring-brand-primary/50 resize-none font-sans"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-text-main">Deterministic Translation Output</span>
                {translationResult.translatedText && (
                  <button
                    onClick={handleCopy}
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
                {translationResult.translatedText || (
                  <span className="text-text-muted italic text-xs">Translation appears live as you type...</span>
                )}
              </div>
            </div>
          </div>

          {/* Quick Test phrases */}
          <div className="space-y-2 pt-2 border-t border-border-subtle">
            <div className="text-xs font-bold text-text-muted">Test Sample Business Phrases:</div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_TRANSLATE_PHRASES.map((item, idx) => (
                <button
                  key={idx}
                  onClick={() => setInputText(item.text)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-bg-alt hover:bg-brand-primary/10 hover:text-brand-primary border border-border-subtle transition-colors cursor-pointer"
                >
                  "{item.text}"
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Subtab 3: Custom Glossary & Overrides */}
      {activeSubTab === 'glossary' && (
        <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-bg-alt p-3 rounded-xl border border-border-subtle">
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-text-main">Language to Customize:</label>
              <select
                value={glossaryLang}
                onChange={(e) => setGlossaryLang(e.target.value as SupportedLanguage)}
                className="bg-bg-card border border-border-subtle rounded-lg px-2.5 py-1 text-xs font-semibold text-text-main"
              >
                {SUPPORTED_LANGUAGES.map(l => (
                  <option key={l.code} value={l.code}>{l.flag} {l.name}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const jsonStr = exportOverrides();
                  const blob = new Blob([jsonStr], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `glossary-overrides-${Date.now()}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-bg-card border border-border-subtle hover:bg-bg-alt text-text-main flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export
              </button>

              <button
                onClick={async () => {
                  if (await confirmAction('Reset custom terminology overrides?', 'Reset Overrides', true)) {
                    resetCustomOverrides();
                    addToast('Glossary reset to standard dictionary defaults', 'info');
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg text-rose-500 hover:bg-rose-500/10 border border-rose-500/20 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          {selectedKey && (
            <div className="p-4 bg-brand-primary/10 border border-brand-primary/30 rounded-xl space-y-3">
              <div className="text-xs font-bold text-brand-primary">
                Modifying: <code className="text-xs bg-bg-card px-1.5 py-0.5 rounded text-text-main">{selectedKey}</code>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] text-text-muted mb-1">Standard Default:</div>
                  <div className="p-2 bg-bg-card border border-border-subtle rounded-lg text-xs font-semibold text-text-muted">
                    {currentDict[selectedKey] || 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-text-main mb-1">Your Custom Term:</div>
                  <input
                    type="text"
                    value={customValue}
                    onChange={(e) => setCustomValue(e.target.value)}
                    className="w-full bg-bg-card border border-brand-primary/50 rounded-lg p-2 text-xs font-bold text-text-main focus:outline-hidden"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button onClick={() => setSelectedKey(null)} className="px-3 py-1 text-xs font-semibold text-text-muted cursor-pointer">
                  Cancel
                </button>
                <button onClick={handleSaveOverride} className="px-4 py-1 text-xs font-bold bg-brand-primary text-white rounded-lg cursor-pointer">
                  Save
                </button>
              </div>
            </div>
          )}

          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
            <input
              type="text"
              value={overrideSearch}
              onChange={(e) => setOverrideSearch(e.target.value)}
              placeholder="Search translation keys..."
              className="w-full bg-bg-card border border-border-subtle rounded-xl pl-9 pr-4 py-2 text-xs text-text-main focus:outline-hidden focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          <div className="border border-border-subtle rounded-xl overflow-hidden max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-bg-alt/80 border-b border-border-subtle text-text-muted sticky top-0">
                <tr>
                  <th className="p-2.5 font-bold">Key</th>
                  <th className="p-2.5 font-bold">Translation</th>
                  <th className="p-2.5 font-bold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filteredKeys.slice(0, 40).map(k => {
                  const custom = customOverrides?.[glossaryLang]?.[k];
                  const standard = currentDict[k];
                  return (
                    <tr key={k} className="hover:bg-bg-alt/40 transition-colors">
                      <td className="p-2.5 font-mono text-[11px] text-text-muted">{k}</td>
                      <td className="p-2.5 font-semibold">
                        <span className={custom ? "text-amber-500 font-bold" : "text-text-main"}>
                          {custom || standard}
                        </span>
                      </td>
                      <td className="p-2.5 text-right space-x-1.5">
                        {custom && (
                          <button
                            onClick={() => removeCustomOverride(glossaryLang, k)}
                            className="text-rose-500 hover:underline text-[11px] cursor-pointer"
                          >
                            Revert
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedKey(k);
                            setCustomValue(custom || standard);
                          }}
                          className="px-2 py-1 bg-brand-primary/10 text-brand-primary hover:bg-brand-primary/20 rounded font-semibold text-[11px] cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subtab 4: Regional Formats */}
      {activeSubTab === 'formats' && (
        <div className="bg-bg-card p-6 border border-border-subtle rounded-2xl space-y-6">
          <div>
            <h3 className="text-xs font-bold text-text-main mb-2">Reading Direction</h3>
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
                Right-to-Left (RTL)
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-border-subtle">
            <h3 className="text-xs font-bold text-text-main mb-2 flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-brand-primary" />
              Number Separator Formatting
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'comma_dot', label: 'Western Standard (1,234,567.89)' },
                { id: 'dot_comma', label: 'European Standard (1.234.567,89)' },
                { id: 'space_comma', label: 'French/ISO (1 234 567,89)' },
                { id: 'indian', label: 'South Asian (12,34,567.89)' }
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
                  <span className="font-bold text-xs">{fmt.label}</span>
                  {numberFormat === fmt.id && <Check className="w-4 h-4 text-brand-primary" />}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-border-subtle">
            <h3 className="text-xs font-bold text-text-main mb-2 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-brand-primary" />
              Date Format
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
  );
}
