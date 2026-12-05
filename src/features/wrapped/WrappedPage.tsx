import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Share2, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getReplayStats, type ReplayStats } from '../../data/repositories';
import { usePlayerStore } from '../../stores/playerStore';
import { extractAlbumColor } from '../../utils/colorExtract';

export default function WrappedPage() {
  const [stats, setStats] = useState<ReplayStats | null>(null);
  const [slide, setSlide] = useState(0);
  const [accentRgb, setAccentRgb] = useState('255, 255, 255');
  const showToast = usePlayerStore((s) => s.showToast);

  useEffect(() => {
    void getReplayStats().then(async (s) => {
      setStats(s);
      const art = s.topTracks[0]?.track.artwork ?? s.topAlbums[0]?.artwork;
      setAccentRgb(await extractAlbumColor(art));
    });
  }, []);

  if (!stats) {
    return <div className="py-20 text-center text-sm">Generating your Blackwhole Wrapped…</div>;
  }

  const topArtist = stats.topArtists[0]?.artist ?? 'Open Sound Explorer';
  const topSong = stats.topTracks[0]?.track;

  const slides = [
    {
      kicker: 'Your Year in Sound',
      big: `${stats.totalMinutes} min`,
      sub: `${stats.totalPlays} tracks played completely on-device.`,
    },
    {
      kicker: 'Top Artist',
      big: topArtist,
      sub: stats.topArtists[0]
        ? `${stats.topArtists[0].plays} plays · ${stats.topArtists[0].minutes} minutes`
        : 'Start listening to crown your #1 artist.',
    },
    {
      kicker: 'Most Played Track',
      big: topSong?.title ?? 'No Top Track Yet',
      sub: topSong
        ? `${topSong.artist} · ${stats.topTracks[0]?.plays ?? 0} plays`
        : 'Play any song for 20+ seconds to track it.',
    },
    {
      kicker: 'Listening Rhythm',
      big: stats.timeOfDayLabel,
      sub: `Peak hour ${String(stats.peakHour).padStart(2, '0')}:00 · ${stats.streakDays}-day streak`,
    },
  ];

  const shareStoryPng = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1920;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
    grad.addColorStop(0, '#000000');
    grad.addColorStop(0.5, `rgba(${accentRgb}, 0.38)`);
    grad.addColorStop(1, '#080808');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 1080, 1920);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1920);

    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(540, 420, 180, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px Outfit, sans-serif';
    ctx.fillText('BLACKWHOLE WRAPPED', 100, 160);

    ctx.font = '800 112px Outfit, sans-serif';
    ctx.fillText(`${stats.totalMinutes} MIN`, 100, 820);

    ctx.fillStyle = '#d4d4d4';
    ctx.font = '600 44px Outfit, sans-serif';
    ctx.fillText(`Top Artist: ${topArtist}`, 100, 960);
    ctx.fillText(`Top Track: ${topSong?.title ?? '—'}`, 100, 1040);
    ctx.fillText(`Vibe: ${stats.timeOfDayLabel} · ${stats.streakDays}d streak`, 100, 1120);

    ctx.fillStyle = '#a3a3a3';
    ctx.font = '500 32px Outfit, sans-serif';
    ctx.fillText('100% private · Zero telemetry · IndexedDB', 100, 1780);

    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return;
    const file = new File([blob], 'blackwhole-wrapped.png', { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: 'Blackwhole Wrapped' }).catch(() => {});
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'blackwhole-wrapped.png';
      a.click();
      URL.revokeObjectURL(url);
    }
    showToast('Wrapped story PNG exported');
  };

  const cur = slides[slide]!;

  return (
    <div className="mx-auto max-w-md space-y-5 pb-36 lg:pb-24">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center gap-2 text-2xl font-bold">
          <Sparkles className="h-5 w-5" /> Wrapped
        </h1>
        <button
          type="button"
          onClick={() => void shareStoryPng()}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
        >
          <Share2 className="h-3.5 w-3.5" /> Share Story PNG
        </button>
      </div>

      {/* Story Card */}
      <div
        className="relative flex aspect-[9/14] flex-col justify-between overflow-hidden rounded-4xl border border-[var(--bw-border-strong)] bg-black p-7 text-white shadow-2xl"
        style={{
          backgroundImage: `radial-gradient(circle at 30% 25%, rgba(${accentRgb}, 0.42), transparent 65%)`,
        }}
      >
        <div className="flex gap-1.5">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlide(idx)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1 flex-1 rounded-full transition ${
                idx <= slide ? 'bg-white' : 'bg-white/25'
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={slide}
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -18 }}
            transition={{ duration: 0.3 }}
            className="space-y-3"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-neutral-300">
              {cur.kicker}
            </p>
            <h2 className="text-4xl font-extrabold leading-tight tracking-tight">{cur.big}</h2>
            <p className="text-sm text-neutral-300">{cur.sub}</p>
          </motion.div>
        </AnimatePresence>

        <div className="flex items-center justify-between">
          <button
            type="button"
            disabled={slide === 0}
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            aria-label="Previous slide"
            className="rounded-full border border-white/25 p-2.5 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-xs tabular-nums text-neutral-400">
            {slide + 1} / {slides.length}
          </span>
          <button
            type="button"
            disabled={slide === slides.length - 1}
            onClick={() => setSlide((s) => Math.min(slides.length - 1, s + 1))}
            aria-label="Next slide"
            className="rounded-full border border-white/25 p-2.5 disabled:opacity-30"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
