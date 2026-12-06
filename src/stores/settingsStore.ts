import { create } from 'zustand';
import { db } from '../data/db';
import { EQ_PRESETS, parseAutoEqParametric } from '../audio/eqPresets';
import {
  DEFAULT_EQ_BANDS,
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppearanceSettings,
  type DspSettings,
  type LyricsSettings,
  type ScrobbleConfig,
  type SubsonicConfig,
  // [yt-patch] YouTube config type
  type YouTubeConfig,
} from '../types/settings';
import type { SourceId } from '../types/music';

interface SettingsState {
  settings: AppSettings;
  loaded: boolean;
  load: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => void;
  updateDsp: (patch: Partial<DspSettings>) => void;
  setEqBandGain: (index: number, gain: number) => void;
  applyEqPreset: (presetName: string) => void;
  importAutoEq: (text: string) => number;
  updateAppearance: (patch: Partial<AppearanceSettings>) => void;
  updateLyrics: (patch: Partial<LyricsSettings>) => void;
  updateSubsonic: (patch: Partial<SubsonicConfig>) => void;
  // [yt-patch] Update YouTube config
  updateYouTube: (patch: Partial<YouTubeConfig>) => void;
  updateScrobble: (patch: Partial<ScrobbleConfig>) => void;
  toggleSource: (id: SourceId, enabled: boolean) => void;
  moveSourcePriority: (id: SourceId, direction: 'up' | 'down') => void;
  resetAll: () => void;
}

function mergeSettings(saved?: Partial<AppSettings>): AppSettings {
  if (!saved) return DEFAULT_SETTINGS;
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    enabledSources: {
      ...DEFAULT_SETTINGS.enabledSources,
      ...(saved.enabledSources ?? {}),
    },
    dsp: {
      ...DEFAULT_SETTINGS.dsp,
      ...(saved.dsp ?? {}),
      eqBands:
        saved.dsp?.eqBands?.length === 15
          ? saved.dsp.eqBands
          : DEFAULT_EQ_BANDS.map((b) => ({ ...b })),
    },
    lyrics: {
      ...DEFAULT_SETTINGS.lyrics,
      ...(saved.lyrics ?? {}),
    },
    appearance: {
      ...DEFAULT_SETTINGS.appearance,
      ...(saved.appearance ?? {}),
    },
    subsonic: {
      ...DEFAULT_SETTINGS.subsonic,
      ...(saved.subsonic ?? {}),
    },
    // [yt-patch] Merge YouTube config
    youtube: {
      ...DEFAULT_SETTINGS.youtube,
      ...(saved.youtube ?? {}),
    },
    scrobble: {
      ...DEFAULT_SETTINGS.scrobble,
      ...(saved.scrobble ?? {}),
    },
    featureFlags: {
      ...DEFAULT_SETTINGS.featureFlags,
      ...(saved.featureFlags ?? {}),
    },
  };
}

function persistSettings(settings: AppSettings) {
  void db.settings.put({ key: 'app', value: settings }).catch(() => {});
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,

  load: async () => {
    try {
      const record = await db.settings.get('app');
      const merged = mergeSettings(record?.value as Partial<AppSettings> | undefined);
      set({ settings: merged, loaded: true });
    } catch {
      set({ loaded: true });
    }
  },

  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    set({ settings: next });
    persistSettings(next);
  },

  updateDsp: (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, dsp: { ...cur.dsp, ...patch } };
    set({ settings: next });
    persistSettings(next);
  },

  setEqBandGain: (index, gain) => {
    const cur = get().settings;
    const bands = cur.dsp.eqBands.map((b, i) =>
      i === index ? { ...b, gain: Math.max(-12, Math.min(12, gain)) } : b,
    );
    const next: AppSettings = {
      ...cur,
      dsp: { ...cur.dsp, eqEnabled: true, eqPreset: 'Custom', eqBands: bands },
    };
    set({ settings: next });
    persistSettings(next);
  },

  applyEqPreset: (presetName) => {
    const values = EQ_PRESETS[presetName];
    if (!values) return;
    const cur = get().settings;
    const bands = cur.dsp.eqBands.map((b, i) => ({ ...b, gain: values[i] ?? 0 }));
    const next: AppSettings = {
      ...cur,
      dsp: {
        ...cur.dsp,
        eqEnabled: presetName !== 'Flat' ? true : cur.dsp.eqEnabled,
        eqPreset: presetName,
        eqBands: bands,
      },
    };
    set({ settings: next });
    persistSettings(next);
  },

  importAutoEq: (text) => {
    const { preampDb, bands, filterCount } = parseAutoEqParametric(text);
    if (filterCount === 0) return 0;
    const cur = get().settings;
    const next: AppSettings = {
      ...cur,
      dsp: {
        ...cur.dsp,
        eqEnabled: true,
        eqPreset: 'AutoEq Import',
        preampDb,
        eqBands: bands,
      },
    };
    set({ settings: next });
    persistSettings(next);
    return filterCount;
  },

  updateAppearance: (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, appearance: { ...cur.appearance, ...patch } };
    set({ settings: next });
    persistSettings(next);
  },

  updateLyrics: (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, lyrics: { ...cur.lyrics, ...patch } };
    set({ settings: next });
    persistSettings(next);
  },

  updateSubsonic: (patch) => {
    const cur = get().settings;
    const subsonic = { ...cur.subsonic, ...patch };
    const next: AppSettings = {
      ...cur,
      subsonic,
      enabledSources: { ...cur.enabledSources, subsonic: subsonic.enabled },
    };
    set({ settings: next });
    persistSettings(next);
  },

  // [yt-patch] Update YouTube Data API configuration
  updateYouTube: (patch) => {
    const cur = get().settings;
    const youtube = { ...cur.youtube, ...patch };
    const next: AppSettings = {
      ...cur,
      youtube,
      enabledSources: { ...cur.enabledSources, youtube: youtube.enabled },
    };
    set({ settings: next });
    persistSettings(next);
  },

  updateScrobble: (patch) => {
    const cur = get().settings;
    const next: AppSettings = { ...cur, scrobble: { ...cur.scrobble, ...patch } };
    set({ settings: next });
    persistSettings(next);
  },

  toggleSource: (id, enabled) => {
    const cur = get().settings;
    const next: AppSettings = {
      ...cur,
      enabledSources: { ...cur.enabledSources, [id]: enabled },
    };
    set({ settings: next });
    persistSettings(next);
  },

  moveSourcePriority: (id, direction) => {
    const cur = get().settings;
    const list = [...cur.sourcePriority];
    const idx = list.indexOf(id);
    if (idx === -1) return;
    const target = direction === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= list.length) return;
    const tmp = list[target]!;
    list[target] = list[idx]!;
    list[idx] = tmp;
    const next: AppSettings = { ...cur, sourcePriority: list };
    set({ settings: next });
    persistSettings(next);
  },

  resetAll: () => {
    set({ settings: DEFAULT_SETTINGS });
    persistSettings(DEFAULT_SETTINGS);
  },
}));
