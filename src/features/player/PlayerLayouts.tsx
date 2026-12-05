import { AnimatePresence, motion, type Variants } from 'framer-motion';
import { Disc3, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react';
import { useRef, useState } from 'react';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { Track } from '../../types/music';
import type { ButtonStyle, PlayerLayout, SongTransition } from '../../types/settings';
import { hashGradientFromText } from '../../utils/format';
import { LyricsView } from '../lyrics/LyricsView';

const TRANSITION_VARIANTS: Record<SongTransition, Variants> = {
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } },
  carousel: { initial: { x: 60, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: -60, opacity: 0 } },
  flip: { initial: { rotateY: 90, opacity: 0 }, animate: { rotateY: 0, opacity: 1 }, exit: { rotateY: -90, opacity: 0 } },
  deck: { initial: { y: 40, scale: 0.94, opacity: 0 }, animate: { y: 0, scale: 1, opacity: 1 }, exit: { y: -20, scale: 0.92, opacity: 0 } },
  zoom: { initial: { scale: 0.8, opacity: 0 }, animate: { scale: 1, opacity: 1 }, exit: { scale: 1.12, opacity: 0 } },
  dissolve: { initial: { opacity: 0, filter: 'blur(8px)' }, animate: { opacity: 1, filter: 'blur(0px)' }, exit: { opacity: 0, filter: 'blur(8px)' } },
  cube: { initial: { rotateY: 75, x: 40, opacity: 0 }, animate: { rotateY: 0, x: 0, opacity: 1 }, exit: { rotateY: -75, x: -40, opacity: 0 } },
  reveal: { initial: { clipPath: 'inset(0 100% 0 0)' }, animate: { clipPath: 'inset(0 0% 0 0)' }, exit: { clipPath: 'inset(0 0 0 100%)' } },
  toss: { initial: { rotate: -8, y: 50, opacity: 0 }, animate: { rotate: 0, y: 0, opacity: 1 }, exit: { rotate: 10, y: -60, opacity: 0 } },
};

export function PlayerStage({ track }: { track: Track }) {
  const appearance = useSettingsStore((s) => s.settings.appearance);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const bassLevel = usePlayerStore((s) => s.bassLevel);
  const bins = usePlayerStore((s) => s.visualizerBins);
  const ambientRgb = usePlayerStore((s) => s.ambientRgb);
  const seekBy = usePlayerStore((s) => s.seekBy);

  const [seekBadge, setSeekBadge] = useState<string | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const side: 'left' | 'right' = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    const now = Date.now();
    if (lastTapRef.current && now - lastTapRef.current.time < 320 && lastTapRef.current.side === side) {
      const delta = side === 'left' ? -10 : 10;
      seekBy(delta);
      navigator.vibrate?.(10);
      setSeekBadge(delta > 0 ? '+10s' : '-10s');
      window.setTimeout(() => setSeekBadge(null), 700);
      lastTapRef.current = null;
    } else {
      lastTapRef.current = { time: now, side };
    }
  };

  const variants = TRANSITION_VARIANTS[appearance.songTransition];
  const layout: PlayerLayout = appearance.playerLayout;

  return (
    <div onClick={handleTap} className="relative flex w-full items-center justify-center">
      {seekBadge && (
        <div className="pointer-events-none absolute z-20 rounded-full bg-black/80 px-4 py-1.5 text-sm font-bold text-white">
          {seekBadge}
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={`${track.id}-${layout}`}
          variants={variants}
          initial="initial"
          animate="animate"
          exit="exit"
          transition={{ duration: 0.28 }}
          className="flex w-full items-center justify-center"
        >
          {layout === 'lyrics' ? (
            <div className="h-[340px] w-full max-w-md overflow-hidden rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3">
              <LyricsView compact />
            </div>
          ) : layout === 'vinyl' ? (
            <VinylLayout track={track} isPlaying={isPlaying} />
          ) : layout === 'cassette' ? (
            <CassetteLayout track={track} isPlaying={isPlaying} />
          ) : layout === 'halo' ? (
            <HaloLayout track={track} bassLevel={bassLevel} bins={bins} ambientRgb={ambientRgb} />
          ) : layout === 'polaroid' ? (
            <PolaroidLayout track={track} />
          ) : layout === 'minimal' ? (
            <MinimalLayout track={track} />
          ) : (
            <ClassicLayout
              track={track}
              bassLevel={bassLevel}
              ambientRgb={ambientRgb}
              moving={appearance.movingCoverArt && isPlaying && !appearance.reduceMotion}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function CoverImg({ track, className }: { track: Track; className: string }) {
  return track.artwork ? (
    <img src={track.artwork} alt={track.title} className={className} />
  ) : (
    <div
      className={`flex items-center justify-center text-3xl font-bold text-white/75 ${className}`}
      style={{ background: hashGradientFromText(track.title) }}
    >
      {track.title.slice(0, 2).toUpperCase()}
    </div>
  );
}

function ClassicLayout({
  track,
  bassLevel,
  ambientRgb,
  moving,
}: {
  track: Track;
  bassLevel: number;
  ambientRgb: string;
  moving: boolean;
}) {
  const glowScale = 1 + bassLevel * 0.14;
  return (
    <div className="relative aspect-square w-full max-w-[300px] sm:max-w-[340px]">
      <div
        className="pointer-events-none absolute -inset-4 rounded-[2rem] blur-2xl transition-transform duration-150"
        style={{
          background: `rgba(${ambientRgb}, ${0.22 + bassLevel * 0.25})`,
          transform: `scale(${glowScale})`,
        }}
        aria-hidden="true"
      />
      <div className="relative h-full w-full overflow-hidden rounded-3xl border border-white/15 shadow-2xl">
        <motion.div
          className="h-full w-full"
          animate={moving ? { scale: [1, 1.06, 1] } : { scale: 1 }}
          transition={moving ? { duration: 14, repeat: Infinity, ease: 'easeInOut' } : undefined}
        >
          <CoverImg track={track} className="h-full w-full object-cover" />
        </motion.div>
      </div>
    </div>
  );
}

function VinylLayout({ track, isPlaying }: { track: Track; isPlaying: boolean }) {
  return (
    <div className="relative flex aspect-square w-full max-w-[300px] items-center justify-center">
      <div
        className={`relative flex h-72 w-72 items-center justify-center rounded-full border border-white/20 bg-gradient-to-br from-neutral-900 via-black to-neutral-800 shadow-2xl ${
          isPlaying ? 'animate-spin-slow' : ''
        }`}
      >
        <div className="absolute inset-4 rounded-full border border-white/10" />
        <div className="absolute inset-10 rounded-full border border-white/10" />
        <div className="absolute inset-16 rounded-full border border-white/10" />
        <CoverImg track={track} className="h-28 w-28 rounded-full border-2 border-white object-cover" />
        <div className="absolute h-4 w-4 rounded-full border border-white/40 bg-black" />
      </div>
    </div>
  );
}

function CassetteLayout({ track, isPlaying }: { track: Track; isPlaying: boolean }) {
  return (
    <div className="w-full max-w-[330px] rounded-3xl border-2 border-white/25 bg-neutral-950 p-5 text-white shadow-2xl">
      <div className="rounded-xl border border-white/20 bg-white px-3 py-2 text-black">
        <div className="truncate text-xs font-bold uppercase tracking-wider">{track.title}</div>
        <div className="truncate text-[11px] text-neutral-600">{track.artist}</div>
      </div>
      <div className="mt-5 flex items-center justify-around rounded-2xl border border-white/15 bg-black py-4">
        <Disc3 className={`h-12 w-12 text-white ${isPlaying ? 'animate-spin' : ''}`} />
        <div className="h-2 w-16 rounded-full bg-white/20" />
        <Disc3 className={`h-12 w-12 text-white ${isPlaying ? 'animate-spin' : ''}`} />
      </div>
      <div className="mt-3 flex justify-between text-[10px] uppercase tracking-widest text-neutral-400">
        <span>Type II · Chrome</span>
        <span>{track.codec ?? 'PCM'}</span>
      </div>
    </div>
  );
}

function HaloLayout({
  track,
  bassLevel,
  bins,
  ambientRgb,
}: {
  track: Track;
  bassLevel: number;
  bins: number[];
  ambientRgb: string;
}) {
  const ringScale = 1 + bassLevel * 0.22;
  return (
    <div className="relative flex aspect-square w-full max-w-[320px] items-center justify-center">
      <div
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-2xl transition-transform duration-100"
        style={{
          background: `radial-gradient(circle, rgba(${ambientRgb},0.5) 0%, transparent 70%)`,
          transform: `scale(${ringScale})`,
        }}
        aria-hidden="true"
      />
      {/* Concentric visualizer ticks */}
      <svg className="absolute h-72 w-72" viewBox="0 0 200 200" aria-hidden="true">
        {bins.slice(0, 24).map((val, i) => {
          const angle = (i / 24) * Math.PI * 2;
          const r1 = 76;
          const r2 = r1 + 6 + val * 18;
          return (
            <line
              key={i}
              x1={100 + Math.cos(angle) * r1}
              y1={100 + Math.sin(angle) * r1}
              x2={100 + Math.cos(angle) * r2}
              y2={100 + Math.sin(angle) * r2}
              stroke="currentColor"
              strokeOpacity={0.35 + val * 0.65}
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <CoverImg
        track={track}
        className="relative h-48 w-48 rounded-full border-2 border-white/30 object-cover shadow-2xl"
      />
    </div>
  );
}

function PolaroidLayout({ track }: { track: Track }) {
  return (
    <div className="-rotate-2 rounded-2xl bg-white p-3.5 pb-6 text-black shadow-2xl">
      <CoverImg track={track} className="h-60 w-60 rounded-lg object-cover grayscale contrast-125" />
      <div className="mt-3 max-w-[240px]">
        <div className="truncate text-sm font-bold">{track.title}</div>
        <div className="truncate text-xs text-neutral-600">{track.artist}</div>
      </div>
    </div>
  );
}

function MinimalLayout({ track }: { track: Track }) {
  return (
    <div className="flex h-64 w-full max-w-[300px] flex-col items-center justify-center rounded-3xl border border-[var(--bw-border)] p-6 text-center">
      <div className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--bw-text-muted)]">
        {track.source}
      </div>
      <div className="mt-3 text-xl font-bold leading-tight">{track.title}</div>
      <div className="mt-1 text-sm text-[var(--bw-text-secondary)]">{track.artist}</div>
    </div>
  );
}

export function TransportControls() {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const repeat = usePlayerStore((s) => s.repeat);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const previous = usePlayerStore((s) => s.previous);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const cycleRepeat = usePlayerStore((s) => s.cycleRepeat);
  const buttonStyle: ButtonStyle = useSettingsStore((s) => s.settings.appearance.buttonStyle);

  const playBtnShape =
    buttonStyle === 'capsule'
      ? 'h-14 w-20 rounded-2xl'
      : buttonStyle === 'orbit'
        ? 'h-16 w-16 rounded-full ring-2 ring-white/30 ring-offset-4 ring-offset-black'
        : buttonStyle === 'morph'
          ? isPlaying
            ? 'h-14 w-14 rounded-2xl'
            : 'h-14 w-14 rounded-full'
          : 'h-16 w-16 rounded-full shadow-lg';

  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={toggleShuffle}
        aria-label={`Shuffle ${shuffle ? 'on' : 'off'}`}
        className={`rounded-full p-2.5 transition ${
          shuffle ? 'text-[var(--bw-text)]' : 'text-[var(--bw-text-muted)]'
        }`}
      >
        <Shuffle className="h-4 w-4" />
      </button>

      <button
        type="button"
        onClick={() => void previous()}
        aria-label="Previous track"
        className="rounded-full p-3 hover:bg-[var(--bw-bg-hover)]"
      >
        <SkipBack className="h-6 w-6" />
      </button>

      <motion.button
        whileTap={{ scale: 0.92 }}
        type="button"
        onClick={() => {
          navigator.vibrate?.(10);
          void togglePlay();
        }}
        aria-label={isPlaying ? 'Pause' : 'Play'}
        className={`flex items-center justify-center bg-[var(--bw-accent)] text-[var(--bw-accent-fg)] transition-all ${playBtnShape}`}
      >
        {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="ml-0.5 h-6 w-6" />}
      </motion.button>

      <button
        type="button"
        onClick={() => void next()}
        aria-label="Next track"
        className="rounded-full p-3 hover:bg-[var(--bw-bg-hover)]"
      >
        <SkipForward className="h-6 w-6" />
      </button>

      <button
        type="button"
        onClick={cycleRepeat}
        aria-label={`Repeat mode: ${repeat}`}
        className={`rounded-full p-2.5 transition ${
          repeat !== 'off' ? 'text-[var(--bw-text)]' : 'text-[var(--bw-text-muted)]'
        }`}
      >
        {repeat === 'one' ? <Repeat1 className="h-4 w-4" /> : <Repeat className="h-4 w-4" />}
      </button>
    </div>
  );
}
