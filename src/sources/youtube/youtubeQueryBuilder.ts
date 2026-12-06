// [yt-patch] Query builder and channel/duration scorer for Indian & general music on YouTube
import type { UserPrefsRecord } from '../../data/db';
import { getLanguagesByIds } from '../../features/prefs/config/languages';
import {
  expandArtistAliases,
  generateTransliterationVariants,
  normalizeQuery,
} from '../../features/prefs/search/searchEnhancer';

export interface YouTubeRankableItem {
  title: string;
  channelTitle: string;
  durationSeconds: number;
}

const OFFICIAL_CHANNEL_TERMS = [
  'records',
  'music',
  'audio',
  'lyrical',
  'vevo',
  't-series',
  'sony',
  'saregama',
  'aditya',
  'lahari',
  'zee',
  'tips',
  'think music',
];

const DEPRIORITIZE_TERMS = ['reaction', 'cover', 'remix', 'live', 'karaoke', 'instrumental cover'];

export function buildYouTubeSearchQueries(
  rawQuery: string,
  prefs?: UserPrefsRecord | null,
): string[] {
  const base = normalizeQuery(rawQuery);
  if (!base) return [];

  const lower = base.toLowerCase();
  const candidates: string[] = [base];
  const extras: string[] = [];

  if (!/\b(song|songs|audio|music|track)\b/i.test(lower)) {
    extras.push(`${base} song`);
  }

  if (prefs?.languages?.length) {
    const langs = getLanguagesByIds(prefs.languages);
    const primaryLang = langs[0];
    if (primaryLang && !lower.includes(primaryLang.label.toLowerCase())) {
      extras.push(`${base} ${primaryLang.label} movie song`);
    }
  }

  // Check if query matches a preferred artist or alias
  if (prefs?.artists?.length) {
    const matchedArtist = prefs.artists.find(
      (a) =>
        lower.includes(a.name.toLowerCase()) ||
        (a.nativeName && base.includes(a.nativeName)),
    );
    if (matchedArtist) {
      extras.push(`${matchedArtist.name} songs`);
    }
  }

  // Add transliteration / Indic script variants
  const variants = generateTransliterationVariants(base);
  for (const v of variants) {
    if (v !== base) extras.push(v);
  }
  const aliasExpansions = expandArtistAliases(base);
  for (const a of aliasExpansions) {
    if (a !== base) extras.push(a);
  }

  // Cap at 3 extra queries (total max 4)
  for (const q of extras) {
    const norm = normalizeQuery(q);
    if (norm && !candidates.some((c) => c.toLowerCase() === norm.toLowerCase())) {
      candidates.push(norm);
    }
    if (candidates.length >= 4) break;
  }

  return candidates;
}

export function scoreYouTubeResult(
  item: YouTubeRankableItem,
  query: string,
  prefs?: UserPrefsRecord | null,
): number {
  let score = 0;
  const titleLower = item.title.toLowerCase();
  const channelLower = item.channelTitle.toLowerCase();
  const queryLower = query.toLowerCase();

  // Boost official music/label channels
  if (OFFICIAL_CHANNEL_TERMS.some((term) => channelLower.includes(term))) {
    score += 30;
  }

  // Boost if channel matches query artist or preferred artist
  if (queryLower.split(/\s+/).some((tok) => tok.length > 2 && channelLower.includes(tok))) {
    score += 20;
  }
  if (prefs?.artists?.some((a) => channelLower.includes(a.name.toLowerCase()))) {
    score += 25;
  }

  // Boost reasonable single-song length (90s to 8m)
  if (item.durationSeconds >= 90 && item.durationSeconds <= 480) {
    score += 15;
  }

  // De-prioritize reactions, covers, remixes, live, and >10min compilations unless requested
  for (const term of DEPRIORITIZE_TERMS) {
    if (titleLower.includes(term) && !queryLower.includes(term)) {
      score -= 35;
    }
  }

  if (
    item.durationSeconds > 600 &&
    !/(jukebox|compilation|album|mix|medley|live|concert)/i.test(queryLower)
  ) {
    score -= 40;
  }

  return score;
}
