import { ArrowDown, ArrowUp, Radio, Trash2 } from 'lucide-react';
import { usePlayerStore } from '../../stores/playerStore';

export function QueuePanel() {
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const autoplay = usePlayerStore((s) => s.autoplay);
  const jumpToIndex = usePlayerStore((s) => s.jumpToIndex);
  const reorderQueue = usePlayerStore((s) => s.reorderQueue);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const toggleAutoplay = usePlayerStore((s) => s.toggleAutoplay);

  return (
    <div className="flex h-full flex-col space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider text-[var(--bw-text-muted)]">
          Up Next ({queue.length})
        </span>
        <button
          type="button"
          onClick={toggleAutoplay}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 ${
            autoplay
              ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
              : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
          }`}
        >
          <Radio className="h-3 w-3" /> Autoplay {autoplay ? 'On' : 'Off'}
        </button>
      </div>

      {queue.length === 0 ? (
        <div className="py-12 text-center text-sm text-[var(--bw-text-secondary)]">
          Queue is empty.
        </div>
      ) : (
        <ul className="flex-1 space-y-1 overflow-y-auto pr-1" aria-label="Playback queue">
          {queue.map((track, idx) => {
            const isCur = idx === currentIndex;
            return (
              <li
                key={`${track.id}-${idx}`}
                className={`flex items-center gap-2 rounded-2xl px-2.5 py-2 ${
                  isCur ? 'bg-[var(--bw-bg-card)] ring-1 ring-[var(--bw-border-strong)]' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => void jumpToIndex(idx)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-xs font-semibold">{track.title}</div>
                  <div className="truncate text-[11px] text-[var(--bw-text-secondary)]">
                    {track.artist}
                  </div>
                </button>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => reorderQueue(idx, idx - 1)}
                    aria-label={`Move ${track.title} up`}
                    className="rounded-full p-1 text-[var(--bw-text-muted)] hover:text-[var(--bw-text)] disabled:opacity-30"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => reorderQueue(idx, idx + 1)}
                    aria-label={`Move ${track.title} down`}
                    className="rounded-full p-1 text-[var(--bw-text-muted)] hover:text-[var(--bw-text)] disabled:opacity-30"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    aria-label={`Remove ${track.title} from queue`}
                    className="rounded-full p-1 text-[var(--bw-text-muted)] hover:text-[var(--bw-text)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
