import { fetchJsonWithRetry } from './http';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type {
  Album,
  BrowseSection,
  QualityTier,
  StreamInfo,
  Track,
  TrackLicense,
} from '../types/music';

interface IaDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  date?: string;
  subject?: string | string[];
  licenseurl?: string;
  collection?: string | string[];
}

interface IaSearchResponse {
  response?: {
    docs?: IaDoc[];
  };
}

interface IaFile {
  name: string;
  format?: string;
  length?: string;
  size?: string;
  bitrate?: string;
  title?: string;
  artist?: string;
  track?: string;
  sample_rate?: string;
}

interface IaMetadataResponse {
  metadata?: {
    identifier?: string;
    title?: string | string[];
    creator?: string | string[];
    date?: string;
    licenseurl?: string;
    rights?: string;
  };
  files?: IaFile[];
}

function firstStr(val?: string | string[], fallback = ''): string {
  if (Array.isArray(val)) return val[0] ?? fallback;
  return val ?? fallback;
}

function parseDuration(len?: string): number {
  if (!len) return 0;
  if (len.includes(':')) {
    const parts = len.split(':').map(Number);
    if (parts.length === 3) return (parts[0] ?? 0) * 3600 + (parts[1] ?? 0) * 60 + (parts[2] ?? 0);
    if (parts.length === 2) return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
  }
  const num = Number(len);
  return Number.isFinite(num) ? num : 0;
}

function buildLicense(meta?: IaMetadataResponse['metadata'], identifier?: string): TrackLicense {
  const url = meta?.licenseurl;
  const creator = firstStr(meta?.creator, 'Internet Archive Contributor');
  const name = url?.includes('creativecommons.org')
    ? `Creative Commons (${url.split('/').slice(-3, -1).join(' ').toUpperCase()})`
    : url?.includes('publicdomain')
      ? 'Public Domain'
      : 'Open Archive / Contributor License';
  return {
    name,
    url,
    attribution: creator,
    sourceUrl: identifier ? `https://archive.org/details/${identifier}` : undefined,
  };
}

function isAudioFile(f: IaFile): boolean {
  const fmt = (f.format ?? '').toLowerCase();
  return (
    fmt.includes('flac') ||
    fmt.includes('mp3') ||
    fmt.includes('ogg') ||
    fmt.includes('wave') ||
    fmt.includes('wav') ||
    /\.(flac|mp3|ogg|oga|wav|m4a)$/i.test(f.name)
  );
}

function scoreFormatForQuality(f: IaFile, quality: QualityTier): number {
  const fmt = (f.format ?? '').toLowerCase();
  const name = f.name.toLowerCase();
  const is24 = fmt.includes('24bit') || name.includes('24bit');
  const isFlac = fmt.includes('flac') || name.endsWith('.flac');
  const isWav = fmt.includes('wave') || name.endsWith('.wav');
  const isOgg = fmt.includes('ogg') || name.endsWith('.ogg');
  const isMp3 = fmt.includes('mp3') || name.endsWith('.mp3');

  if (quality === 'max') {
    if (is24 && isFlac) return 100;
    if (isFlac) return 90;
    if (isWav) return 85;
    if (isOgg) return 50;
    if (isMp3) return 40;
  } else if (quality === 'high') {
    if (isFlac) return 75;
    if (isOgg) return 70;
    if (isMp3) return 65;
  } else {
    if (isOgg) return 80;
    if (isMp3) return 75;
    if (isFlac) return 20;
  }
  return 10;
}

export const internetArchiveProvider: SourceProvider = {
  id: 'internetArchive',
  name: 'Internet Archive',
  description: 'Live Music Archive, netlabels, and open audio collections (FLAC/OGG/MP3).',
  isAvailable: () => true,

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    const clean = query.trim();
    if (!clean) return { tracks: [], albums: [], artists: [] };

    const q = `(${encodeURIComponent(clean)}) AND mediatype:(audio)`;
    const url =
      `https://archive.org/advancedsearch.php?q=${q}` +
      `&fl[]=identifier,title,creator,date,subject,licenseurl,collection` +
      `&sort[]=downloads+desc&rows=12&page=1&output=json`;

    const data = await fetchJsonWithRetry<IaSearchResponse>(url, { signal });
    const docs = data.response?.docs ?? [];

    const albums: Album[] = docs.map((d) => ({
      id: `ia-album:${d.identifier}`,
      source: 'internetArchive',
      title: firstStr(d.title, d.identifier),
      artist: firstStr(d.creator, 'Internet Archive'),
      artwork: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
      year: d.date ? Number(d.date.slice(0, 4)) || undefined : undefined,
      license: buildLicense({ creator: d.creator, licenseurl: d.licenseurl }, d.identifier),
    }));

    // Expand top 4 items in parallel to surface playable tracks immediately
    const tracks: Track[] = [];
    const topDocs = docs.slice(0, 4);
    await Promise.all(
      topDocs.map(async (doc) => {
        try {
          const itemTracks = await fetchItemTracks(doc.identifier, signal);
          tracks.push(...itemTracks.slice(0, 5));
        } catch {
          // ignore individual item failures
        }
      }),
    );

    const artistNames = new Set<string>();
    const artists = docs
      .map((d) => firstStr(d.creator))
      .filter((name) => {
        if (!name || artistNames.has(name)) return false;
        artistNames.add(name);
        return true;
      })
      .slice(0, 6)
      .map((name) => ({
        id: `ia-artist:${name}`,
        source: 'internetArchive' as const,
        name,
      }));

    return { tracks, albums, artists };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    const collectionQuery =
      section === 'live'
        ? 'collection:(etree)'
        : section === 'netlabels'
          ? 'collection:(netlabels)'
          : 'collection:(etree OR netlabels OR audio_music)';

    const url =
      `https://archive.org/advancedsearch.php?q=${encodeURIComponent(collectionQuery + ' AND mediatype:audio')}` +
      `&fl[]=identifier,title,creator,date,licenseurl&sort[]=downloads+desc&rows=8&page=1&output=json`;

    const data = await fetchJsonWithRetry<IaSearchResponse>(url, { signal });
    const docs = data.response?.docs ?? [];

    const albums: Album[] = docs.map((d) => ({
      id: `ia-album:${d.identifier}`,
      source: 'internetArchive',
      title: firstStr(d.title, d.identifier),
      artist: firstStr(d.creator, 'Archive Artist'),
      artwork: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
      year: d.date ? Number(d.date.slice(0, 4)) || undefined : undefined,
      license: buildLicense({ creator: d.creator, licenseurl: d.licenseurl }, d.identifier),
    }));

    const tracks: Track[] = [];
    for (const doc of docs.slice(0, 3)) {
      try {
        const list = await fetchItemTracks(doc.identifier, signal);
        tracks.push(...list.slice(0, 4));
      } catch {
        // skip
      }
    }

    return {
      id: `ia:${section}`,
      title:
        section === 'live'
          ? 'Live Music Archive'
          : section === 'netlabels'
            ? 'Open Netlabels'
            : 'Internet Archive Hi-Res',
      subtitle: 'Lossless & open collections from archive.org',
      tracks,
      albums,
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    const raw = id.replace(/^ia:/, '');
    const sep = raw.indexOf('::');
    const identifier = sep >= 0 ? raw.slice(0, sep) : raw;
    const filename = sep >= 0 ? raw.slice(sep + 2) : undefined;
    const tracks = await fetchItemTracks(identifier, signal);
    if (filename) {
      return tracks.find((t) => t.sourceTrackId === `${identifier}::${filename}`) ?? tracks[0] ?? null;
    }
    return tracks[0] ?? null;
  },

  async getStream(id: string, quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    const raw = id.replace(/^ia:/, '');
    const sep = raw.indexOf('::');
    const identifier = sep >= 0 ? raw.slice(0, sep) : raw;
    const baseStem = sep >= 0 ? stripExtension(raw.slice(sep + 2)) : undefined;

    const meta = await fetchJsonWithRetry<IaMetadataResponse>(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
      { signal },
    );

    const files = (meta.files ?? []).filter(isAudioFile);
    const matchingStem = baseStem
      ? files.filter((f) => stripExtension(f.name) === baseStem)
      : files;
    const candidates = matchingStem.length > 0 ? matchingStem : files;
    if (candidates.length === 0) {
      throw new Error('No playable audio files found in Internet Archive item');
    }

    candidates.sort((a, b) => scoreFormatForQuality(b, quality) - scoreFormatForQuality(a, quality));
    const chosen = candidates[0]!;
    const fmt = (chosen.format ?? '').toLowerCase();
    const ext = chosen.name.split('.').pop()?.toLowerCase() ?? 'mp3';
    const lossless = fmt.includes('flac') || fmt.includes('wave') || ext === 'flac' || ext === 'wav';
    const bitDepth = fmt.includes('24bit') || chosen.name.toLowerCase().includes('24bit') ? 24 : lossless ? 16 : undefined;
    const sampleRate = chosen.sample_rate
      ? Number(chosen.sample_rate)
      : lossless
        ? 44100
        : undefined;
    const license = buildLicense(meta.metadata, identifier);

    return {
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURI(chosen.name)}`,
      codec: ext,
      container: chosen.format ?? ext.toUpperCase(),
      bitrate: chosen.bitrate ? Number(chosen.bitrate) : undefined,
      sampleRate,
      bitDepth,
      lossless,
      license,
      attribution: license.attribution,
    };
  },

  // [prefs-patch] Search by artist for Internet Archive
  async searchByArtist(artistName: string, signal?: AbortSignal): Promise<Track[]> {
    if (!artistName.trim()) return [];
    try {
      const q = `(creator:(${encodeURIComponent(artistName)})) AND mediatype:(audio)`;
      const url =
        `https://archive.org/advancedsearch.php?q=${q}` +
        `&fl[]=identifier,title,creator&sort[]=downloads+desc&rows=6&page=1&output=json`;
      const data = await fetchJsonWithRetry<IaSearchResponse>(url, { signal });
      const docs = data.response?.docs ?? [];
      
      const tracks: Track[] = [];
      for (const doc of docs.slice(0, 3)) {
        try {
          const itemTracks = await fetchItemTracks(doc.identifier, signal);
          tracks.push(...itemTracks.slice(0, 4));
        } catch {
          // skip
        }
      }
      return tracks;
    } catch (err) {
      console.warn(`[internetArchive] searchByArtist failed for ${artistName}:`, err);
      return [];
    }
  },

  // [prefs-patch] Browse by subject/language for Internet Archive
  async browseByLanguage(languageCode: string, signal?: AbortSignal): Promise<Track[]> {
    try {
      const q = `(subject:(${encodeURIComponent(languageCode)})) AND mediatype:(audio)`;
      const url =
        `https://archive.org/advancedsearch.php?q=${q}` +
        `&fl[]=identifier&sort[]=downloads+desc&rows=4&page=1&output=json`;
      const data = await fetchJsonWithRetry<IaSearchResponse>(url, { signal });
      const docs = data.response?.docs ?? [];
      
      const tracks: Track[] = [];
      for (const doc of docs) {
        try {
          const itemTracks = await fetchItemTracks(doc.identifier, signal);
          tracks.push(...itemTracks.slice(0, 3));
        } catch {
          // skip
        }
      }
      return tracks.slice(0, 12);
    } catch (err) {
      console.warn(`[internetArchive] browseByLanguage failed for ${languageCode}:`, err);
      return [];
    }
  },
};

function stripExtension(name: string): string {
  return name.replace(/\.[^.]+$/, '');
}

export async function fetchItemTracks(identifier: string, signal?: AbortSignal): Promise<Track[]> {
  const meta = await fetchJsonWithRetry<IaMetadataResponse>(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
    { signal },
  );
  const files = (meta.files ?? []).filter(isAudioFile);
  const grouped = new Map<string, IaFile[]>();

  for (const f of files) {
    const stem = stripExtension(f.name);
    const list = grouped.get(stem) ?? [];
    list.push(f);
    grouped.set(stem, list);
  }

  const albumTitle = firstStr(meta.metadata?.title, identifier);
  const albumArtist = firstStr(meta.metadata?.creator, 'Archive Artist');
  const artwork = `https://archive.org/services/img/${encodeURIComponent(identifier)}`;
  const license = buildLicense(meta.metadata, identifier);

  const tracks: Track[] = [];
  for (const [, variants] of grouped) {
    variants.sort((a, b) => scoreFormatForQuality(b, 'max') - scoreFormatForQuality(a, 'max'));
    const best = variants[0]!;
    const ext = best.name.split('.').pop()?.toLowerCase() ?? 'mp3';
    const fmt = (best.format ?? '').toLowerCase();
    const lossless = fmt.includes('flac') || fmt.includes('wave') || ext === 'flac' || ext === 'wav';
    const bitDepth = fmt.includes('24bit') || best.name.toLowerCase().includes('24bit') ? 24 : lossless ? 16 : undefined;

    tracks.push({
      id: `ia:${identifier}::${best.name}`,
      source: 'internetArchive',
      sourceTrackId: `${identifier}::${best.name}`,
      title: best.title || stripExtension(best.name).replace(/[-_]/g, ' '),
      artist: best.artist || albumArtist,
      album: albumTitle,
      albumId: `ia-album:${identifier}`,
      duration: parseDuration(best.length),
      artwork,
      trackNumber: best.track ? Number(best.track) || undefined : undefined,
      codec: ext.toUpperCase(),
      bitrate: best.bitrate ? Number(best.bitrate) : undefined,
      sampleRate: best.sample_rate ? Number(best.sample_rate) : lossless ? 44100 : 44100,
      bitDepth,
      lossless,
      license,
    });
  }
  return tracks;
}
