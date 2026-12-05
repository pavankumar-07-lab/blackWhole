import { lookupMusicBrainzRecording } from './musicbrainz';

export function getCoverArtArchiveUrl(releaseMbid: string, size: 250 | 500 | 1200 = 500): string {
  return `https://coverartarchive.org/release/${encodeURIComponent(releaseMbid)}/front-${size}`;
}

export async function resolveFallbackCoverArt(
  title: string,
  artist: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const match = await lookupMusicBrainzRecording(title, artist, signal);
  if (!match) return null;
  const url = getCoverArtArchiveUrl(match.mbid, 500);
  try {
    const res = await fetch(url, { method: 'HEAD', signal });
    if (res.ok) return url;
  } catch {
    // Cover Art Archive has no image for this release
  }
  return null;
}
