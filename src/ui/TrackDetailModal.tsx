import { ExternalLink, Heart, ListPlus, Download, X, ShieldCheck } from 'lucide-react';
import { cacheAudioFromUrl } from '../audio/audioCache';
import { usePlayerStore } from '../stores/playerStore';
import { useSettingsStore } from '../stores/settingsStore';
import { resolveTrackStream } from '../sources/registry';
import { formatDuration } from '../utils/format';

export function TrackDetailModal() {
  const track = usePlayerStore((s) => s.detailTrack);
  const setDetailTrack = usePlayerStore((s) => s.setDetailTrack);
  const likedIds = usePlayerStore((s) => s.likedIds);
  const toggleTrackLike = usePlayerStore((s) => s.toggleTrackLike);
  const playNext = usePlayerStore((s) => s.playNext);
  const addToQueue = usePlayerStore((s) => s.addToQueue);
  const showToast = usePlayerStore((s) => s.showToast);
  const settings = useSettingsStore((s) => s.settings);

  if (!track) return null;
  const liked = likedIds.has(track.id);

  const handleDownload = async () => {
    try {
      showToast(`Downloading "${track.title}"…`);
      const stream = await resolveTrackStream(track, settings.downloadQuality);
      await cacheAudioFromUrl({
        track,
        url: stream.url,
        limitMb: settings.audioCacheLimitMb,
        pinAsDownload: true,
        quality: settings.downloadQuality,
      });
      showToast(`Saved offline: ${track.title}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-detail-title"
      onClick={() => setDetailTrack(null)}
    >
      <div
        className="bw-glass w-full max-w-md rounded-3xl p-5 text-[var(--bw-text)]"
        data-glass={settings.appearance.glassMaterial}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {track.artwork ? (
              <img
                src={track.artwork}
                alt={track.title}
                className="h-14 w-14 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-[var(--bw-bg-card)] text-xs font-semibold">
                BW
              </div>
            )}
            <div>
              <h2 id="track-detail-title" className="text-base font-semibold leading-tight">
                {track.title}
              </h2>
              <p className="text-sm text-[var(--bw-text-secondary)]">{track.artist}</p>
              {track.album && (
                <p className="text-xs text-[var(--bw-text-muted)]">{track.album}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setDetailTrack(null)}
            aria-label="Close track details"
            className="rounded-full p-2 hover:bg-[var(--bw-bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-2 rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3.5 text-xs">
          <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-[var(--bw-text-secondary)]">
            <ShieldCheck className="h-4 w-4" />
            License &amp; Attribution
          </div>
          <div className="grid grid-cols-[90px_1fr] gap-y-1.5">
            <span className="text-[var(--bw-text-muted)]">License</span>
            <span>{track.license.name}</span>
            <span className="text-[var(--bw-text-muted)]">Attribution</span>
            <span>{track.license.attribution}</span>
            <span className="text-[var(--bw-text-muted)]">Source</span>
            <span className="capitalize">{track.source}</span>
            <span className="text-[var(--bw-text-muted)]">Format</span>
            <span className="tabular-nums">
              {[
                track.codec ?? 'Audio',
                track.bitDepth ? `${track.bitDepth}-bit` : null,
                track.sampleRate ? `${(track.sampleRate / 1000).toFixed(1)} kHz` : null,
                track.bitrate ? `${track.bitrate} kbps` : null,
                track.duration ? formatDuration(track.duration) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 pt-1">
            {track.license.url && (
              <a
                href={track.license.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-2"
              >
                License text <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {track.license.sourceUrl && (
              <a
                href={track.license.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 underline underline-offset-2"
              >
                {track.source === 'youtube' ? 'Open on YouTube' : 'Original source'}{' '}
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <button
            type="button"
            onClick={() => void toggleTrackLike(track)}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--bw-border)] py-2.5 font-medium hover:bg-[var(--bw-bg-hover)]"
          >
            <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} />
            {liked ? 'Liked' : 'Like'}
          </button>
          <button
            type="button"
            onClick={() => {
              playNext(track);
              setDetailTrack(null);
            }}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--bw-border)] py-2.5 font-medium hover:bg-[var(--bw-bg-hover)]"
          >
            <ListPlus className="h-4 w-4" />
            Play Next
          </button>
          <button
            type="button"
            onClick={() => {
              addToQueue(track);
              setDetailTrack(null);
            }}
            className="flex items-center justify-center gap-2 rounded-2xl border border-[var(--bw-border)] py-2.5 font-medium hover:bg-[var(--bw-bg-hover)]"
          >
            <ListPlus className="h-4 w-4" />
            Add to Queue
          </button>
          {/* [yt-patch] Never allow downloading/caching YouTube media */}
          {!track.isLive && !track.drmFlags?.embeddedOnly && track.source !== 'youtube' && (
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="flex items-center justify-center gap-2 rounded-2xl bg-[var(--bw-accent)] py-2.5 font-medium text-[var(--bw-accent-fg)]"
            >
              <Download className="h-4 w-4" />
              Download
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
