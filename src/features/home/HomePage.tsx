import { useCallback, useEffect, useState } from 'react';
import { Disc3, Play, Radio, RefreshCw, Settings, Sparkles, TrendingUp, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { generateDailyMixes, getRecentHistory, type DailyMix } from '../../data/repositories';
import { fetchHomeSections } from '../../sources/registry';
import { radioBrowserProvider } from '../../sources/radioBrowser';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
// [prefs-patch] Import preferences store and personalized shelves
import { usePrefsStore } from '../../stores/prefsStore';
import { generatePersonalizedShelves } from '../prefs/recommend/personalizedShelves';
import type { BrowseSection, Track } from '../../types/music';
import { BlackwholeLogo } from '../../ui/Logo';
import { CardGridSkeleton, TrackListSkeleton } from '../../ui/Skeleton';
import { TrackRow } from '../../ui/TrackRow';
import { getGreeting, hashGradientFromText } from '../../utils/format';

export default function HomePage() {
  const userName = useSettingsStore((s) => s.settings.appearance.userName);
  const featureEnabled = useSettingsStore((s) => s.settings.featureFlags.featurePrefsOnboarding);
  const playTrack = usePlayerStore((s) => s.playTrack);
  // [prefs-patch] Get user preferences
  const prefs = usePrefsStore((s) => s.prefs);
  const [sections, setSections] = useState<BrowseSection[]>([]);
  // [prefs-patch] Track personalized shelves separately
  const [personalizedSections, setPersonalizedSections] = useState<BrowseSection[]>([]);
  const [mixes, setMixes] = useState<DailyMix[]>([]);
  const [quickPicks, setQuickPicks] = useState<Track[]>([]);
  const [radioTracks, setRadioTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async (signal?: AbortSignal) => {
    try {
      const [homeRes, mixRes, histRes, radioRes] = await Promise.all([
        fetchHomeSections(signal).catch(() => []),
        generateDailyMixes().catch(() => []),
        getRecentHistory(12).catch(() => []),
        radioBrowserProvider.browse('top', signal).catch(() => ({ id: 'r', title: 'Radio', tracks: [] })),
      ]);
      if (signal?.aborted) return;

      setSections(homeRes);
      setMixes(mixRes);
      setRadioTracks(radioRes.tracks.slice(0, 8));

      const historyTracks = histRes.map((h) => h.track);
      const fallbackTracks = homeRes.flatMap((s) => s.tracks).slice(0, 10);
      setQuickPicks(historyTracks.length > 0 ? historyTracks : fallbackTracks);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  // [prefs-patch] Load personalized shelves when feature enabled and prefs exist
  const loadPersonalizedData = useCallback(async (signal?: AbortSignal) => {
    if (!featureEnabled || !prefs || (!prefs.languages.length && !prefs.artists.length)) {
      setPersonalizedSections([]);
      return;
    }
    try {
      const personalShelves = await generatePersonalizedShelves(prefs, signal);
      if (!signal?.aborted) {
        setPersonalizedSections(personalShelves);
      }
    } catch (err) {
      if (!signal?.aborted) {
        console.warn('[HomePage] Failed to load personalized shelves:', err);
        setPersonalizedSections([]);
      }
    }
  }, [featureEnabled, prefs]);

  useEffect(() => {
    const ac = new AbortController();
    void loadData(ac.signal);
    // [prefs-patch] Load personalized shelves in parallel
    void loadPersonalizedData(ac.signal);
    return () => ac.abort();
  }, [loadData, loadPersonalizedData]);

  const handleRefresh = () => {
    setRefreshing(true);
    void loadData();
    // [prefs-patch] Also refresh personalized shelves
    void loadPersonalizedData();
  };

  return (
    <div className="space-y-8 pb-36 lg:pb-24">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--bw-text-muted)]">
            Blackwhole
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {getGreeting(userName)}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            aria-label="Refresh home shelves"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--bw-border)] hover:bg-[var(--bw-bg-hover)]"
          >
            {refreshing ? (
              <BlackwholeLogo size={20} className="animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
          </button>
          <Link
            to="/settings"
            aria-label="Open Settings"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--bw-border)] hover:bg-[var(--bw-bg-hover)] lg:hidden"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </header>

      {/* Quick feature pills */}
      <nav aria-label="Quick features" className="flex gap-2 overflow-x-auto pb-1">
        <QuickChip to="/radio" icon={<Radio className="h-4 w-4" />} label="Live Radio" />
        <QuickChip to="/replay" icon={<TrendingUp className="h-4 w-4" />} label="Replay Stats" />
        <QuickChip to="/wrapped" icon={<Sparkles className="h-4 w-4" />} label="Wrapped" />
        <QuickChip to="/together" icon={<Users className="h-4 w-4" />} label="Listen Together" />
      </nav>

      {/* Daily Mixes generated on-device */}
      {mixes.length > 0 && (
        <section aria-labelledby="mixes-heading" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 id="mixes-heading" className="text-lg font-semibold tracking-tight">
              Daily Mixes
            </h2>
            <span className="text-xs text-[var(--bw-text-muted)]">Generated on-device</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {mixes.map((mix) => (
              <button
                key={mix.id}
                type="button"
                onClick={() => {
                  const first = mix.tracks[0];
                  if (first) void playTrack(first, mix.tracks, 0);
                }}
                className="group rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3 text-left transition hover:border-[var(--bw-border-strong)]"
              >
                <div
                  className="relative flex aspect-square w-full items-end overflow-hidden rounded-xl p-3"
                  style={{ background: hashGradientFromText(mix.title) }}
                >
                  <Disc3 className="absolute right-3 top-3 h-5 w-5 text-white/40 transition-transform group-hover:rotate-45" />
                  <span className="text-sm font-bold leading-tight text-white">{mix.title}</span>
                </div>
                <p className="mt-2 truncate text-xs text-[var(--bw-text-secondary)]">
                  {mix.subtitle} · {mix.tracks.length} tracks
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* [prefs-patch] Personalized shelves (inserted before Quick Picks) */}
      {personalizedSections.map((section) => (
        <section key={section.id} className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">{section.title}</h2>
            {section.subtitle && (
              <p className="text-xs text-[var(--bw-text-muted)]">{section.subtitle}</p>
            )}
          </div>
          {section.tracks.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {section.tracks.slice(0, 8).map((track, i) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void playTrack(track, section.tracks, i)}
                  className="group rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-2.5 text-left transition hover:border-[var(--bw-border-strong)]"
                >
                  <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--bw-bg-card)]">
                    {track.artwork ? (
                      <img
                        src={track.artwork}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-lg font-bold text-white/60"
                        style={{ background: hashGradientFromText(track.title) }}
                      >
                        {track.title.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/80 text-white opacity-0 transition-opacity group-hover:opacity-100">
                      <Play className="h-3.5 w-3.5 fill-current" />
                    </span>
                  </div>
                  <div className="mt-2 truncate text-sm font-medium">{track.title}</div>
                  <div className="truncate text-xs text-[var(--bw-text-secondary)]">
                    {track.artist}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      ))}

      {/* Quick Picks */}
      <section aria-labelledby="quick-picks-heading" className="space-y-3">
        <h2 id="quick-picks-heading" className="text-lg font-semibold tracking-tight">
          Quick Picks
        </h2>
        {loading ? (
          <TrackListSkeleton rows={5} />
        ) : quickPicks.length === 0 ? (
          <div className="rounded-2xl border border-[var(--bw-border)] p-6 text-center text-sm text-[var(--bw-text-secondary)]">
            No tracks loaded yet. Try Search, import Local Files in Library, or enable a source in Settings.
          </div>
        ) : (
          <div className="grid gap-1 md:grid-cols-2">
            {quickPicks.slice(0, 8).map((track, idx) => (
              <TrackRow key={track.id} track={track} index={idx} queue={quickPicks} />
            ))}
          </div>
        )}
      </section>

      {/* Open Source Shelves */}
      {loading ? (
        <CardGridSkeleton cards={4} />
      ) : (
        sections.map((section) => (
          <section key={section.id} className="space-y-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">{section.title}</h2>
              {section.subtitle && (
                <p className="text-xs text-[var(--bw-text-muted)]">{section.subtitle}</p>
              )}
            </div>
            {section.tracks.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {section.tracks.slice(0, 8).map((track, i) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => void playTrack(track, section.tracks, i)}
                    className="group rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-2.5 text-left transition hover:border-[var(--bw-border-strong)]"
                  >
                    <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--bw-bg-card)]">
                      {track.artwork ? (
                        <img
                          src={track.artwork}
                          alt=""
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="flex h-full w-full items-center justify-center text-lg font-bold text-white/60"
                          style={{ background: hashGradientFromText(track.title) }}
                        >
                          {track.title.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="absolute bottom-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/80 text-white opacity-0 transition-opacity group-hover:opacity-100">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    </div>
                    <div className="mt-2 truncate text-sm font-medium">{track.title}</div>
                    <div className="truncate text-xs text-[var(--bw-text-secondary)]">
                      {track.artist}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        ))
      )}

      {/* Live Radio Shelf */}
      {radioTracks.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Live Radio</h2>
            <Link to="/radio" className="text-xs font-medium text-[var(--bw-text-secondary)] underline">
              Browse 50,000+ stations
            </Link>
          </div>
          <div className="grid gap-1 md:grid-cols-2">
            {radioTracks.slice(0, 6).map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} queue={radioTracks} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function QuickChip({
  to,
  icon,
  label,
}: {
  to: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <Link
      to={to}
      className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-4 py-2 text-xs font-medium hover:border-[var(--bw-border-strong)] hover:bg-[var(--bw-bg-hover)]"
    >
      {icon}
      {label}
    </Link>
  );
}
