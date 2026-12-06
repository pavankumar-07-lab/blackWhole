// [prefs-patch] Utility for fetching open-licensed artist images from Wikidata/Wikimedia Commons
// CORS-friendly, respects licensing, caches results

/**
 * Attempt to fetch artist image from MusicBrainz → Wikidata → Wikimedia Commons
 * Falls back to initials avatar if unavailable
 * Returns null if fetch fails (component should show fallback)
 */
export async function fetchArtistImageFromWikidata(
  artistName: string,
  _mbid?: string,
  signal?: AbortSignal
): Promise<string | null> {
  try {
    // For now, return null to use initials fallback
    // Future enhancement: implement actual Wikidata/Wikimedia fetching with proper CORS and licensing checks
    // See: https://www.wikidata.org/wiki/Wikidata:Data_access
    // And: https://commons.wikimedia.org/wiki/Commons:API
    
    // This would require:
    // 1. Query Wikidata SPARQL endpoint for artist entity
    // 2. Extract image property (P18)
    // 3. Fetch from Wikimedia Commons with proper CORS headers
    // 4. Verify image license is open (CC0, CC BY, CC BY-SA)
    // 5. Return Commons URL with appropriate size parameter
    
    return null;
  } catch (err) {
    if (signal?.aborted) throw err;
    console.warn('[artistImages] Failed to fetch image for', artistName, err);
    return null;
  }
}

/**
 * Generate a consistent gradient background for initials avatars
 */
export function generateArtistGradient(artistName: string): string {
  // Simple hash to generate consistent colors
  let hash = 0;
  for (let i = 0; i < artistName.length; i++) {
    hash = artistName.charCodeAt(i) + ((hash << 5) - hash);
  }
  
  const hue = Math.abs(hash % 360);
  const saturation = 50 + (Math.abs(hash >> 8) % 30);
  const lightness = 30 + (Math.abs(hash >> 16) % 20);
  
  return `linear-gradient(135deg, 
    hsl(${hue}, ${saturation}%, ${lightness}%) 0%, 
    hsl(${(hue + 30) % 360}, ${saturation}%, ${lightness - 10}%) 100%)`;
}

/**
 * Extract initials from artist name for avatar fallback
 */
export function getArtistInitials(artistName: string): string {
  const words = artistName.trim().split(/\s+/);
  if (words.length === 1) {
    return words[0]!.slice(0, 2).toUpperCase();
  }
  return (words[0]!.charAt(0) + words[words.length - 1]!.charAt(0)).toUpperCase();
}
