// [yt-patch] Daily YouTube Data API v3 quota meter, 6h cache, and health state
import { db } from '../../data/db';
import type { Track } from '../../types/music';

export const YOUTUBE_DAILY_QUOTA_LIMIT = 10000;
export const YOUTUBE_SEARCH_COST = 100;
export const YOUTUBE_VIDEO_LIST_COST = 1;
export const YOUTUBE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export type YouTubeHealthStatus =
  | 'idle'
  | 'ok'
  | 'needsKey'
  | 'quotaExceeded'
  | 'offline'
  | 'error';

export interface YouTubeHealthSnapshot {
  status: YouTubeHealthStatus;
  lastError: string | null;
  lastCheckedAt: number | null;
}

let healthSnapshot: YouTubeHealthSnapshot = {
  status: 'idle',
  lastError: null,
  lastCheckedAt: null,
};

const healthListeners = new Set<(snap: YouTubeHealthSnapshot) => void>();

export function subscribeYouTubeHealth(
  fn: (snap: YouTubeHealthSnapshot) => void,
): () => void {
  healthListeners.add(fn);
  fn(healthSnapshot);
  return () => healthListeners.delete(fn);
}

export function getYouTubeHealth(): YouTubeHealthSnapshot {
  return healthSnapshot;
}

export function setYouTubeHealth(status: YouTubeHealthStatus, lastError: string | null = null): void {
  // Never store API keys in health messages
  const sanitized = lastError ? lastError.replace(/AIza[0-9A-Za-z_-]{10,}/g, '[REDACTED]') : null;
  healthSnapshot = {
    status,
    lastError: sanitized,
    lastCheckedAt: Date.now(),
  };
  for (const fn of healthListeners) fn(healthSnapshot);
}

export function getQuotaDateKey(now = new Date()): string {
  try {
    // YouTube Data API v3 resets daily at midnight Pacific Time
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export async function getDailyQuotaUsage(): Promise<{
  dateKey: string;
  unitsUsed: number;
  limit: number;
  searchCalls: number;
  videoCalls: number;
}> {
  const dateKey = getQuotaDateKey();
  const row = await db.youtubeQuota.get(dateKey);
  return {
    dateKey,
    unitsUsed: row?.unitsUsed ?? 0,
    limit: YOUTUBE_DAILY_QUOTA_LIMIT,
    searchCalls: row?.searchCalls ?? 0,
    videoCalls: row?.videoCalls ?? 0,
  };
}

export async function recordQuotaUnits(
  kind: 'search' | 'videos' | 'playlistItems',
): Promise<number> {
  const dateKey = getQuotaDateKey();
  const cost = kind === 'search' ? YOUTUBE_SEARCH_COST : YOUTUBE_VIDEO_LIST_COST;
  const existing = await db.youtubeQuota.get(dateKey);
  const nextUnits = (existing?.unitsUsed ?? 0) + cost;
  await db.youtubeQuota.put({
    dateKey,
    unitsUsed: nextUnits,
    searchCalls: (existing?.searchCalls ?? 0) + (kind === 'search' ? 1 : 0),
    videoCalls: (existing?.videoCalls ?? 0) + (kind === 'search' ? 0 : 1),
    updatedAt: Date.now(),
  });
  return nextUnits;
}

export async function isQuotaExhausted(): Promise<boolean> {
  if (healthSnapshot.status === 'quotaExceeded') return true;
  const usage = await getDailyQuotaUsage();
  return usage.unitsUsed + YOUTUBE_SEARCH_COST > usage.limit;
}

export async function getCachedYouTubeSearch(
  cacheKey: string,
  now = Date.now(),
): Promise<Track[] | null> {
  const entry = await db.youtubeCache.get(cacheKey);
  if (!entry) return null;
  if (now - entry.cachedAt > YOUTUBE_CACHE_TTL_MS) {
    await db.youtubeCache.delete(cacheKey);
    return null;
  }
  return entry.tracks;
}

export async function setCachedYouTubeSearch(
  cacheKey: string,
  tracks: Track[],
  now = Date.now(),
): Promise<void> {
  await db.youtubeCache.put({
    cacheKey,
    tracks,
    cachedAt: now,
  });
}
