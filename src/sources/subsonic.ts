import { md5 } from '../utils/md5';
import { useSettingsStore } from '../stores/settingsStore';
import { fetchJsonWithRetry } from './http';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { Album, Artist, BrowseSection, QualityTier, StreamInfo, Track } from '../types/music';
import type { SubsonicConfig } from '../types/settings';

interface SubsonicSong {
  id: string;
  title: string;
  artist?: string;
  album?: string;
  albumId?: string;
  artistId?: string;
  duration?: number;
  coverArt?: string;
  genre?: string;
  year?: number;
  track?: number;
  bitRate?: number;
  suffix?: string;
  samplingRate?: number;
  bitDepth?: number;
}

interface SubsonicResponse<T> {
  'subsonic-response'?: {
    status: 'ok' | 'failed';
    error?: { message: string };
  } & T;
}

export function createSaltedToken(password: string): { salt: string; token: string } {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const salt = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { salt, token: md5(password + salt) };
}

function buildSubsonicUrl(
  cfg: SubsonicConfig,
  endpoint: string,
  params: Record<string, string> = {},
): string {
  const base = cfg.serverUrl.trim().replace(/\/$/, '');
  const usp = new URLSearchParams({
    u: cfg.username,
    t: cfg.token,
    s: cfg.salt,
    v: '1.16.1',
    c: 'Blackwhole',
    f: 'json',
    ...params,
  });
  return `${base}/rest/${endpoint}?${usp.toString()}`;
}

function mapSong(song: SubsonicSong, cfg: SubsonicConfig): Track {
  const suffix = (song.suffix ?? 'flac').toLowerCase();
  const lossless = ['flac', 'alac', 'wav', 'aiff'].includes(suffix);
  const artwork = song.coverArt
    ? buildSubsonicUrl(cfg, 'getCoverArt.view', { id: song.coverArt, size: '512' })
    : undefined;

  return {
    id: `subsonic:${song.id}`,
    source: 'subsonic',
    sourceTrackId: song.id,
    title: song.title,
    artist: song.artist ?? 'Unknown Artist',
    album: song.album,
    albumId: song.albumId ? `subsonic-album:${song.albumId}` : undefined,
    artistId: song.artistId ? `subsonic-artist:${song.artistId}` : undefined,
    duration: song.duration ?? 0,
    artwork,
    genre: song.genre,
    year: song.year,
    trackNumber: song.track,
    codec: suffix.toUpperCase(),
    bitrate: song.bitRate,
    sampleRate: song.samplingRate ?? (lossless ? 44100 : undefined),
    bitDepth: song.bitDepth ?? (lossless ? 16 : undefined),
    lossless,
    license: {
      name: 'Personal Subsonic / OpenSubsonic Server',
      attribution: song.artist ?? 'Personal Library',
      sourceUrl: cfg.serverUrl,
    },
  };
}

async function callSubsonic<T>(
  cfg: SubsonicConfig,
  endpoint: string,
  params: Record<string, string> = {},
  signal?: AbortSignal,
): Promise<T> {
  if (!cfg.serverUrl || !cfg.username || !cfg.token || !cfg.salt) {
    throw new Error('Subsonic server not configured.');
  }
  const url = buildSubsonicUrl(cfg, endpoint, params);
  try {
    const data = await fetchJsonWithRetry<SubsonicResponse<T>>(url, { signal });
    const body = data['subsonic-response'];
    if (!body || body.status !== 'ok') {
      throw new Error(body?.error?.message ?? 'Subsonic server returned an error');
    }
    return body;
  } catch (err) {
    if (err instanceof TypeError) {
      throw new Error(
        'Subsonic request blocked by CORS or network. Enable Access-Control-Allow-Origin on your Navidrome/Gonic/Airsonic reverse proxy.',
      );
    }
    throw err;
  }
}

export async function pingSubsonicServer(cfg: SubsonicConfig): Promise<boolean> {
  await callSubsonic(cfg, 'ping.view');
  return true;
}

export const subsonicProvider: SourceProvider = {
  id: 'subsonic',
  name: 'Your Own Server (Subsonic / OpenSubsonic)',
  description: 'Connect Navidrome, Gonic, or Airsonic with salted token auth and lossless streaming.',
  isAvailable: () => {
    const cfg = useSettingsStore.getState().settings.subsonic;
    return Boolean(cfg.enabled && cfg.serverUrl && cfg.token);
  },

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    const cfg = useSettingsStore.getState().settings.subsonic;
    if (!cfg.enabled || !cfg.serverUrl || !query.trim()) {
      return { tracks: [], albums: [], artists: [] };
    }
    const res = await callSubsonic<{
      searchResult3?: {
        song?: SubsonicSong[];
        album?: Array<{ id: string; name: string; artist?: string; coverArt?: string; year?: number }>;
        artist?: Array<{ id: string; name: string; coverArt?: string }>;
      };
    }>(cfg, 'search3.view', { query, songCount: '20', albumCount: '8', artistCount: '6' }, signal);

    const sr = res.searchResult3;
    const tracks = (sr?.song ?? []).map((s) => mapSong(s, cfg));
    const albums: Album[] = (sr?.album ?? []).map((a) => ({
      id: `subsonic-album:${a.id}`,
      source: 'subsonic',
      title: a.name,
      artist: a.artist ?? 'Unknown Artist',
      year: a.year,
      artwork: a.coverArt
        ? buildSubsonicUrl(cfg, 'getCoverArt.view', { id: a.coverArt, size: '512' })
        : undefined,
    }));
    const artists: Artist[] = (sr?.artist ?? []).map((ar) => ({
      id: `subsonic-artist:${ar.id}`,
      source: 'subsonic',
      name: ar.name,
    }));

    return { tracks, albums, artists };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    const cfg = useSettingsStore.getState().settings.subsonic;
    if (!cfg.enabled || !cfg.serverUrl) {
      return { id: `subsonic:${section}`, title: 'Your Subsonic Server', tracks: [] };
    }
    const res = await callSubsonic<{ randomSongs?: { song?: SubsonicSong[] } }>(
      cfg,
      'getRandomSongs.view',
      { size: '16' },
      signal,
    );
    return {
      id: `subsonic:${section}`,
      title: 'From Your Server',
      subtitle: cfg.serverUrl,
      tracks: (res.randomSongs?.song ?? []).map((s) => mapSong(s, cfg)),
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    const cfg = useSettingsStore.getState().settings.subsonic;
    const rawId = id.replace(/^subsonic:/, '');
    const res = await callSubsonic<{ song?: SubsonicSong }>(cfg, 'getSong.view', { id: rawId }, signal);
    return res.song ? mapSong(res.song, cfg) : null;
  },

  async getStream(id: string, quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    const cfg = useSettingsStore.getState().settings.subsonic;
    const rawId = id.replace(/^subsonic:/, '');
    const track = await this.getTrack(id, signal).catch(() => null);

    // Stream originals (`format=raw`) on Max so FLAC/hi-res stays lossless
    const params: Record<string, string> = { id: rawId };
    if (quality === 'max') {
      params.format = 'raw';
    } else if (quality === 'high') {
      params.maxBitRate = '320';
    } else {
      params.maxBitRate = '128';
    }

    return {
      url: buildSubsonicUrl(cfg, 'stream.view', params),
      codec: quality === 'max' ? (track?.codec?.toLowerCase() ?? 'flac') : 'mp3',
      bitrate: quality === 'max' ? track?.bitrate : quality === 'high' ? 320 : 128,
      sampleRate: track?.sampleRate ?? 44100,
      bitDepth: quality === 'max' ? track?.bitDepth : undefined,
      lossless: quality === 'max' ? Boolean(track?.lossless ?? true) : false,
      license: {
        name: 'Personal Subsonic / OpenSubsonic Server',
        attribution: track?.artist ?? 'Personal Library',
        sourceUrl: cfg.serverUrl,
      },
      attribution: track?.artist ?? 'Personal Library',
    };
  },

  // [prefs-patch] Search by artist for Subsonic
  async searchByArtist(artistName: string, signal?: AbortSignal): Promise<Track[]> {
    const cfg = useSettingsStore.getState().settings.subsonic;
    if (!cfg.enabled || !cfg.serverUrl || !artistName.trim()) return [];
    try {
      const res = await callSubsonic<{
        searchResult3?: { song?: SubsonicSong[] };
      }>(cfg, 'search3.view', { query: artistName, songCount: '20' }, signal);
      return (res.searchResult3?.song ?? []).map((s) => mapSong(s, cfg));
    } catch (err) {
      console.warn(`[subsonic] searchByArtist failed for ${artistName}:`, err);
      return [];
    }
  },
};
