import { useCallback, useEffect, useState } from 'react';
import { Download, HardDrive, Trash2 } from 'lucide-react';
import {
  cacheAudioFromUrl,
  clearNonPinnedAudioCache,
  getStorageSummary,
  removeDownloadedTrack,
} from '../../audio/audioCache';
import { db, type DownloadRecord } from '../../data/db';
import { fetchLyricsForTrack } from '../../metadata/lrclib';
import { resolveTrackStream } from '../../sources/registry';
import { usePlayerStore } from '../../stores/playerStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { Track } from '../../types/music';
import { formatBytes } from '../../utils/format';

export async function downloadTracksForOffline(
  tracks: Track[],
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const { downloadQuality, audioCacheLimitMb } = useSettingsStore.getState().settings;
  let completed = 0;
  for (const track of tracks) {
    if (track.isLive) continue;
    try {
      const stream = await resolveTrackStream(track, downloadQuality);
      await cacheAudioFromUrl({
        track,
        url: stream.url,
        limitMb: audioCacheLimitMb,
        pinAsDownload: true,
        quality: downloadQuality,
      });
      // Cache lyrics alongside offline audio
      void fetchLyricsForTrack(track).catch(() => {});
      completed++;
      onProgress?.(completed, tracks.length);
    } catch {
      // continue remaining items
    }
  }
  return completed;
}

export function DownloadsManager() {
  const [items, setItems] = useState<Array<{ record: DownloadRecord; track?: Track }>>([]);
  const [summary, setSummary] = useState({ cachedBytes: 0, downloadedBytes: 0, downloadedCount: 0 });
  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);

  const refresh = useCallback(async () => {
    const [records, sum] = await Promise.all([
      db.downloads.orderBy('downloadedAt').reverse().toArray(),
      getStorageSummary(),
    ]);
    const tracks = await db.tracks.bulkGet(records.map((r) => r.trackId));
    setItems(records.map((record, i) => ({ record, track: tracks[i] })));
    setSummary(sum);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleClearCache = async () => {
    await clearNonPinnedAudioCache();
    await refresh();
    showToast('Cleared temporary audio cache');
  };

  const handleRemove = async (trackId: string) => {
    await removeDownloadedTrack(trackId);
    await refresh();
    showToast('Removed offline download');
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-[var(--bw-text-muted)]">
            <Download className="h-3.5 w-3.5" /> Offline Tracks
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums">{summary.downloadedCount}</div>
          <div className="text-xs text-[var(--bw-text-secondary)]">
            {formatBytes(summary.downloadedBytes)}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-[var(--bw-text-muted)]">
            <HardDrive className="h-3.5 w-3.5" /> Stream Cache
          </div>
          <div className="mt-1 text-xl font-bold tabular-nums">
            {formatBytes(summary.cachedBytes)}
          </div>
          <button
            type="button"
            onClick={() => void handleClearCache()}
            className="mt-1 text-xs underline"
          >
            Clear cache
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[var(--bw-border)] p-6 text-center text-sm text-[var(--bw-text-secondary)]">
          No downloaded tracks yet. Tap Download on any track or &ldquo;Download All&rdquo; on a playlist.
        </div>
      ) : (
        <div className="space-y-2">
          {items.map(({ record, track }) => (
            <div
              key={record.trackId}
              className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3"
            >
              <button
                type="button"
                onClick={() => {
                  if (track) void playTrack(track);
                }}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-sm font-medium">
                  {track?.title ?? record.trackId}
                </div>
                <div className="truncate text-xs text-[var(--bw-text-secondary)]">
                  {track?.artist ?? 'Unknown'} · {record.quality.toUpperCase()} ·{' '}
                  {formatBytes(record.sizeBytes)}
                </div>
              </button>
              <button
                type="button"
                onClick={() => void handleRemove(record.trackId)}
                aria-label={`Remove ${track?.title ?? 'download'}`}
                className="rounded-full p-2 text-[var(--bw-text-secondary)] hover:bg-[var(--bw-bg-hover)] hover:text-[var(--bw-text)]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
