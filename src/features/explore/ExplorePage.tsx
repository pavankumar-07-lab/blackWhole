import { useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { searchAllSources } from '../../sources/registry';
import type { Track } from '../../types/music';
import { TrackListSkeleton } from '../../ui/Skeleton';
import { TrackRow } from '../../ui/TrackRow';
import { hashGradientFromText } from '../../utils/format';

const MOOD_BOARD = [
  { id: 'ambient', label: 'Ambient', height: 'h-36', note: 'Slow horizons & drone' },
  { id: 'classical', label: 'Classical', height: 'h-48', note: 'Public domain FLAC' },
  { id: 'electronic', label: 'Electronic', height: 'h-40', note: 'Synth & modular' },
  { id: 'live concert', label: 'Live Archive', height: 'h-52', note: 'Soundboard recordings' },
  { id: 'jazz', label: 'Jazz', height: 'h-44', note: 'Acoustic & modal' },
  { id: 'lofi', label: 'Lo-Fi & Chill', height: 'h-36', note: 'Study & late night' },
  { id: 'folk', label: 'Folk & Acoustic', height: 'h-44', note: 'Intimate sessions' },
  { id: 'post-rock', label: 'Post-Rock', height: 'h-36', note: 'Instrumental swells' },
  { id: 'minimal', label: 'Minimal', height: 'h-48', note: 'Pure monochrome pulse' },
  { id: 'experimental', label: 'Netlabels', height: 'h-40', note: 'Creative Commons' },
];

export default function ExplorePage() {
  const [selected, setSelected] = useState<string>('ambient');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    setLoading(true);
    searchAllSources(selected, ac.signal)
      .then((res) => {
        if (!ac.signal.aborted) setTracks(res.tracks.slice(0, 24));
      })
      .catch(() => {})
      .finally(() => {
        if (!ac.signal.aborted) setLoading(false);
      });
    return () => ac.abort();
  }, [selected]);

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header className="flex items-center gap-3">
        <Compass className="h-6 w-6" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Explore</h1>
          <p className="text-xs text-[var(--bw-text-secondary)]">
            Moods, genres, and open collections
          </p>
        </div>
      </header>

      {/* Mood chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {MOOD_BOARD.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setSelected(m.id)}
            className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors ${
              selected === m.id
                ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                : 'border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] text-[var(--bw-text-secondary)] hover:text-[var(--bw-text)]'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Two-column Pinterest-style masonry board */}
      <div className="columns-2 gap-3 space-y-3 sm:columns-3">
        {MOOD_BOARD.map((card) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setSelected(card.id)}
            style={{ background: hashGradientFromText(card.label) }}
            className={`flex w-full break-inside-avoid flex-col justify-end rounded-3xl border p-4 text-left transition ${
              card.height
            } ${
              selected === card.id
                ? 'border-white ring-1 ring-white'
                : 'border-[var(--bw-border)] hover:border-[var(--bw-border-strong)]'
            }`}
          >
            <span className="text-base font-bold text-white">{card.label}</span>
            <span className="text-xs text-white/70">{card.note}</span>
          </button>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold capitalize tracking-tight">{selected}</h2>
        {loading ? (
          <TrackListSkeleton rows={6} />
        ) : tracks.length === 0 ? (
          <p className="text-sm text-[var(--bw-text-secondary)]">
            No tracks found for &ldquo;{selected}&rdquo; in active providers.
          </p>
        ) : (
          <div className="space-y-1">
            {tracks.map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} queue={tracks} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
