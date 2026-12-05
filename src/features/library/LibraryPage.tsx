import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Download,
  FileDown,
  FileUp,
  FolderOpen,
  Heart,
  Library as LibraryIcon,
  ListMusic,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { db, type SavedCollectionRecord } from '../../data/db';
import {
  exportAllDataJson,
  exportPlaylistM3U,
  importAllDataJson,
  type ParsedTrackQuery,
} from '../../data/importExport';
import {
  createPlaylist,
  deletePlaylist,
  getLikedTracks,
  getPlaylists,
  getPlaylistTracks,
  getRecentHistory,
} from '../../data/repositories';
import {
  importLocalFileList,
  pickLocalDirectory,
  restorePersistedLocalHandles,
} from '../../sources/local';
import { searchAllSources } from '../../sources/registry';
import { usePlayerStore } from '../../stores/playerStore';
import type { Playlist, Track } from '../../types/music';
import { TrackRow } from '../../ui/TrackRow';
import { hashGradientFromText } from '../../utils/format';
import { DownloadsManager } from '../downloads/DownloadsManager';
import { downloadTracksForOffline } from '../downloads/downloadService';

type LibTab = 'likes' | 'playlists' | 'local' | 'history' | 'saved' | 'downloads';

export default function LibraryPage() {
  const [tab, setTab] = useState<LibTab>('likes');
  const [likes, setLikes] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<Playlist | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [historyTracks, setHistoryTracks] = useState<Track[]>([]);
  const [savedCollections, setSavedCollections] = useState<SavedCollectionRecord[]>([]);
  const [newPlName, setNewPlName] = useState('');
  const [importProgress, setImportProgress] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const csvM3uInputRef = useRef<HTMLInputElement>(null);

  const playTrack = usePlayerStore((s) => s.playTrack);
  const showToast = usePlayerStore((s) => s.showToast);

  const refresh = useCallback(async () => {
    const [lk, pls, loc, hist, saved] = await Promise.all([
      getLikedTracks(),
      getPlaylists(),
      db.tracks.where('source').equals('local').toArray(),
      getRecentHistory(50),
      db.savedCollections.orderBy('savedAt').reverse().toArray(),
    ]);
    setLikes(lk);
    setPlaylists(pls);
    setLocalTracks(loc);
    setHistoryTracks(hist.map((h) => h.track));
    setSavedCollections(saved);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (selectedPlaylist) {
      void getPlaylistTracks(selectedPlaylist).then(setPlaylistTracks);
    }
  }, [selectedPlaylist]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    const pl = await createPlaylist(newPlName.trim());
    setNewPlName('');
    await refresh();
    setSelectedPlaylist(pl);
  };

  const handlePickDirectory = async () => {
    try {
      const imported = await pickLocalDirectory();
      await refresh();
      showToast(`Imported ${imported.length} local audio file(s)`);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      fileInputRef.current?.click();
    }
  };

  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    showToast(`Parsing ${files.length} audio file(s)…`);
    const imported = await importLocalFileList(files);
    await refresh();
    showToast(`Imported ${imported.length} local audio file(s)`);
    e.target.value = '';
  };

  const handleRestoreHandles = async () => {
    const count = await restorePersistedLocalHandles();
    showToast(count > 0 ? `Restored ${count} local file handle(s)` : 'No persisted handles granted');
  };

  const handleExportJson = async () => {
    const json = await exportAllDataJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `blackwhole-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importAllDataJson(await file.text());
      await refresh();
      showToast(`Imported ${res.importedPlaylists} playlists & ${res.importedTracks} tracks`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Invalid JSON backup');
    }
    e.target.value = '';
  };

  const handleImportCsvOrM3u = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const isM3u = /\.(m3u|m3u8)$/i.test(file.name);

    const parsed = await new Promise<{ detectedFormat: string; items: ParsedTrackQuery[] }>(
      (resolve) => {
        const worker = new Worker(
          new URL('../../workers/import.worker.ts', import.meta.url),
          { type: 'module' },
        );
        worker.onmessage = (ev: MessageEvent<{ detectedFormat: string; items: ParsedTrackQuery[] }>) => {
          worker.terminate();
          resolve(ev.data);
        };
        worker.postMessage({ kind: isM3u ? 'm3u' : 'csv', content: text });
      },
    );

    if (parsed.items.length === 0) {
      showToast('No tracks detected in file');
      e.target.value = '';
      return;
    }

    setImportProgress(`Detected ${parsed.detectedFormat}: matching 0 / ${parsed.items.length}…`);
    const matched: Track[] = [];
    for (let i = 0; i < Math.min(parsed.items.length, 50); i++) {
      const item = parsed.items[i]!;
      setImportProgress(
        `Detected ${parsed.detectedFormat}: matching ${i + 1} / ${Math.min(parsed.items.length, 50)}…`,
      );
      try {
        const res = await searchAllSources(`${item.artist} ${item.title}`);
        if (res.tracks[0]) matched.push(res.tracks[0]);
      } catch {
        // continue
      }
    }

    const name = file.name.replace(/\.[^.]+$/, '');
    const pl = await createPlaylist(name, `Imported (${parsed.detectedFormat})`, matched);
    setImportProgress(null);
    await refresh();
    setSelectedPlaylist(pl);
    setTab('playlists');
    showToast(`Imported "${name}" with ${matched.length} matched track(s)`);
    e.target.value = '';
  };

  const handleDownloadPlaylist = async (pl: Playlist) => {
    const tracks = await getPlaylistTracks(pl);
    showToast(`Downloading ${tracks.length} track(s) for offline playback…`);
    const count = await downloadTracksForOffline(tracks);
    showToast(`Downloaded ${count} track(s) from "${pl.name}"`);
  };

  const handleExportM3U = async (pl: Playlist) => {
    const tracks = await getPlaylistTracks(pl);
    const content = exportPlaylistM3U(pl, tracks);
    const blob = new Blob([content], { type: 'audio/x-mpegurl' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${pl.name}.m3u8`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 pb-36 lg:pb-24">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <LibraryIcon className="h-6 w-6" />
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Library</h1>
            <p className="text-xs text-[var(--bw-text-secondary)]">
              Stored locally on your device in IndexedDB
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-1.5 text-xs hover:bg-[var(--bw-bg-hover)]"
          >
            <FileDown className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-1.5 text-xs hover:bg-[var(--bw-bg-hover)]"
          >
            <FileUp className="h-3.5 w-3.5" /> Import JSON
          </button>
          <button
            type="button"
            onClick={() => csvM3uInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--bw-border)] px-3 py-1.5 text-xs hover:bg-[var(--bw-bg-hover)]"
          >
            <Upload className="h-3.5 w-3.5" /> Import CSV/M3U
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
          <input
            ref={csvM3uInputRef}
            type="file"
            accept=".csv,.m3u,.m3u8"
            onChange={(e) => void handleImportCsvOrM3u(e)}
            className="hidden"
          />
        </div>
      </header>

      {importProgress && (
        <div className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3 text-xs">
          {importProgress}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {(
          [
            ['likes', `Likes (${likes.length})`, Heart],
            ['playlists', `Playlists (${playlists.length})`, ListMusic],
            ['local', `Local Files (${localTracks.length})`, FolderOpen],
            ['history', 'History', Clock],
            ['saved', `Saved (${savedCollections.length})`, LibraryIcon],
            ['downloads', 'Downloads', Download],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium ${
              tab === id
                ? 'border-transparent bg-[var(--bw-accent)] text-[var(--bw-accent-fg)]'
                : 'border-[var(--bw-border)] text-[var(--bw-text-secondary)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'likes' && (
        <section className="space-y-2">
          {likes.length === 0 ? (
            <EmptyBox text="No liked tracks yet. Tap the heart on any song." />
          ) : (
            likes.map((t, i) => <TrackRow key={t.id} track={t} index={i} queue={likes} />)
          )}
        </section>
      )}

      {tab === 'playlists' && (
        <section className="space-y-4">
          <form onSubmit={(e) => void handleCreatePlaylist(e)} className="flex gap-2">
            <input
              type="text"
              value={newPlName}
              onChange={(e) => setNewPlName(e.target.value)}
              placeholder="New playlist name…"
              aria-label="New playlist name"
              className="flex-1 rounded-full border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] px-4 py-2 text-sm focus:border-[var(--bw-border-strong)] focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
            >
              <Plus className="h-4 w-4" /> Create
            </button>
          </form>

          {playlists.length === 0 ? (
            <EmptyBox text="Create a playlist or import CSV/M3U from Exportify, TuneMyMusic, or Soundiiz." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
              {playlists.map((pl) => (
                <div
                  key={pl.id}
                  className={`rounded-2xl border p-3 transition ${
                    selectedPlaylist?.id === pl.id
                      ? 'border-white bg-[var(--bw-bg-card)]'
                      : 'border-[var(--bw-border)] bg-[var(--bw-bg-elevated)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedPlaylist(pl)}
                    className="w-full text-left"
                  >
                    <div
                      className="flex aspect-square w-full items-end overflow-hidden rounded-xl p-3"
                      style={{
                        background: pl.artwork ? undefined : hashGradientFromText(pl.name),
                      }}
                    >
                      {pl.artwork ? (
                        <img
                          src={pl.artwork}
                          alt=""
                          className="h-full w-full rounded-lg object-cover"
                        />
                      ) : (
                        <span className="text-sm font-bold text-white">{pl.name}</span>
                      )}
                    </div>
                    <div className="mt-2 truncate text-sm font-semibold">{pl.name}</div>
                    <div className="text-xs text-[var(--bw-text-secondary)]">
                      {pl.trackIds.length} tracks
                    </div>
                  </button>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDownloadPlaylist(pl)}
                      className="text-[11px] underline"
                    >
                      Download all
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleExportM3U(pl)}
                      className="text-[11px] underline"
                    >
                      M3U8
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void deletePlaylist(pl.id).then(() => {
                          if (selectedPlaylist?.id === pl.id) setSelectedPlaylist(null);
                          void refresh();
                        });
                      }}
                      aria-label={`Delete ${pl.name}`}
                      className="ml-auto text-[var(--bw-text-muted)] hover:text-[var(--bw-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedPlaylist && (
            <div className="space-y-2 rounded-3xl border border-[var(--bw-border)] p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">{selectedPlaylist.name}</h2>
                {playlistTracks[0] && (
                  <button
                    type="button"
                    onClick={() => void playTrack(playlistTracks[0]!, playlistTracks, 0)}
                    className="rounded-full bg-[var(--bw-accent)] px-4 py-1.5 text-xs font-semibold text-[var(--bw-accent-fg)]"
                  >
                    Play All
                  </button>
                )}
              </div>
              {playlistTracks.map((t, i) => (
                <TrackRow key={t.id} track={t} index={i} queue={playlistTracks} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'local' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handlePickDirectory()}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--bw-accent)] px-4 py-2 text-xs font-semibold text-[var(--bw-accent-fg)]"
            >
              <FolderOpen className="h-4 w-4" /> Choose Folder (FS Access)
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bw-bg-hover)]"
            >
              <Upload className="h-4 w-4" /> Select Audio Files
            </button>
            <button
              type="button"
              onClick={() => void handleRestoreHandles()}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--bw-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--bw-bg-hover)]"
            >
              Re-grant Saved Folders
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="audio/*,.flac,.alac,.wav,.mp3,.aac,.m4a,.ogg,.opus"
              onChange={(e) => void handleFileInput(e)}
              className="hidden"
            />
          </div>

          {localTracks.length === 0 ? (
            <EmptyBox text="Import FLAC, ALAC, WAV, MP3, AAC, or OGG/Opus files from your device. Tags and album art are parsed completely offline." />
          ) : (
            <div className="space-y-1">
              {localTracks.map((t, i) => (
                <TrackRow key={t.id} track={t} index={i} queue={localTracks} />
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'history' && (
        <section className="space-y-1">
          {historyTracks.length === 0 ? (
            <EmptyBox text="Tracks you listen to for 20+ seconds appear here." />
          ) : (
            historyTracks.map((t, i) => (
              <TrackRow key={`${t.id}-${i}`} track={t} index={i} queue={historyTracks} />
            ))
          )}
        </section>
      )}

      {tab === 'saved' && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {savedCollections.length === 0 ? (
            <div className="col-span-full">
              <EmptyBox text="Save albums or artists from Search to see them here." />
            </div>
          ) : (
            savedCollections.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-[var(--bw-border)] bg-[var(--bw-bg-elevated)] p-3"
              >
                <div className="truncate text-sm font-semibold">{item.title}</div>
                <div className="truncate text-xs text-[var(--bw-text-secondary)]">
                  {item.subtitle ?? item.type}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {tab === 'downloads' && <DownloadsManager />}
    </div>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-[var(--bw-border)] p-8 text-center text-sm text-[var(--bw-text-secondary)]">
      {text}
    </div>
  );
}
