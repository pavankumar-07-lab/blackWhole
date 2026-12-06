// [yt-patch] Official YouTube Data API v3 + Official IFrame Embed SourceProvider
import { usePrefsStore } from '../../stores/prefsStore';
import { useSettingsStore } from '../../stores/settingsStore';
import type { ProviderSearchResult, SourceProvider } from '../SourceProvider';
import type { BrowseSection, QualityTier, StreamInfo, Track } from '../../types/music';
import { buildYouTubeSearchQueries, scoreYouTubeResult } from './youtubeQueryBuilder';
import {
  getCachedYouTubeSearch,
  isQuotaExhausted,
  recordQuotaUnits,
  setCachedYouTubeSearch,
  setYouTubeHealth,
} from './youtubeQuota';
import { cleanYouTubeTitle } from './youtubeTitleCleaner';

const YT_API_BASE = 'https://www.googleapis.com/youtube/v3';

interface YtSearchItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YtVideoItem {
  id: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    duration?: string;
  };
  status?: {
    embeddable?: boolean;
    privacyStatus?: string;
  };
}

interface YtPlaylistItem {
  contentDetails?: { videoId?: string };
  snippet?: {
    resourceId?: { videoId?: string };
    title?: string;
    channelTitle?: string;
  };
}

export function parseIso8601Duration(iso?: string): number {
  if (!iso) return 0;
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const h = Number(match[1] ?? 0);
  const m = Number(match[2] ?? 0);
  const s = Number(match[3] ?? 0);
  return h * 3600 + m * 60 + s;
}

async function fetchYouTubeApi<T>(
  endpoint: 'search' | 'videos' | 'playlistItems',
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    setYouTubeHealth('offline', 'You are offline');
    throw new Error('Offline: YouTube Data API requires an internet connection');
  }

  const url = `${YT_API_BASE}/${endpoint}?${new URLSearchParams(params).toString()}`;
  const retries = 2;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), 9000);

    try {
      const res = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);

      if (res.ok) {
        await recordQuotaUnits(endpoint);
        setYouTubeHealth('ok', null);
        return (await res.json()) as T;
      }

      const errText = await res.text().catch(() => '');
      if (res.status === 403 && /quotaExceeded|dailyLimitExceeded/i.test(errText)) {
        setYouTubeHealth('quotaExceeded', 'Daily YouTube API quota reached (10,000 units)');
        throw new Error('YouTube daily search quota exhausted. Falling back to other sources.');
      }

      if (res.status >= 400 && res.status < 500 && res.status !== 429) {
        const msg = `YouTube API error (${res.status})`;
        setYouTubeHealth('error', msg);
        throw new Error(msg);
      }
      lastError = new Error(`YouTube API HTTP ${res.status}`);
    } catch (err) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      if (signal?.aborted) throw err;
      lastError = err;
      if (err instanceof Error && /quota|error \(40/i.test(err.message)) {
        throw err;
      }
    }

    if (attempt < retries) {
      const jitter = Math.floor(Math.random() * 180);
      await new Promise((r) => setTimeout(r, 350 * Math.pow(2, attempt) + jitter));
    }
  }

  const message = lastError instanceof Error ? lastError.message : 'YouTube request failed';
  setYouTubeHealth('error', message);
  throw new Error(message);
}

function getEffectiveConfig() {
  const settings = useSettingsStore.getState().settings;
  const apiKey =
    settings.youtube.apiKey.trim() ||
    ((import.meta.env.VITE_YOUTUBE_API_KEY as string | undefined)?.trim() ?? '');
  return {
    featureEnabled: settings.featureFlags.featureYouTube,
    enabled: settings.youtube.enabled && settings.enabledSources.youtube,
    apiKey,
    regionCode: settings.youtube.regionCode || 'IN',
  };
}

function mapVideoToTrack(video: YtVideoItem): Track {
  const rawTitle = video.snippet?.title ?? 'YouTube Video';
  const cleaned = cleanYouTubeTitle(rawTitle);
  const channel = video.snippet?.channelTitle ?? 'YouTube';
  const thumb =
    video.snippet?.thumbnails?.high?.url ||
    video.snippet?.thumbnails?.medium?.url ||
    video.snippet?.thumbnails?.default?.url;
  const externalUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(video.id)}`;
  const duration = parseIso8601Duration(video.contentDetails?.duration);
  const year = video.snippet?.publishedAt
    ? Number(video.snippet.publishedAt.slice(0, 4)) || undefined
    : undefined;

  return {
    id: `youtube:${video.id}`,
    source: 'youtube',
    sourceTrackId: video.id,
    title: cleaned.title,
    artist: channel,
    album: cleaned.album,
    duration,
    artwork: thumb,
    year,
    genre: cleaned.originalTitle,
    codec: 'YouTube Embed',
    lossless: false,
    license: {
      name: 'YouTube Standard / Creator Embed',
      attribution: channel,
      sourceUrl: externalUrl,
    },
    drmFlags: {
      driverId: 'youtube',
      externalUrl,
      brand: 'youtube',
      embeddedOnly: true,
    },
  };
}

export async function fetchYouTubePlaylistTracks(
  playlistId: string,
  signal?: AbortSignal,
): Promise<Track[]> {
  const cfg = getEffectiveConfig();
  if (!cfg.featureEnabled || !cfg.enabled || !cfg.apiKey) return [];

  const res = await fetchYouTubeApi<{ items?: YtPlaylistItem[] }>(
    'playlistItems',
    {
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '25',
      key: cfg.apiKey,
    },
    signal,
  );
  const ids = (res.items ?? [])
    .map((it) => it.contentDetails?.videoId ?? it.snippet?.resourceId?.videoId)
    .filter((id): id is string => Boolean(id));
  if (ids.length === 0) return [];

  const videos = await fetchYouTubeApi<{ items?: YtVideoItem[] }>(
    'videos',
    {
      part: 'snippet,contentDetails,status',
      id: ids.join(','),
      key: cfg.apiKey,
    },
    signal,
  );

  return (videos.items ?? [])
    .filter((v) => v.status?.embeddable !== false)
    .map(mapVideoToTrack);
}

export const youtubeProvider: SourceProvider = {
  id: 'youtube',
  name: 'YouTube (Official Embed)',
  description: 'Official YouTube Data API v3 + visible IFrame embed (requires your free API key).',
  isAvailable: () => {
    const cfg = getEffectiveConfig();
    if (!cfg.featureEnabled) return false;
    if (!cfg.apiKey) {
      setYouTubeHealth('needsKey', null);
      return false;
    }
    return cfg.enabled;
  },

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    const cfg = getEffectiveConfig();
    if (!cfg.featureEnabled || !cfg.enabled || !cfg.apiKey || !query.trim()) {
      return { tracks: [], albums: [], artists: [] };
    }

    const prefs = usePrefsStore.getState().prefs;
    const cacheKey = `yt:${cfg.regionCode}:${query.trim().toLowerCase()}`;
    const cached = await getCachedYouTubeSearch(cacheKey);
    if (cached) {
      return { tracks: cached, albums: [], artists: [] };
    }

    if (await isQuotaExhausted()) {
      setYouTubeHealth('quotaExceeded', 'Daily YouTube API quota exhausted');
      return { tracks: [], albums: [], artists: [] };
    }

    const queries = buildYouTubeSearchQueries(query, prefs).slice(0, 2);
    const searchResponses = await Promise.allSettled(
      queries.map((q) =>
        fetchYouTubeApi<{ items?: YtSearchItem[] }>(
          'search',
          {
            part: 'snippet',
            q,
            type: 'video',
            videoCategoryId: '10',
            videoEmbeddable: 'true',
            videoSyndicated: 'true',
            regionCode: cfg.regionCode,
            maxResults: '12',
            key: cfg.apiKey,
          },
          signal,
        ),
      ),
    );

    const videoIdSet = new Set<string>();
    for (const r of searchResponses) {
      if (r.status === 'fulfilled') {
        for (const item of r.value.items ?? []) {
          const vid = item.id?.videoId;
          if (vid) videoIdSet.add(vid);
        }
      }
    }

    const ids = Array.from(videoIdSet).slice(0, 20);
    if (ids.length === 0) {
      return { tracks: [], albums: [], artists: [] };
    }

    // Use videos.list (1 quota unit) to fetch durations and verify embeddable status
    const details = await fetchYouTubeApi<{ items?: YtVideoItem[] }>(
      'videos',
      {
        part: 'snippet,contentDetails,status',
        id: ids.join(','),
        key: cfg.apiKey,
      },
      signal,
    );

    const embeddableVideos = (details.items ?? []).filter(
      (v) => v.status?.embeddable !== false && v.status?.privacyStatus !== 'private',
    );

    const scored = embeddableVideos
      .map((v) => ({
        track: mapVideoToTrack(v),
        score: scoreYouTubeResult(
          {
            title: v.snippet?.title ?? '',
            channelTitle: v.snippet?.channelTitle ?? '',
            durationSeconds: parseIso8601Duration(v.contentDetails?.duration),
          },
          query,
          prefs,
        ),
      }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.track);

    await setCachedYouTubeSearch(cacheKey, scored);
    return { tracks: scored, albums: [], artists: [] };
  },

  async browse(section: string): Promise<BrowseSection> {
    // Avoid spending 100-unit search.list quota automatically on Home browse
    return {
      id: `youtube:${section}`,
      title: 'YouTube Music',
      subtitle: 'Search to query official YouTube Music embeds',
      tracks: [],
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    const cfg = getEffectiveConfig();
    if (!cfg.featureEnabled || !cfg.apiKey) return null;
    const videoId = id.replace(/^youtube:/, '');
    const res = await fetchYouTubeApi<{ items?: YtVideoItem[] }>(
      'videos',
      {
        part: 'snippet,contentDetails,status',
        id: videoId,
        key: cfg.apiKey,
      },
      signal,
    );
    const v = res.items?.[0];
    if (!v || v.status?.embeddable === false) return null;
    return mapVideoToTrack(v);
  },

  async getStream(id: string, _quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    const videoId = id.replace(/^youtube:/, '');
    const track = await this.getTrack(id, signal).catch(() => null);
    const externalUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;

    return {
      // Metadata descriptor only — playback is strictly handled by official YouTube IFrame SDK
      url: `youtube://${videoId}`,
      codec: 'youtube-embed',
      container: 'Official IFrame SDK',
      lossless: false,
      license: track?.license ?? {
        name: 'YouTube Standard / Creator Embed',
        attribution: track?.artist ?? 'YouTube',
        sourceUrl: externalUrl,
      },
      attribution: track?.artist ?? 'YouTube',
    };
  },
};
