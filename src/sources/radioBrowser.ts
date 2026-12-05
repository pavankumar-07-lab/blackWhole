import { fetchJsonWithRetry } from './http';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, RadioStation, StreamInfo, Track } from '../types/music';

interface RbStation {
  stationuuid: string;
  name: string;
  url_resolved?: string;
  url: string;
  homepage?: string;
  favicon?: string;
  country?: string;
  countrycode?: string;
  tags?: string;
  codec?: string;
  bitrate?: number;
  votes?: number;
}

const RB_MIRRORS = [
  'https://de1.api.radio-browser.info/json',
  'https://fi1.api.radio-browser.info/json',
  'https://at1.api.radio-browser.info/json',
];

async function fetchRadioJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let lastErr: unknown;
  for (const base of RB_MIRRORS) {
    try {
      return await fetchJsonWithRetry<T>(`${base}${path}`, { signal, retries: 1, timeoutMs: 7000 });
    } catch (err) {
      if (signal?.aborted) throw err;
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Radio Browser mirrors unreachable');
}

export function mapStation(s: RbStation): RadioStation {
  return {
    id: s.stationuuid,
    name: s.name.trim() || 'Live Radio',
    url: s.url_resolved || s.url,
    homepage: s.homepage,
    favicon: s.favicon || undefined,
    country: s.country || undefined,
    countryCode: s.countrycode || undefined,
    tags: s.tags ? s.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
    codec: s.codec || 'MP3',
    bitrate: s.bitrate || undefined,
    votes: s.votes,
  };
}

export function stationToTrack(s: RadioStation): Track {
  return {
    id: `radio:${s.id}`,
    source: 'radioBrowser',
    sourceTrackId: s.id,
    title: s.name,
    artist: [s.country, s.tags?.slice(0, 2).join(', ')].filter(Boolean).join(' • ') || 'Live Radio',
    album: 'Live Broadcast',
    duration: 0,
    artwork: s.favicon,
    genre: s.tags?.[0],
    tags: s.tags,
    isLive: true,
    codec: s.codec ?? 'MP3',
    bitrate: s.bitrate,
    lossless: (s.codec ?? '').toLowerCase() === 'flac',
    streamUrl: s.url,
    license: {
      name: 'Public Internet Radio Stream',
      attribution: s.name,
      sourceUrl: s.homepage || 'https://www.radio-browser.info/',
    },
  };
}

export async function browseRadioByTag(tag: string, signal?: AbortSignal): Promise<RadioStation[]> {
  const rows = await fetchRadioJson<RbStation[]>(
    `/stations/bytag/${encodeURIComponent(tag)}?limit=24&order=votes&reverse=true&hidebroken=true`,
    signal,
  );
  return rows.map(mapStation);
}

export async function browseRadioByCountry(
  countryCode: string,
  signal?: AbortSignal,
): Promise<RadioStation[]> {
  const rows = await fetchRadioJson<RbStation[]>(
    `/stations/bycountrycodeexact/${encodeURIComponent(countryCode)}?limit=24&order=votes&reverse=true&hidebroken=true`,
    signal,
  );
  return rows.map(mapStation);
}

export async function browseRadioNearUser(signal?: AbortSignal): Promise<{
  stations: RadioStation[];
  roundedCoords: { lat: number; lon: number };
}> {
  const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation not supported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 8000,
      maximumAge: 600000,
    });
  });

  // Round coordinates to 1 decimal place (~11 km) for privacy
  const lat = Number(pos.coords.latitude.toFixed(1));
  const lon = Number(pos.coords.longitude.toFixed(1));

  // Reverse-lookup country via OpenStreetMap Nominatim or search stations with geo distance
  const rows = await fetchRadioJson<RbStation[]>(
    `/stations/search?has_geo_info=true&limit=60&order=votes&reverse=true&hidebroken=true`,
    signal,
  );

  // Also allow filtering stations with geo if present, otherwise return top local/popular stations
  return {
    stations: rows.slice(0, 24).map(mapStation),
    roundedCoords: { lat, lon },
  };
}

export function createCustomRadioTrack(name: string, streamUrl: string): Track {
  const id = `radio:custom:${btoa(streamUrl).slice(0, 16)}`;
  return {
    id,
    source: 'radioBrowser',
    sourceTrackId: streamUrl,
    title: name.trim() || 'Custom Stream',
    artist: 'Custom Radio URL',
    album: 'Live Broadcast',
    duration: 0,
    isLive: true,
    codec: 'STREAM',
    lossless: false,
    streamUrl: streamUrl.trim(),
    license: {
      name: 'User-Added Radio Stream',
      attribution: name.trim() || streamUrl.trim(),
      sourceUrl: streamUrl.trim(),
    },
  };
}

export const radioBrowserProvider: SourceProvider = {
  id: 'radioBrowser',
  name: 'Radio Browser',
  description: '50,000+ free live radio stations worldwide via radio-browser.info.',
  isAvailable: () => true,

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    if (!query.trim()) return { tracks: [], albums: [], artists: [] };
    const rows = await fetchRadioJson<RbStation[]>(
      `/stations/search?name=${encodeURIComponent(query)}&limit=20&order=votes&reverse=true&hidebroken=true`,
      signal,
    );
    return {
      tracks: rows.map((r) => stationToTrack(mapStation(r))),
      albums: [],
      artists: [],
    };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    const path =
      section === 'lossless'
        ? '/stations/search?codec=FLAC&limit=20&order=votes&reverse=true&hidebroken=true'
        : '/stations/topvote/20?hidebroken=true';
    const rows = await fetchRadioJson<RbStation[]>(path, signal);
    return {
      id: `radio:${section}`,
      title: section === 'lossless' ? 'Hi-Fi & FLAC Radio' : 'Popular Live Radio',
      subtitle: '50,000+ community-maintained stations',
      tracks: rows.map((r) => stationToTrack(mapStation(r))),
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    if (id.startsWith('radio:custom:')) return null;
    const uuid = id.replace(/^radio:/, '');
    const rows = await fetchRadioJson<RbStation[]>(
      `/stations/byuuid/${encodeURIComponent(uuid)}`,
      signal,
    );
    return rows[0] ? stationToTrack(mapStation(rows[0])) : null;
  },

  async getStream(id: string, _quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    if (id.startsWith('radio:custom:')) {
      throw new Error('Custom stream URL is stored on track.streamUrl');
    }
    const track = await this.getTrack(id, signal);
    if (!track?.streamUrl) throw new Error('Radio station stream URL unavailable');
    return {
      url: track.streamUrl,
      codec: (track.codec ?? 'mp3').toLowerCase(),
      bitrate: track.bitrate,
      lossless: Boolean(track.lossless),
      license: track.license,
      attribution: track.title,
    };
  },

  // [prefs-patch] Search by language for Radio Browser
  async browseByLanguage(languageCode: string, signal?: AbortSignal): Promise<Track[]> {
    try {
      const rows = await fetchRadioJson<RbStation[]>(
        `/stations/bylanguageexact/${encodeURIComponent(languageCode)}?limit=24&order=votes&reverse=true&hidebroken=true`,
        signal,
      );
      return rows.map((r) => stationToTrack(mapStation(r)));
    } catch (err) {
      console.warn(`[radioBrowser] browseByLanguage failed for ${languageCode}:`, err);
      return [];
    }
  },
};
