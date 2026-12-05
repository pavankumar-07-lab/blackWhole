import type {
  Album,
  Artist,
  BrowseSection,
  QualityTier,
  SourceId,
  StreamInfo,
  Track,
} from '../types/music';

export interface ProviderSearchResult {
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
}

export interface SourceProvider {
  readonly id: SourceId;
  readonly name: string;
  readonly description: string;
  isAvailable(): boolean;
  search(query: string, signal?: AbortSignal): Promise<ProviderSearchResult>;
  browse(section: string, signal?: AbortSignal): Promise<BrowseSection>;
  getTrack(id: string, signal?: AbortSignal): Promise<Track | null>;
  getStream(id: string, quality: QualityTier, signal?: AbortSignal): Promise<StreamInfo>;
  // [prefs-patch] Optional methods for preference-aware search (providers can return empty results)
  searchByArtist?(artistName: string, signal?: AbortSignal): Promise<Track[]>;
  browseByLanguage?(languageCode: string, signal?: AbortSignal): Promise<Track[]>;
}
