import { create } from 'zustand';
import { AudioEngine } from '../audio/AudioEngine';
// [yt-patch] PlaybackDriver abstraction + YouTubeDriver
import { ElementDriver, type DriverEvent, type PlaybackDriver } from '../audio/PlaybackDriver';
import type { YouTubeDriver } from '../audio/YouTubeDriver';
import {
  getLikedIdsSet,
  loadPlaybackSession,
  recordHistory,
  savePlaybackSession,
  toggleLike,
  upsertTrack,
} from '../data/repositories';
import { queueScrobble } from '../features/scrobble/scrobbler';
import { resolveFallbackCoverArt } from '../metadata/coverArt';
import { fetchLyricsForTrack, updateLyricsOffset } from '../metadata/lrclib';
import { findSimilarTracks, resolveTrackStream } from '../sources/registry';
import { extractAlbumColor } from '../utils/colorExtract';
import type { LyricsData, SignalPathInfo, Track } from '../types/music';
import { useSettingsStore } from './settingsStore';

type RepeatMode = 'off' | 'all' | 'one';

interface PlayerState {
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  loadingTrackId: string | null;
  currentTime: number;
  duration: number;
  buffered: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  autoplay: boolean;
  playerOpen: boolean;
  activeTab: 'player' | 'lyrics' | 'queue';
  signalPathOpen: boolean;
  signalPath: SignalPathInfo | null;
  bassLevel: number;
  visualizerBins: number[];
  ambientRgb: string;
  lyrics: LyricsData | null;
  lyricsLoading: boolean;
  likedIds: Set<string>;
  sleepTimerEndsAt: number | null;
  sleepAfterTrack: boolean;
  toast: string | null;
  detailTrack: Track | null;
  // [yt-patch] Driver & YouTube embed state
  activeDriverKind: 'element' | 'sdk';
  youtubeNeedsGesture: boolean;
  youtubePip: boolean;
  youtubeRate: number;

  init: () => Promise<void>;
  playTrack: (track: Track, queue?: Track[], startIndex?: number, autoplay?: boolean, startPos?: number) => Promise<void>;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  removeFromQueue: (index: number) => void;
  jumpToIndex: (index: number) => Promise<void>;
  togglePlay: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => void;
  seekBy: (delta: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleAutoplay: () => void;
  setPlayerOpen: (open: boolean) => void;
  setActiveTab: (tab: 'player' | 'lyrics' | 'queue') => void;
  setSignalPathOpen: (open: boolean) => void;
  setDetailTrack: (track: Track | null) => void;
  toggleTrackLike: (track: Track) => Promise<boolean>;
  setLyricsOffset: (offsetSeconds: number) => Promise<void>;
  setSleepTimer: (minutes: number | 'endOfSong' | null) => void;
  showToast: (msg: string) => void;
  getAudioEngine: () => AudioEngine;
  // [yt-patch] YouTube driver controls
  attachYouTubeHost: (el: HTMLElement | null) => void;
  setYouTubePip: (pip: boolean) => void;
  setYouTubeRate: (rate: number) => void;
}

let engineInstance: AudioEngine | null = null;
let elementDriverInstance: ElementDriver | null = null;
let ytDriverInstance: YouTubeDriver | null = null;
let loadAbort: AbortController | null = null;
let lastSavedSessionAt = 0;
let historyRecordedForTrackId: string | null = null;
// [yt-patch] Track consecutive failure counts to prevent infinite skip loops
const consecutiveFailCounts = new Map<string, number>();

function getEngine(): AudioEngine {
  if (!engineInstance) {
    engineInstance = new AudioEngine(useSettingsStore.getState().settings.dsp);
  }
  return engineInstance;
}

function getElementDriver(): ElementDriver {
  if (!elementDriverInstance) {
    elementDriverInstance = new ElementDriver(getEngine());
  }
  return elementDriverInstance;
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  const engine = getEngine();
  const elementDriver = getElementDriver();
  let activeDriver: PlaybackDriver = elementDriver;

  const handleDriverEvent = (ev: DriverEvent, fromKind: 'element' | 'sdk') => {
    if (get().activeDriverKind !== fromKind) return;
    switch (ev.type) {
      case 'time': {
        set({
          currentTime: ev.currentTime,
          duration: ev.duration,
          buffered: ev.buffered,
        });
        const cur = get().queue[get().currentIndex];
        if (cur && ev.currentTime >= 20 && historyRecordedForTrackId !== cur.id) {
          historyRecordedForTrackId = cur.id;
          consecutiveFailCounts.delete(cur.id);
          void recordHistory(cur, Math.round(cur.duration || ev.currentTime));
          void queueScrobble(cur);
        }
        if (Date.now() - lastSavedSessionAt > 5000) {
          lastSavedSessionAt = Date.now();
          const st = get();
          void savePlaybackSession({
            queueTrackIds: st.queue.map((t) => t.id),
            currentIndex: st.currentIndex,
            position: ev.currentTime,
            shuffle: st.shuffle,
            repeat: st.repeat,
          });
        }
        break;
      }
      case 'state':
        set({ isPlaying: ev.isPlaying });
        break;
      case 'signalPath':
        set({ signalPath: ev.info });
        break;
      case 'visualizer': {
        if (fromKind === 'sdk') break;
        const bins = Array.from(ev.bins.slice(0, 32)).map((v) => v / 255);
        set({ bassLevel: ev.bass, visualizerBins: bins });
        break;
      }
      case 'gaplessAdvance': {
        const st = get();
        const idx = st.queue.findIndex((t) => t.id === ev.track.id);
        if (idx >= 0) {
          historyRecordedForTrackId = null;
          set({ currentIndex: idx, currentTime: 0, duration: ev.track.duration });
          void refreshTrackMetadata(ev.track, set);
          void preloadUpcoming(get());
        }
        break;
      }
      case 'ended':
        void get().next();
        break;
      case 'needsUserGesture':
        set({ youtubeNeedsGesture: ev.needed });
        break;
      case 'playbackRate':
        set({ youtubeRate: ev.rate });
        break;
      case 'embedRestricted': {
        get().showToast('Video cannot be embedded — skipping to next track');
        const st = get();
        const count = (consecutiveFailCounts.get(ev.trackId) ?? 0) + 1;
        consecutiveFailCounts.set(ev.trackId, count);
        if (st.currentIndex + 1 < st.queue.length && count <= 2) {
          void st.next();
        } else {
          set({ isPlaying: false });
        }
        break;
      }
      case 'error': {
        get().showToast(ev.message);
        if (fromKind === 'sdk') {
          const st = get();
          const cur = st.queue[st.currentIndex];
          if (cur) {
            const count = (consecutiveFailCounts.get(cur.id) ?? 0) + 1;
            consecutiveFailCounts.set(cur.id, count);
            if (count <= 2 && st.currentIndex + 1 < st.queue.length) {
              void st.next();
            } else {
              set({ isPlaying: false });
            }
          }
        }
        break;
      }
    }
  };

  const getYtDriver = async (): Promise<YouTubeDriver> => {
    if (!ytDriverInstance) {
      const { YouTubeDriver: YtDriverCtor } = await import('../audio/YouTubeDriver');
      ytDriverInstance = new YtDriverCtor();
      ytDriverInstance.subscribe((ev) => handleDriverEvent(ev, 'sdk'));
    }
    return ytDriverInstance;
  };

  elementDriver.subscribe((ev) => handleDriverEvent(ev, 'element'));

  engine.initMediaSession({
    onPlay: () => void get().togglePlay(),
    onPause: () => void get().togglePlay(),
    onPrevious: () => void get().previous(),
    onNext: () => void get().next(),
    onSeekTo: (s) => get().seek(s),
    onSeekBy: (d) => get().seekBy(d),
  });

  // Sync DSP settings reactively
  useSettingsStore.subscribe((state) => {
    engine.updateDsp(state.settings.dsp);
    engine.setCacheLimitMb(state.settings.audioCacheLimitMb);
  });

  return {
    queue: [],
    currentIndex: -1,
    isPlaying: false,
    loadingTrackId: null,
    currentTime: 0,
    duration: 0,
    buffered: 0,
    volume: 1,
    muted: false,
    shuffle: false,
    repeat: 'off',
    autoplay: true,
    playerOpen: false,
    activeTab: 'player',
    signalPathOpen: false,
    signalPath: null,
    bassLevel: 0,
    visualizerBins: new Array<number>(32).fill(0),
    ambientRgb: '255, 255, 255',
    lyrics: null,
    lyricsLoading: false,
    likedIds: new Set<string>(),
    sleepTimerEndsAt: null,
    sleepAfterTrack: false,
    toast: null,
    detailTrack: null,
    activeDriverKind: 'element',
    youtubeNeedsGesture: false,
    youtubePip: false,
    youtubeRate: 1,

    init: async () => {
      const likedIds = await getLikedIdsSet();
      set({ likedIds });

      const session = await loadPlaybackSession();
      if (session && session.tracks.length > 0) {
        const track = session.tracks[session.currentIndex];
        set({
          queue: session.tracks,
          currentIndex: session.currentIndex,
          currentTime: session.position,
          duration: track?.duration ?? 0,
          shuffle: session.shuffle,
          repeat: session.repeat,
        });
        if (track) {
          // Restore paused at saved position
          void get().playTrack(track, session.tracks, session.currentIndex, false, session.position);
        }
      }
    },

    playTrack: async (track, queue, startIndex, autoplay = true, startPos = 0) => {
      loadAbort?.abort();
      loadAbort = new AbortController();
      const signal = loadAbort.signal;

      const nextQueue = queue ? [...queue] : get().queue.length > 0 ? [...get().queue] : [track];
      let idx = startIndex ?? nextQueue.findIndex((t) => t.id === track.id);
      if (idx === -1) {
        nextQueue.unshift(track);
        idx = 0;
      }

      historyRecordedForTrackId = null;
      set({
        queue: nextQueue,
        currentIndex: idx,
        loadingTrackId: track.id,
        currentTime: startPos,
        duration: track.duration,
        lyrics: null,
      });

      void upsertTrack(track);

      try {
        const stream = await resolveTrackStream(track, undefined, signal);
        if (signal.aborted) return;

        // Update track with real detected codec/rate metadata
        const enrichedTrack: Track = {
          ...track,
          codec: stream.codec.toUpperCase(),
          bitrate: stream.bitrate ?? track.bitrate,
          sampleRate: stream.sampleRate ?? track.sampleRate,
          bitDepth: stream.bitDepth ?? track.bitDepth,
          lossless: stream.lossless,
        };
        const updatedQueue = get().queue.map((t, i) => (i === idx ? enrichedTrack : t));
        set({ queue: updatedQueue, loadingTrackId: null });

        // [yt-patch] Switch cleanly between ElementDriver and YouTubeDriver
        const targetDriver: PlaybackDriver =
          enrichedTrack.source === 'youtube' ? await getYtDriver() : elementDriver;
        if (activeDriver !== targetDriver) {
          activeDriver.stop();
          activeDriver = targetDriver;
        }
        set({
          activeDriverKind: targetDriver.kind,
          youtubeNeedsGesture: false,
          ...(targetDriver.kind === 'sdk'
            ? { bassLevel: 0, visualizerBins: new Array<number>(32).fill(0) }
            : {}),
        });
        targetDriver.setVolume(get().volume, get().muted);

        await targetDriver.loadAndPlay(enrichedTrack, stream, autoplay, startPos);
        void refreshTrackMetadata(enrichedTrack, set);
        void preloadUpcoming(get());
        void savePlaybackSession({
          queueTrackIds: updatedQueue.map((t) => t.id),
          currentIndex: idx,
          position: startPos,
          shuffle: get().shuffle,
          repeat: get().repeat,
        });
      } catch (err) {
        if (signal.aborted) return;
        set({ loadingTrackId: null });
        get().showToast(err instanceof Error ? err.message : 'Failed to load track');
      }
    },

    playNext: (track) => {
      const st = get();
      const q = [...st.queue];
      const insertAt = Math.max(0, st.currentIndex + 1);
      q.splice(insertAt, 0, track);
      set({ queue: q });
      get().showToast(`Playing next: ${track.title}`);
      void preloadUpcoming(get());
    },

    addToQueue: (track) => {
      const st = get();
      if (st.queue.length === 0) {
        void st.playTrack(track, [track], 0);
        return;
      }
      set({ queue: [...st.queue, track] });
      get().showToast(`Added to queue: ${track.title}`);
      void preloadUpcoming(get());
    },

    reorderQueue: (fromIndex, toIndex) => {
      const st = get();
      if (fromIndex === toIndex) return;
      const q = [...st.queue];
      const [moved] = q.splice(fromIndex, 1);
      if (!moved) return;
      q.splice(toIndex, 0, moved);

      let newCur = st.currentIndex;
      if (fromIndex === st.currentIndex) newCur = toIndex;
      else if (fromIndex < st.currentIndex && toIndex >= st.currentIndex) newCur--;
      else if (fromIndex > st.currentIndex && toIndex <= st.currentIndex) newCur++;

      set({ queue: q, currentIndex: newCur });
      void preloadUpcoming(get());
    },

    removeFromQueue: (index) => {
      const st = get();
      const q = st.queue.filter((_, i) => i !== index);
      let newCur = st.currentIndex;
      if (index < st.currentIndex) newCur--;
      if (q.length === 0) newCur = -1;
      else if (newCur >= q.length) newCur = q.length - 1;
      set({ queue: q, currentIndex: newCur });
    },

    jumpToIndex: async (index) => {
      const track = get().queue[index];
      if (track) await get().playTrack(track, get().queue, index);
    },

    togglePlay: async () => {
      const st = get();
      if (st.queue.length === 0) return;
      if (st.isPlaying) {
        activeDriver.pause();
      } else {
        await activeDriver.play();
      }
    },

    next: async () => {
      const st = get();
      if (st.queue.length === 0) return;
      if (st.repeat === 'one') {
        const cur = st.queue[st.currentIndex];
        if (cur) {
          activeDriver.seek(0);
          await activeDriver.play();
        }
        return;
      }

      let nextIdx = st.currentIndex + 1;
      if (st.shuffle && st.queue.length > 1) {
        do {
          nextIdx = Math.floor(Math.random() * st.queue.length);
        } while (nextIdx === st.currentIndex);
      } else if (nextIdx >= st.queue.length) {
        if (st.repeat === 'all') {
          nextIdx = 0;
        } else if (st.autoplay) {
          const seed = st.queue[st.currentIndex];
          if (seed) {
            const similar = await findSimilarTracks(seed).catch(() => []);
            if (similar.length > 0) {
              const merged = [...st.queue, ...similar];
              set({ queue: merged });
              await get().playTrack(similar[0]!, merged, st.queue.length);
              return;
            }
          }
          set({ isPlaying: false });
          return;
        } else {
          set({ isPlaying: false });
          return;
        }
      }

      const nextTrack = st.queue[nextIdx];
      if (nextTrack) await get().playTrack(nextTrack, st.queue, nextIdx);
    },

    previous: async () => {
      const st = get();
      if (st.queue.length === 0) return;
      if (st.currentTime > 4) {
        activeDriver.seek(0);
        return;
      }
      let prevIdx = st.currentIndex - 1;
      if (prevIdx < 0) prevIdx = st.repeat === 'all' ? st.queue.length - 1 : 0;
      const track = st.queue[prevIdx];
      if (track) await get().playTrack(track, st.queue, prevIdx);
    },

    seek: (seconds) => activeDriver.seek(seconds),
    seekBy: (delta) => activeDriver.seek(get().currentTime + delta),

    setVolume: (vol) => {
      const clamped = Math.max(0, Math.min(1, vol));
      activeDriver.setVolume(clamped, false);
      set({ volume: clamped, muted: false });
    },

    toggleMute: () => {
      const nextMuted = !get().muted;
      activeDriver.setVolume(get().volume, nextMuted);
      set({ muted: nextMuted });
    },

    toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),

    cycleRepeat: () =>
      set((s) => ({
        repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off',
      })),

    toggleAutoplay: () => set((s) => ({ autoplay: !s.autoplay })),
    setPlayerOpen: (open) => set({ playerOpen: open }),
    setActiveTab: (tab) => set({ activeTab: tab }),
    setSignalPathOpen: (open) => set({ signalPathOpen: open }),
    setDetailTrack: (track) => set({ detailTrack: track }),

    toggleTrackLike: async (track) => {
      const liked = await toggleLike(track);
      const next = new Set(get().likedIds);
      if (liked) next.add(track.id);
      else next.delete(track.id);
      set({ likedIds: next });
      return liked;
    },

    setLyricsOffset: async (offsetSeconds) => {
      const lyrics = get().lyrics;
      if (!lyrics) return;
      const rounded = Number(offsetSeconds.toFixed(2));
      set({ lyrics: { ...lyrics, offsetSeconds: rounded } });
      await updateLyricsOffset(lyrics.trackId, rounded);
    },

    setSleepTimer: (minutes) => {
      const endsAt = engine.setSleepTimer(minutes);
      set({
        sleepTimerEndsAt: endsAt,
        sleepAfterTrack: minutes === 'endOfSong',
      });
      if (minutes === null) get().showToast('Sleep timer cleared');
      else if (minutes === 'endOfSong') get().showToast('Sleep timer: stop after this track');
      else get().showToast(`Sleep timer set for ${minutes} min`);
    },

    showToast: (msg) => {
      set({ toast: msg });
      window.setTimeout(() => {
        if (get().toast === msg) set({ toast: null });
      }, 3600);
    },

    getAudioEngine: () => engine,
    attachYouTubeHost: (el) => {
      void getYtDriver().then((d) => d.attachHostElement(el));
    },
    setYouTubePip: (pip) => set({ youtubePip: pip }),
    setYouTubeRate: (rate) => {
      const clamped = Math.max(0.75, Math.min(2, rate));
      set({ youtubeRate: clamped });
      ytDriverInstance?.setPlaybackRate(clamped);
    },
  };
});

async function refreshTrackMetadata(
  track: Track,
  set: (partial: Partial<PlayerState>) => void,
) {
  let art = track.artwork;
  if (!art && !track.isLive) {
    art = (await resolveFallbackCoverArt(track.title, track.artist)) ?? undefined;
    if (art) {
      const st = usePlayerStore.getState();
      const updatedQueue = st.queue.map((t) => (t.id === track.id ? { ...t, artwork: art } : t));
      set({ queue: updatedQueue });
    }
  }
  const rgb = await extractAlbumColor(art);
  document.documentElement.style.setProperty('--bw-ambient', rgb);
  set({ ambientRgb: rgb, lyricsLoading: true });

  const lyrics = await fetchLyricsForTrack(track).catch(() => null);
  set({ lyrics, lyricsLoading: false });
}

async function preloadUpcoming(state: PlayerState) {
  const curTrack = state.queue[state.currentIndex];
  const nextIdx = state.currentIndex + 1;
  const nextTrack = state.queue[nextIdx];
  // [yt-patch] Never preload or crossfade across drivers or YouTube tracks
  if (!nextTrack || nextTrack.isLive || nextTrack.source === 'youtube' || curTrack?.source === 'youtube') {
    await getEngine().preloadNext(null, null);
    return;
  }
  try {
    const stream = await resolveTrackStream(nextTrack);
    await getEngine().preloadNext(nextTrack, stream);
  } catch {
    // ignore preload failure
  }
}
