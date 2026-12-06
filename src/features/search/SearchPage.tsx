import { useEffect, useRef, useState } from 'react';
import { Clock, Disc, Mic, Radio, Search as SearchIcon, Trash2, User, X } from 'lucide-react';
import {
  addRecentSearch,
  clearRecentSearches,
  getPlaylists,
  getRecentSearches,
  toggleSavedCollection,
} from '../../data/repositories';
import { searchAllSources } from '../../sources/registry';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
// [prefs-patch] Import preferences and search enhancer
import { usePrefsStore } from '../../stores/prefsStore';
import {
  buildArtistAliasMap,
  expandQueryWithAliases,
  generateTransliterationVariants,
  normalizeQuery,
} from '../prefs/search/searchEnhancer';
import { ARTIST_SEEDS } from '../prefs/config/artists';
import { getLanguagesByIds } from '../prefs/config/languages';
import { PREFS_STRINGS } from '../prefs/config/strings';
import type { Album, Artist, Playlist, Track } from '../../types/music';
import { TrackListSkeleton } from '../../ui/Skeleton';
import { TrackRow } from '../../ui/TrackRow';

type Segment = 'all' | 'tracks' | 'albums' | 'artists' | 'playlists' | 'radio';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [segment, setSegment] = useState<Segment>('all');
  // [prefs-patch] Add language filter state
  const [languageFilter, setLanguageFilter] = useState<string>('all');
  const [recent, setRecent] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [artists, setArtists] = useState<Artist[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [radio, setRadio] = useState<Track[]>([]);
  const [listeningMic, setListeningMic] = useState(false);
  const [micNote, setMicNote] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const showToast = usePlayerStore((s) => s.showToast);
  const songRecognitionEnabled = useSettingsStore((s) => s.settings.featureFlags.songRecognition);
  // [prefs-patch] Get preferences and feature flag
  const featureEnabled = useSettingsStore((s) => s.settings.featureFlags.featurePrefsOnboarding);
  // [yt-patch] Check if YouTube provider is active for 500ms quota-guard debounce
  const ytFeatureOn = useSettingsStore((s) => s.settings.featureFlags.featureYouTube);
  const ytKeySet = useSettingsStore((s) =>
    Boolean(s.settings.youtube.apiKey || import.meta.env.VITE_YOUTUBE_API_KEY),
  );
  const prefs = usePrefsStore((s) => s.prefs);

  useEffect(() => {
    void getRecentSearches(10).then(setRecent);
  }, []);

  const runSearch = async (q: string) => {
    const clean = q.trim();
    if (!clean) {
      setTracks([]);
      setAlbums([]);
      setArtists([]);
      setPlaylists([]);
      setRadio([]);
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setLoading(true);

    try {
      await addRecentSearch(clean);
      setRecent(await getRecentSearches(10));

      // [prefs-patch] Generate query variants if feature enabled
      let searchQueries = [clean];
      if (featureEnabled && prefs) {
        const normalized = normalizeQuery(clean);
        const variants = generateTransliterationVariants(normalized);

        // Build alias map and expand
        const aliasMap = buildArtistAliasMap(ARTIST_SEEDS);
        const expanded = new Set<string>(variants);
        expandQueryWithAliases(normalized, aliasMap).forEach((q) => expanded.add(q));

        searchQueries = Array.from(expanded).slice(0, 3); // Max 3 queries
      }

      // Run searches with variants (original query first)
      const results = await Promise.allSettled(
        searchQueries.map((searchQuery) => searchAllSources(searchQuery, ac.signal))
      );
      
      const [localPlaylists] = await Promise.all([getPlaylists()]);
      if (ac.signal.aborted) return;

      // Merge results, deduplicate by ID
      const allTracks = new Map<string, Track>();
      const allAlbums = new Map<string, Album>();
      const allArtists = new Map<string, Artist>();
      const allRadio = new Map<string, Track>();

      results.forEach((result) => {
        if (result.status === 'fulfilled') {
          result.value.tracks.forEach((t) => allTracks.set(t.id, t));
          result.value.albums.forEach((a) => allAlbums.set(a.id, a));
          result.value.artists.forEach((ar) => allArtists.set(ar.id, ar));
          result.value.radio.forEach((r) => allRadio.set(r.id, r));
        }
      });

      setTracks(Array.from(allTracks.values()));
      setAlbums(Array.from(allAlbums.values()));
      setArtists(Array.from(allArtists.values()));
      setRadio(Array.from(allRadio.values()));
      setPlaylists(
        localPlaylists.filter((p) => p.name.toLowerCase().includes(clean.toLowerCase())),
      );
    } catch (err) {
      if (!ac.signal.aborted) {
        showToast(err instanceof Error ? err.message : 'Search failed');
      }
    } finally {
      if (!ac.signal.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    // [yt-patch] 500ms debounce when YouTube is active to protect daily search quota
    const debounceMs = ytFeatureOn && ytKeySet ? 500 : 380;
    const timer = window.setTimeout(() => {
      if (query.trim().length >= 2) {
        void runSearch(query);
      }
    }, debounceMs);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const handleMicIdentify = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setMicNote('Microphone capture is unavailable in this browser.');
      return;
    }
    setListeningMic(true);
    setMicNote('Listening for 3 seconds (processed locally on-device)…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      src.connect(analyser);

      await new Promise((r) => setTimeout(r, 3000));
      const samples = new Float32Array(analyser.fftSize);
      analyser.getFloatTimeDomainData(samples);
      stream.getTracks().forEach((t) => t.stop());
      await ctx.close();

      const worker = new Worker(
        new URL('../../workers/fingerprint.worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (ev: MessageEvent<{ signature: string; rmsDb: number }>) => {
        worker.terminate();
        setListeningMic(false);
        setMicNote(
          `Captured local acoustic signature (${ev.data.signature}, ${ev.data.rmsDb} dBFS). Note: live AcoustID/Chromaprint database matching requires an external server key and is disabled in server-free mode — type lyrics or artist above to search.`,
        );
      };
      worker.postMessage({ samples, sampleRate: ctx.sampleRate });
    } catch {
      setListeningMic(false);
      setMicNote('Microphone permission denied or unavailable.');
    }
  };

  const hasResults =
    tracks.length > 0 ||
    albums.length > 0 ||
    artists.length > 0 ||
    playlists.length > 0 ||
    radio.length > 0;

  // [prefs-patch] Get user languages for filter chips
  const userLanguages = featureEnabled && prefs ? getLanguagesByIds(prefs.languages) : [];

  // [prefs-patch] Filter results by language if filter active
  const filteredTracks = languageFilter === 'all' ? tracks : tracks.filter((t) => {
    const trackTags = (t.tags ?? []).map((tag) => tag.toLowerCase());
    const trackGenre = t.genre?.toLowerCase() ?? '';
    return trackTags.includes(languageFilter) || trackGenre.includes(languageFilter);
  });

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header className="space-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Search</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--bw-text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tracks, albums, artists, radio…"
              aria-label="Search music and radio"
              className="w-full rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] py-2.5 pl-10 pr-10 text-sm text-[var(--bw-text)] placeholder:text-[var(--bw-text-muted)] focus:border-[var(--bw-border-strong)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search query"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--bw-text-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {songRecognitionEnabled && (
            <button
              type="button"
              onClick={() => void handleMicIdentify()}
              disabled={listeningMic}
              aria-label="What's this song? Listen via microphone"
              title="What's this song?"
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--bw-border)] ${
                listeningMic ? 'animate-pulse bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]' : ''
              }`}
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
        </form>

        {micNote && (
          <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3 text-xs text-[var(--bw-text-secondary)]">
            {micNote}
          </div>
        )}
      </header>

      {/* Segmented filter bar */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Result categories">
        {(
          [
            ['all', 'All'],
            ['tracks', `Tracks (${filteredTracks.length})`],
            ['albums', `Albums (${albums.length})`],
            ['artists', `Artists (${artists.length})`],
            ['playlists', `Playlists (${playlists.length})`],
            ['radio', `Radio (${radio.length})`],
          ] as Array<[Segment, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={segment === id}
            type="button"
            onClick={() => setSegment(id)}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              segment === id
                ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* [prefs-patch] Language filter chips (shown when user has language prefs) */}
      {featureEnabled && userLanguages.length > 0 && tracks.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setLanguageFilter('all')}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${
              languageFilter === 'all'
                ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
            }`}
          >
            {PREFS_STRINGS.search.languageFilterAll}
          </button>
          {userLanguages.slice(0, 5).map((lang) => (
            <button
              key={lang.id}
              type="button"
              onClick={() => setLanguageFilter(lang.id)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium ${
                languageFilter === lang.id
                  ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                  : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>
      )}

      {/* Recent searches when empty */}
      {!query.trim() && recent.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--bw-text-muted)]">
              Recent Searches
            </h2>
            <button
              type="button"
              onClick={() => {
                void clearRecentSearches().then(() => setRecent([]));
              }}
              className="inline-flex items-center gap-1 text-xs text-[var(--bw-text-secondary)] hover:text-[var(--bw-text)]"
            >
              <Trash2 className="h-3.5 w-3.5" /> Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {recent.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => {
                  setQuery(q);
                  void runSearch(q);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-3.5 py-1.5 text-xs hover:border-[var(--bw-border-strong)]"
              >
                <Clock className="h-3 w-3 text-[var(--bw-text-muted)]" />
                {q}
              </button>
            ))}
          </div>
        </section>
      )}

      {loading && <TrackListSkeleton rows={6} />}

      {!loading && query.trim() && !hasResults && (
        <div className="space-y-4 rounded-2xl border border-[var(--bw-border)] p-6 text-center">
          <p className="text-sm font-medium">{PREFS_STRINGS.search.noResultsTitle}</p>
          <p className="text-xs leading-relaxed text-[var(--bw-text-secondary)]">
            {PREFS_STRINGS.search.noResultsExplanation}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            <a
              href="#/radio"
              className="rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:border-[var(--bw-border-strong)]"
            >
              {PREFS_STRINGS.search.noResultsRadioButton}
            </a>
            <a
              href="#/library"
              className="rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:border-[var(--bw-border-strong)]"
            >
              {PREFS_STRINGS.search.noResultsLocalButton}
            </a>
            <a
              href="#/settings"
              className="rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:border-[var(--bw-border-strong)]"
            >
              {PREFS_STRINGS.search.noResultsServerButton}
            </a>
          </div>
        </div>
      )}

      {/* Tracks */}
      {(segment === 'all' || segment === 'tracks') && filteredTracks.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Tracks</h2>
          <div className="space-y-1">
            {filteredTracks.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} queue={filteredTracks} />
            ))}
          </div>
        </section>
      )}

      {/* Albums */}
      {(segment === 'all' || segment === 'albums') && albums.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Albums</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {albums.map((alb) => (
              <div
                key={alb.id}
                className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-2.5"
              >
                <div className="aspect-square w-full overflow-hidden rounded-xl bg-[var(--bw-bg-card)]">
                  {alb.artwork ? (
                    <img src={alb.artwork} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Disc className="h-8 w-8 text-[var(--bw-text-muted)]" />
                    </div>
                  )}
                </div>
                <div className="mt-2 truncate text-sm font-medium">{alb.title}</div>
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-xs text-[var(--bw-text-secondary)]">
                    {alb.artist}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      void toggleSavedCollection({
                        id: alb.id,
                        type: 'album',
                        source: alb.source,
                        title: alb.title,
                        subtitle: alb.artist,
                        artwork: alb.artwork,
                      }).then((saved) => showToast(saved ? 'Saved album' : 'Removed album'));
                    }}
                    className="text-[11px] font-medium underline"
                  >
                    Save
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Artists */}
      {(segment === 'all' || segment === 'artists') && artists.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Artists</h2>
          <div className="flex flex-wrap gap-2">
            {artists.map((ar) => (
              <button
                key={ar.id}
                type="button"
                onClick={() => {
                  setQuery(ar.name);
                  void runSearch(ar.name);
                }}
                className="inline-flex items-center gap-2 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-4 py-2 text-xs font-medium hover:border-[var(--bw-border-strong)]"
              >
                <User className="h-3.5 w-3.5" />
                {ar.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Playlists */}
      {(segment === 'all' || segment === 'playlists') && playlists.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-base font-semibold">Your Playlists</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {playlists.map((pl) => (
              <div
                key={pl.id}
                className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3"
              >
                <div className="font-medium">{pl.name}</div>
                <div className="text-xs text-[var(--bw-text-secondary)]">
                  {pl.trackIds.length} tracks
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Radio */}
      {(segment === 'all' || segment === 'radio') && radio.length > 0 && (
        <section className="space-y-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Radio className="h-4 w-4" /> Live Radio
          </h2>
          <div className="space-y-1">
            {radio.map((r, i) => (
              <TrackRow key={r.id} track={r} index={i} queue={radio} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
