// [prefs-patch] Preference-based ranking and recommendation engine
// Pure, unit-testable scoring logic that combines user preferences with behavioral signals

import type { Track } from '../../../types/music';
import type { UserPrefsRecord } from '../../../data/db';

export interface RankerInput {
  userPrefs: UserPrefsRecord | null;
  likedTrackIds?: Set<string>;
  recentTrackIds?: Set<string>; // Last 100 plays for diversity penalty
  playCountMap?: Map<string, number>; // Artist play counts for behavioral boost
}

export interface RankedTrack {
  track: Track;
  score: number;
  reasons: string[]; // Explanation for transparency
}

const WEIGHTS = {
  ARTIST_EXACT_MATCH: 10,
  ARTIST_NATIVE_NAME_MATCH: 8,
  ARTIST_ALIAS_MATCH: 6,
  ARTIST_FEAT_CREDIT: 3,
  LANGUAGE_TAG_MATCH: 5,
  GENRE_AFFINITY: 2,
  BEHAVIORAL_BOOST: 4,
  LIKED_TRACK: 15,
  RECENCY_PENALTY: -2, // Played in last 100
  EXPLORATION_BONUS: 1, // For cold start diversity
};

/**
 * Score a single track based on user preferences and listening history
 */
export function scoreTrack(track: Track, input: RankerInput): RankedTrack {
  let score = 0;
  const reasons: string[] = [];

  // If no prefs, give small exploration bonus for diversity
  if (!input.userPrefs || input.userPrefs.languages.length === 0) {
    score += WEIGHTS.EXPLORATION_BONUS;
    reasons.push('Exploration');
  }

  // Artist matching (exact, native name, aliases, featured credits)
  if (input.userPrefs && input.userPrefs.artists.length > 0) {
    const artistLower = track.artist.toLowerCase();
    
    for (const prefArtist of input.userPrefs.artists) {
      // Exact name match
      if (artistLower.includes(prefArtist.name.toLowerCase())) {
        score += WEIGHTS.ARTIST_EXACT_MATCH;
        reasons.push(`Artist: ${prefArtist.name}`);
        break; // Only count once per track
      }
      
      // Native name match
      if (prefArtist.nativeName && artistLower.includes(prefArtist.nativeName.toLowerCase())) {
        score += WEIGHTS.ARTIST_NATIVE_NAME_MATCH;
        reasons.push(`Artist: ${prefArtist.name}`);
        break;
      }
      
      // Check if artist is in featured credits (e.g., "Song Title (feat. Artist)")
      const featPattern = new RegExp(`\\(feat\\.?\\s+${escapeRegex(prefArtist.name)}`, 'i');
      if (featPattern.test(track.title)) {
        score += WEIGHTS.ARTIST_FEAT_CREDIT;
        reasons.push(`Featured: ${prefArtist.name}`);
        break;
      }
    }
  }

  // Language/Tag matching
  if (input.userPrefs && input.userPrefs.languages.length > 0) {
    const trackTags = (track.tags ?? []).map((t) => t.toLowerCase());
    const trackGenre = track.genre?.toLowerCase() ?? '';
    
    for (const langId of input.userPrefs.languages) {
      if (trackTags.includes(langId) || trackGenre.includes(langId)) {
        score += WEIGHTS.LANGUAGE_TAG_MATCH;
        reasons.push(`Language: ${langId}`);
        break; // Only count once
      }
    }
  }

  // Genre affinity (secondary signal)
  if (track.genre && input.userPrefs) {
    const genreLower = track.genre.toLowerCase();
    // Boost if genre matches language keywords
    for (const langId of input.userPrefs.languages) {
      if (genreLower.includes(langId)) {
        score += WEIGHTS.GENRE_AFFINITY;
        reasons.push('Genre match');
        break;
      }
    }
  }

  // Behavioral boost (artist play count)
  if (input.playCountMap) {
    const artistLower = track.artist.toLowerCase();
    for (const [artist, count] of input.playCountMap.entries()) {
      if (artistLower.includes(artist.toLowerCase())) {
        const boost = Math.min(WEIGHTS.BEHAVIORAL_BOOST * Math.log(count + 1), WEIGHTS.BEHAVIORAL_BOOST * 3);
        score += boost;
        reasons.push('Previously played');
        break;
      }
    }
  }

  // Liked track bonus
  if (input.likedTrackIds?.has(track.id)) {
    score += WEIGHTS.LIKED_TRACK;
    reasons.push('Liked');
  }

  // Recency penalty (avoid showing same tracks repeatedly)
  if (input.recentTrackIds?.has(track.id)) {
    score += WEIGHTS.RECENCY_PENALTY;
    reasons.push('Recently played');
  }

  return {
    track,
    score,
    reasons: reasons.length > 0 ? reasons : ['Available'],
  };
}

/**
 * Rank a list of candidate tracks and return top N
 */
export function rankTracks(
  candidates: Track[],
  input: RankerInput,
  limit: number = 20,
): RankedTrack[] {
  const scored = candidates.map((track) => scoreTrack(track, input));
  
  // Sort by score descending, then by title for stability
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.track.title.localeCompare(b.track.title);
  });

  return scored.slice(0, limit);
}

/**
 * Mix top-ranked tracks with exploration candidates (15% exploration share)
 */
export function rankWithDiversity(
  candidates: Track[],
  input: RankerInput,
  limit: number = 20,
): Track[] {
  const ranked = rankTracks(candidates, input, limit * 2);
  
  // Take top 85% by score
  const topCount = Math.ceil(limit * 0.85);
  const top = ranked.slice(0, topCount);
  
  // Add 15% exploration from lower-scored but varied tracks
  const exploration = ranked.slice(topCount, limit);
  
  // Interleave for better UX
  const result: Track[] = [];
  for (let i = 0; i < limit; i++) {
    if (i < top.length) result.push(top[i]!.track);
    if (i < exploration.length && result.length < limit) {
      result.push(exploration[i]!.track);
    }
  }
  
  return result.slice(0, limit);
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Get explanation for why a track was recommended
 */
export function explainTrackRecommendation(track: Track, input: RankerInput): string {
  const scored = scoreTrack(track, input);
  if (scored.reasons.length === 0) return 'Available from your sources';
  return scored.reasons.join(', ');
}
