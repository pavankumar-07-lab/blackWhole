import { useState } from 'react';
import { Activity, Disc3, ListMusic, MessageSquareQuote, Sliders } from 'lucide-react';
import { usePlayerStore } from '../../stores/playerStore';
import { LyricsView } from '../lyrics/LyricsView';
import { DspQuickSheet } from './DspQuickSheet';
import { TransportControls } from './PlayerLayouts';
import { QueuePanel } from './QueuePanel';
import { WavySeekBar } from './WavySeekBar';

export function DesktopRightColumn() {
  const [tab, setTab] = useState<'now' | 'lyrics' | 'queue'>('now');
  const [dspOpen, setDspOpen] = useState(false);

  const currentTrack = usePlayerStore((s) => s.queue[s.currentIndex]);
  const setPlayerOpen = usePlayerStore((s) => s.setPlayerOpen);
  const setSignalPathOpen = usePlayerStore((s) => s.setSignalPathOpen);
  const signalPath = usePlayerStore((s) => s.signalPath);

  return (
    <>
      <aside
        aria-label="Now Playing sidebar"
        className="hidden lg:flex lg:w-80 lg:shrink-0 lg:flex-col lg:border-l lg:border-[var(--bw-border)] lg:bg-[var(--bw-bg-elevated)] lg:p-4 xl:w-96"
      >
        <div className="flex items-center justify-between gap-1 rounded-full border border-[var(--bw-border)] p-1 text-xs">
          {(
            [
              ['now', 'Playing', Disc3],
              ['lyrics', 'Lyrics', MessageSquareQuote],
              ['queue', 'Queue', ListMusic],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-1.5 font-medium transition ${
                tab === id
                  ? 'bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                  : 'text-[var(--bw-text-secondary)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="mt-4 flex-1 overflow-y-auto">
          {tab === 'now' && (
            <div className="flex h-full flex-col justify-between gap-4">
              {currentTrack ? (
                <>
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={() => setPlayerOpen(true)}
                      className="block aspect-square w-full overflow-hidden rounded-3xl border border-[var(--bw-border)] bg-[var(--bw-bg-card)]"
                      aria-label="Expand full-screen player"
                    >
                      {currentTrack.artwork ? (
                        <img
                          src={currentTrack.artwork}
                          alt={currentTrack.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-[var(--bw-text-muted)]">
                          {currentTrack.title.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                    </button>
                    <div>
                      <h2 className="truncate text-lg font-bold">{currentTrack.title}</h2>
                      <p className="truncate text-sm text-[var(--bw-text-secondary)]">
                        {currentTrack.artist}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <WavySeekBar />
                    <TransportControls />
                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={() => setSignalPathOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-1 text-[11px] font-medium"
                      >
                        <Activity className="h-3.5 w-3.5" />
                        {signalPath?.badge ?? 'Signal Path'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDspOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-1 text-[11px] font-medium"
                      >
                        <Sliders className="h-3.5 w-3.5" /> DSP / EQ
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-center text-sm text-[var(--bw-text-muted)]">
                  Select a track to start listening.
                </div>
              )}
            </div>
          )}

          {tab === 'lyrics' && <LyricsView />}
          {tab === 'queue' && <QueuePanel />}
        </div>
      </aside>

      <DspQuickSheet open={dspOpen} onClose={() => setDspOpen(false)} />
    </>
  );
}
