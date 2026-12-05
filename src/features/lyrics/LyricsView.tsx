import { useEffect, useMemo, useRef, useState } from 'react';
import { Minus, Plus, Share2, Sparkles } from 'lucide-react';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { LyricLine } from '../../types/music';

export function LyricsView({ compact = false }: { compact?: boolean }) {
  const lyrics = usePlayerStore((s) => s.lyrics);
  const lyricsLoading = usePlayerStore((s) => s.lyricsLoading);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const seek = usePlayerStore((s) => s.seek);
  const setLyricsOffset = usePlayerStore((s) => s.setLyricsOffset);
  const showToast = usePlayerStore((s) => s.showToast);

  const lyricCfg = useSettingsStore((s) => s.settings.lyrics);
  const activeRef = useRef<HTMLButtonElement | null>(null);
  const [cardMode, setCardMode] = useState(false);
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);

  const effectiveTime = currentTime + (lyrics?.offsetSeconds ?? 0);

  const activeIndex = useMemo(() => {
    if (!lyrics || lyrics.synced.length === 0) return -1;
    let idx = -1;
    for (let i = 0; i < lyrics.synced.length; i++) {
      if ((lyrics.synced[i]?.time ?? Infinity) <= effectiveTime + 0.05) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyrics, effectiveTime]);

  useEffect(() => {
    if (!cardMode && activeRef.current) {
      activeRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [activeIndex, cardMode]);

  const sizeClass =
    lyricCfg.fontSize === 'sm'
      ? 'text-base'
      : lyricCfg.fontSize === 'md'
        ? 'text-lg'
        : lyricCfg.fontSize === 'xl'
          ? 'text-2xl sm:text-3xl'
          : 'text-xl sm:text-2xl';

  const alignClass = lyricCfg.alignment === 'left' ? 'text-left' : 'text-center';

  const toggleLineSelection = (i: number) => {
    setSelectedIndices((prev) => {
      if (prev.includes(i)) return prev.filter((x) => x !== i);
      if (prev.length >= 5) {
        showToast('Pick up to 5 lyric lines for a card');
        return prev;
      }
      return [...prev, i].sort((a, b) => a - b);
    });
  };

  const exportLyricCard = async () => {
    if (!lyrics || !currentTrack || selectedIndices.length === 0) return;
    const picked = selectedIndices
      .map((i) => lyrics.synced[i]?.text)
      .filter((t): t is string => Boolean(t));

    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1350;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Monochrome obsidian gradient background
    const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
    grad.addColorStop(0, '#000000');
    grad.addColorStop(1, '#1a1a1a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1350);

    // Subtle horizon ring watermark
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(880, 220, 140, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Outfit, system-ui, sans-serif';
    let y = 260;
    for (const line of picked) {
      const wrapped = wrapCanvasText(ctx, line, 880);
      for (const w of wrapped) {
        ctx.fillText(w, 100, y);
        y += 66;
      }
      y += 22;
    }

    ctx.fillStyle = '#a3a3a3';
    ctx.font = '600 32px Outfit, system-ui, sans-serif';
    ctx.fillText(currentTrack.title, 100, 1170);
    ctx.font = '400 26px Outfit, system-ui, sans-serif';
    ctx.fillText(currentTrack.artist, 100, 1218);
    ctx.fillStyle = '#737373';
    ctx.font = '600 22px Outfit, system-ui, sans-serif';
    ctx.fillText('BLACKWHOLE', 100, 1280);

    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (!blob) return;

    const file = new File([blob], `${currentTrack.title}-lyric-card.png`, { type: 'image/png' });
    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: currentTrack.title }).catch(() => {});
    } else {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentTrack.title}-lyric-card.png`;
      a.click();
      URL.revokeObjectURL(url);
    }
    setCardMode(false);
    setSelectedIndices([]);
    showToast('Lyric card exported');
  };

  if (lyricsLoading) {
    return (
      <div className="flex h-full items-center justify-center py-12 text-sm text-[var(--bw-text-secondary)]">
        Fetching synced lyrics from LRCLIB…
      </div>
    );
  }

  if (!lyrics) {
    return (
      <div className="flex h-full flex-col items-center justify-center py-12 text-center text-sm text-[var(--bw-text-secondary)]">
        <p>No lyrics available for this track.</p>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {!compact && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[var(--bw-text-muted)]">Offset:</span>
            <button
              type="button"
              onClick={() => void setLyricsOffset((lyrics.offsetSeconds ?? 0) - 0.25)}
              aria-label="Delay lyrics by 0.25 seconds"
              className="rounded-full border border-[var(--bw-border)] p-1 hover:bg-[var(--bw-bg-hover)]"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="w-12 text-center tabular-nums">
              {lyrics.offsetSeconds >= 0 ? '+' : ''}
              {lyrics.offsetSeconds.toFixed(2)}s
            </span>
            <button
              type="button"
              onClick={() => void setLyricsOffset((lyrics.offsetSeconds ?? 0) + 0.25)}
              aria-label="Advance lyrics by 0.25 seconds"
              className="rounded-full border border-[var(--bw-border)] p-1 hover:bg-[var(--bw-bg-hover)]"
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>

          {lyrics.synced.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setCardMode(!cardMode);
                  setSelectedIndices([]);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
                  cardMode
                    ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                    : 'border-[var(--bw-border)]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                {cardMode ? `Picked ${selectedIndices.length}/5` : 'Lyric Card'}
              </button>
              {cardMode && selectedIndices.length > 0 && (
                <button
                  type="button"
                  onClick={() => void exportLyricCard()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bw-accent)] px-3 py-1 font-semibold text-[var(--bw-accent-fg)]"
                >
                  <Share2 className="h-3 w-3" /> Export PNG
                </button>
              )}
            </div>
          )}
        </div>
      )}

      <div className={`flex-1 space-y-4 overflow-y-auto px-2 py-4 ${alignClass}`}>
        {lyrics.synced.length > 0 ? (
          lyrics.synced.map((line, i) => {
            const isActive = i === activeIndex;
            const isPast = i < activeIndex;
            const isPicked = selectedIndices.includes(i);
            return (
              <LyricLineButton
                key={`${line.time}-${i}`}
                refProp={isActive ? activeRef : undefined}
                line={line}
                isActive={isActive}
                isPast={isPast}
                isPicked={isPicked}
                cardMode={cardMode}
                styleMode={lyricCfg.animationStyle}
                glow={lyricCfg.glow}
                sizeClass={sizeClass}
                effectiveTime={effectiveTime}
                onClick={() => {
                  if (cardMode) toggleLineSelection(i);
                  else seek(Math.max(0, line.time - (lyrics.offsetSeconds ?? 0)));
                }}
              />
            );
          })
        ) : (
          <pre className="whitespace-pre-wrap font-sans text-base leading-relaxed text-[var(--bw-text-secondary)]">
            {lyrics.plain}
          </pre>
        )}
      </div>
    </div>
  );
}

function LyricLineButton({
  line,
  isActive,
  isPast,
  isPicked,
  cardMode,
  styleMode,
  glow,
  sizeClass,
  effectiveTime,
  refProp,
  onClick,
}: {
  line: LyricLine;
  isActive: boolean;
  isPast: boolean;
  isPicked: boolean;
  cardMode: boolean;
  styleMode: 'fluid' | 'karaoke' | 'focus' | 'minimal';
  glow: boolean;
  sizeClass: string;
  effectiveTime: number;
  refProp?: React.RefObject<HTMLButtonElement | null>;
  onClick: () => void;
}) {
  const focusOpacity =
    styleMode === 'focus'
      ? isActive
        ? 'opacity-100 scale-[1.03]'
        : 'opacity-25 blur-[0.4px]'
      : styleMode === 'minimal'
        ? isActive
          ? 'opacity-100'
          : 'opacity-45'
        : isActive
          ? 'opacity-100 scale-[1.02]'
          : isPast
            ? 'opacity-45'
            : 'opacity-35';

  return (
    <button
      ref={refProp}
      type="button"
      onClick={onClick}
      className={`block w-full rounded-xl px-2 py-1 font-semibold leading-snug transition-all duration-300 ${sizeClass} ${focusOpacity} ${
        isPicked ? 'ring-2 ring-[var(--bw-text)] bg-white/10' : ''
      }`}
      style={
        isActive && glow
          ? { textShadow: '0 0 24px rgba(255, 255, 255, 0.55)' }
          : undefined
      }
    >
      {line.words && styleMode === 'karaoke' ? (
        <span>
          {line.words.map((w, idx) => {
            const lit = effectiveTime >= w.time;
            return (
              <span
                key={idx}
                className={`transition-colors duration-150 ${
                  lit ? 'text-[var(--bw-text)]' : 'text-[var(--bw-text-muted)]'
                }`}
              >
                {w.text}{' '}
              </span>
            );
          })}
        </span>
      ) : (
        line.text
      )}
    </button>
  );
}

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = word;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
