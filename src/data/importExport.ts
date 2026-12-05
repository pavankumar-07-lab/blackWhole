import { db } from './db';
import type { Playlist, Track } from '../types/music';
// [prefs-patch] Import user preferences type
import type { UserPrefsRecord } from './db';

export interface BlackwholeBackup {
  version: 1;
  exportedAt: number;
  tracks: Track[];
  likes: Array<{ trackId: string; addedAt: number }>;
  playlists: Playlist[];
  history: Array<{
    trackId: string;
    artist: string;
    album?: string;
    source: Track['source'];
    playedAt: number;
    listenedSeconds: number;
  }>;
  settings: Array<{ key: string; value: unknown }>;
  // [prefs-patch] Add user preferences to backup format
  userPrefs?: UserPrefsRecord;
}

export async function exportAllDataJson(): Promise<string> {
  // [prefs-patch] Include user preferences in export
  const [tracks, likes, playlists, history, settings, userPrefs] = await Promise.all([
    db.tracks.toArray(),
    db.likes.toArray(),
    db.playlists.toArray(),
    db.history.toArray(),
    db.settings.toArray(),
    db.userPrefs.get('main'),
  ]);
  const backup: BlackwholeBackup = {
    version: 1,
    exportedAt: Date.now(),
    tracks,
    likes,
    playlists,
    history: history.map(({ id: _id, ...rest }) => rest),
    settings,
    // [prefs-patch] Include preferences if they exist
    ...(userPrefs && { userPrefs }),
  };
  return JSON.stringify(backup, null, 2);
}

export async function importAllDataJson(raw: string): Promise<{ importedPlaylists: number; importedTracks: number }> {
  const data = JSON.parse(raw) as Partial<BlackwholeBackup>;
  if (data.version !== 1) {
    throw new Error('Unsupported backup format version');
  }
  if (Array.isArray(data.tracks) && data.tracks.length > 0) {
    await db.tracks.bulkPut(data.tracks);
  }
  if (Array.isArray(data.likes) && data.likes.length > 0) {
    await db.likes.bulkPut(data.likes);
  }
  if (Array.isArray(data.playlists) && data.playlists.length > 0) {
    await db.playlists.bulkPut(data.playlists);
  }
  if (Array.isArray(data.history) && data.history.length > 0) {
    await db.history.bulkAdd(data.history);
  }
  if (Array.isArray(data.settings) && data.settings.length > 0) {
    await db.settings.bulkPut(data.settings);
  }
  // [prefs-patch] Import user preferences if present (backward compatible - old backups won't have this)
  if (data.userPrefs) {
    await db.userPrefs.put(data.userPrefs);
  }
  return {
    importedPlaylists: data.playlists?.length ?? 0,
    importedTracks: data.tracks?.length ?? 0,
  };
}

export function exportPlaylistM3U(playlist: Playlist, tracks: Track[]): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${playlist.name}`];
  for (const track of tracks) {
    const dur = Math.round(track.duration || -1);
    lines.push(`#EXTINF:${dur},${track.artist} - ${track.title}`);
    lines.push(track.streamUrl || track.id);
  }
  return lines.join('\n') + '\n';
}

export interface ParsedTrackQuery {
  title: string;
  artist: string;
  album?: string;
  url?: string;
}

export function parseM3U(content: string): ParsedTrackQuery[] {
  const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const results: ParsedTrackQuery[] = [];
  let pendingInfo: { title: string; artist: string } | null = null;

  for (const line of lines) {
    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      const label = commaIdx >= 0 ? line.slice(commaIdx + 1).trim() : '';
      const dashIdx = label.indexOf(' - ');
      if (dashIdx >= 0) {
        pendingInfo = {
          artist: label.slice(0, dashIdx).trim(),
          title: label.slice(dashIdx + 3).trim(),
        };
      } else {
        pendingInfo = { artist: 'Unknown Artist', title: label || 'Untitled' };
      }
    } else if (!line.startsWith('#')) {
      if (pendingInfo) {
        results.push({ ...pendingInfo, url: line });
        pendingInfo = null;
      } else {
        const filename = line.split(/[\\/]/).pop() ?? line;
        results.push({
          title: filename.replace(/\.[^.]+$/, ''),
          artist: 'Unknown Artist',
          url: line,
        });
      }
    }
  }
  return results;
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses CSV exports from Exportify, TuneMyMusic, Soundiiz, or generic CSVs.
 */
export function parsePlaylistCsv(csvText: string): {
  detectedFormat: 'Exportify' | 'TuneMyMusic' | 'Soundiiz' | 'Generic';
  items: ParsedTrackQuery[];
} {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return { detectedFormat: 'Generic', items: [] };

  const headers = splitCsvRow(lines[0] ?? '').map((h) => h.toLowerCase());
  const findCol = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  let detectedFormat: 'Exportify' | 'TuneMyMusic' | 'Soundiiz' | 'Generic' = 'Generic';
  if (headers.includes('track name') && headers.includes('artist name(s)')) {
    detectedFormat = 'Exportify';
  } else if (headers.includes('track name') && headers.includes('artist name')) {
    detectedFormat = 'TuneMyMusic';
  } else if (headers.includes('title') && headers.includes('artist') && headers.includes('isrc')) {
    detectedFormat = 'Soundiiz';
  }

  const titleCol = findCol(['track name', 'title', 'song', 'track']);
  const artistCol = findCol(['artist name(s)', 'artist name', 'artist', 'artists']);
  const albumCol = findCol(['album name', 'album']);

  if (titleCol === -1 || artistCol === -1) {
    return { detectedFormat, items: [] };
  }

  const items: ParsedTrackQuery[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitCsvRow(lines[i] ?? '');
    const title = row[titleCol]?.trim();
    const artist = row[artistCol]?.split(';')[0]?.trim() || 'Unknown Artist';
    const album = albumCol >= 0 ? row[albumCol]?.trim() : undefined;
    if (title) {
      items.push({ title, artist, album });
    }
  }

  return { detectedFormat, items };
}
