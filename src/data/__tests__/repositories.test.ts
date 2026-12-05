import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import {
  addTrackToPlaylist,
  createPlaylist,
  generateDailyMixes,
  getLikedTracks,
  getPlaylistTracks,
  getReplayStats,
  recordHistory,
  toggleLike,
} from '../repositories';
import {
  exportAllDataJson,
  exportPlaylistM3U,
  importAllDataJson,
  parseM3U,
  parsePlaylistCsv,
} from '../importExport';
import type { Track } from '../../types/music';

const mkTrack = (id: string, title: string, artist = 'Artist A'): Track => ({
  id,
  source: 'local',
  sourceTrackId: id,
  title,
  artist,
  album: 'Album X',
  duration: 180,
  license: { name: 'Personal Local File', attribution: artist },
});

describe('Dexie repositories & import/export', () => {
  beforeEach(async () => {
    await db.tracks.clear();
    await db.likes.clear();
    await db.playlists.clear();
    await db.history.clear();
    await db.settings.clear();
  });

  it('likes, playlists, history, replay stats, and daily mixes work end-to-end', async () => {
    const t1 = mkTrack('t1', 'First', 'Nova');
    const t2 = mkTrack('t2', 'Second', 'Pulsar');

    expect(await toggleLike(t1)).toBe(true);
    expect((await getLikedTracks()).map((t) => t.id)).toEqual(['t1']);

    const pl = await createPlaylist('Night Drive', 'Mono vibes', [t1]);
    await addTrackToPlaylist(pl.id, t2);
    const plTracks = await getPlaylistTracks((await db.playlists.get(pl.id))!);
    expect(plTracks).toHaveLength(2);

    await recordHistory(t1, 180);
    await recordHistory(t1, 180);
    await recordHistory(t2, 120);

    const stats = await getReplayStats();
    expect(stats.totalPlays).toBe(3);
    expect(stats.totalMinutes).toBe(8);
    expect(stats.topTracks[0]?.track.id).toBe('t1');

    const mixes = await generateDailyMixes();
    expect(mixes.length).toBeGreaterThan(0);
  });

  it('exports/imports JSON backup and parses M3U & Exportify CSV', async () => {
    const t1 = mkTrack('t1', 'Horizon', 'Kepler');
    const pl = await createPlaylist('Space', '', [t1]);

    const json = await exportAllDataJson();
    await db.playlists.clear();
    await db.tracks.clear();

    const imported = await importAllDataJson(json);
    expect(imported.importedPlaylists).toBe(1);
    expect(imported.importedTracks).toBe(1);

    const m3u = exportPlaylistM3U(pl, [t1]);
    const parsedM3u = parseM3U(m3u);
    expect(parsedM3u).toHaveLength(1);
    expect(parsedM3u[0]?.title).toBe('Horizon');
    expect(parsedM3u[0]?.artist).toBe('Kepler');

    const csv = `Track Name,Artist Name(s),Album Name\n"Starlight","Muse","Black Holes"`;
    const parsedCsv = parsePlaylistCsv(csv);
    expect(parsedCsv.detectedFormat).toBe('Exportify');
    expect(parsedCsv.items[0]).toEqual({
      title: 'Starlight',
      artist: 'Muse',
      album: 'Black Holes',
    });
  });
});
