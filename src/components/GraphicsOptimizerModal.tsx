import React from 'react';
import { 
  usePerformanceStore, 
  GraphicsQuality 
} from '../store/usePerformanceStore';
import { 
  Gauge, 
  Sparkles, 
  Zap, 
  Cpu, 
  Check, 
  RotateCcw, 
  Layers, 
  ShieldCheck,
  EyeOff,
  Flame
} from 'lucide-react';

export default function GraphicsOptimizerModal({
  isOpen,
  onClose
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const {
    graphicsQuality,
    disableAnimations,
    disableBlur,
    disableShadows,
    lowDpiMode,
    virtualizedLists,
    reducedTransparency,
    fpsLimit,
    setGraphicsQuality,
    toggleSetting,
    setSetting,
    optimizeForLaggyComputer,
    resetToDefaults
  } = usePerformanceStore();

  if (!isOpen) return null;

  const presets: { id: GraphicsQuality; title: string; desc: string; icon: any }[] = [
    {
      id: 'ultra_low',
      title: 'potato / maximum speed',
      desc: 'zero animations, no blurs, solid cards, instant 60fps on slow or old computers',
      icon: Flame
    },
    {
      id: 'low',
      title: 'smooth performance',
      desc: 'minimal effects, reduced shadows, snappy responsiveness',
      icon: Zap
    },
    {
      id: 'balanced',
      title: 'standard balanced',
      desc: 'optimal fidelity with light smooth transitions',
      icon: Cpu
    },
    {
      id: 'high',
      title: 'high fidelity',
      desc: 'full animations, crisp shadows, and glass backdrop effects',
      icon: Sparkles
    },
    {
      id: 'ultra',
      title: 'ultra fluid',
      desc: '120fps uncapped animations and maximum visual detail',
      icon: Gauge
    }
  ];

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4">
      <div 
        className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity" 
        onClick={onClose} 
      />

      <div className="relative w-full max-w-xl bg-bg-card rounded-2xl border border-border-subtle p-6 shadow-xl z-10 space-y-6 max-h-[90vh] overflow-y-auto">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-brand-primary/10 text-brand-primary border border-brand-primary/20 flex items-center gap-1">
                <Gauge className="w-3 h-3 text-brand-primary" /> graphics & speed optimizer
              </span>
              <span className="text-[11px] text-text-muted font-medium">• lag-free engine</span>
            </div>
            <h2 className="text-xl font-bold text-text-main font-display">
              system graphics & performance
            </h2>
            <p className="text-xs text-text-muted">
              adjust interface rendering quality for slow or low-spec computers to eliminate lag and boost frame rates.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-text-muted hover:bg-bg-alt hover:text-text-main transition-colors cursor-pointer text-xs"
          >
            ✕
          </button>
        </div>

        {/* 1-Click Speed Booster */}
        <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="text-xs font-bold text-amber-700 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" /> experiencing lag or slow response?
            </h4>
            <p className="text-[11px] text-text-muted">
              instantly apply potato mode settings to maximize fps on low-spec hardware.
            </p>
          </div>
          <button
            onClick={optimizeForLaggyComputer}
            className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shrink-0 flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer active:scale-95"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>boost system speed</span>
          </button>
        </div>

        {/* Quality Presets */}
        <div className="space-y-2">
          <label className="text-[11px] font-semibold text-text-muted block">
            graphics quality preset
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {presets.map((preset) => {
              const Icon = preset.icon;
              const isSelected = graphicsQuality === preset.id;
              return (
                <button
                  key={preset.id}
                  onClick={() => setGraphicsQuality(preset.id)}
                  className={`p-3 rounded-xl border text-left transition-all flex items-start gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-brand-primary/10 border-brand-primary text-text-main shadow-xs ring-1 ring-brand-primary/20'
                      : 'bg-bg-card border-border-subtle hover:bg-bg-alt text-text-muted'
                  }`}
                >
                  <div className={`p-2 rounded-lg shrink-0 ${
                    isSelected ? 'bg-brand-primary text-white' : 'bg-bg-alt text-text-muted'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-text-main">
                        {preset.title}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-brand-primary shrink-0" />}
                    </div>
                    <p className="text-[10px] text-text-muted leading-tight">
                      {preset.desc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Fine-Tuning Switches */}
        <div className="space-y-2 border-t border-border-subtle pt-4">
          <label className="text-[11px] font-semibold text-text-muted block">
            custom rendering switches
          </label>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <label className="flex items-center justify-between p-2.5 rounded-lg border border-border-subtle bg-bg-card hover:bg-bg-alt cursor-pointer">
              <span className="text-text-main font-medium">disable all transitions</span>
              <input
                type="checkbox"
                checked={disableAnimations}
                onChange={() => toggleSetting('disableAnimations')}
                className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary/30"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-lg border border-border-subtle bg-bg-card hover:bg-bg-alt cursor-pointer">
              <span className="text-text-main font-medium">disable backdrop blur</span>
              <input
                type="checkbox"
                checked={disableBlur}
                onChange={() => toggleSetting('disableBlur')}
                className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary/30"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-lg border border-border-subtle bg-bg-card hover:bg-bg-alt cursor-pointer">
              <span className="text-text-main font-medium">disable drop shadows</span>
              <input
                type="checkbox"
                checked={disableShadows}
                onChange={() => toggleSetting('disableShadows')}
                className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary/30"
              />
            </label>

            <label className="flex items-center justify-between p-2.5 rounded-lg border border-border-subtle bg-bg-card hover:bg-bg-alt cursor-pointer">
              <span className="text-text-main font-medium">high contrast textures</span>
              <input
                type="checkbox"
                checked={lowDpiMode}
                onChange={() => toggleSetting('lowDpiMode')}
                className="w-4 h-4 rounded text-brand-primary focus:ring-brand-primary/30"
              />
            </label>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between border-t border-border-subtle pt-4">
          <button
            onClick={resetToDefaults}
            className="text-xs text-text-muted hover:text-text-main flex items-center gap-1.5 font-medium transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>reset to defaults</span>
          </button>
          
          <button
            onClick={onClose}
            className="px-4 py-2 bg-brand-primary text-white text-xs font-semibold rounded-lg hover:opacity-90 shadow-sm cursor-pointer"
          >
            done
          </button>
        </div>
      </div>
    </div>
  );
}
