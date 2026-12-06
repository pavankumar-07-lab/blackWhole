import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  HardDrive,
  Info,
  Music,
  Palette,
  Radio,
  Server,
  Shield,
  Sliders,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { createSaltedToken, pingSubsonicServer } from '../../sources/subsonic';
import { ALL_PROVIDERS } from '../../sources/registry';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
// [prefs-patch] Import preferences store and config
import { usePrefsStore } from '../../stores/prefsStore';
import { getLanguagesByIds } from '../prefs/config/languages';
import { PREFS_STRINGS } from '../prefs/config/strings';
import type { QualityTier } from '../../types/music';
import type {
  ButtonStyle,
  DockMinimizeStyle,
  GlassMaterial,
  LyricAnimationStyle,
  PlayerLayout,
  SongTransition,
  ThemeMode,
} from '../../types/settings';
import { DownloadsManager } from '../downloads/DownloadsManager';
import { DspQuickSheet } from '../player/DspQuickSheet';
// [yt-patch] YouTube settings & quota card
import { YouTubeSettingsCard } from './YouTubeSettingsCard';

type SettingsTab =
  | 'sources'
  | 'prefs'
  | 'audio'
  | 'eq'
  | 'playback'
  | 'lyrics'
  | 'appearance'
  | 'storage'
  | 'data'
  | 'about';

export default function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('sources');
  const [dspSheetOpen, setDspSheetOpen] = useState(false);

  const settings = useSettingsStore((s) => s.settings);
  const toggleSource = useSettingsStore((s) => s.toggleSource);
  const moveSourcePriority = useSettingsStore((s) => s.moveSourcePriority);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const updateAppearance = useSettingsStore((s) => s.updateAppearance);
  const updateLyrics = useSettingsStore((s) => s.updateLyrics);
  const updateDsp = useSettingsStore((s) => s.updateDsp);
  const updateSubsonic = useSettingsStore((s) => s.updateSubsonic);
  const updateScrobble = useSettingsStore((s) => s.updateScrobble);
  const resetAll = useSettingsStore((s) => s.resetAll);
  const showToast = usePlayerStore((s) => s.showToast);
  // [prefs-patch] Preferences store
  const prefs = usePrefsStore((s) => s.prefs);
  const setOnboardingDone = usePrefsStore((s) => s.setOnboardingDone);
  const clearPrefs = usePrefsStore((s) => s.clearPrefs);

  const [subUrl, setSubUrl] = useState(settings.subsonic.serverUrl);
  const [subUser, setSubUser] = useState(settings.subsonic.username);
  const [subPass, setSubPass] = useState('');

  const handleSaveSubsonic = async (e: React.FormEvent) => {
    e.preventDefault();
    const { salt, token } = subPass
      ? createSaltedToken(subPass)
      : { salt: settings.subsonic.salt, token: settings.subsonic.token };
    const cfg = {
      enabled: true,
      serverUrl: subUrl.trim(),
      username: subUser.trim(),
      salt,
      token,
    };
    updateSubsonic(cfg);
    setSubPass(''); // never retain plaintext password
    try {
      await pingSubsonicServer(cfg);
      showToast('Subsonic server connected (salted token saved)');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Subsonic connection failed');
    }
  };

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs text-[var(--bw-text-secondary)]">
          Blackwhole collects nothing. No analytics, no telemetry.
        </p>
      </header>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {(
          [
            ['sources', 'Sources', Radio],
            ['prefs', 'Music Prefs', Music],
            ['audio', 'Audio', Volume2],
            ['eq', 'EQ & DSP', Sliders],
            ['playback', 'Playback', Sparkles],
            ['lyrics', 'Lyrics', Info],
            ['appearance', 'Appearance', Palette],
            ['storage', 'Storage', HardDrive],
            ['data', 'Data', Database],
            ['about', 'About', Shield],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              tab === id
                ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'sources' && (
        <section className="space-y-4">
          <div className="space-y-2">
            {settings.sourcePriority.map((id, idx) => {
              const p = ALL_PROVIDERS[id];
              const checked = settings.enabledSources[id];
              return (
                <div
                  key={id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3.5"
                >
                  <label className="flex flex-1 items-start gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => toggleSource(id, e.target.checked)}
                      className="mt-1"
                    />
                    <div>
                      <div className="text-sm font-semibold">{p.name}</div>
                      <div className="text-xs text-[var(--bw-text-secondary)]">{p.description}</div>
                      {id === 'jamendo' && !p.isAvailable() && (
                        <div className="mt-1 text-[11px] text-[var(--bw-text-muted)]">
                          Set VITE_JAMENDO_CLIENT_ID in .env to enable Jamendo.
                        </div>
                      )}
                    </div>
                  </label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSourcePriority(id, 'up')}
                      aria-label={`Move ${p.name} up`}
                      className="rounded-full p-1.5 hover:bg-[var(--bw-bg-hover)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === settings.sourcePriority.length - 1}
                      onClick={() => moveSourcePriority(id, 'down')}
                      aria-label={`Move ${p.name} down`}
                      className="rounded-full p-1.5 hover:bg-[var(--bw-bg-hover)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* [yt-patch] Official YouTube Data API v3 settings & quota */}
          <YouTubeSettingsCard />

          {/* Subsonic / OpenSubsonic config */}
          <form
            onSubmit={(e) => void handleSaveSubsonic(e)}
            className="space-y-3 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-4"
          >
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Server className="h-4 w-4" /> Your Own Server (Navidrome / Gonic / Airsonic)
            </div>
            <p className="text-xs text-[var(--bw-text-secondary)]">
              Passwords are never stored; only a random salt + MD5 token is saved locally. Ensure
              your server sends <code>Access-Control-Allow-Origin</code> for browser streaming.
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              <input
                type="url"
                value={subUrl}
                onChange={(e) => setSubUrl(e.target.value)}
                placeholder="https://music.yourdomain.com"
                className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
              />
              <input
                type="text"
                value={subUser}
                onChange={(e) => setSubUser(e.target.value)}
                placeholder="Username"
                className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
              />
              <input
                type="password"
                value={subPass}
                onChange={(e) => setSubPass(e.target.value)}
                placeholder="Password (hashed into token)"
                className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
            >
              Test &amp; Save Server
            </button>
          </form>
        </section>
      )}

      {/* [prefs-patch] Music Preferences Tab */}
      {tab === 'prefs' && settings.featureFlags.featurePrefsOnboarding && (
        <section className="space-y-4">
          <div className="rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5">
            <h2 className="mb-2 text-sm font-semibold">{PREFS_STRINGS.settings.sectionTitle}</h2>
            <p className="mb-4 text-xs text-[var(--bw-text-secondary)]">
              {PREFS_STRINGS.settings.sectionSubtitle}
            </p>

            {/* Languages */}
            <div className="mb-4">
              <h3 className="mb-2 text-xs font-medium text-[var(--bw-text-muted)]">
                {PREFS_STRINGS.settings.languagesLabel}
              </h3>
              {prefs && prefs.languages.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {getLanguagesByIds(prefs.languages).map((lang) => (
                    <span
                      key={lang.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3 py-1.5 text-xs"
                    >
                      {lang.label}
                      {lang.nativeLabel !== lang.label && (
                        <span className="opacity-70">{lang.nativeLabel}</span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--bw-text-secondary)]">
                  {PREFS_STRINGS.settings.noLanguages}
                </p>
              )}
            </div>

            {/* Artists */}
            <div className="mb-4">
              <h3 className="mb-2 text-xs font-medium text-[var(--bw-text-muted)]">
                {PREFS_STRINGS.settings.artistsLabel}
              </h3>
              {prefs && prefs.artists.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {prefs.artists.map((artist) => (
                    <span
                      key={artist.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3 py-1.5 text-xs"
                    >
                      {artist.name}
                      {artist.nativeName && artist.nativeName !== artist.name && (
                        <span className="opacity-70">{artist.nativeName}</span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--bw-text-secondary)]">
                  {PREFS_STRINGS.settings.noArtists}
                </p>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  void setOnboardingDone(false, 1);
                  showToast('Re-opening music preferences setup…');
                }}
                className="rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
              >
                {PREFS_STRINGS.settings.rerunButton}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm(PREFS_STRINGS.settings.clearConfirm)) {
                    void clearPrefs();
                    showToast('Music preferences cleared');
                  }
                }}
                className="rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium"
              >
                {PREFS_STRINGS.settings.clearButton}
              </button>
            </div>

            <p className="mt-4 text-xs text-[var(--bw-text-muted)]">
              {PREFS_STRINGS.settings.privacyNote}
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5">
            <h3 className="mb-2 text-sm font-semibold">Feature Toggle</h3>
            <label className="flex items-center justify-between">
              <span className="text-xs">Enable music preferences & onboarding</span>
              <input
                type="checkbox"
                checked={settings.featureFlags.featurePrefsOnboarding}
                onChange={(e) =>
                  updateSettings({
                    featureFlags: { ...settings.featureFlags, featurePrefsOnboarding: e.target.checked },
                  })
                }
              />
            </label>
            <p className="mt-2 text-xs text-[var(--bw-text-secondary)]">
              When disabled, personalized shelves and language filters will not appear.
            </p>
          </div>
        </section>
      )}

      {tab === 'audio' && (
        <section className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <SelectField
            label="Wi-Fi Streaming Quality"
            value={settings.wifiQuality}
            options={[
              ['max', 'Max (Prefer FLAC / Hi-Res)'],
              ['high', 'High (320 kbps / Ogg)'],
              ['dataSaver', 'Data Saver'],
            ]}
            onChange={(v) => updateSettings({ wifiQuality: v as QualityTier })}
          />
          <SelectField
            label="Mobile Network Quality"
            value={settings.mobileQuality}
            options={[
              ['max', 'Max (Prefer FLAC)'],
              ['high', 'High'],
              ['dataSaver', 'Data Saver'],
            ]}
            onChange={(v) => updateSettings({ mobileQuality: v as QualityTier })}
          />
          <SelectField
            label="Offline Download Quality"
            value={settings.downloadQuality}
            options={[
              ['max', 'Max (Lossless / FLAC)'],
              ['high', 'High'],
              ['dataSaver', 'Data Saver'],
            ]}
            onChange={(v) => updateSettings({ downloadQuality: v as QualityTier })}
          />
          <label className="flex items-center justify-between gap-4">
            <span>Audio Cache Limit ({settings.audioCacheLimitMb} MB)</span>
            <input
              type="range"
              min={128}
              max={2048}
              step={128}
              value={settings.audioCacheLimitMb}
              onChange={(e) => updateSettings({ audioCacheLimitMb: Number(e.target.value) })}
              className="bw-range w-44"
            />
          </label>
        </section>
      )}

      {tab === 'eq' && (
        <section className="space-y-3 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5">
          <p className="text-sm text-[var(--bw-text-secondary)]">
            Configure 15-band ISO EQ, AutoEq import, ReplayGain/LUFS loudness normalization,
            crossfade, 8D/3D spatial audio, and Remix effects.
          </p>
          <button
            type="button"
            onClick={() => setDspSheetOpen(true)}
            className="rounded-full bg-[var(--bw-accent)] px-5 py-2.5 text-xs font-semibold text-[var(--bw-accent-fg)]"
          >
            Open Live DSP &amp; EQ Rack
          </button>
        </section>
      )}

      {tab === 'playback' && (
        <section className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <label className="flex items-center justify-between">
            <span>Crossfade Duration ({settings.dsp.crossfadeSeconds}s)</span>
            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={settings.dsp.crossfadeSeconds}
              onChange={(e) => updateDsp({ crossfadeSeconds: Number(e.target.value) })}
              className="bw-range w-40"
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Skip Silence</span>
            <input
              type="checkbox"
              checked={settings.dsp.skipSilence}
              onChange={(e) => updateDsp({ skipSilence: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Playback Speed ({settings.dsp.speed.toFixed(2)}×)</span>
            <input
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={settings.dsp.speed}
              onChange={(e) => updateDsp({ speed: Number(e.target.value) })}
              className="bw-range w-40"
            />
          </label>
        </section>
      )}

      {tab === 'lyrics' && (
        <section className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <SelectField
            label="Animation Style"
            value={settings.lyrics.animationStyle}
            options={[
              ['fluid', 'Fluid'],
              ['karaoke', 'Karaoke (Word-by-Word)'],
              ['focus', 'Focus'],
              ['minimal', 'Minimal'],
            ]}
            onChange={(v) => updateLyrics({ animationStyle: v as LyricAnimationStyle })}
          />
          <SelectField
            label="Font Size"
            value={settings.lyrics.fontSize}
            options={[
              ['sm', 'Small'],
              ['md', 'Medium'],
              ['lg', 'Large'],
              ['xl', 'Extra Large'],
            ]}
            onChange={(v) => updateLyrics({ fontSize: v as 'sm' | 'md' | 'lg' | 'xl' })}
          />
          <SelectField
            label="Alignment"
            value={settings.lyrics.alignment}
            options={[
              ['center', 'Center'],
              ['left', 'Left'],
            ]}
            onChange={(v) => updateLyrics({ alignment: v as 'left' | 'center' })}
          />
          <label className="flex items-center justify-between">
            <span>Active Lyric Glow</span>
            <input
              type="checkbox"
              checked={settings.lyrics.glow}
              onChange={(e) => updateLyrics({ glow: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Show Lyric Tooltip While Seeking</span>
            <input
              type="checkbox"
              checked={settings.lyrics.showWhileSeeking}
              onChange={(e) => updateLyrics({ showWhileSeeking: e.target.checked })}
            />
          </label>
        </section>
      )}

      {tab === 'appearance' && (
        <section className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <label className="flex items-center justify-between gap-4">
            <span>Greeting Name</span>
            <input
              type="text"
              value={settings.appearance.userName}
              onChange={(e) => updateAppearance({ userName: e.target.value })}
              className="w-44 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-1.5 text-xs"
            />
          </label>
          <SelectField
            label="Theme"
            value={settings.appearance.theme}
            options={[
              ['system', 'System'],
              ['dark', 'Pure Black OLED'],
              ['light', 'Light White'],
            ]}
            onChange={(v) => updateAppearance({ theme: v as ThemeMode })}
          />
          <SelectField
            label="Liquid Glass Material"
            value={settings.appearance.glassMaterial}
            options={[
              ['frosted', 'Frosted'],
              ['clear', 'Clear'],
              ['heavy', 'Heavy'],
              ['tinted', 'Tinted'],
              ['smoke', 'Smoke'],
            ]}
            onChange={(v) => updateAppearance({ glassMaterial: v as GlassMaterial })}
          />
          <SelectField
            label="Dock Scroll Behavior"
            value={settings.appearance.dockMinimizeStyle}
            options={[
              ['minimize', 'Minimize'],
              ['capsule', 'Capsule'],
              ['sink', 'Sink'],
            ]}
            onChange={(v) => updateAppearance({ dockMinimizeStyle: v as DockMinimizeStyle })}
          />
          <SelectField
            label="Player Layout"
            value={settings.appearance.playerLayout}
            options={[
              ['classic', 'Classic'],
              ['vinyl', 'Vinyl'],
              ['lyrics', 'Lyrics-first'],
              ['minimal', 'Minimal'],
              ['cassette', 'Cassette'],
              ['halo', 'Halo'],
              ['polaroid', 'Polaroid'],
            ]}
            onChange={(v) => updateAppearance({ playerLayout: v as PlayerLayout })}
          />
          <SelectField
            label="Transport Button Style"
            value={settings.appearance.buttonStyle}
            options={[
              ['bloom', 'Bloom'],
              ['capsule', 'Capsule'],
              ['orbit', 'Orbit'],
              ['morph', 'Morph'],
            ]}
            onChange={(v) => updateAppearance({ buttonStyle: v as ButtonStyle })}
          />
          <SelectField
            label="Song Transition"
            value={settings.appearance.songTransition}
            options={[
              ['fade', 'Fade'],
              ['carousel', 'Carousel'],
              ['flip', 'Flip'],
              ['deck', 'Deck'],
              ['zoom', 'Zoom'],
              ['dissolve', 'Dissolve'],
              ['cube', 'Cube'],
              ['reveal', 'Reveal'],
              ['toss', 'Toss'],
            ]}
            onChange={(v) => updateAppearance({ songTransition: v as SongTransition })}
          />
          <label className="flex items-center justify-between">
            <span>Wavy Seek Bar</span>
            <input
              type="checkbox"
              checked={settings.appearance.wavySeekBar}
              onChange={(e) => updateAppearance({ wavySeekBar: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Moving Cover Art</span>
            <input
              type="checkbox"
              checked={settings.appearance.movingCoverArt}
              onChange={(e) => updateAppearance({ movingCoverArt: e.target.checked })}
            />
          </label>
          <label className="flex items-center justify-between">
            <span>Reduce Motion</span>
            <input
              type="checkbox"
              checked={settings.appearance.reduceMotion}
              onChange={(e) => updateAppearance({ reduceMotion: e.target.checked })}
            />
          </label>
        </section>
      )}

      {tab === 'storage' && <DownloadsManager />}

      {tab === 'data' && (
        <section className="space-y-4 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <h2 className="font-semibold">Scrobbling (Optional, User Keys)</h2>
          <label className="flex items-center justify-between">
            <span>ListenBrainz Scrobbling</span>
            <input
              type="checkbox"
              checked={settings.scrobble.listenBrainzEnabled}
              onChange={(e) => updateScrobble({ listenBrainzEnabled: e.target.checked })}
            />
          </label>
          <input
            type="password"
            value={settings.scrobble.listenBrainzToken}
            onChange={(e) => updateScrobble({ listenBrainzToken: e.target.value })}
            placeholder="ListenBrainz User Token"
            className="w-full rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-4 py-2 text-xs"
          />

          <label className="flex items-center justify-between pt-2">
            <span>Last.fm Scrobbling</span>
            <input
              type="checkbox"
              checked={settings.scrobble.lastFmEnabled}
              onChange={(e) => updateScrobble({ lastFmEnabled: e.target.checked })}
            />
          </label>
          <div className="grid gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={settings.scrobble.lastFmApiKey}
              onChange={(e) => updateScrobble({ lastFmApiKey: e.target.value })}
              placeholder="Last.fm API Key"
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
            />
            <input
              type="password"
              value={settings.scrobble.lastFmApiSecret}
              onChange={(e) => updateScrobble({ lastFmApiSecret: e.target.value })}
              placeholder="Last.fm API Secret"
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
            />
            <input
              type="password"
              value={settings.scrobble.lastFmSessionKey}
              onChange={(e) => updateScrobble({ lastFmSessionKey: e.target.value })}
              placeholder="Last.fm Session Key"
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-2 text-xs"
            />
          </div>

          <div className="space-y-3 border-t border-[var(--bw-border)] pt-3">
            <label className="flex items-center justify-between">
              <span>Experimental: Local Mic Acoustic Signature</span>
              <input
                type="checkbox"
                checked={settings.featureFlags.songRecognition}
                onChange={(e) =>
                  updateSettings({
                    featureFlags: { ...settings.featureFlags, songRecognition: e.target.checked },
                  })
                }
              />
            </label>
            {/* [yt-patch] Feature flag for YouTube official embed provider */}
            <label className="flex items-center justify-between">
              <span>Enable YouTube (Official Embed) provider</span>
              <input
                type="checkbox"
                checked={settings.featureFlags.featureYouTube}
                onChange={(e) =>
                  updateSettings({
                    featureFlags: { ...settings.featureFlags, featureYouTube: e.target.checked },
                  })
                }
              />
            </label>
          </div>

          <button
            type="button"
            onClick={() => {
              resetAll();
              showToast('Reset settings to defaults');
            }}
            className="rounded-full border border-[var(--bw-border-strong)] px-4 py-2 text-xs font-medium"
          >
            Reset All Settings
          </button>
        </section>
      )}

      {tab === 'about' && (
        <section className="space-y-3 rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-5 text-sm">
          <h2 className="text-lg font-bold">Blackwhole</h2>
          <p className="font-medium">
            Blackwhole collects nothing. No analytics, no telemetry.
          </p>
          <p className="text-xs leading-relaxed text-[var(--bw-text-secondary)]">
            A free, ad-free, account-free, server-free high-resolution Progressive Web App music
            player. Inspired by OpenTune (GPL-3.0). All playlists, likes, history, and settings live
            solely in your browser&apos;s IndexedDB and Cache Storage.
          </p>
          <div className="rounded-2xl border border-[var(--bw-border)] p-3 text-xs text-[var(--bw-text-secondary)]">
            <strong>Known Browser Audio Notes:</strong>
            <ul className="mt-1 list-disc space-y-1 pl-4">
              <li>
                Browsers cannot guarantee bit-perfect/exclusive hardware output; set your OS audio
                output rate to match your DAC and file rate.
              </li>
              <li>
                iOS Safari restricts background Web Audio DSP when the screen locks; standard media
                playback continues via Media Session.
              </li>
              <li>
                Self-hosted Subsonic/OpenSubsonic servers must send CORS headers for browser playback.
              </li>
            </ul>
          </div>
        </section>
      )}

      <DspQuickSheet open={dspSheetOpen} onClose={() => setDspSheetOpen(false)} />
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<[string, string]>;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4">
      <span>{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-3.5 py-1.5 text-xs"
      >
        {options.map(([val, text]) => (
          <option key={val} value={val}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}
