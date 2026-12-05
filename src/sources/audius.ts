import { fetchJsonWithRetry } from './http';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, StreamInfo, Track } from '../types/music';

interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  tags?: string;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string };
  user?: { id: string; name: string; handle: string };
  permalink?: string;
}

let cachedHost: string | null = null;

async function getDiscoveryHost(signal?: AbortSignal): Promise<string> {
  if (cachedHost) return cachedHost;
  try {
    const res = await fetchJsonWithRetry<{ data?: string[] }>('https://api.audius.co', { signal });
    const host = res.data?.[0];
    if (host) {
      cachedHost = host.replace(/\/$/, '');
      return cachedHost;
    }
  } catch {
    // fallback host
  }
  return 'https://discoveryprovider.audius.co';
}

function mapAudiusTrack(t: AudiusTrack): Track {
  const artist = t.user?.name || t.user?.handle || 'Audius Artist';
  return {
    id: `audius:${t.id}`,
    source: 'audius',
    sourceTrackId: t.id,
    title: t.title,
    artist,
    artistId: t.user?.id ? `audius-artist:${t.user.id}` : undefined,
    duration: t.duration || 0,
    artwork: t.artwork?.['480x480'] || t.artwork?.['1000x1000'] || t.artwork?.['150x150'],
    genre: t.genre,
    tags: t.tags ? t.tags.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    codec: 'MP3',
    bitrate: 320,
    sampleRate: 44100,
    lossless: false,
    license: {
      name: 'Audius Open Streaming',
      attribution: artist,
      sourceUrl: t.permalink ? `https://audius.co${t.permalink}` : undefined,
    },
  };
}

export const audiusProvider: SourceProvider = {
  id: 'audius',
  name: 'Audius',
  description: 'Open decentralized music streaming catalog.',
  isAvailable: () => true,

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    if (!query.trim()) return { tracks: [], albums: [], artists: [] };
    const host = await getDiscoveryHost(signal);
    const url = `${host}/v1/tracks/search?query=${encodeURIComponent(query)}&app_name=Blackwhole`;
    const res = await fetchJsonWithRetry<{ data?: AudiusTrack[] }>(url, { signal });
    const tracks = (res.data ?? []).slice(0, 20).map(mapAudiusTrack);
    return { tracks, albums: [], artists: [] };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    const host = await getDiscoveryHost(signal);
    const genreParam =
      section !== 'trending' && section !== 'home'
        ? `&genre=${encodeURIComponent(section)}`
        : '';
    const url = `${host}/v1/tracks/trending?app_name=Blackwhole${genreParam}`;
    const res = await fetchJsonWithRetry<{ data?: AudiusTrack[] }>(url, { signal });
    return {
      id: `audius:${section}`,
      title: section === 'trending' || section === 'home' ? 'Trending on Audius' : `${section} on Audius`,
      subtitle: 'Free streaming from independent creators',
      tracks: (res.data ?? []).slice(0, 18).map(mapAudiusTrack),
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    const host = await getDiscoveryHost(signal);
    const rawId = id.replace(/^audius:/, '');
    const res = await fetchJsonWithRetry<{ data?: AudiusTrack }>(
      `${host}/v1/tracks/${encodeURIComponent(rawId)}?app_name=Blackwhole`,
      { signal },
    );
    return res.data ? mapAudiusTrack(res.data) : null;
  },

  async getStream(id: string, _quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    const host = await getDiscoveryHost(signal);
    const rawId = id.replace(/^audius:/, '');
    const track = await this.getTrack(id, signal);
    return {
      url: `${host}/v1/tracks/${encodeURIComponent(rawId)}/stream?app_name=Blackwhole`,
      codec: 'mp3',
      bitrate: 320,
      sampleRate: 44100,
      lossless: false,
      license: track?.license ?? {
        name: 'Audius Open Streaming',
        attribution: 'Audius Artist',
      },
      attribution: track?.artist ?? 'Audius Artist',
    };
  },

  // [prefs-patch] Search by artist for Audius
  async searchByArtist(artistName: string, signal?: AbortSignal): Promise<Track[]> {
    if (!artistName.trim()) return [];
    try {
      const host = await getDiscoveryHost(signal);
      const url = `${host}/v1/tracks/search?query=${encodeURIComponent(artistName)}&app_name=Blackwhole`;
      const res = await fetchJsonWithRetry<{ data?: AudiusTrack[] }>(url, { signal });
      return (res.data ?? []).slice(0, 20).map(mapAudiusTrack);
    } catch (err) {
      console.warn(`[audius] searchByArtist failed for ${artistName}:`, err);
      return [];
    }
  },

  // [prefs-patch] Browse by genre/tag as language proxy for Audius
  async browseByLanguage(languageCode: string, signal?: AbortSignal): Promise<Track[]> {
    try {
      const host = await getDiscoveryHost(signal);
      // Audius doesn't have language filtering, use as genre search fallback
      const url = `${host}/v1/tracks/search?query=${encodeURIComponent(languageCode)}&app_name=Blackwhole`;
      const res = await fetchJsonWithRetry<{ data?: AudiusTrack[] }>(url, { signal });
      return (res.data ?? []).slice(0, 16).map(mapAudiusTrack);
    } catch (err) {
      console.warn(`[audius] browseByLanguage failed for ${languageCode}:`, err);
      return [];
    }
  },
};
