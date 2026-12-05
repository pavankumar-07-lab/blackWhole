import { fetchJsonWithRetry } from './http';
import { internetArchiveProvider, fetchItemTracks } from './internetArchive';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, StreamInfo, Track } from '../types/music';

interface WikimediaPage {
  pageid: number;
  title: string;
  imageinfo?: Array<{
    url: string;
    size?: number;
    mime?: string;
    duration?: number;
    descriptionurl?: string;
    extmetadata?: {
      Artist?: { value?: string };
      LicenseShortName?: { value?: string };
      LicenseUrl?: { value?: string };
    };
  }>;
}

interface WikimediaResponse {
  query?: {
    pages?: Record<string, WikimediaPage>;
  };
}

function stripHtml(s?: string): string {
  return (s ?? '').replace(/<[^>]+>/g, '').trim();
}

function mapWikiPage(page: WikimediaPage): Track | null {
  const info = page.imageinfo?.[0];
  if (!info?.url) return null;
  const mime = (info.mime ?? '').toLowerCase();
  if (!mime.includes('audio') && !mime.includes('ogg') && !mime.includes('flac')) return null;
  const isFlac = mime.includes('flac') || info.url.toLowerCase().endsWith('.flac');
  const artist = stripHtml(info.extmetadata?.Artist?.value) || 'Wikimedia Classical Performer';
  const licName = stripHtml(info.extmetadata?.LicenseShortName?.value) || 'Public Domain';
  const title = page.title.replace(/^File:/, '').replace(/\.[^.]+$/, '').replace(/_/g, ' ');

  return {
    id: `musopen:wiki:${page.pageid}`,
    source: 'musopen',
    sourceTrackId: `wiki:${page.pageid}`,
    title,
    artist,
    album: 'Public Domain Classical',
    duration: info.duration ?? 0,
    genre: 'Classical',
    codec: isFlac ? 'FLAC' : 'OGG',
    lossless: isFlac,
    sampleRate: 44100,
    bitDepth: isFlac ? 16 : undefined,
    streamUrl: info.url,
    license: {
      name: licName,
      url: info.extmetadata?.LicenseUrl?.value,
      attribution: artist,
      sourceUrl: info.descriptionurl,
    },
  };
}

export const musopenProvider: SourceProvider = {
  id: 'musopen',
  name: 'Musopen & Wikimedia Commons',
  description: 'Public-domain classical recordings in FLAC and Ogg Vorbis.',
  isAvailable: () => true,

  async search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult> {
    if (!query.trim()) return { tracks: [], albums: [], artists: [] };

    const wikiUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&origin=*&format=json` +
      `&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch=${encodeURIComponent(query + ' filetype:audio')}` +
      `&prop=imageinfo&iiprop=url|size|mime|extmetadata|mediatype`;

    const tracks: Track[] = [];
    try {
      const res = await fetchJsonWithRetry<WikimediaResponse>(wikiUrl, { signal });
      const pages = Object.values(res.query?.pages ?? {});
      for (const p of pages) {
        const mapped = mapWikiPage(p);
        if (mapped) tracks.push(mapped);
      }
    } catch {
      // ignore if Wikimedia unreachable
    }

    return { tracks, albums: [], artists: [] };
  },

  async browse(section: string, signal?: AbortSignal): Promise<BrowseSection> {
    // Combine Musopen public-domain collection on Archive.org + Wikimedia Commons classical
    const tracks: Track[] = [];
    try {
      const wikiUrl =
        `https://commons.wikimedia.org/w/api.php?action=query&origin=*&format=json` +
        `&generator=categorymembers&gcmtitle=Category:Musopen&gcmtype=file&gcmlimit=12` +
        `&prop=imageinfo&iiprop=url|size|mime|extmetadata`;
      const res = await fetchJsonWithRetry<WikimediaResponse>(wikiUrl, { signal });
      for (const p of Object.values(res.query?.pages ?? {})) {
        const mapped = mapWikiPage(p);
        if (mapped) tracks.push(mapped);
      }
    } catch {
      // fallback to IA musopen search
    }

    if (tracks.length < 4) {
      try {
        const iaRes = await fetchJsonWithRetry<{ response?: { docs?: Array<{ identifier: string }> } }>(
          `https://archive.org/advancedsearch.php?q=${encodeURIComponent('collection:musopen OR subject:musopen')}&fl[]=identifier&rows=4&output=json`,
          { signal },
        );
        for (const d of iaRes.response?.docs ?? []) {
          const itemTracks = await fetchItemTracks(d.identifier, signal);
          tracks.push(
            ...itemTracks.slice(0, 3).map((t) => ({
              ...t,
              id: `musopen:ia:${t.sourceTrackId}`,
              source: 'musopen' as const,
            })),
          );
        }
      } catch {
        // ignore
      }
    }

    return {
      id: `musopen:${section}`,
      title: 'Public Domain Classical',
      subtitle: 'Musopen & Wikimedia Commons FLAC / Ogg recordings',
      tracks,
    };
  },

  async getTrack(id: string, signal?: AbortSignal): Promise<Track | null> {
    if (id.startsWith('musopen:ia:')) {
      return internetArchiveProvider.getTrack(id.replace('musopen:ia:', 'ia:'), signal);
    }
    const pageId = id.replace(/^musopen:wiki:/, '');
    const url =
      `https://commons.wikimedia.org/w/api.php?action=query&origin=*&format=json` +
      `&pageids=${encodeURIComponent(pageId)}&prop=imageinfo&iiprop=url|size|mime|extmetadata`;
    const res = await fetchJsonWithRetry<WikimediaResponse>(url, { signal });
    const page = res.query?.pages?.[pageId];
    return page ? mapWikiPage(page) : null;
  },

  async getStream(id: string, quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo> {
    if (id.startsWith('musopen:ia:')) {
      return internetArchiveProvider.getStream(id.replace('musopen:ia:', 'ia:'), quality, signal);
    }
    const track = await this.getTrack(id, signal);
    if (!track?.streamUrl) throw new Error('Public domain stream URL missing');
    const isFlac = track.streamUrl.toLowerCase().endsWith('.flac');
    return {
      url: track.streamUrl,
      codec: isFlac ? 'flac' : 'ogg',
      sampleRate: track.sampleRate ?? 44100,
      bitDepth: isFlac ? 16 : undefined,
      lossless: isFlac,
      license: track.license,
      attribution: track.artist,
    };
  },
};
