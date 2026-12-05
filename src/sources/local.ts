import { db } from '../data/db';
import { parseLocalAudioFile } from '../metadata/tags';
import type { ProviderSearchResult, SourceProvider } from './SourceProvider';
import type { BrowseSection, QualityTier, StreamInfo, Track } from '../types/music';

const AUDIO_EXTENSIONS = /\.(flac|alac|wav|aiff|mp3|aac|m4a|ogg|oga|opus|wv|ape)$/i;

// In-memory registry of File objects or FileSystemFileHandles for current session
const sessionFiles = new Map<string, File>();
const sessionFileHandles = new Map<string, FileSystemFileHandle>();

async function collectFilesFromDirectory(
  dirHandle: FileSystemDirectoryHandle,
  prefix = '',
): Promise<Array<{ path: string; handle: FileSystemFileHandle }>> {
  const results: Array<{ path: string; handle: FileSystemFileHandle }> = [];
  const entries = (
    dirHandle as unknown as {
      values: () => AsyncIterable<FileSystemHandle>;
    }
  ).values();

  for await (const entry of entries) {
    const fullPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.kind === 'file' && AUDIO_EXTENSIONS.test(entry.name)) {
      results.push({ path: fullPath, handle: entry as FileSystemFileHandle });
    } else if (entry.kind === 'directory') {
      const sub = await collectFilesFromDirectory(entry as FileSystemDirectoryHandle, fullPath);
      results.push(...sub);
    }
  }
  return results;
}

export async function importLocalFileList(files: FileList | File[]): Promise<Track[]> {
  const arr = Array.from(files).filter((f) => AUDIO_EXTENSIONS.test(f.name) || f.type.startsWith('audio/'));
  const tracks: Track[] = [];

  for (const file of arr) {
    const key = `${file.name}:${file.size}:${file.lastModified}`;
    const id = `local:${key}`;
    sessionFiles.set(key, file);
    const track = await parseLocalAudioFile(file, id, key);
    tracks.push(track);
  }
  if (tracks.length > 0) {
    await db.tracks.bulkPut(tracks);
  }
  return tracks;
}

export async function pickLocalDirectory(): Promise<Track[]> {
  const picker = (window as unknown as {
    showDirectoryPicker?: (opts?: { mode?: 'read' }) => Promise<FileSystemDirectoryHandle>;
  }).showDirectoryPicker;

  if (!picker) {
    throw new Error('File System Access API not supported in this browser. Use folder/file input fallback.');
  }

  const dirHandle = await picker({ mode: 'read' });
  const handleId = `dir:${dirHandle.name}:${Date.now()}`;
  await db.localHandles.put({
    id: handleId,
    name: dirHandle.name,
    kind: 'directory',
    handle: dirHandle,
    addedAt: Date.now(),
  });

  const collected = await collectFilesFromDirectory(dirHandle);
  const tracks: Track[] = [];

  for (const item of collected) {
    const file = await item.handle.getFile();
    const key = `${item.path}:${file.size}:${file.lastModified}`;
    const id = `local:${key}`;
    sessionFiles.set(key, file);
    sessionFileHandles.set(key, item.handle);
    const track = await parseLocalAudioFile(file, id, key);
    tracks.push(track);
  }

  if (tracks.length > 0) {
    await db.tracks.bulkPut(tracks);
  }
  return tracks;
}

export async function restorePersistedLocalHandles(): Promise<number> {
  const records = await db.localHandles.toArray();
  let restored = 0;

  for (const rec of records) {
    try {
      const h = rec.handle as FileSystemHandle & {
        queryPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
        requestPermission?: (opts: { mode: 'read' }) => Promise<'granted' | 'denied' | 'prompt'>;
      };
      const perm = (await h.queryPermission?.({ mode: 'read' })) ?? 'prompt';
      if (perm !== 'granted') {
        const req = await h.requestPermission?.({ mode: 'read' });
        if (req !== 'granted') continue;
      }

      if (rec.kind === 'directory') {
        const collected = await collectFilesFromDirectory(rec.handle as FileSystemDirectoryHandle);
        for (const item of collected) {
          const file = await item.handle.getFile();
          const key = `${item.path}:${file.size}:${file.lastModified}`;
          sessionFiles.set(key, file);
          sessionFileHandles.set(key, item.handle);
          restored++;
        }
      } else {
        const fileHandle = rec.handle as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        const key = `${file.name}:${file.size}:${file.lastModified}`;
        sessionFiles.set(key, file);
        sessionFileHandles.set(key, fileHandle);
        restored++;
      }
    } catch {
      // handle permission revoked or missing
    }
  }
  return restored;
}

export const localProvider: SourceProvider = {
  id: 'local',
  name: 'Local Files',
  description: 'Play FLAC, ALAC, WAV, MP3, AAC, and OGG/Opus directly from your device.',
  isAvailable: () => true,

  async search(query: string): Promise<ProviderSearchResult> {
    const q = query.trim().toLowerCase();
    const all = await db.tracks.where('source').equals('local').toArray();
    const tracks = q
      ? all.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            (t.album ?? '').toLowerCase().includes(q),
        )
      : all;
    return { tracks, albums: [], artists: [] };
  },

  async browse(): Promise<BrowseSection> {
    const tracks = await db.tracks.where('source').equals('local').toArray();
    return {
      id: 'local:all',
      title: 'Local Device Library',
      subtitle: `${tracks.length} imported files`,
      tracks,
    };
  },

  async getTrack(id: string): Promise<Track | null> {
    return (await db.tracks.get(id)) ?? null;
  },

  async getStream(id: string, _quality: QualityTier): Promise<StreamInfo> {
    const track = await db.tracks.get(id);
    if (!track) throw new Error('Local track not found in library');

    const key = track.localFileKey ?? track.sourceTrackId;
    let file = sessionFiles.get(key);
    if (!file && sessionFileHandles.has(key)) {
      file = await sessionFileHandles.get(key)!.getFile();
      sessionFiles.set(key, file);
    }

    if (!file) {
      throw new Error(
        'Local file handle needs permission re-grant in Library → Local Files (or re-import files).',
      );
    }

    const url = URL.createObjectURL(file);
    return {
      url,
      codec: (track.codec ?? 'audio').toLowerCase(),
      bitrate: track.bitrate,
      sampleRate: track.sampleRate,
      bitDepth: track.bitDepth,
      lossless: Boolean(track.lossless),
      license: track.license,
      attribution: track.artist,
    };
  },

  // [prefs-patch] Search local files by artist
  async searchByArtist(artistName: string): Promise<Track[]> {
    const q = artistName.trim().toLowerCase();
    if (!q) return [];
    try {
      const all = await db.tracks.where('source').equals('local').toArray();
      return all.filter((t) => t.artist.toLowerCase().includes(q));
    } catch (err) {
      console.warn(`[local] searchByArtist failed for ${artistName}:`, err);
      return [];
    }
  },
};
