import type { QualityTier, SourceId } from './music';

export type ThemeMode = 'system' | 'dark' | 'light';
export type GlassMaterial = 'frosted' | 'clear' | 'heavy' | 'tinted' | 'smoke';
export type DockMinimizeStyle = 'minimize' | 'capsule' | 'sink';
export type PlayerLayout =
  | 'classic'
  | 'vinyl'
  | 'lyrics'
  | 'minimal'
  | 'cassette'
  | 'halo'
  | 'polaroid';
export type ButtonStyle = 'bloom' | 'capsule' | 'orbit' | 'morph';
export type SongTransition =
  | 'fade'
  | 'carousel'
  | 'flip'
  | 'deck'
  | 'zoom'
  | 'dissolve'
  | 'cube'
  | 'reveal'
  | 'toss';
export type LyricAnimationStyle = 'fluid' | 'karaoke' | 'focus' | 'minimal';
export type LoudnessTarget = 'off' | 'quiet' | 'normal' | 'loud';
export type RemixPreset = 'none' | 'nightcore' | 'slowedReverb' | 'custom';

export interface SubsonicConfig {
  enabled: boolean;
  serverUrl: string;
  username: string;
  salt: string;
  token: string; // MD5(password + salt) - never store plaintext password
}

// [yt-patch] Official YouTube Data API v3 user configuration
export interface YouTubeConfig {
  enabled: boolean;
  apiKey: string;
  regionCode: string;
}

export interface ScrobbleConfig {
  listenBrainzEnabled: boolean;
  listenBrainzToken: string;
  lastFmEnabled: boolean;
  lastFmApiKey: string;
  lastFmSessionKey: string;
  lastFmApiSecret: string;
}

export interface EqBand {
  frequency: number;
  gain: number; // -12 to +12 dB
  q?: number;
  type?: BiquadFilterType;
}

export interface DspSettings {
  preampDb: number; // -12 to +6 dB
  eqEnabled: boolean;
  eqPreset: string;
  eqBands: EqBand[]; // 15 ISO bands: 25Hz .. 16kHz
  toneEnabled: boolean;
  bassBoostDb: number; // 0 to 12 dB
  trebleDb: number; // -6 to +6 dB
  balance: number; // -1 to +1
  stereoWidth: number; // 0 to 2 (1 = neutral)
  clarityEnabled: boolean;
  clarityAmount: number; // 0 to 1
  remixEnabled: boolean;
  remixPreset: RemixPreset;
  speed: number; // 0.5 to 2.0
  preservesPitch: boolean;
  reverbMix: number; // 0 to 0.8
  spatial8dEnabled: boolean;
  spatial8dSpeed: number; // Hz, default 0.15
  spatial3dEnabled: boolean;
  loudnessTarget: LoudnessTarget;
  limiterEnabled: boolean;
  crossfadeSeconds: number; // 0 = off, 1..12
  skipSilence: boolean;
}

export interface LyricsSettings {
  animationStyle: LyricAnimationStyle;
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  alignment: 'left' | 'center';
  glow: boolean;
  showWhileSeeking: boolean;
}

export interface AppearanceSettings {
  theme: ThemeMode;
  glassMaterial: GlassMaterial;
  dockMinimizeStyle: DockMinimizeStyle;
  playerLayout: PlayerLayout;
  buttonStyle: ButtonStyle;
  songTransition: SongTransition;
  wavySeekBar: boolean;
  movingCoverArt: boolean;
  reduceMotion: boolean;
  userName: string;
}

export interface AppSettings {
  enabledSources: Record<SourceId, boolean>;
  sourcePriority: SourceId[];
  wifiQuality: QualityTier;
  mobileQuality: QualityTier;
  downloadQuality: QualityTier;
  audioCacheLimitMb: number;
  dsp: DspSettings;
  lyrics: LyricsSettings;
  appearance: AppearanceSettings;
  subsonic: SubsonicConfig;
  // [yt-patch] YouTube config
  youtube: YouTubeConfig;
  scrobble: ScrobbleConfig;
  featureFlags: {
    songRecognition: boolean;
    // [prefs-patch] Feature flag for onboarding & personalization
    featurePrefsOnboarding: boolean;
    // [yt-patch] Feature flag for official YouTube Embed provider
    featureYouTube: boolean;
  };
}

export const ISO_15_FREQUENCIES = [
  25, 40, 63, 100, 160, 250, 400, 630, 1000, 1600, 2500, 4000, 6300, 10000, 16000,
] as const;

export const DEFAULT_EQ_BANDS: EqBand[] = ISO_15_FREQUENCIES.map((frequency) => ({
  frequency,
  gain: 0,
  q: 1.4,
  type: 'peaking',
}));

export const DEFAULT_SETTINGS: AppSettings = {
  enabledSources: {
    internetArchive: true,
    jamendo: Boolean(import.meta.env.VITE_JAMENDO_CLIENT_ID),
    audius: true,
    musopen: true,
    local: true,
    subsonic: false,
    radioBrowser: true,
    // [yt-patch] Inactive until user supplies an API key
    youtube: Boolean(import.meta.env.VITE_YOUTUBE_API_KEY),
  },
  sourcePriority: [
    'local',
    'subsonic',
    'internetArchive',
    'jamendo',
    'audius',
    'musopen',
    'radioBrowser',
    // [yt-patch] YouTube embed provider
    'youtube',
  ],
  wifiQuality: 'max',
  mobileQuality: 'high',
  downloadQuality: 'max',
  audioCacheLimitMb: 512,
  dsp: {
    preampDb: 0,
    eqEnabled: false,
    eqPreset: 'Flat',
    eqBands: DEFAULT_EQ_BANDS,
    toneEnabled: false,
    bassBoostDb: 0,
    trebleDb: 0,
    balance: 0,
    stereoWidth: 1,
    clarityEnabled: false,
    clarityAmount: 0.4,
    remixEnabled: false,
    remixPreset: 'none',
    speed: 1,
    preservesPitch: true,
    reverbMix: 0,
    spatial8dEnabled: false,
    spatial8dSpeed: 0.14,
    spatial3dEnabled: false,
    loudnessTarget: 'off',
    limiterEnabled: false,
    crossfadeSeconds: 0,
    skipSilence: false,
  },
  lyrics: {
    animationStyle: 'fluid',
    fontSize: 'lg',
    alignment: 'center',
    glow: true,
    showWhileSeeking: true,
  },
  appearance: {
    theme: 'system',
    glassMaterial: 'frosted',
    dockMinimizeStyle: 'minimize',
    playerLayout: 'classic',
    buttonStyle: 'bloom',
    songTransition: 'fade',
    wavySeekBar: true,
    movingCoverArt: true,
    reduceMotion: false,
    userName: 'Listener',
  },
  subsonic: {
    enabled: false,
    serverUrl: '',
    username: '',
    salt: '',
    token: '',
  },
  // [yt-patch] Default YouTube config (reads optional VITE_YOUTUBE_API_KEY for local dev)
  youtube: {
    enabled: Boolean(import.meta.env.VITE_YOUTUBE_API_KEY),
    apiKey: (import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined) ?? '',
    regionCode: 'IN',
  },
  scrobble: {
    listenBrainzEnabled: false,
    listenBrainzToken: '',
    lastFmEnabled: false,
    lastFmApiKey: '',
    lastFmSessionKey: '',
    lastFmApiSecret: '',
  },
  featureFlags: {
    songRecognition: true,
    // [prefs-patch] Feature flag for onboarding & personalization (default ON)
    featurePrefsOnboarding: true,
    // [yt-patch] Feature flag for official YouTube Embed provider (default ON, inactive without key)
    featureYouTube: true,
  },
};
