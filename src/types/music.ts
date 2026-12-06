export type SourceId =
  | 'internetArchive'
  | 'jamendo'
  | 'audius'
  | 'musopen'
  | 'local'
  | 'subsonic'
  | 'radioBrowser'
  // [yt-patch] Official YouTube Data API + IFrame Embed provider
  | 'youtube';

export type QualityTier = 'max' | 'high' | 'dataSaver';

export type ResolutionBadge = 'Lossless' | 'Hi-Res' | 'Lossy';

export interface TrackLicense {
  name: string;
  url?: string;
  attribution: string;
  sourceUrl?: string;
}

export interface StreamInfo {
  url: string;
  codec: string;
  bitrate?: number; // kbps
  sampleRate?: number; // Hz
  bitDepth?: number; // bits
  lossless: boolean;
  license: TrackLicense;
  attribution: string;
  container?: string;
}

export interface Track {
  id: string; // globally unique, e.g. "ia:identifier:file" or "local:..."
  source: SourceId;
  sourceTrackId: string;
  title: string;
  artist: string;
  album?: string;
  albumId?: string;
  artistId?: string;
  duration: number; // seconds
  artwork?: string;
  genre?: string;
  tags?: string[];
  year?: number;
  trackNumber?: number;
  isLive?: boolean;
  codec?: string;
  bitrate?: number;
  sampleRate?: number;
  bitDepth?: number;
  lossless?: boolean;
  license: TrackLicense;
  replayGainDb?: number;
  lufs?: number;
  streamUrl?: string; // optional direct url for local/radio
  localFileKey?: string;
  // [yt-patch] Official embed metadata flags
  drmFlags?: {
    driverId: 'youtube';
    externalUrl: string;
    brand: 'youtube';
    embeddedOnly: true;
  };
}

export interface Album {
  id: string;
  source: SourceId;
  title: string;
  artist: string;
  artwork?: string;
  year?: number;
  genre?: string;
  trackCount?: number;
  license?: TrackLicense;
  tracks?: Track[];
}

export interface Artist {
  id: string;
  source: SourceId;
  name: string;
  artwork?: string;
  bio?: string;
  genres?: string[];
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
  artwork?: string;
  isSystem?: boolean;
}

export interface BrowseSection {
  id: string;
  title: string;
  subtitle?: string;
  tracks: Track[];
  albums?: Album[];
}

export interface SearchResults {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  radio: Track[];
}

export interface RadioStation {
  id: string;
  name: string;
  url: string;
  homepage?: string;
  favicon?: string;
  country?: string;
  countryCode?: string;
  tags?: string[];
  codec?: string;
  bitrate?: number;
  votes?: number;
}

export interface PodcastFeed {
  id: string;
  title: string;
  author: string;
  description: string;
  artwork?: string;
  feedUrl: string;
  subscribedAt?: number;
}

export interface PodcastEpisode {
  id: string;
  feedId: string;
  title: string;
  description?: string;
  audioUrl: string;
  duration: number;
  publishedAt: number;
  artwork?: string;
  position?: number;
  played?: boolean;
}

export interface LyricLine {
  time: number; // seconds
  text: string;
  words?: Array<{ time: number; text: string }>;
}

export interface LyricsData {
  trackId: string;
  synced: LyricLine[];
  plain?: string;
  offsetSeconds: number;
  source: 'lrclib' | 'embedded' | 'manual';
  fetchedAt: number;
}

export interface SignalPathInfo {
  source: SourceId | 'none';
  codec: string;
  container: string;
  bitrate?: number;
  bitDepth?: number;
  sourceSampleRate?: number;
  contextSampleRate: number;
  lossless: boolean;
  badge: ResolutionBadge;
  activeDspStages: string[];
  outputDevice: string;
  resamplingActive: boolean;
  // [yt-patch] SDK-driven embed flag
  embeddedOnly?: boolean;
  note?: string;
}
