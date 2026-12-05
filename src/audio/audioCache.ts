import { db } from '../data/db';
import type { QualityTier, Track } from '../types/music';

const AUDIO_CACHE_NAME = 'blackwhole-audio-cache-v1';
const META_STORAGE_KEY = 'blackwhole-audio-lru-v1';

interface LruEntry {
  url: string;
  sizeBytes: number;
  lastAccess: number;
  pinned?: boolean; // downloaded tracks are pinned and not evicted automatically
}

function loadLruIndex(): Record<string, LruEntry> {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LruEntry>) : {};
  } catch {
    return {};
  }
}

function saveLruIndex(index: Record<string, LruEntry>) {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(index));
  } catch {
    // ignore storage quota errors on metadata
  }
}

export function cacheKeyForTrack(trackId: string): string {
  return `${location.origin}/__bw_audio__/${encodeURIComponent(trackId)}`;
}

export async function getCachedAudioObjectUrl(trackId: string): Promise<string | null> {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const key = cacheKeyForTrack(trackId);
    const match = await cache.match(key);
    if (!match) return null;

    const lru = loadLruIndex();
    if (lru[key]) {
      lru[key].lastAccess = Date.now();
      saveLruIndex(lru);
    }

    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function cacheAudioFromUrl(params: {
  track: Track;
  url: string;
  limitMb: number;
  pinAsDownload?: boolean;
  quality?: QualityTier;
  signal?: AbortSignal;
}): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const { track, url, limitMb, pinAsDownload = false, quality = 'max', signal } = params;
  const key = cacheKeyForTrack(track.id);
  const cache = await caches.open(AUDIO_CACHE_NAME);

  const existing = await cache.match(key);
  if (existing && !pinAsDownload) {
    const lru = loadLruIndex();
    if (lru[key]) {
      lru[key].lastAccess = Date.now();
      saveLruIndex(lru);
    }
    const blob = await existing.blob();
    return blob.size;
  }

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Download failed (${res.status})`);
  const blob = await res.blob();
  const sizeBytes = blob.size;

  if (!pinAsDownload) {
    await evictLruIfNeeded(limitMb * 1024 * 1024, sizeBytes);
  }

  const headers = new Headers({
    'Content-Type': blob.type || 'audio/mpeg',
    'Content-Length': String(sizeBytes),
  });
  await cache.put(key, new Response(blob, { headers }));

  const lru = loadLruIndex();
  lru[key] = {
    url: key,
    sizeBytes,
    lastAccess: Date.now(),
    pinned: pinAsDownload || lru[key]?.pinned,
  };
  saveLruIndex(lru);

  if (pinAsDownload) {
    await db.tracks.put(track);
    await db.downloads.put({
      trackId: track.id,
      quality,
      sizeBytes,
      mimeType: blob.type || 'audio/mpeg',
      cacheUrl: key,
      downloadedAt: Date.now(),
    });
  }

  return sizeBytes;
}

export async function removeDownloadedTrack(trackId: string): Promise<void> {
  const key = cacheKeyForTrack(trackId);
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    await cache.delete(key);
  }
  const lru = loadLruIndex();
  delete lru[key];
  saveLruIndex(lru);
  await db.downloads.delete(trackId);
}

export async function evictLruIfNeeded(maxBytes: number, incomingBytes = 0): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const lru = loadLruIndex();
  const entries = Object.values(lru);
  let total = entries.reduce((sum, e) => sum + (e.pinned ? 0 : e.sizeBytes), 0);

  if (total + incomingBytes <= maxBytes) return;

  const evictable = entries
    .filter((e) => !e.pinned)
    .sort((a, b) => a.lastAccess - b.lastAccess);

  for (const item of evictable) {
    if (total + incomingBytes <= maxBytes) break;
    await cache.delete(item.url);
    delete lru[item.url];
    total -= item.sizeBytes;
  }
  saveLruIndex(lru);
}

export async function clearNonPinnedAudioCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const lru = loadLruIndex();
  for (const [key, entry] of Object.entries(lru)) {
    if (!entry.pinned) {
      await cache.delete(key);
      delete lru[key];
    }
  }
  saveLruIndex(lru);
}

export async function getStorageSummary(): Promise<{
  cachedBytes: number;
  downloadedBytes: number;
  downloadedCount: number;
}> {
  const downloads = await db.downloads.toArray();
  const downloadedBytes = downloads.reduce((acc, d) => acc + d.sizeBytes, 0);
  const lru = loadLruIndex();
  const cachedBytes = Object.values(lru)
    .filter((e) => !e.pinned)
    .reduce((acc, e) => acc + e.sizeBytes, 0);
  return {
    cachedBytes,
    downloadedBytes,
    downloadedCount: downloads.length,
  };
}
