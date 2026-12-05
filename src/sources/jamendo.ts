import { fetchJsonWithRetry } from './http';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, StreamInfo, Track } from '../types/music';

interface JamendoTrack {
  id: string;
  name: string;
  duration: number;
  artist_id: string;
  artist_name: string;
  album_name: string;
  album_id: string;
  album_image?: string;
  image?: string;
  audio: string;
  audiodownload?: string;
  audiodownload_allowed?: boolean;
  license_ccurl?: string;
  musicinfo?: {
    tags?: { genres?: string[] };
  };
}

interface JamendoResponse {
  results?: JamendoTrack[];
}

function getClientId(): string {
  return (import.meta.env.VITE_JAMENDO_CLIENT_ID as string | undefined)?.trim() ?? '';
}

function mapJamendoTrack(t: JamendoTrack): Track {
  return {
    id: `jamendo:${t.id}`,
    source: 'jamendo',
    sourceTrackId: t.id,
    title: t.name,
    artist: t.artist_name,
    album: t.album_name,
    albumId: `jamendo-album:${t.album_id}`,
    artistId: `jamendo-artist:${t.artist_id}`,
    duration: t.duration || 0,
    artwork: t.album_image || t.image,
    genre: t.musicinfo?.tags?.genres?.[0],
    tags: t.musicinfo?.tags?.genres,
    codec: 'MP3/FLAC',
    lossless: false,
    license: {
      name: 'Creative Commons (Jamendo)',
      url: t.license_ccurl,
      attribution: t.artist_name,
      sourceUrl: `https://www.jamendo.com/track/${t.id}`,
    },
  };
}

export const jamendoProvider: SourceProvider = {
  id: 'jamendo',
  name: 'Jamendo',
  description: 'Creative Commons independent music catalog (requires free VITE_JAMENDO_CLIENT_ID).',
  isAvailable: () => Boolean(getClientId()),

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    const clientId = getClientId();
    if (!clientId || !query.trim()) return { tracks: [], albums: [], artists: [] };

    const url =
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
      `&format=json&limit=20&include=musicinfo&search=${encodeURIComponent(query)}`;
    const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
    const tracks = (data.results ?? []).map(mapJamendoTrack);
    return { tracks, albums: [], artists: [] };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    const clientId = getClientId();
    if (!clientId) {
      return {
        id: `jamendo:${section}`,
        title: 'Jamendo CC Picks',
        subtitle: 'Set VITE_JAMENDO_CLIENT_ID to enable Jamendo',
        tracks: [],
      };
    }

    const order = section === 'new' ? 'releasedate_desc' : 'popularity_week';
    const url =
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
      `&format=json&limit=16&order=${order}&include=musicinfo`;
    const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
    return {
      id: `jamendo:${section}`,
      title: section === 'new' ? 'Jamendo New Releases' : 'Jamendo Trending',
      subtitle: 'Creative Commons independent artists',
      tracks: (data.results ?? []).map(mapJamendoTrack),
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    const clientId = getClientId();
    if (!clientId) return null;
    const rawId = id.replace(/^jamendo:/, '');
    const url = `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}&format=json&id=${encodeURIComponent(rawId)}`;
    const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
    const first = data.results?.[0];
    return first ? mapJamendoTrack(first) : null;
  },

  async getStream(id: string, quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    const clientId = getClientId();
    if (!clientId) throw new Error('VITE_JAMENDO_CLIENT_ID is not configured');
    const rawId = id.replace(/^jamendo:/, '');
    const audioformat = quality === 'max' ? 'flac' : quality === 'high' ? 'mp32' : 'mp31';
    const url =
      `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
      `&format=json&id=${encodeURIComponent(rawId)}&audioformat=${audioformat}`;
    const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
    const track = data.results?.[0];
    if (!track) throw new Error('Jamendo track not found');

    const useFlac = quality === 'max' && track.audiodownload_allowed && track.audiodownload?.includes('flac');
    const streamUrl = useFlac && track.audiodownload ? track.audiodownload : track.audio;

    return {
      url: streamUrl,
      codec: useFlac ? 'flac' : 'mp3',
      bitrate: useFlac ? undefined : quality === 'dataSaver' ? 96 : 320,
      sampleRate: 44100,
      bitDepth: useFlac ? 16 : undefined,
      lossless: Boolean(useFlac),
      license: {
        name: 'Creative Commons',
        url: track.license_ccurl,
        attribution: track.artist_name,
        sourceUrl: `https://www.jamendo.com/track/${track.id}`,
      },
      attribution: track.artist_name,
    };
  },

  // [prefs-patch] Search by artist for Jamendo
  async searchByArtist(artistName: string, signal?: AbortSignal): Promise<Track[]> {
    const clientId = getClientId();
    if (!clientId || !artistName.trim()) return [];
    try {
      const url =
        `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
        `&format=json&limit=20&include=musicinfo&search=${encodeURIComponent(artistName)}`;
      const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
      return (data.results ?? []).map(mapJamendoTrack);
    } catch (err) {
      console.warn(`[jamendo] searchByArtist failed for ${artistName}:`, err);
      return [];
    }
  },

  // [prefs-patch] Browse by language tag for Jamendo
  async browseByLanguage(languageCode: string, signal?: AbortSignal): Promise<Track[]> {
    const clientId = getClientId();
    if (!clientId) return [];
    try {
      // Jamendo doesn't have strong language filtering, use tags as proxy
      const url =
        `https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(clientId)}` +
        `&format=json&limit=20&include=musicinfo&tags=${encodeURIComponent(languageCode)}`;
      const data = await fetchJsonWithRetry<JamendoResponse>(url, { signal });
      return (data.results ?? []).map(mapJamendoTrack);
    } catch (err) {
      console.warn(`[jamendo] browseByLanguage failed for ${languageCode}:`, err);
      return [];
    }
  },
};
