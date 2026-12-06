// [yt-patch] Unit & mocked API fixture tests for YouTubeProvider, title cleaner, query builder, and quota cache
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../../data/db';
import { useSettingsStore } from '../../../stores/settingsStore';
import { cleanYouTubeTitle } from '../youtubeTitleCleaner';
import { buildYouTubeSearchQueries, scoreYouTubeResult } from '../youtubeQueryBuilder';
import {
  getCachedYouTubeSearch,
  getDailyQuotaUsage,
  recordQuotaUnits,
  setCachedYouTubeSearch,
  YOUTUBE_CACHE_TTL_MS,
} from '../youtubeQuota';
import { parseIso8601Duration, youtubeProvider } from '../youtubeProvider';

describe('youtubeTitleCleaner', () => {
  it('strips official video/lyrical suffixes and parses Song - Movie pattern', () => {
    const res = cleanYouTubeTitle('Inkem Inkem Inkem Kaavaale (Official Video) | Geetha Govindam | Sid Sriram');
    expect(res.title).toBe('Inkem Inkem Inkem Kaavaale');
    expect(res.originalTitle).toContain('(Official Video)');

    const dash = cleanYouTubeTitle('Kesariya - Brahmastra [Official Audio]');
    expect(dash.title).toBe('Kesariya');
    expect(dash.album).toBe('Brahmastra');
  });
});

describe('youtubeQueryBuilder', () => {
  it('builds Indian language and artist queries including Indic scripts', () => {
    const queries = buildYouTubeSearchQueries('Arijit', {
      id: 'main',
      languages: ['hindi'],
      artists: [{ id: 'arijit', name: 'Arijit Singh', nativeName: 'अरिजीत सिंह', languages: ['hindi'] }],
      onboardingDone: true,
      onboardingVersion: 1,
      updatedAt: Date.now(),
    });
    expect(queries[0]).toBe('Arijit');
    expect(queries.some((q) => q.includes('song'))).toBe(true);
    expect(queries.length).toBeLessThanOrEqual(4);
  });

  it('boosts official channels and penalizes reaction/long compilations', () => {
    const official = scoreYouTubeResult(
      { title: 'Samajavaragamana Full Song', channelTitle: 'Aditya Music', durationSeconds: 220 },
      'samajavaragamana',
    );
    const reaction = scoreYouTubeResult(
      { title: 'Samajavaragamana Reaction Video', channelTitle: 'ReactGuy', durationSeconds: 900 },
      'samajavaragamana',
    );
    expect(official).toBeGreaterThan(reaction);
  });
});

describe('youtubeQuota & 6h cache TTL', () => {
  beforeEach(async () => {
    await db.youtubeQuota.clear();
    await db.youtubeCache.clear();
  });

  it('tracks search (100) and videos (1) quota units and enforces 6h TTL', async () => {
    await recordQuotaUnits('search');
    await recordQuotaUnits('videos');
    const usage = await getDailyQuotaUsage();
    expect(usage.unitsUsed).toBe(101);
    expect(usage.searchCalls).toBe(1);

    const now = 1_700_000_000_000;
    await setCachedYouTubeSearch('yt:IN:test', [], now);
    expect(await getCachedYouTubeSearch('yt:IN:test', now + 1000)).toEqual([]);
    expect(await getCachedYouTubeSearch('yt:IN:test', now + YOUTUBE_CACHE_TTL_MS + 10)).toBeNull();
  });
});

describe('youtubeProvider mocked Data API v3', () => {
  beforeEach(async () => {
    await db.youtubeCache.clear();
    await db.youtubeQuota.clear();
    useSettingsStore.getState().updateYouTube({
      enabled: true,
      apiKey: 'AIzaTestMockKey123456',
      regionCode: 'IN',
    });
    vi.restoreAllMocks();
  });

  it('parses ISO-8601 durations cleanly', () => {
    expect(parseIso8601Duration('PT4M13S')).toBe(253);
    expect(parseIso8601Duration('PT1H2M5S')).toBe(3725);
  });

  it('searches via googleapis.com/youtube/v3 and returns embeddable tracks only', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/search?')) {
        return new Response(
          JSON.stringify({
            items: [
              { id: { videoId: 'vid123' } },
              { id: { videoId: 'vidBlocked' } },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 'vid123',
              snippet: {
                title: 'Butta Bomma (Full Video Song)',
                channelTitle: 'Aditya Music',
                thumbnails: { high: { url: 'https://i.ytimg.com/vi/vid123/hqdefault.jpg' } },
              },
              contentDetails: { duration: 'PT3M18S' },
              status: { embeddable: true, privacyStatus: 'public' },
            },
            {
              id: 'vidBlocked',
              snippet: { title: 'Blocked Track', channelTitle: 'Other' },
              contentDetails: { duration: 'PT3M00S' },
              status: { embeddable: false, privacyStatus: 'public' },
            },
          ],
        }),
        { status: 200 },
      );
    });

    const res = await youtubeProvider.search('butta bomma');
    expect(fetchMock).toHaveBeenCalled();
    expect(res.tracks).toHaveLength(1);
    expect(res.tracks[0]?.title).toBe('Butta Bomma');
    expect(res.tracks[0]?.duration).toBe(198);
    expect(res.tracks[0]?.drmFlags?.embeddedOnly).toBe(true);
    expect(res.tracks[0]?.drmFlags?.externalUrl).toBe('https://www.youtube.com/watch?v=vid123');
  });

  it('handles 403 quotaExceeded gracefully by returning empty results', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { errors: [{ reason: 'quotaExceeded' }] } }), {
        status: 403,
      }),
    );

    const res = await youtubeProvider.search('telugu love songs');
    expect(res.tracks).toEqual([]);
  });
});
