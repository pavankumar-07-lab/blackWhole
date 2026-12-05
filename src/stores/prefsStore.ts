// [prefs-patch] User Preferences Store
import { create } from 'zustand';
import { getUserPrefs, saveUserPrefs, clearUserPrefs } from '../data/repositories';
import type { UserPrefsRecord } from '../data/db';

export interface PrefsArtist {
  id: string;
  name: string;
  nativeName?: string;
  mbid?: string;
  languages: string[];
}

interface PrefsState {
  prefs: UserPrefsRecord | null;
  loaded: boolean;
  load: () => Promise<void>;
  updateLanguages: (languages: string[]) => Promise<void>;
  updateArtists: (artists: PrefsArtist[]) => Promise<void>;
  setOnboardingDone: (done: boolean, version?: number) => Promise<void>;
  clearPrefs: () => Promise<void>;
}

const DEFAULT_PREFS: UserPrefsRecord = {
  id: 'main',
  languages: [],
  artists: [],
  onboardingDone: false,
  onboardingVersion: 1,
  updatedAt: Date.now(),
};

export const usePrefsStore = create<PrefsState>((set, get) => ({
  prefs: null,
  loaded: false,

  load: async () => {
    try {
      const saved = await getUserPrefs();
      set({ prefs: saved ?? DEFAULT_PREFS, loaded: true });
    } catch (err) {
      console.error('[prefsStore] Failed to load preferences:', err);
      set({ prefs: DEFAULT_PREFS, loaded: true });
    }
  },

  updateLanguages: async (languages: string[]) => {
    const current = get().prefs ?? DEFAULT_PREFS;
    const updated: UserPrefsRecord = {
      ...current,
      languages,
      updatedAt: Date.now(),
    };
    await saveUserPrefs(updated);
    set({ prefs: updated });
  },

  updateArtists: async (artists: PrefsArtist[]) => {
    const current = get().prefs ?? DEFAULT_PREFS;
    const updated: UserPrefsRecord = {
      ...current,
      artists,
      updatedAt: Date.now(),
    };
    await saveUserPrefs(updated);
    set({ prefs: updated });
  },

  setOnboardingDone: async (done: boolean, version = 1) => {
    const current = get().prefs ?? DEFAULT_PREFS;
    const updated: UserPrefsRecord = {
      ...current,
      onboardingDone: done,
      onboardingVersion: version,
      updatedAt: Date.now(),
    };
    await saveUserPrefs(updated);
    set({ prefs: updated });
  },

  clearPrefs: async () => {
    await clearUserPrefs();
    set({ prefs: DEFAULT_PREFS });
  },
}));
