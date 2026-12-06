import Dexie, { type Table } from 'dexie';
import type {
  LyricsData,
  Playlist,
  PodcastEpisode,
  PodcastFeed,
  QualityTier,
  SourceId,
  Track,
} from '../types/music';

export interface LikeRecord {
  trackId: string;
  addedAt: number;
}

export interface SavedCollectionRecord {
  id: string;
  type: 'album' | 'artist' | 'playlist';
  source: SourceId;
  title: string;
  subtitle?: string;
  artwork?: string;
  savedAt: number;
}

export interface HistoryRecord {
  id?: number;
  trackId: string;
  artist: string;
  album?: string;
  source: SourceId;
  playedAt: number;
  listenedSeconds: number;
}

export interface LufsCacheRecord {
  trackId: string;
  integratedLufs: number;
  gainDb: number;
  measuredAt: number;
}

export interface DownloadRecord {
  trackId: string;
  quality: QualityTier;
  sizeBytes: number;
  mimeType: string;
  cacheUrl: string;
  downloadedAt: number;
}

export interface LocalHandleRecord {
  id: string;
  name: string;
  kind: 'file' | 'directory';
  handle: FileSystemHandle;
  addedAt: number;
}

export interface PendingScrobbleRecord {
  id?: number;
  trackId: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  timestamp: number;
  provider: 'listenbrainz' | 'lastfm';
  synced: number; // 0 or 1
}

export interface RecentSearchRecord {
  id?: number;
  query: string;
  searchedAt: number;
}

export interface SettingRecord {
  key: string;
  value: unknown;
}

export interface SessionStateRecord {
  key: 'playback';
  queueTrackIds: string[];
  currentIndex: number;
  position: number;
  shuffle: boolean;
  repeat: 'off' | 'all' | 'one';
  updatedAt: number;
}

// [prefs-patch] New tables for user preferences and artist image cache
export interface UserPrefsRecord {
  id: 'main';
  languages: string[]; // language IDs from config
  artists: Array<{
    id: string;
    name: string;
    nativeName?: string;
    mbid?: string; // MusicBrainz ID
    languages: string[];
  }>;
  onboardingDone: boolean;
  onboardingVersion: number;
  updatedAt: number;
}

export interface ArtistImageCacheRecord {
  artistId: string; // artist name or mbid
  imageUrl: string;
  attribution?: string;
  cachedAt: number;
}

// [yt-patch] Additive YouTube search/video cache & daily quota tracking tables
export interface YouTubeCacheRecord {
  cacheKey: string;
  tracks: Track[];
  cachedAt: number;
}

export interface YouTubeQuotaRecord {
  dateKey: string; // YYYY-MM-DD (America/Los_Angeles PT)
  unitsUsed: number;
  searchCalls: number;
  videoCalls: number;
  updatedAt: number;
}

export class BlackwholeDB extends Dexie {
  tracks!: Table<Track, string>;
  likes!: Table<LikeRecord, string>;
  savedCollections!: Table<SavedCollectionRecord, string>;
  playlists!: Table<Playlist, string>;
  history!: Table<HistoryRecord, number>;
  lyrics!: Table<LyricsData, string>;
  lufsCache!: Table<LufsCacheRecord, string>;
  downloads!: Table<DownloadRecord, string>;
  localHandles!: Table<LocalHandleRecord, string>;
  podcastFeeds!: Table<PodcastFeed, string>;
  podcastEpisodes!: Table<PodcastEpisode, string>;
  pendingScrobbles!: Table<PendingScrobbleRecord, number>;
  recentSearches!: Table<RecentSearchRecord, number>;
  settings!: Table<SettingRecord, string>;
  session!: Table<SessionStateRecord, string>;
  // [prefs-patch] New tables for preferences feature
  userPrefs!: Table<UserPrefsRecord, string>;
  artistImageCache!: Table<ArtistImageCacheRecord, string>;
  // [yt-patch] YouTube Data API cache & quota tables
  youtubeCache!: Table<YouTubeCacheRecord, string>;
  youtubeQuota!: Table<YouTubeQuotaRecord, string>;

  constructor(name = 'BlackwholeDB') {
    super(name);
    this.version(1).stores({
      tracks: '&id, source, title, artist, album, genre, duration',
      likes: '&trackId, addedAt',
      savedCollections: '&id, type, source, title, savedAt',
      playlists: '&id, name, updatedAt',
      history: '++id, trackId, playedAt, artist, source',
      lyrics: '&trackId, fetchedAt',
      lufsCache: '&trackId, measuredAt',
      downloads: '&trackId, quality, downloadedAt',
      localHandles: '&id, name, kind, addedAt',
      podcastFeeds: '&id, title, subscribedAt',
      podcastEpisodes: '&id, feedId, publishedAt, played',
      pendingScrobbles: '++id, trackId, timestamp, provider, synced',
      recentSearches: '++id, query, searchedAt',
      settings: '&key',
      session: '&key',
    });
    // [prefs-patch] Version 2: Add userPrefs and artistImageCache tables (non-destructive)
    this.version(2).stores({
      tracks: '&id, source, title, artist, album, genre, duration',
      likes: '&trackId, addedAt',
      savedCollections: '&id, type, source, title, savedAt',
      playlists: '&id, name, updatedAt',
      history: '++id, trackId, playedAt, artist, source',
      lyrics: '&trackId, fetchedAt',
      lufsCache: '&trackId, measuredAt',
      downloads: '&trackId, quality, downloadedAt',
      localHandles: '&id, name, kind, addedAt',
      podcastFeeds: '&id, title, subscribedAt',
      podcastEpisodes: '&id, feedId, publishedAt, played',
      pendingScrobbles: '++id, trackId, timestamp, provider, synced',
      recentSearches: '++id, query, searchedAt',
      settings: '&key',
      session: '&key',
      userPrefs: '&id, updatedAt',
      artistImageCache: '&artistId, cachedAt',
    });
    // [yt-patch] Version 3: Add youtubeCache and youtubeQuota tables (non-destructive)
    this.version(3).stores({
      tracks: '&id, source, title, artist, album, genre, duration',
      likes: '&trackId, addedAt',
      savedCollections: '&id, type, source, title, savedAt',
      playlists: '&id, name, updatedAt',
      history: '++id, trackId, playedAt, artist, source',
      lyrics: '&trackId, fetchedAt',
      lufsCache: '&trackId, measuredAt',
      downloads: '&trackId, quality, downloadedAt',
      localHandles: '&id, name, kind, addedAt',
      podcastFeeds: '&id, title, subscribedAt',
      podcastEpisodes: '&id, feedId, publishedAt, played',
      pendingScrobbles: '++id, trackId, timestamp, provider, synced',
      recentSearches: '++id, query, searchedAt',
      settings: '&key',
      session: '&key',
      userPrefs: '&id, updatedAt',
      artistImageCache: '&artistId, cachedAt',
      youtubeCache: '&cacheKey, cachedAt',
      youtubeQuota: '&dateKey, updatedAt',
    });
  }
}

export const db = new BlackwholeDB();
