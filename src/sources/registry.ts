import { useSettingsStore } from '../stores/settingsStore';
import { audiusProvider } from './audius';
import { internetArchiveProvider } from './internetArchive';
import { jamendoProvider } from './jamendo';
import { localProvider } from './local';
import { musopenProvider } from './musopen';
import { radioBrowserProvider } from './radioBrowser';
import { subsonicProvider } from './subsonic';
// [yt-patch] Register official YouTube embed provider
import { youtubeProvider } from './youtube/youtubeProvider';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, SourceId, StreamInfo, Track } from '../types/music';

export const ALL_PROVIDERS: Record<SourceId, SourceProvider> = {
  internetArchive: internetArchiveProvider,
  jamendo: jamendoProvider,
  audius: audiusProvider,
  musopen: musopenProvider,
  local: localProvider,
  subsonic: subsonicProvider,
  radioBrowser: radioBrowserProvider,
  // [yt-patch] Official YouTube embed provider
  youtube: youtubeProvider,
};

export function getActiveProviders(): SourceProvider[] {
  const { enabledSources, sourcePriority, featureFlags } = useSettingsStore.getState().settings;
  return sourcePriority
    .filter((id) => {
      if (id === 'youtube' && !featureFlags.featureYouTube) return false;
      return enabledSources[id] && ALL_PROVIDERS[id]?.isAvailable();
    })
    .map((id) => ALL_PROVIDERS[id]);
}

export function getEffectiveQualityTier(): QualityTier {
  const { wifiQuality, mobileQuality } = useSettingsStore.getState().settings;
  const nav = navigator as Navigator & {
    connection?: { type?: string; effectiveType?: string; saveData?: boolean };
  };
  if (nav.connection?.saveData) return 'dataSaver';
  const type = nav.connection?.type;
  if (type === 'cellular') return mobileQuality;
  if (nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g') {
    return 'dataSaver';
  }
  return wifiQuality;
}

export async function resolveTrackStream(
  track: Track,
  qualityOverride?: QualityTier,
  signal?: AbortSignal,
): Promise<StreamInfo> {
  if (track.isLive && track.streamUrl) {
    return {
      url: track.streamUrl,
      codec: (track.codec ?? 'mp3').toLowerCase(),
      bitrate: track.bitrate,
      lossless: Boolean(track.lossless),
      license: track.license,
      attribution: track.artist,
    };
  }
  const provider = ALL_PROVIDERS[track.source];
  if (!provider) throw new Error(`Unknown source: ${track.source}`);
  const quality = qualityOverride ?? getEffectiveQualityTier();
  return provider.getStream(track.id, quality, signal);
}

export async function searchAllSources(
  query: string,
  signal?: AbortSignal,
): Promise<ProviderSearchResult & { radio: Track[]; errors: string[] }> {
  const providers = getActiveProviders();
  const settled = await Promise.allSettled(providers.map((p) => p.search(query, signal)));

  const tracks: Track[] = [];
  const albums: ProviderSearchResult['albums'] = [];
  const artists: ProviderSearchResult['artists'] = [];
  const radio: Track[] = [];
  const errors: string[] = [];

  settled.forEach((res, idx) => {
    const provider = providers[idx];
    if (res.status === 'fulfilled') {
      if (provider?.id === 'radioBrowser') {
        radio.push(...res.value.tracks);
      } else {
        tracks.push(...res.value.tracks);
      }
      albums.push(...res.value.albums);
      artists.push(...res.value.artists);
    } else if (provider) {
      errors.push(`${provider.name}: ${res.reason instanceof Error ? res.reason.message : 'unavailable'}`);
    }
  });

  return { tracks, albums, artists, radio, errors };
}

export async function fetchHomeSections(signal?: AbortSignal): Promise<BrowseSection[]> {
  const providers = getActiveProviders().filter((p) => p.id !== 'radioBrowser');
  const calls: Array<Promise<BrowseSection>> = [];

  for (const p of providers) {
    if (p.id === 'internetArchive') {
      calls.push(p.browse('live', signal));
      calls.push(p.browse('netlabels', signal));
    } else {
      calls.push(p.browse('home', signal));
    }
  }

  const settled = await Promise.allSettled(calls);
  return settled
    .filter((r): r is PromiseFulfilledResult<BrowseSection> => r.status === 'fulfilled')
    .map((r) => r.value)
    .filter((s) => s.tracks.length > 0 || (s.albums?.length ?? 0) > 0);
}

/**
 * Finds similar tracks for autoplay / radio continuation using tags, genre, or artist.
 */
export async function findSimilarTracks(seed: Track, signal?: AbortSignal): Promise<Track[]> {
  const query = seed.genre || seed.tags?.[0] || seed.artist;
  if (!query) return [];
  const res = await searchAllSources(query, signal);
  return res.tracks.filter((t) => t.id !== seed.id).slice(0, 15);
}

// [prefs-patch] Preference-aware queries across providers
export async function searchByArtistAllSources(
  artistName: string,
  signal?: AbortSignal,
): Promise<Track[]> {
  const providers = getActiveProviders().filter((p) => p.searchByArtist);
  const settled = await Promise.allSettled(
    providers.map((p) => p.searchByArtist!(artistName, signal))
  );

  const tracks: Track[] = [];
  settled.forEach((res) => {
    if (res.status === 'fulfilled') {
      tracks.push(...res.value);
    }
  });

  return tracks;
}

export async function browseByLanguageAllSources(
  languageCode: string,
  signal?: AbortSignal,
): Promise<Track[]> {
  const providers = getActiveProviders().filter((p) => p.browseByLanguage);
  const settled = await Promise.allSettled(
    providers.map((p) => p.browseByLanguage!(languageCode, signal))
  );

  const tracks: Track[] = [];
  settled.forEach((res) => {
    if (res.status === 'fulfilled') {
      tracks.push(...res.value);
    }
  });

  return tracks;
}
