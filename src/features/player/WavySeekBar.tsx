import { useMemo, useState } from 'react';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import { formatDuration } from '../../utils/format';

export function WavySeekBar() {
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const lyrics = usePlayerStore((s) => s.lyrics);
  const seek = usePlayerStore((s) => s.seek);

  const wavy = useSettingsStore((s) => s.settings.appearance.wavySeekBar);
  const showLyricsTooltip = useSettingsStore((s) => s.settings.lyrics.showWhileSeeking);

  const [scrubVal, setScrubVal] = useState<number | null>(null);

  const displayedTime = scrubVal ?? currentTime;
  const pct = duration > 0 ? Math.min(100, Math.max(0, (displayedTime / duration) * 100)) : 0;

  const hoveredLyric = useMemo(() => {
    if (scrubVal === null || !showLyricsTooltip || !lyrics?.synced.length) return null;
    const t = scrubVal + (lyrics.offsetSeconds ?? 0);
    let lineText: string | null = null;
    for (const l of lyrics.synced) {
      if (l.time <= t) lineText = l.text;
      else break;
    }
    return lineText;
  }, [scrubVal, showLyricsTooltip, lyrics]);

  return (
    <div className="relative w-full space-y-1.5">
      {hoveredLyric && (
        <div className="pointer-events-none absolute -top-9 left-1/2 max-w-xs -translate-x-1/2 truncate rounded-full bg-[var(--bw-accent)] px-3 py-1 text-xs font-medium text-[var(--bw-accent-fg)] shadow-lg">
          {hoveredLyric}
        </div>
      )}

      <div className="relative flex h-7 items-center">
        {wavy ? (
          <svg
            className="pointer-events-none h-5 w-full overflow-visible"
            viewBox="0 0 300 20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <line
              x1="0"
              y1="10"
              x2="300"
              y2="10"
              stroke="currentColor"
              strokeOpacity="0.2"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <path
              d={buildWavePath(pct * 3, isPlaying)}
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <div className="pointer-events-none h-1.5 w-full overflow-hidden rounded-full bg-white/15">
            <div
              className="h-full rounded-full bg-[var(--bw-text)]"
              style={{ width: `${pct}%` }}
            />
          </div>
        )}

        <input
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.1}
          value={displayedTime}
          aria-label="Seek track position"
          aria-valuetext={`${formatDuration(displayedTime)} of ${formatDuration(duration)}`}
          onChange={(e) => setScrubVal(Number(e.target.value))}
          onMouseUp={() => {
            if (scrubVal !== null) {
              seek(scrubVal);
              setScrubVal(null);
            }
          }}
          onTouchEnd={() => {
            if (scrubVal !== null) {
              seek(scrubVal);
              setScrubVal(null);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              seek(Number((e.target as HTMLInputElement).value));
              setScrubVal(null);
            }
          }}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </div>

      <div className="flex justify-between text-[11px] tabular-nums text-[var(--bw-text-secondary)]">
        <span>{formatDuration(displayedTime)}</span>
        <span>{formatDuration(duration)}</span>
      </div>
    </div>
  );
}

function buildWavePath(endX: number, active: boolean): string {
  const clamped = Math.max(0, Math.min(300, endX));
  if (clamped <= 1) return 'M 0 10 L 0 10';
  const amp = active ? 4.2 : 1.8;
  const pts: string[] = ['M 0 10'];
  const step = 6;
  for (let x = step; x <= clamped; x += step) {
    const y = 10 + Math.sin(x * 0.22) * amp;
    pts.push(`L ${x} ${y.toFixed(2)}`);
  }
  return pts.join(' ');
}
