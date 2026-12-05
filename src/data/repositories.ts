import { db, type HistoryRecord, type SavedCollectionRecord, type SessionStateRecord } from './db';
import type { Playlist, Track } from '../types/music';

export async function upsertTrack(track: Track): Promise<void> {
  await db.tracks.put(track);
}

export async function upsertTracks(tracks: Track[]): Promise<void> {
  if (tracks.length === 0) return;
  await db.tracks.bulkPut(tracks);
}

export async function getTrackById(id: string): Promise<Track | undefined> {
  return db.tracks.get(id);
}

export async function toggleLike(track: Track): Promise<boolean> {
  await upsertTrack(track);
  const existing = await db.likes.get(track.id);
  if (existing) {
    await db.likes.delete(track.id);
    return false;
  }
  await db.likes.put({ trackId: track.id, addedAt: Date.now() });
  return true;
}

export async function getLikedTracks(): Promise<Track[]> {
  const likes = await db.likes.orderBy('addedAt').reverse().toArray();
  const ids = likes.map((l) => l.trackId);
  const tracks = await db.tracks.bulkGet(ids);
  return tracks.filter((t): t is Track => Boolean(t));
}

export async function getLikedIdsSet(): Promise<Set<string>> {
  const keys = await db.likes.toCollection().primaryKeys();
  return new Set(keys);
}

export async function toggleSavedCollection(
  item: Omit<SavedCollectionRecord, 'savedAt'>,
): Promise<boolean> {
  const existing = await db.savedCollections.get(item.id);
  if (existing) {
    await db.savedCollections.delete(item.id);
    return false;
  }
  await db.savedCollections.put({ ...item, savedAt: Date.now() });
  return true;
}

export async function getSavedCollections(): Promise<SavedCollectionRecord[]> {
  return db.savedCollections.orderBy('savedAt').reverse().toArray();
}

export async function createPlaylist(
  name: string,
  description = '',
  initialTracks: Track[] = [],
): Promise<Playlist> {
  const now = Date.now();
  await upsertTracks(initialTracks);
  const playlist: Playlist = {
    id: `pl:${crypto.randomUUID()}`,
    name: name.trim() || 'Untitled Playlist',
    description,
    trackIds: initialTracks.map((t) => t.id),
    createdAt: now,
    updatedAt: now,
    artwork: initialTracks.find((t) => t.artwork)?.artwork,
  };
  await db.playlists.put(playlist);
  return playlist;
}

export async function getPlaylists(): Promise<Playlist[]> {
  return db.playlists.orderBy('updatedAt').reverse().toArray();
}

export async function addTrackToPlaylist(playlistId: string, track: Track): Promise<void> {
  await upsertTrack(track);
  const pl = await db.playlists.get(playlistId);
  if (!pl) return;
  if (!pl.trackIds.includes(track.id)) {
    pl.trackIds = [...pl.trackIds, track.id];
    pl.updatedAt = Date.now();
    if (!pl.artwork && track.artwork) pl.artwork = track.artwork;
    await db.playlists.put(pl);
  }
}

export async function removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
  const pl = await db.playlists.get(playlistId);
  if (!pl) return;
  pl.trackIds = pl.trackIds.filter((id) => id !== trackId);
  pl.updatedAt = Date.now();
  await db.playlists.put(pl);
}

export async function deletePlaylist(playlistId: string): Promise<void> {
  await db.playlists.delete(playlistId);
}

export async function getPlaylistTracks(playlist: Playlist): Promise<Track[]> {
  const tracks = await db.tracks.bulkGet(playlist.trackIds);
  return tracks.filter((t): t is Track => Boolean(t));
}

export async function recordHistory(track: Track, listenedSeconds = 30): Promise<void> {
  await upsertTrack(track);
  await db.history.add({
    trackId: track.id,
    artist: track.artist,
    album: track.album,
    source: track.source,
    playedAt: Date.now(),
    listenedSeconds,
  });
}

export async function getRecentHistory(limit = 50): Promise<Array<{ track: Track; entry: HistoryRecord }>> {
  const entries = await db.history.orderBy('playedAt').reverse().limit(limit).toArray();
  const tracks = await db.tracks.bulkGet(entries.map((e) => e.trackId));
  const result: Array<{ track: Track; entry: HistoryRecord }> = [];
  entries.forEach((entry, i) => {
    const track = tracks[i];
    if (track) result.push({ track, entry });
  });
  return result;
}

export interface ReplayStats {
  totalPlays: number;
  totalMinutes: number;
  topTracks: Array<{ track: Track; plays: number }>;
  topArtists: Array<{ artist: string; plays: number; minutes: number }>;
  topAlbums: Array<{ album: string; artist: string; plays: number; artwork?: string }>;
  peakHour: number;
  streakDays: number;
  timeOfDayLabel: string;
}

export async function getReplayStats(): Promise<ReplayStats> {
  const entries = await db.history.toArray();
  const trackCounts = new Map<string, number>();
  const artistStats = new Map<string, { plays: number; seconds: number }>();
  const albumStats = new Map<string, { artist: string; plays: number; trackId: string }>();
  const hourBuckets = new Array<number>(24).fill(0);
  const days = new Set<string>();
  let totalSeconds = 0;

  for (const e of entries) {
    trackCounts.set(e.trackId, (trackCounts.get(e.trackId) ?? 0) + 1);
    const prevArtist = artistStats.get(e.artist) ?? { plays: 0, seconds: 0 };
    artistStats.set(e.artist, {
      plays: prevArtist.plays + 1,
      seconds: prevArtist.seconds + e.listenedSeconds,
    });
    if (e.album) {
      const key = `${e.album}::${e.artist}`;
      const prevAlb = albumStats.get(key) ?? { artist: e.artist, plays: 0, trackId: e.trackId };
      albumStats.set(key, { ...prevAlb, plays: prevAlb.plays + 1 });
    }
    const d = new Date(e.playedAt);
    hourBuckets[d.getHours()] = (hourBuckets[d.getHours()] ?? 0) + 1;
    days.add(d.toISOString().slice(0, 10));
    totalSeconds += e.listenedSeconds;
  }

  const sortedTrackIds = [...trackCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  const trackObjects = await db.tracks.bulkGet(sortedTrackIds.map(([id]) => id));
  const topTracks = sortedTrackIds
    .map(([, plays], i) => {
      const t = trackObjects[i];
      return t ? { track: t, plays } : null;
    })
    .filter((x): x is { track: Track; plays: number } => Boolean(x));

  const topArtists = [...artistStats.entries()]
    .map(([artist, s]) => ({
      artist,
      plays: s.plays,
      minutes: Math.round(s.seconds / 60),
    }))
    .sort((a, b) => b.plays - a.plays)
    .slice(0, 10);

  const albumEntries = [...albumStats.entries()]
    .sort((a, b) => b[1].plays - a[1].plays)
    .slice(0, 8);
  const albumSampleTracks = await db.tracks.bulkGet(albumEntries.map(([, v]) => v.trackId));
  const topAlbums = albumEntries.map(([key, v], i) => ({
    album: key.split('::')[0] ?? 'Unknown Album',
    artist: v.artist,
    plays: v.plays,
    artwork: albumSampleTracks[i]?.artwork,
  }));

  let peakHour = 20;
  let peakVal = -1;
  hourBuckets.forEach((v, h) => {
    if (v > peakVal) {
      peakVal = v;
      peakHour = h;
    }
  });

  const timeOfDayLabel =
    peakHour < 6
      ? 'Late Night'
      : peakHour < 12
        ? 'Morning'
        : peakHour < 17
          ? 'Afternoon'
          : peakHour < 21
            ? 'Evening'
            : 'Night Owl';

  // Compute current consecutive day streak
  let streakDays = 0;
  const cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (days.has(key)) {
      streakDays++;
      cursor.setDate(cursor.getDate() - 1);
    } else if (i === 0) {
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }

  return {
    totalPlays: entries.length,
    totalMinutes: Math.round(totalSeconds / 60),
    topTracks,
    topArtists,
    topAlbums,
    peakHour,
    streakDays,
    timeOfDayLabel,
  };
}

export interface DailyMix {
  id: string;
  title: string;
  subtitle: string;
  tracks: Track[];
}

export async function generateDailyMixes(): Promise<DailyMix[]> {
  const entries = await db.history.orderBy('playedAt').reverse().limit(400).toArray();
  const allTracks = await db.tracks.toArray();
  if (allTracks.length === 0) return [];

  const counts = new Map<string, number>();
  const artistTracks = new Map<string, Track[]>();
  const trackMap = new Map(allTracks.map((t) => [t.id, t]));

  for (const e of entries) {
    counts.set(e.trackId, (counts.get(e.trackId) ?? 0) + 1);
    const t = trackMap.get(e.trackId);
    if (t) {
      const list = artistTracks.get(t.artist) ?? [];
      if (!list.some((x) => x.id === t.id)) list.push(t);
      artistTracks.set(t.artist, list);
    }
  }

  const mixes: DailyMix[] = [];

  // Top-3 artists mixes
  const topArtists = [...artistTracks.entries()]
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 3);
  topArtists.forEach(([artist, tracks], idx) => {
    mixes.push({
      id: `mix-artist-${idx}`,
      title: `Mix ${idx + 1}: ${artist}`,
      subtitle: 'Built from your listening history',
      tracks: tracks.slice(0, 20),
    });
  });

  // On repeat
  const onRepeat = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([id]) => trackMap.get(id))
    .filter((t): t is Track => Boolean(t))
    .slice(0, 20);
  if (onRepeat.length > 0) {
    mixes.push({
      id: 'mix-on-repeat',
      title: 'On Repeat',
      subtitle: 'Your most played tracks recently',
      tracks: onRepeat,
    });
  }

  // Rediscover (tracks in library not played in last 7 days)
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentIds = new Set(entries.filter((e) => e.playedAt > weekAgo).map((e) => e.trackId));
  const rediscover = allTracks.filter((t) => !recentIds.has(t.id)).slice(0, 20);
  if (rediscover.length > 0) {
    mixes.push({
      id: 'mix-rediscover',
      title: 'Rediscover',
      subtitle: 'Tracks waiting in your library',
      tracks: rediscover,
    });
  }

  // Time-of-day mix
  const hour = new Date().getHours();
  const tod =
    hour < 12 ? 'Morning Focus' : hour < 18 ? 'Afternoon Drift' : 'Midnight Horizon';
  mixes.push({
    id: 'mix-tod',
    title: tod,
    subtitle: 'Curated on-device for this hour',
    tracks: allTracks.slice(0, 20),
  });

  return mixes;
}

export async function savePlaybackSession(
  state: Omit<SessionStateRecord, 'key' | 'updatedAt'>,
): Promise<void> {
  await db.session.put({
    key: 'playback',
    ...state,
    updatedAt: Date.now(),
  });
}

export async function loadPlaybackSession(): Promise<{
  tracks: Track[];
  currentIndex: number;
  position: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
} | null> {
  const session = await db.session.get('playback');
  if (!session || session.queueTrackIds.length === 0) return null;
  const loaded = await db.tracks.bulkGet(session.queueTrackIds);
  const tracks = loaded.filter((t): t is Track => Boolean(t));
  if (tracks.length === 0) return null;
  return {
    tracks,
    currentIndex: Math.min(session.currentIndex, tracks.length - 1),
    position: session.position,
    shuffle: session.shuffle,
    repeat: session.repeat,
  };
}

export async function addRecentSearch(query: string): Promise<void> {
  const clean = query.trim();
  if (!clean) return;
  const existing = await db.recentSearches.where('query').equals(clean).toArray();
  for (const item of existing) {
    if (item.id !== undefined) await db.recentSearches.delete(item.id);
  }
  await db.recentSearches.add({ query: clean, searchedAt: Date.now() });
}

export async function getRecentSearches(limit = 10): Promise<string[]> {
  const rows = await db.recentSearches.orderBy('searchedAt').reverse().limit(limit).toArray();
  return rows.map((r) => r.query);
}

export async function clearRecentSearches(): Promise<void> {
  await db.recentSearches.clear();
}

// [prefs-patch] User Preferences Repository
import type { UserPrefsRecord, ArtistImageCacheRecord } from './db';

export async function getUserPrefs(): Promise<UserPrefsRecord | undefined> {
  return db.userPrefs.get('main');
}

export async function saveUserPrefs(prefs: Omit<UserPrefsRecord, 'updatedAt'>): Promise<void> {
  await db.userPrefs.put({
    ...prefs,
    updatedAt: Date.now(),
  });
}

export async function clearUserPrefs(): Promise<void> {
  await db.userPrefs.delete('main');
}

export async function getArtistImage(artistId: string): Promise<string | undefined> {
  const cached = await db.artistImageCache.get(artistId);
  if (!cached) return undefined;
  // Cache for 30 days
  const age = Date.now() - cached.cachedAt;
  if (age > 30 * 24 * 60 * 60 * 1000) {
    await db.artistImageCache.delete(artistId);
    return undefined;
  }
  return cached.imageUrl;
}

export async function cacheArtistImage(
  artistId: string,
  imageUrl: string,
  attribution?: string,
): Promise<void> {
  await db.artistImageCache.put({
    artistId,
    imageUrl,
    attribution,
    cachedAt: Date.now(),
  });
}
