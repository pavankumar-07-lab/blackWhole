import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import {
  Activity,
  ChevronDown,
  Heart,
  Info,
  ListMusic,
  MessageSquareQuote,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { LyricsView } from '../lyrics/LyricsView';
import { DspQuickSheet } from './DspQuickSheet';
import { PlayerStage, TransportControls } from './PlayerLayouts';
import { QueuePanel } from './QueuePanel';
import { WavySeekBar } from './WavySeekBar';
// [yt-patch] Lazy-load visible embedded YouTube player
const YouTubeVideoView = lazy(() =>
  import('./YouTubeVideoView').then((m) => ({ default: m.YouTubeVideoView })),
);

export function FullPlayerSheet() {
  const open = usePlayerStore((s) => s.playerOpen);
  const setOpen = usePlayerStore((s) => s.setPlayerOpen);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const activeTab = usePlayerStore((s) => s.activeTab);
  const setActiveTab = usePlayerStore((s) => s.setActiveTab);
  const likedIds = usePlayerStore((s) => s.likedIds);
  const toggleTrackLike = usePlayerStore((s) => s.toggleTrackLike);
  const setSignalPathOpen = usePlayerStore((s) => s.setSignalPathOpen);
  const setDetailTrack = usePlayerStore((s) => s.setDetailTrack);
  const signalPath = usePlayerStore((s) => s.signalPath);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const ambientRgb = usePlayerStore((s) => s.ambientRgb);
  // [yt-patch] PiP state for YouTube player
  const youtubePip = usePlayerStore((s) => s.youtubePip);
  const glass = useSettingsStore((s) => s.settings.appearance.glassMaterial);

  const [dspOpen, setDspOpen] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);

  if (!open || !currentTrack) return null;
  const liked = likedIds.has(currentTrack.id);

  const handleDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 110 || info.velocity.y > 550) {
      setOpen(false);
    }
  };

  const handleLike = async () => {
    const nowLiked = await toggleTrackLike(currentTrack);
    if (nowLiked) {
      navigator.vibrate?.([15, 30, 15]);
      setHeartBurst(true);
      window.setTimeout(() => setHeartBurst(false), 650);
    }
  };

  return (
    <>
      <AnimatePresence>
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          drag="y"
          dragConstraints={{ top: 0, bottom: 320 }}
          dragElastic={0.2}
          onDragEnd={handleDragEnd}
          role="dialog"
          aria-modal="true"
          aria-label="Now Playing"
          className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[var(--bw-bg)] text-[var(--bw-text)]"
        >
          {/* Ambient glow derived ONLY from album art */}
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              background: `radial-gradient(circle at 50% 20%, rgba(${ambientRgb}, 0.35), transparent 65%)`,
            }}
            aria-hidden="true"
          />

          {/* Top Bar */}
          <header className="relative z-10 flex items-center justify-between px-5 pt-safe pb-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Minimize player"
              className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
            >
              <ChevronDown className="h-6 w-6" />
            </button>

            <button
              type="button"
              onClick={() => setSignalPathOpen(true)}
              className="bw-glass inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-wider"
              data-glass={glass}
            >
              <Activity className="h-3.5 w-3.5" />
              {signalPath?.badge ?? (currentTrack.lossless ? 'Lossless' : 'Audio')}
            </button>

            <button
              type="button"
              onClick={() => setDetailTrack(currentTrack)}
              aria-label="Track license and details"
              className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
            >
              <Info className="h-5 w-5" />
            </button>
          </header>

          {/* Main stage: landscape phone responsive 2-column grid */}
          <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-between gap-4 overflow-y-auto px-6 pb-safe pt-2 md:grid md:grid-cols-2 md:items-center md:gap-10">
            <div className="flex flex-col items-center justify-center">
              {activeTab === 'player' && currentTrack.source === 'youtube' && !youtubePip && (
                <Suspense fallback={null}>
                  <YouTubeVideoView track={currentTrack} mode="stage" />
                </Suspense>
              )}
              {activeTab === 'player' && (currentTrack.source !== 'youtube' || youtubePip) && (
                <PlayerStage track={currentTrack} />
              )}
              {activeTab === 'lyrics' && (
                <div className="h-[380px] w-full">
                  <LyricsView />
                </div>
              )}
              {activeTab === 'queue' && (
                <div className="h-[380px] w-full">
                  <QueuePanel />
                </div>
              )}
            </div>

            <div className="flex w-full flex-col gap-5">
              {/* Track title + Like burst */}
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-2xl font-bold tracking-tight">
                    {currentTrack.title}
                  </h2>
                  <p className="truncate text-sm text-[var(--bw-text-secondary)]">
                    {currentTrack.artist}
                    {currentTrack.album ? ` — ${currentTrack.album}` : ''}
                  </p>
                </div>

                <div className="relative">
                  {heartBurst && (
                    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((n) => (
                        <motion.span
                          key={n}
                          initial={{ scale: 0.4, opacity: 1, x: 0, y: 0 }}
                          animate={{
                            scale: 1.1,
                            opacity: 0,
                            x: (n - 2) * 16,
                            y: -28 - (n % 2) * 14,
                          }}
                          transition={{ duration: 0.55 }}
                          className="absolute left-2 top-2 text-xs"
                        >
                          ♥
                        </motion.span>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleLike()}
                    aria-label={liked ? 'Unlike track' : 'Like track'}
                    className="rounded-full p-2.5 hover:bg-[var(--bw-bg-hover)]"
                  >
                    <Heart className={`h-5 w-5 ${liked ? 'fill-current' : ''}`} />
                  </button>
                </div>
              </div>

              <WavySeekBar />
              <TransportControls />

              {/* Volume + Sub-tabs */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <div className="flex flex-1 items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleMute}
                    aria-label={muted ? 'Unmute' : 'Mute'}
                    className="p-1.5 text-[var(--bw-text-secondary)]"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Volume"
                    className="bw-range w-28 sm:w-36"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === 'lyrics' ? 'player' : 'lyrics')}
                    aria-label="Toggle lyrics"
                    className={`rounded-full p-2.5 ${
                      activeTab === 'lyrics'
                        ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                        : 'text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)]'
                    }`}
                  >
                    <MessageSquareQuote className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab(activeTab === 'queue' ? 'player' : 'queue')}
                    aria-label="Toggle queue"
                    className={`rounded-full p-2.5 ${
                      activeTab === 'queue'
                        ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                        : 'text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)]'
                    }`}
                  >
                    <ListMusic className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDspOpen(true)}
                    aria-label="Open DSP and EQ"
                    className="rounded-full p-2.5 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)]"
                  >
                    <Sliders className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>

      <DspQuickSheet open={dspOpen} onClose={() => setDspOpen(false)} />
    </>
  );
}
