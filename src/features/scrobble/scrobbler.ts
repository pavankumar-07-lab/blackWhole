import { db } from '../../data/db';
import { useSettingsStore } from '../../stores/settingsStore';
import { md5 } from '../../utils/md5';
import type { Track } from '../../types/music';

export async function queueScrobble(track: Track): Promise<void> {
  if (track.isLive) return;
  const { scrobble } = useSettingsStore.getState().settings;
  const ts = Math.floor(Date.now() / 1000);

  if (scrobble.listenBrainzEnabled && scrobble.listenBrainzToken) {
    await db.pendingScrobbles.add({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: Math.round(track.duration),
      timestamp: ts,
      provider: 'listenbrainz',
      synced: 0,
    });
  }

  if (scrobble.lastFmEnabled && scrobble.lastFmApiKey && scrobble.lastFmSessionKey) {
    await db.pendingScrobbles.add({
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      album: track.album,
      duration: Math.round(track.duration),
      timestamp: ts,
      provider: 'lastfm',
      synced: 0,
    });
  }

  void flushPendingScrobbles();
}

export async function flushPendingScrobbles(): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 0;
  const { scrobble } = useSettingsStore.getState().settings;
  const pending = await db.pendingScrobbles.where('synced').equals(0).toArray();
  let flushed = 0;

  for (const item of pending) {
    try {
      if (item.provider === 'listenbrainz' && scrobble.listenBrainzToken) {
        const res = await fetch('https://api.listenbrainz.org/1/submit-listens', {
          method: 'POST',
          headers: {
            Authorization: `Token ${scrobble.listenBrainzToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            listen_type: 'single',
            payload: [
              {
                listened_at: item.timestamp,
                track_metadata: {
                  artist_name: item.artist,
                  track_name: item.title,
                  release_name: item.album,
                },
              },
            ],
          }),
        });
        if (res.ok && item.id !== undefined) {
          await db.pendingScrobbles.update(item.id, { synced: 1 });
          flushed++;
        }
      } else if (
        item.provider === 'lastfm' &&
        scrobble.lastFmApiKey &&
        scrobble.lastFmSessionKey &&
        scrobble.lastFmApiSecret
      ) {
        const params: Record<string, string> = {
          api_key: scrobble.lastFmApiKey,
          artist: item.artist,
          method: 'track.scrobble',
          sk: scrobble.lastFmSessionKey,
          timestamp: String(item.timestamp),
          track: item.title,
        };
        if (item.album) params.album = item.album;
        const sigBase =
          Object.keys(params)
            .sort()
            .map((k) => `${k}${params[k]}`)
            .join('') + scrobble.lastFmApiSecret;
        params.api_sig = md5(sigBase);
        params.format = 'json';

        const body = new URLSearchParams(params);
        const res = await fetch('https://ws.audioscrobbler.com/2.0/', {
          method: 'POST',
          body,
        });
        if (res.ok && item.id !== undefined) {
          await db.pendingScrobbles.update(item.id, { synced: 1 });
          flushed++;
        }
      }
    } catch {
      // keep pending for next online sync
    }
  }
  return flushed;
}
