import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DesktopRightColumn } from '../features/player/DesktopRightColumn';
import { FullPlayerSheet } from '../features/player/FullPlayerSheet';
// [yt-patch] Lazy-load persistent visible YouTube viewport when minimized or in PiP
const YouTubeVideoView = lazy(() =>
  import('../features/player/YouTubeVideoView').then((m) => ({ default: m.YouTubeVideoView })),
);
import { flushPendingScrobbles } from '../features/scrobble/scrobbler';
import { importLocalFileList } from '../sources/local';
import { usePlayerStore } from '../stores/playerStore';
import { useSettingsStore } from '../stores/settingsStore';
// [prefs-patch] Import preferences store
import { usePrefsStore } from '../stores/prefsStore';
import {
  DesktopFloatingPlayerPill,
  DesktopRail,
  MobileDock,
} from '../ui/DockAndRail';
import { PwaBanners } from '../ui/InstallPrompt';
import { IntroPortal } from '../ui/Logo';
import { SignalPathDialog } from '../ui/SignalPathDialog';
import { TrackListSkeleton } from '../ui/Skeleton';
import { TrackDetailModal } from '../ui/TrackDetailModal';
// [prefs-patch] Lazy-load onboarding sheet
const OnboardingSheet = lazy(() =>
  import('../features/prefs/OnboardingSheet').then((m) => ({ default: m.OnboardingSheet }))
);

const HomePage = lazy(() => import('../features/home/HomePage'));
const ExplorePage = lazy(() => import('../features/explore/ExplorePage'));
const SearchPage = lazy(() => import('../features/search/SearchPage'));
const LibraryPage = lazy(() => import('../features/library/LibraryPage'));
const PodcastsPage = lazy(() => import('../features/podcasts/PodcastsPage'));
const RadioPage = lazy(() => import('../features/radio/RadioPage'));
const ReplayPage = lazy(() => import('../features/wrapped/ReplayPage'));
const WrappedPage = lazy(() => import('../features/wrapped/WrappedPage'));
const TogetherPage = lazy(() => import('../features/together/TogetherPage'));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'));

export function App() {
  const loadSettings = useSettingsStore((s) => s.load);
  const settings = useSettingsStore((s) => s.settings);
  const initPlayer = usePlayerStore((s) => s.init);
  const playTrack = usePlayerStore((s) => s.playTrack);
  const toast = usePlayerStore((s) => s.toast);
  // [yt-patch] Active track & PiP state for visible YouTube embed
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const playerOpen = usePlayerStore((s) => s.playerOpen);
  const youtubePip = usePlayerStore((s) => s.youtubePip);
  // [prefs-patch] Load user preferences
  const loadPrefs = usePrefsStore((s) => s.load);
  const prefs = usePrefsStore((s) => s.prefs);
  const prefsLoaded = usePrefsStore((s) => s.loaded);

  const [showIntro, setShowIntro] = useState(() => {
    if (typeof window === 'undefined') return false;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return !reduced && !sessionStorage.getItem('bw_intro_shown');
  });
  // [prefs-patch] Track onboarding visibility
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [dockMinimized, setDockMinimized] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);
  const lastScrollTop = useRef(0);

  useEffect(() => {
    void loadSettings().then(() => initPlayer());
    // [prefs-patch] Load preferences
    void loadPrefs();
  }, [loadSettings, initPlayer, loadPrefs]);

  // [prefs-patch] Show onboarding if feature enabled, prefs loaded, and not done yet
  useEffect(() => {
    if (
      settings.featureFlags.featurePrefsOnboarding &&
      prefsLoaded &&
      prefs &&
      !prefs.onboardingDone
    ) {
      // Wait for intro to finish before showing onboarding
      const timer = setTimeout(() => {
        setShowOnboarding(true);
      }, showIntro ? 2000 : 100);
      return () => clearTimeout(timer);
    }
  }, [settings.featureFlags.featurePrefsOnboarding, prefsLoaded, prefs, showIntro]);

  // Theme + Reduce Motion sync
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const mode = settings.appearance.theme;
      const dark =
        mode === 'dark' ||
        (mode === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      root.classList.toggle('dark', dark);
      root.classList.toggle('light', !dark);
      const meta = document.querySelector('meta[name="theme-color"]');
      meta?.setAttribute('content', dark ? '#000000' : '#ffffff');
    };
    applyTheme();
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    root.classList.toggle('reduced-motion', settings.appearance.reduceMotion);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.appearance.theme, settings.appearance.reduceMotion]);

  // PWA file_handlers consumer
  useEffect(() => {
    const lq = (
      window as unknown as {
        launchQueue?: {
          setConsumer: (
            cb: (params: { files?: FileSystemFileHandle[] }) => Promise<void>,
          ) => void;
        };
      }
    ).launchQueue;
    if (!lq) return;

    lq.setConsumer(async (launchParams) => {
      if (!launchParams.files?.length) return;
      const files = await Promise.all(launchParams.files.map((h) => h.getFile()));
      const tracks = await importLocalFileList(files);
      if (tracks[0]) {
        void playTrack(tracks[0], tracks, 0);
      }
    });
  }, [playTrack]);

  // Flush offline scrobbles when back online
  useEffect(() => {
    const onOnline = () => void flushPendingScrobbles();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const st = usePlayerStore.getState();

      if (e.code === 'Space') {
        e.preventDefault();
        void st.togglePlay();
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        st.seekBy(5);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        st.seekBy(-5);
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        st.setVolume(st.volume + 0.08);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        st.setVolume(st.volume - 0.08);
      } else if (e.key.toLowerCase() === 'm') {
        st.toggleMute();
      } else if (e.key.toLowerCase() === 'l') {
        const cur = st.queue[st.currentIndex];
        if (cur) void st.toggleTrackLike(cur);
      } else if (e.key === 'Escape') {
        st.setPlayerOpen(false);
        st.setSignalPathOpen(false);
        st.setDetailTrack(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const onMainScroll = () => {
    const el = mainRef.current;
    if (!el) return;
    const cur = el.scrollTop;
    if (cur > 80 && cur > lastScrollTop.current + 12) setDockMinimized(true);
    else if (cur < lastScrollTop.current - 12 || cur < 40) setDockMinimized(false);
    lastScrollTop.current = cur;
  };

  return (
    <HashRouter>
      {showIntro && !settings.appearance.reduceMotion && (
        <IntroPortal
          onDone={() => {
            sessionStorage.setItem('bw_intro_shown', '1');
            setShowIntro(false);
          }}
        />
      )}

      <PwaBanners />

      <div className="flex h-dvh w-full overflow-hidden bg-[var(--bw-bg)] text-[var(--bw-text)]">
        <DesktopRail />

        <main
          ref={mainRef}
          onScroll={onMainScroll}
          className="flex-1 overflow-y-auto px-4 pt-safe sm:px-6 lg:px-8 lg:pt-8"
        >
          <div className="mx-auto max-w-5xl">
            <Suspense fallback={<TrackListSkeleton rows={6} />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/explore" element={<ExplorePage />} />
                <Route path="/search" element={<SearchPage />} />
                <Route path="/library" element={<LibraryPage />} />
                <Route path="/podcasts" element={<PodcastsPage />} />
                <Route path="/radio" element={<RadioPage />} />
                <Route path="/replay" element={<ReplayPage />} />
                <Route path="/wrapped" element={<WrappedPage />} />
                <Route path="/together" element={<TogetherPage />} />
                <Route path="/together/:code" element={<TogetherPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </div>
        </main>

        <DesktopRightColumn />
      </div>

      <MobileDock minimized={dockMinimized} />
      <DesktopFloatingPlayerPill />
      <FullPlayerSheet />
      <SignalPathDialog />
      <TrackDetailModal />

      {/* [yt-patch] Keep YouTube player visible (>=200x200) when minimized or PiP */}
      {currentTrack?.source === 'youtube' && (!playerOpen || youtubePip) && (
        <Suspense fallback={null}>
          <YouTubeVideoView track={currentTrack} mode="pip" />
        </Suspense>
      )}

      {/* [prefs-patch] Onboarding sheet (lazy-loaded, shown once on first run) */}
      {showOnboarding && settings.featureFlags.featurePrefsOnboarding && (
        <Suspense fallback={null}>
          <OnboardingSheet
            onComplete={() => setShowOnboarding(false)}
            onDismiss={() => setShowOnboarding(false)}
          />
        </Suspense>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="bw-glass fixed left-1/2 top-5 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-medium shadow-xl"
          data-glass={settings.appearance.glassMaterial}
        >
          {toast}
        </div>
      )}
    </HashRouter>
  );
}

export default App;
