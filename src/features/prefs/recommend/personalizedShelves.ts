// [prefs-patch] Functions to generate personalized shelves for HomePage
import type { BrowseSection, Track } from '../../../types/music';
import type { UserPrefsRecord } from '../../../data/db';
import { getLanguageById } from '../config/languages';
import { browseByLanguageAllSources, searchByArtistAllSources } from '../../../sources/registry';
import { radioBrowserProvider } from '../../../sources/radioBrowser';
import { db } from '../../../data/db';
import { rankWithDiversity, type RankerInput } from './PreferenceRanker';
import { PREFS_STRINGS } from '../config/strings';

/**
 * Generate personalized shelves based on user preferences
 * Returns sections to insert into HomePage
 */
export async function generatePersonalizedShelves(
  prefs: UserPrefsRecord | null,
  signal?: AbortSignal,
): Promise<BrowseSection[]> {
  if (!prefs || (prefs.languages.length === 0 && prefs.artists.length === 0)) {
    return [];
  }

  const sections: BrowseSection[] = [];

  // Build ranker input from listening history
  const rankerInput = await buildRankerInput(prefs);

  // 1. Radio by language (max 3 languages, most important for Indian music)
  const radioShelves = await generateRadioByLanguageShelves(prefs, signal);
  sections.push(...radioShelves.slice(0, 3));

  // 2. Artist picks (top 2 artists with most content)
  const artistShelves = await generateArtistShelves(prefs, rankerInput, signal);
  sections.push(...artistShelves.slice(0, 2));

  // 3. Free & independent by language (top 2 languages)
  const indieShelves = await generateIndieByLanguageShelves(prefs, rankerInput, signal);
  sections.push(...indieShelves.slice(0, 2));

  // 4. From your own music (local + subsonic)
  const ownMusicShelf = await generateOwnMusicShelf(prefs, rankerInput, signal);
  if (ownMusicShelf) sections.push(ownMusicShelf);

  return sections.filter((s) => s.tracks.length > 0);
}

/**
 * Radio stations filtered by language (primary discovery route for Indian music)
 */
async function generateRadioByLanguageShelves(
  prefs: UserPrefsRecord,
  signal?: AbortSignal,
): Promise<BrowseSection[]> {
  const shelves: BrowseSection[] = [];

  for (const langId of prefs.languages.slice(0, 3)) {
    try {
      const lang = getLanguageById(langId);
      if (!lang?.radioBrowserLanguage) continue;

      const stations = await radioBrowserProvider.browseByLanguage!(
        lang.radioBrowserLanguage,
        signal,
      );

      if (stations.length > 0) {
        shelves.push({
          id: `prefs:radio:${langId}`,
          title: PREFS_STRINGS.home.radioShelfTitle(lang.label),
          subtitle: PREFS_STRINGS.home.radioShelfSubtitle,
          tracks: stations.slice(0, 12),
        });
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      console.warn(`[personalizedShelves] Radio fetch failed for ${langId}:`, err);
    }
  }

  return shelves;
}

/**
 * Tracks from user's favorite artists across all sources
 */
async function generateArtistShelves(
  prefs: UserPrefsRecord,
  rankerInput: RankerInput,
  signal?: AbortSignal,
): Promise<BrowseSection[]> {
  const shelves: BrowseSection[] = [];

  // Try each artist, sort by results count
  const artistResults: Array<{ artist: string; tracks: Track[] }> = [];

  for (const artist of prefs.artists.slice(0, 5)) {
    try {
      // Search by both English and native name
      const searchTerms = [artist.name];
      if (artist.nativeName && artist.nativeName !== artist.name) {
        searchTerms.push(artist.nativeName);
      }

      const allTracks: Track[] = [];
      for (const term of searchTerms) {
        const tracks = await searchByArtistAllSources(term, signal);
        allTracks.push(...tracks);
      }

      // Deduplicate by ID
      const seen = new Set<string>();
      const unique = allTracks.filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });

      if (unique.length > 0) {
        artistResults.push({ artist: artist.name, tracks: unique });
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      console.warn(`[personalizedShelves] Artist fetch failed for ${artist.name}:`, err);
    }
  }

  // Sort by track count, take top 2
  artistResults.sort((a, b) => b.tracks.length - a.tracks.length);

  for (const result of artistResults.slice(0, 2)) {
    const ranked = rankWithDiversity(result.tracks, rankerInput, 20);
    shelves.push({
      id: `prefs:artist:${result.artist}`,
      title: PREFS_STRINGS.home.artistShelfTitle(result.artist),
      subtitle: PREFS_STRINGS.home.artistShelfSubtitle,
      tracks: ranked,
    });
  }

  return shelves;
}

/**
 * Free & independent music in selected languages (Jamendo, Audius, Archive)
 */
async function generateIndieByLanguageShelves(
  prefs: UserPrefsRecord,
  rankerInput: RankerInput,
  signal?: AbortSignal,
): Promise<BrowseSection[]> {
  const shelves: BrowseSection[] = [];

  for (const langId of prefs.languages.slice(0, 2)) {
    try {
      const lang = getLanguageById(langId);
      if (!lang) continue;

      // Use tag keywords to query indie sources
      const allTracks: Track[] = [];
      for (const keyword of lang.tagKeywords.slice(0, 2)) {
        const tracks = await browseByLanguageAllSources(keyword, signal);
        allTracks.push(...tracks);
      }

      // Deduplicate
      const seen = new Set<string>();
      const unique = allTracks.filter((t) => {
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });

      if (unique.length > 0) {
        const ranked = rankWithDiversity(unique, rankerInput, 16);
        shelves.push({
          id: `prefs:indie:${langId}`,
          title: PREFS_STRINGS.home.indieShelfTitle(lang.label),
          subtitle: PREFS_STRINGS.home.indieShelfSubtitle,
          tracks: ranked,
        });
      }
    } catch (err) {
      if (signal?.aborted) throw err;
      console.warn(`[personalizedShelves] Indie fetch failed for ${langId}:`, err);
    }
  }

  return shelves;
}

/**
 * From user's own local files and Subsonic server
 */
async function generateOwnMusicShelf(
  prefs: UserPrefsRecord,
  rankerInput: RankerInput,
  signal?: AbortSignal,
): Promise<BrowseSection | null> {
  try {
    // Query local library for matching artists/languages
    const allLocal = await db.tracks.where('source').equals('local').toArray();
    const allSubsonic = await db.tracks.where('source').equals('subsonic').toArray();
    const ownTracks = [...allLocal, ...allSubsonic];

    if (ownTracks.length === 0) return null;

    // Filter by preferred artists and languages
    const matches = ownTracks.filter((track) => {
      const artistLower = track.artist.toLowerCase();
      const hasArtist = prefs.artists.some((a) =>
        artistLower.includes(a.name.toLowerCase()) ||
        (a.nativeName && artistLower.includes(a.nativeName.toLowerCase()))
      );

      const trackTags = (track.tags ?? []).map((t) => t.toLowerCase());
      const trackGenre = track.genre?.toLowerCase() ?? '';
      const hasLanguage = prefs.languages.some((langId) =>
        trackTags.includes(langId) || trackGenre.includes(langId)
      );

      return hasArtist || hasLanguage;
    });

    if (matches.length === 0) return null;

    const ranked = rankWithDiversity(matches, rankerInput, 20);
    return {
      id: 'prefs:own-music',
      title: PREFS_STRINGS.home.yourMusicShelfTitle,
      subtitle: PREFS_STRINGS.home.yourMusicShelfSubtitle,
      tracks: ranked,
    };
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn('[personalizedShelves] Own music fetch failed:', err);
    return null;
  }
}

/**
 * Build ranker input from user's listening history and likes
 */
async function buildRankerInput(prefs: UserPrefsRecord): Promise<RankerInput> {
  try {
    // Get liked tracks
    const likedKeys = await db.likes.toCollection().primaryKeys();
    const likedTrackIds = new Set(likedKeys);

    // Get recent 100 plays for recency penalty
    const recentHistory = await db.history
      .orderBy('playedAt')
      .reverse()
      .limit(100)
      .toArray();
    const recentTrackIds = new Set(recentHistory.map((h) => h.trackId));

    // Build artist play count map
    const allHistory = await db.history.orderBy('playedAt').reverse().limit(500).toArray();
    const playCountMap = new Map<string, number>();
    for (const entry of allHistory) {
      const count = playCountMap.get(entry.artist) ?? 0;
      playCountMap.set(entry.artist, count + 1);
    }

    return {
      userPrefs: prefs,
      likedTrackIds,
      recentTrackIds,
      playCountMap,
    };
  } catch (err) {
    console.warn('[personalizedShelves] Failed to build ranker input:', err);
    return {
      userPrefs: prefs,
    };
  }
}
