// [prefs-patch] Search enhancement for Indian language music
// Unicode normalization, transliteration variants, and query expansion

import { ARTIST_SEEDS } from '../config/artists';

/**
 * Normalize Unicode string to NFC form and clean whitespace
 */
export function normalizeQuery(query: string): string {
  return query
    .normalize('NFC') // Canonical composition
    .trim()
    .replace(/\s+/g, ' '); // Collapse multiple spaces
}

/**
 * Generate transliteration variants for common Indian artist/song names
 * Returns array of search terms to try
 */
export function generateTransliterationVariants(query: string): string[] {
  const normalized = normalizeQuery(query);
  const variants: string[] = [normalized];

  // Common transliteration mappings (Hindi/Urdu → English variations)
  const translitMap: Record<string, string[]> = {
    // Names with common spelling variations
    arijit: ['arijeet', 'arijit', 'अरिजीत'],
    rahman: ['rehman', 'rahmaan', 'रहमान', 'ரஹ்மான்', 'రహ్మాన్'],
    shreya: ['shriya', 'shreeya', 'श्रेया'],
    kishore: ['kishor', 'kishōr', 'किशोर'],
    rafi: ['raafi', 'rafee', 'रफ़ी'],
    sonu: ['soonu', 'सोनू'],
    atif: ['adeef', 'aatif', 'عاطف'],
    diljit: ['diljeet', 'ਦਿਲਜੀਤ'],
    sid: ['sidd', 'siddharth', 'సిద్'],
    // Common words in titles
    pyar: ['pyaar', 'प्यार'],
    dil: ['दिल'],
    ishq: ['इश्क़', 'عشق'],
    prem: ['प्रेम'],
    tum: ['तुम'],
    // Language names
    hindi: ['हिन्दी', 'हिंदी'],
    telugu: ['తెలుగు'],
    tamil: ['தமிழ்'],
    punjabi: ['ਪੰਜਾਬੀ'],
  };

  const lowerQuery = normalized.toLowerCase();

  // Check if query contains any known terms and add variants
  for (const [base, alternates] of Object.entries(translitMap)) {
    if (lowerQuery.includes(base)) {
      alternates.forEach((alt) => {
        const variant = normalized.replace(new RegExp(base, 'gi'), alt);
        if (!variants.includes(variant)) {
          variants.push(variant);
        }
      });
    }
  }

  // If query contains only Devanagari/Telugu/Tamil/etc, keep it as-is but limit expansions
  const hasIndicScript = /[\u0900-\u097F\u0C00-\u0C7F\u0B80-\u0BFF\u0A00-\u0A7F]/.test(normalized);
  if (hasIndicScript) {
    // Don't over-expand Indic script queries
    return variants.slice(0, 2);
  }

  // Limit variants to prevent query explosion
  return variants.slice(0, 3);
}

/**
 * Check if text contains Indic script characters (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gurmukhi, Gujarati, Odia)
 */
export function hasIndicScript(text: string): boolean {
  return /[\u0900-\u097F\u0980-\u09FF\u0A00-\u0A7F\u0A80-\u0AFF\u0B00-\u0B7F\u0B80-\u0BFF\u0C00-\u0C7F\u0C80-\u0CFF\u0D00-\u0D7F]/.test(
    text,
  );
}

/**
 * Expand query using artist seed aliases & native names
 */
export function expandArtistAliases(query: string): string[] {
  const normalized = normalizeQuery(query);
  const lower = normalized.toLowerCase();
  const expanded = new Set<string>([normalized]);

  for (const seed of ARTIST_SEEDS) {
    const names = [seed.name, ...seed.aliases, ...(seed.nativeName ? [seed.nativeName] : [])];
    if (names.some((n) => n.toLowerCase() === lower || lower.includes(n.toLowerCase()))) {
      expanded.add(seed.name);
      if (seed.nativeName) expanded.add(seed.nativeName);
      seed.aliases.slice(0, 2).forEach((a) => expanded.add(a));
      break;
    }
  }

  return Array.from(expanded).slice(0, 4);
}

/**
 * Expand query with artist aliases from config
 */
export function expandQueryWithAliases(
  query: string,
  artistAliasMap: Map<string, string[]>,
): string[] {
  const normalized = normalizeQuery(query);
  const expanded = [normalized];
  const lowerQuery = normalized.toLowerCase();

  for (const [name, aliases] of artistAliasMap.entries()) {
    if (lowerQuery.includes(name.toLowerCase())) {
      aliases.forEach((alias) => {
        const variant = normalized.replace(new RegExp(name, 'gi'), alias);
        if (!expanded.includes(variant)) {
          expanded.push(variant);
        }
      });
      break; // Only expand once per query
    }
  }

  return expanded.slice(0, 3);
}

/**
 * Remove diacritics for fuzzy matching (fallback strategy)
 */
export function removeDiacritics(str: string): string {
  return str
    .normalize('NFD') // Decompose
    .replace(/[\u0300-\u036f]/g, '') // Remove combining diacriticals
    .normalize('NFC'); // Recompose
}

/**
 * Check if query is likely searching for Indian language content
 */
export function isIndicLanguageQuery(query: string): boolean {
  // Check for Indic scripts
  if (/[\u0900-\u097F\u0C00-\u0C7F\u0B80-\u0BFF\u0A00-\u0A7F\u0C80-\u0CFF\u0D00-\u0D7F]/.test(query)) {
    return true;
  }

  // Check for common keywords
  const keywords = [
    'hindi',
    'telugu',
    'tamil',
    'kannada',
    'malayalam',
    'bengali',
    'marathi',
    'punjabi',
    'bollywood',
    'tollywood',
    'kollywood',
    'bhangra',
    'ghazal',
    'qawwali',
    'devotional',
    'bhajan',
  ];

  const lowerQuery = query.toLowerCase();
  return keywords.some((kw) => lowerQuery.includes(kw));
}

/**
 * Build artist alias map from config for query expansion
 */
export function buildArtistAliasMap(
  artists: Array<{ name: string; nativeName?: string; aliases: string[] }>,
): Map<string, string[]> {
  const map = new Map<string, string[]>();

  for (const artist of artists) {
    const allAliases = [...artist.aliases];
    if (artist.nativeName && artist.nativeName !== artist.name) {
      allAliases.push(artist.nativeName);
    }
    map.set(artist.name, allAliases);
  }

  return map;
}
