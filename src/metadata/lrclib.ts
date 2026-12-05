import { db } from '../data/db';
import { fetchJsonWithRetry } from '../sources/http';
import type { LyricLine, LyricsData, Track } from '../types/music';

interface LrcLibResponse {
  id?: number;
  trackName?: string;
  artistName?: string;
  plainLyrics?: string;
  syncedLyrics?: string;
}

const LINE_TS = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;
const WORD_TS = /<(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?>\s*([^<]+)/g;

function toSeconds(min: string, sec: string, frac?: string): number {
  const m = Number(min);
  const s = Number(sec);
  const ms = frac ? Number(frac.padEnd(3, '0').slice(0, 3)) / 1000 : 0;
  return m * 60 + s + ms;
}

/**
 * Parses standard LRC and enhanced word-level LRC (<mm:ss.xx> word) timestamps.
 */
export function parseLrc(lrcText: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrcText.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(LINE_TS)];
    if (matches.length === 0) continue;

    const textPart = rawLine.replace(LINE_TS, '').trim();
    const wordMatches = [...textPart.matchAll(WORD_TS)];
    const words =
      wordMatches.length > 0
        ? wordMatches.map((wm) => ({
            time: toSeconds(wm[1] ?? '0', wm[2] ?? '0', wm[3]),
            text: (wm[4] ?? '').trim(),
          }))
        : undefined;
    const cleanText = words ? words.map((w) => w.text).join(' ') : textPart;

    for (const m of matches) {
      const time = toSeconds(m[1] ?? '0', m[2] ?? '0', m[3]);
      lines.push({ time, text: cleanText || '♪', words });
    }
  }
  return lines.sort((a, b) => a.time - b.time);
}

export async function fetchLyricsForTrack(
  track: Track,
  signal?: AbortSignal,
): Promise<LyricsData | null> {
  const cached = await db.lyrics.get(track.id);
  if (cached) return cached;

  if (track.isLive) return null;

  const params = new URLSearchParams({
    track_name: track.title,
    artist_name: track.artist,
  });
  if (track.album) params.set('album_name', track.album);
  if (track.duration > 0) params.set('duration', String(Math.round(track.duration)));

  try {
    const data = await fetchJsonWithRetry<LrcLibResponse>(
      `https://lrclib.net/api/get?${params.toString()}`,
      { signal, timeoutMs: 7000, retries: 1 },
    );

    const synced = data.syncedLyrics ? parseLrc(data.syncedLyrics) : [];
    const plain = data.plainLyrics?.trim();
    if (synced.length === 0 && !plain) return null;

    const entry: LyricsData = {
      trackId: track.id,
      synced,
      plain,
      offsetSeconds: 0,
      source: 'lrclib',
      fetchedAt: Date.now(),
    };
    await db.lyrics.put(entry);
    return entry;
  } catch {
    // Try search fallback on LRCLIB if exact match returns 404
    try {
      const list = await fetchJsonWithRetry<LrcLibResponse[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(`${track.artist} ${track.title}`)}`,
        { signal, timeoutMs: 7000, retries: 0 },
      );
      const best = list.find((r) => r.syncedLyrics) ?? list[0];
      if (!best) return null;
      const synced = best.syncedLyrics ? parseLrc(best.syncedLyrics) : [];
      const plain = best.plainLyrics?.trim();
      if (synced.length === 0 && !plain) return null;
      const entry: LyricsData = {
        trackId: track.id,
        synced,
        plain,
        offsetSeconds: 0,
        source: 'lrclib',
        fetchedAt: Date.now(),
      };
      await db.lyrics.put(entry);
      return entry;
    } catch {
      return null;
    }
  }
}

export async function updateLyricsOffset(trackId: string, offsetSeconds: number): Promise<void> {
  const existing = await db.lyrics.get(trackId);
  if (!existing) return;
  await db.lyrics.put({ ...existing, offsetSeconds });
}
