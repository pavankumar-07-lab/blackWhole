import { useRef, useState } from 'react';
import { ExternalLink, Heart, Info, ListPlus, MoreHorizontal, Play } from 'lucide-react';
import { usePlayerStore } from '../stores/playerStore';
import type { Track } from '../types/music';
import { formatDuration } from '../utils/format';

interface TrackRowProps {
  track: Track;
  index?: number;
  queue?: Track[];
  onPlay?: () => void;
}

export function TrackRow({ track, index, queue, onPlay }: TrackRowProps) {
  const playTrack = usePlayerStore((s) => s.playTrack);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const likedIds = usePlayerStore((s) => s.likedIds);
  const toggleTrackLike = usePlayerStore((s) => s.toggleTrackLike);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const setDetailTrack = usePlayerStore((s) => s.setDetailTrack);

  const [swipeX, setSwipeX] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const isCurrent = currentTrack?.id === track.id;
  const liked = likedIds.has(track.id);

  const handlePlay = () => {
    if (onPlay) {
      onPlay();
    } else {
      void playTrack(track, queue, index);
    }
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = (e.touches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    if (dx > 0 && dx < 96) setSwipeX(dx);
  };
  const onTouchEnd = () => {
    if (swipeX > 64) {
      addToQueue(track);
      navigator.vibrate?.(12);
    }
    setSwipeX(0);
    touchStartX.current = null;
  };

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {swipeX > 8 && (
        <div
          className="absolute inset-y-0 left-0 flex items-center gap-1.5 pl-4 text-xs font-medium text-[var(--bw-text-secondary)]"
          aria-hidden="true"
        >
          <ListPlus className="h-4 w-4" /> Queue
        </div>
      )}
      <div
        style={{ transform: swipeX ? `translateX(${swipeX}px)` : undefined }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        className={`group flex items-center gap-3 rounded-2xl px-2.5 py-2 transition-colors hover:bg-[var(--bw-bg-hover)] ${
          isCurrent ? 'bg-[var(--bw-bg-card)]' : ''
        }`}
      >
        <button
          type="button"
          onClick={handlePlay}
          className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-[var(--bw-bg-card)]"
          aria-label={`Play ${track.title} by ${track.artist}`}
        >
          {track.artwork ? (
            <img
              src={track.artwork}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-xs font-bold text-[var(--bw-text-muted)]">
              {track.title.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div
            className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
              isCurrent ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            <Play className={`h-4 w-4 text-white ${isCurrent && isPlaying ? 'fill-white' : ''}`} />
          </div>
        </button>

        <button
          type="button"
          onClick={handlePlay}
          title={track.source === 'youtube' && track.genre ? track.genre : undefined}
          className="min-w-0 flex-1 text-left"
        >
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-[var(--bw-text)]">
              {track.title}
            </span>
            {/* [yt-patch] YouTube official embed badge */}
            {track.source === 'youtube' && (
              <span className="shrink-0 rounded border border-[var(--bw-border-strong)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--bw-text)]">
                YouTube
              </span>
            )}
            {track.lossless && (
              <span className="shrink-0 rounded border border-[var(--bw-border-strong)] px-1 py-0.2 text-[9px] font-semibold uppercase tracking-wider text-[var(--bw-text-secondary)]">
                {track.bitDepth && track.bitDepth >= 24 ? 'Hi-Res' : 'Lossless'}
              </span>
            )}
            {track.isLive && (
              <span className="shrink-0 rounded bg-[var(--bw-accent)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--bw-accent-fg)]">
                Live
              </span>
            )}
          </div>
          <div className="truncate text-xs text-[var(--bw-text-secondary)]">
            {track.artist}
            {track.album ? ` · ${track.album}` : ''}
          </div>
        </button>

        <div className="flex items-center gap-1">
          <span className="hidden text-xs tabular-nums text-[var(--bw-text-muted)] sm:inline">
            {track.isLive ? 'LIVE' : formatDuration(track.duration)}
          </span>
          {/* [yt-patch] Link back to youtube.com */}
          {track.source === 'youtube' && track.drmFlags?.externalUrl && (
            <a
              href={track.drmFlags.externalUrl}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${track.title} on YouTube`}
              title="Open on YouTube"
              className="rounded-full p-2 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-card)] hover:text-[var(--bw-text)]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => void toggleTrackLike(track)}
            aria-label={liked ? `Unlike ${track.title}` : `Like ${track.title}`}
            className="rounded-full p-2 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-card)] hover:text-[var(--bw-text)]"
          >
            <Heart className={`h-4 w-4 ${liked ? 'fill-current text-[var(--bw-text)]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => addToQueue(track)}
            aria-label={`Add ${track.title} to queue`}
            className="hidden rounded-full p-2 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-card)] hover:text-[var(--bw-text)] sm:inline-flex"
          >
            <ListPlus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDetailTrack(track)}
            aria-label={`Track info and license for ${track.title}`}
            className="rounded-full p-2 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-card)] hover:text-[var(--bw-text)]"
          >
            <MoreHorizontal className="h-4 w-4 sm:hidden" />
            <Info className="hidden h-4 w-4 sm:block" />
          </button>
        </div>
      </div>
    </div>
  );
}
