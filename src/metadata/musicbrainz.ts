import { fetchJsonWithRetry } from '../sources/http';

export interface MbReleaseMatch {
  mbid: string;
  title: string;
  artist?: string;
  date?: string;
}

interface MbSearchResponse {
  recordings?: Array<{
    id: string;
    title: string;
    'artist-credit'?: Array<{ name: string }>;
    releases?: Array<{ id: string; title: string; date?: string }>;
  }>;
}

export async function lookupMusicBrainzRecording(
  title: string,
  artist: string,
  signal?: AbortSignal,
): Promise<MbReleaseMatch | null> {
  if (!title.trim()) return null;
  const query = `recording:"${title.replace(/"/g, '')}"${artist ? ` AND artist:"${artist.replace(/"/g, '')}"` : ''}`;
  const url = `https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(query)}&fmt=json&limit=3`;
  try {
    const data = await fetchJsonWithRetry<MbSearchResponse>(url, {
      signal,
      timeoutMs: 6000,
      retries: 1,
    });
    const rec = data.recordings?.[0];
    const rel = rec?.releases?.[0];
    if (!rel) return null;
    return {
      mbid: rel.id,
      title: rel.title,
      artist: rec['artist-credit']?.[0]?.name,
      date: rel.date,
    };
  } catch {
    return null;
  }
}
