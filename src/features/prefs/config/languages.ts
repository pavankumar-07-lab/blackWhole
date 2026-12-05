// [prefs-patch] Language configuration for multi-language music discovery
// Supports BCP-47 codes, native script labels, and provider-specific mappings

export interface LanguageConfig {
  id: string;
  label: string; // English label
  nativeLabel: string; // Native script label
  bcpCode: string; // BCP-47 language code
  radioBrowserLanguage?: string; // Radio Browser API language name
  jamendoLang?: string; // Jamendo API lang code
  tagKeywords: string[]; // Search keywords/tags for this language
  country?: string; // Primary country for Radio Browser country filter
}

export const LANGUAGES: LanguageConfig[] = [
  // Indian Languages (Major)
  {
    id: 'hindi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    bcpCode: 'hi',
    radioBrowserLanguage: 'hindi',
    tagKeywords: ['hindi', 'bollywood', 'filmi', 'indian'],
    country: 'IN',
  },
  {
    id: 'telugu',
    label: 'Telugu',
    nativeLabel: 'తెలుగు',
    bcpCode: 'te',
    radioBrowserLanguage: 'telugu',
    tagKeywords: ['telugu', 'tollywood', 'indian'],
    country: 'IN',
  },
  {
    id: 'tamil',
    label: 'Tamil',
    nativeLabel: 'தமிழ்',
    bcpCode: 'ta',
    radioBrowserLanguage: 'tamil',
    tagKeywords: ['tamil', 'kollywood', 'indian'],
    country: 'IN',
  },
  {
    id: 'kannada',
    label: 'Kannada',
    nativeLabel: 'ಕನ್ನಡ',
    bcpCode: 'kn',
    radioBrowserLanguage: 'kannada',
    tagKeywords: ['kannada', 'sandalwood', 'indian'],
    country: 'IN',
  },
  {
    id: 'malayalam',
    label: 'Malayalam',
    nativeLabel: 'മലയാളം',
    bcpCode: 'ml',
    radioBrowserLanguage: 'malayalam',
    tagKeywords: ['malayalam', 'mollywood', 'indian'],
    country: 'IN',
  },
  {
    id: 'bengali',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    bcpCode: 'bn',
    radioBrowserLanguage: 'bengali',
    tagKeywords: ['bengali', 'bangla', 'tollywood', 'indian'],
    country: 'IN',
  },
  {
    id: 'marathi',
    label: 'Marathi',
    nativeLabel: 'मराठी',
    bcpCode: 'mr',
    radioBrowserLanguage: 'marathi',
    tagKeywords: ['marathi', 'indian'],
    country: 'IN',
  },
  {
    id: 'punjabi',
    label: 'Punjabi',
    nativeLabel: 'ਪੰਜਾਬੀ',
    bcpCode: 'pa',
    radioBrowserLanguage: 'punjabi',
    tagKeywords: ['punjabi', 'bhangra', 'indian'],
    country: 'IN',
  },
  {
    id: 'gujarati',
    label: 'Gujarati',
    nativeLabel: 'ગુજરાતી',
    bcpCode: 'gu',
    radioBrowserLanguage: 'gujarati',
    tagKeywords: ['gujarati', 'indian'],
    country: 'IN',
  },
  {
    id: 'odia',
    label: 'Odia',
    nativeLabel: 'ଓଡ଼ିଆ',
    bcpCode: 'or',
    radioBrowserLanguage: 'odia',
    tagKeywords: ['odia', 'oriya', 'indian'],
    country: 'IN',
  },
  {
    id: 'assamese',
    label: 'Assamese',
    nativeLabel: 'অসমীয়া',
    bcpCode: 'as',
    radioBrowserLanguage: 'assamese',
    tagKeywords: ['assamese', 'indian'],
    country: 'IN',
  },
  {
    id: 'urdu',
    label: 'Urdu',
    nativeLabel: 'اردو',
    bcpCode: 'ur',
    radioBrowserLanguage: 'urdu',
    tagKeywords: ['urdu', 'ghazal', 'qawwali', 'indian', 'pakistani'],
    country: 'PK',
  },
  
  // Regional / Folk variants
  {
    id: 'bhojpuri',
    label: 'Bhojpuri',
    nativeLabel: 'भोजपुरी',
    bcpCode: 'bh',
    tagKeywords: ['bhojpuri', 'indian'],
    country: 'IN',
  },
  {
    id: 'rajasthani',
    label: 'Rajasthani',
    nativeLabel: 'राजस्थानी',
    bcpCode: 'raj',
    tagKeywords: ['rajasthani', 'indian', 'folk'],
    country: 'IN',
  },
  {
    id: 'haryanvi',
    label: 'Haryanvi',
    nativeLabel: 'हरियाणवी',
    bcpCode: 'bgc',
    tagKeywords: ['haryanvi', 'indian'],
    country: 'IN',
  },
  
  // South Asian Neighbors
  {
    id: 'nepali',
    label: 'Nepali',
    nativeLabel: 'नेपाली',
    bcpCode: 'ne',
    radioBrowserLanguage: 'nepali',
    tagKeywords: ['nepali'],
    country: 'NP',
  },
  
  // Global Languages
  {
    id: 'english',
    label: 'English',
    nativeLabel: 'English',
    bcpCode: 'en',
    radioBrowserLanguage: 'english',
    jamendoLang: 'en',
    tagKeywords: ['english', 'pop', 'rock', 'indie'],
  },
  {
    id: 'korean',
    label: 'Korean',
    nativeLabel: '한국어',
    bcpCode: 'ko',
    radioBrowserLanguage: 'korean',
    tagKeywords: ['korean', 'k-pop', 'kpop'],
    country: 'KR',
  },
  {
    id: 'spanish',
    label: 'Spanish',
    nativeLabel: 'Español',
    bcpCode: 'es',
    radioBrowserLanguage: 'spanish',
    jamendoLang: 'es',
    tagKeywords: ['spanish', 'latino', 'latin'],
  },
  
  // Genre / Non-Verbal Categories
  {
    id: 'instrumental',
    label: 'Instrumental / No vocals',
    nativeLabel: 'Instrumental',
    bcpCode: 'zxx', // ISO 639-2 for "no linguistic content"
    tagKeywords: ['instrumental', 'classical', 'ambient', 'electronic', 'jazz'],
  },
  {
    id: 'hindustani-classical',
    label: 'Hindustani Classical',
    nativeLabel: 'हिन्दुस्तानी शास्त्रीय',
    bcpCode: 'hi',
    tagKeywords: ['hindustani', 'classical', 'raga', 'indian classical'],
    country: 'IN',
  },
  {
    id: 'carnatic-classical',
    label: 'Carnatic Classical',
    nativeLabel: 'கர்நாடக இசை',
    bcpCode: 'ta',
    tagKeywords: ['carnatic', 'classical', 'south indian classical'],
    country: 'IN',
  },
  {
    id: 'ghazal-sufi',
    label: 'Ghazal & Sufi',
    nativeLabel: 'ग़ज़ल व सूफ़ी',
    bcpCode: 'ur',
    tagKeywords: ['ghazal', 'sufi', 'qawwali', 'indian'],
    country: 'IN',
  },
  {
    id: 'devotional',
    label: 'Devotional / Bhajan',
    nativeLabel: 'भक्ति संगीत',
    bcpCode: 'hi',
    tagKeywords: ['devotional', 'bhajan', 'kirtan', 'mantra', 'spiritual'],
    country: 'IN',
  },
  {
    id: 'indie-independent',
    label: 'Indie / Independent',
    nativeLabel: 'Indie',
    bcpCode: 'en',
    tagKeywords: ['indie', 'independent', 'alternative'],
  },
];

export function getLanguageById(id: string): LanguageConfig | undefined {
  return LANGUAGES.find((l) => l.id === id);
}

export function getLanguagesByIds(ids: string[]): LanguageConfig[] {
  return ids.map((id) => getLanguageById(id)).filter((l): l is LanguageConfig => Boolean(l));
}
