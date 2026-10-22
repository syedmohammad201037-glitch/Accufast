import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type GraphicsQuality = 'ultra_low' | 'low' | 'balanced' | 'high' | 'ultra';

export interface PerformanceSettings {
  graphicsQuality: GraphicsQuality;
  disableAnimations: boolean;
  disableBlur: boolean;
  disableShadows: boolean;
  lowDpiMode: boolean;
  hardwareAcceleration: boolean;
  virtualizedLists: boolean;
  reducedTransparency: boolean;
  fpsLimit: number;
}

interface PerformanceState extends PerformanceSettings {
  setGraphicsQuality: (quality: GraphicsQuality) => void;
  toggleSetting: (key: keyof PerformanceSettings) => void;
  setSetting: <K extends keyof PerformanceSettings>(key: K, value: PerformanceSettings[K]) => void;
  optimizeForLaggyComputer: () => void;
  resetToDefaults: () => void;
}

const QUALITY_PRESETS: Record<GraphicsQuality, Omit<PerformanceSettings, 'graphicsQuality'>> = {
  ultra_low: {
    disableAnimations: true,
    disableBlur: true,
    disableShadows: true,
    lowDpiMode: true,
    hardwareAcceleration: false,
    virtualizedLists: true,
    reducedTransparency: true,
    fpsLimit: 30,
  },
  low: {
    disableAnimations: true,
    disableBlur: true,
    disableShadows: false,
    lowDpiMode: false,
    hardwareAcceleration: true,
    virtualizedLists: true,
    reducedTransparency: true,
    fpsLimit: 45,
  },
  balanced: {
    disableAnimations: false,
    disableBlur: false,
    disableShadows: false,
    lowDpiMode: false,
    hardwareAcceleration: true,
    virtualizedLists: true,
    reducedTransparency: false,
    fpsLimit: 60,
  },
  high: {
    disableAnimations: false,
    disableBlur: false,
    disableShadows: false,
    lowDpiMode: false,
    hardwareAcceleration: true,
    virtualizedLists: true,
    reducedTransparency: false,
    fpsLimit: 90,
  },
  ultra: {
    disableAnimations: false,
    disableBlur: false,
    disableShadows: false,
    lowDpiMode: false,
    hardwareAcceleration: true,
    virtualizedLists: false,
    reducedTransparency: false,
    fpsLimit: 120,
  }
};

const DEFAULT_SETTINGS: PerformanceSettings = {
  graphicsQuality: 'balanced',
  ...QUALITY_PRESETS.balanced,
};

export const usePerformanceStore = create<PerformanceState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,

      setGraphicsQuality: (quality: GraphicsQuality) => {
        const preset = QUALITY_PRESETS[quality];
        set({
          graphicsQuality: quality,
          ...preset,
        });
        applyPerformanceToDOM({ graphicsQuality: quality, ...preset });
      },

      toggleSetting: (key) => {
        set((state) => {
          const val = state[key];
          if (typeof val === 'boolean') {
            const next = { ...state, [key]: !val };
            applyPerformanceToDOM(next);
            return next;
          }
          return state;
        });
      },

      setSetting: (key, value) => {
        set((state) => {
          const next = { ...state, [key]: value };
          applyPerformanceToDOM(next);
          return next;
        });
      },

      optimizeForLaggyComputer: () => {
        const preset = QUALITY_PRESETS.ultra_low;
        set({
          graphicsQuality: 'ultra_low',
          ...preset,
        });
        applyPerformanceToDOM({ graphicsQuality: 'ultra_low', ...preset });
      },

      resetToDefaults: () => {
        set(DEFAULT_SETTINGS);
        applyPerformanceToDOM(DEFAULT_SETTINGS);
      },
    }),
    {
      name: 'accufast_performance_settings',
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyPerformanceToDOM(state);
        }
      }
    }
  )
);

export function applyPerformanceToDOM(settings: PerformanceSettings) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;

  if (settings.disableAnimations || settings.graphicsQuality === 'ultra_low') {
    root.classList.add('perf-no-animations');
  } else {
    root.classList.remove('perf-no-animations');
  }

  if (settings.disableBlur || settings.graphicsQuality === 'ultra_low' || settings.graphicsQuality === 'low') {
    root.classList.add('perf-no-blur');
  } else {
    root.classList.remove('perf-no-blur');
  }

  if (settings.disableShadows || settings.graphicsQuality === 'ultra_low') {
    root.classList.add('perf-no-shadows');
  } else {
    root.classList.remove('perf-no-shadows');
  }

  if (settings.reducedTransparency || settings.graphicsQuality === 'ultra_low' || settings.graphicsQuality === 'low') {
    root.classList.add('perf-solid-bg');
  } else {
    root.classList.remove('perf-solid-bg');
  }

  if (settings.lowDpiMode || settings.graphicsQuality === 'ultra_low') {
    root.classList.add('perf-low-dpi');
  } else {
    root.classList.remove('perf-low-dpi');
  }
}
