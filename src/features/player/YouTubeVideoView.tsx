// [yt-patch] Visible official YouTube IFrame Player view (>= 200x200 px per YouTube API Terms)
import { ExternalLink, Minimize2, Maximize2, Play } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { usePlayerStore } from '../../stores/playerStore';
import type { Track } from '../../types/music';

const YT_SPEEDS = [0.75, 1, 1.25, 1.5, 2];

export function YouTubeVideoView({
  track,
  mode = 'stage',
}: {
  track: Track;
  mode?: 'stage' | 'pip';
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const attachYouTubeHost = usePlayerStore((s) => s.attachYouTubeHost);
  const youtubeNeedsGesture = usePlayerStore((s) => s.youtubeNeedsGesture);
  const youtubePip = usePlayerStore((s) => s.youtubePip);
  const setYouTubePip = usePlayerStore((s) => s.setYouTubePip);
  const youtubeRate = usePlayerStore((s) => s.youtubeRate);
  const setYouTubeRate = usePlayerStore((s) => s.setYouTubeRate);
  const togglePlay = usePlayerStore((s) => s.togglePlay);

  useEffect(() => {
    const el = hostRef.current;
    if (el) attachYouTubeHost(el);
  }, [attachYouTubeHost, track.id, mode]);

  const externalUrl =
    track.drmFlags?.externalUrl ??
    `https://www.youtube.com/watch?v=${encodeURIComponent(track.sourceTrackId)}`;

  return (
    <div
      className={
        mode === 'pip'
          ? 'bw-glass fixed bottom-32 right-4 z-30 flex flex-col gap-1.5 rounded-2xl p-2 shadow-2xl lg:bottom-6 lg:left-24 lg:right-auto'
          : 'flex w-full max-w-[460px] flex-col gap-2.5'
      }
      data-testid="youtube-video-container"
    >
      <div
        ref={hostRef}
        className={
          mode === 'pip'
            ? 'h-[200px] w-[260px] min-h-[200px] min-w-[200px] overflow-hidden rounded-xl border border-[var(--bw-border-strong)] bg-black'
            : 'aspect-video min-h-[220px] w-full min-w-[200px] overflow-hidden rounded-2xl border border-[var(--bw-border-strong)] bg-black shadow-2xl'
        }
      />

      {youtubeNeedsGesture && (
        <button
          type="button"
          onClick={() => void togglePlay()}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
        >
          <Play className="h-3.5 w-3.5 fill-current" /> Tap to play
        </button>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--bw-text-secondary)]">
        <div className="flex items-center gap-2">
          <span className="rounded border border-[var(--bw-border-strong)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--bw-text)]">
            YouTube
          </span>
          <a
            href={externalUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-[var(--bw-text)]"
          >
            Open on YouTube <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="flex items-center gap-1.5">
          {mode === 'stage' && (
            <select
              aria-label="YouTube playback speed"
              value={youtubeRate}
              onChange={(e) => setYouTubeRate(Number(e.target.value))}
              className="rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg)] px-2 py-0.5 text-[11px]"
            >
              {YT_SPEEDS.map((r) => (
                <option key={r} value={r}>
                  {r}×
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={() => setYouTubePip(!youtubePip)}
            aria-label={youtubePip ? 'Expand video player' : 'Shrink video to mini window'}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--bw-border)] px-2 py-0.5 hover:bg-[var(--bw-bg-hover)]"
          >
            {youtubePip ? (
              <>
                <Maximize2 className="h-3 w-3" /> Expand
              </>
            ) : (
              <>
                <Minimize2 className="h-3 w-3" /> Mini
              </>
            )}
          </button>
        </div>
      </div>

      {mode === 'stage' && (
        <p className="text-[11px] text-[var(--bw-text-muted)]">
          The audio is controlled by YouTube.
        </p>
      )}
    </div>
  );
}
