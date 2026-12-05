import { cacheAudioFromUrl } from '../../audio/audioCache';
import { fetchLyricsForTrack } from '../../metadata/lrclib';
import { resolveTrackStream } from '../../sources/registry';
import { useSettingsStore } from '../../stores/settingsStore';
import type { Track } from '../../types/music';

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
      void fetchLyricsForTrack(track).catch(() => {});
      completed++;
      onProgress?.(completed, tracks.length);
    } catch {
      // continue remaining items
    }
  }
  return completed;
}
