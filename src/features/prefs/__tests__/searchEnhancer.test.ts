// [prefs-patch] Unit tests for search enhancer
import { describe, it, expect } from 'vitest';
import {
  normalizeQuery,
  generateTransliterationVariants,
  expandArtistAliases,
  hasIndicScript,
  removeDiacritics,
} from '../search/searchEnhancer';

describe('searchEnhancer', () => {
  describe('normalizeQuery', () => {
    it('should normalize to NFC form', () => {
      // NFD (decomposed) vs NFC (composed)
      const nfd = 'café'; // e + combining acute
      const nfc = 'café'; // single composed character
      expect(normalizeQuery(nfd)).toBe(normalizeQuery(nfc));
    });

    it('should trim whitespace', () => {
      expect(normalizeQuery('  Arijit Singh  ')).toBe('Arijit Singh');
    });

    it('should handle Indic scripts', () => {
      const hindi = 'अरिजीत सिंह';
      expect(normalizeQuery(hindi)).toBe(hindi);
    });
  });

  describe('generateTransliterationVariants', () => {
    it('should generate Hindi transliteration for English query', () => {
      const variants = generateTransliterationVariants('Arijit Singh');
      expect(variants).toContain('Arijit Singh');
      expect(variants.some(v => v.includes('अरिजीत'))).toBe(true);
    });

    it('should generate Tamil transliteration for Rahman', () => {
      const variants = generateTransliterationVariants('Rahman');
      expect(variants).toContain('Rahman');
      expect(variants.some(v => v.includes('ரஹ்மான்'))).toBe(true);
    });

    it('should not duplicate Latin query', () => {
      const variants = generateTransliterationVariants('Test Query');
      const latinCount = variants.filter(v => v === 'Test Query').length;
      expect(latinCount).toBe(1);
    });

    it('should limit to 3 variants max', () => {
      const variants = generateTransliterationVariants('Rahman');
      expect(variants.length).toBeLessThanOrEqual(3);
    });

    it('should handle already-Indic queries', () => {
      const variants = generateTransliterationVariants('अरिजीत सिंह');
      expect(variants[0]).toBe('अरिजीत सिंह');
    });
  });

  describe('expandArtistAliases', () => {
    it('should expand known artist aliases', () => {
      const expanded = expandArtistAliases('ARR');
      expect(expanded).toContain('A.R. Rahman');
    });

    it('should include original query', () => {
      const expanded = expandArtistAliases('ARR');
      expect(expanded).toContain('ARR');
    });

    it('should handle multi-word queries', () => {
      const expanded = expandArtistAliases('Arijit Singh');
      expect(expanded.length).toBeGreaterThan(1);
    });

    it('should return only original for unknown artists', () => {
      const expanded = expandArtistAliases('Unknown Artist');
      expect(expanded).toEqual(['Unknown Artist']);
    });
  });

  describe('hasIndicScript', () => {
    it('should detect Devanagari', () => {
      expect(hasIndicScript('अरिजीत सिंह')).toBe(true);
      expect(hasIndicScript('हिन्दी')).toBe(true);
    });

    it('should detect Telugu', () => {
      expect(hasIndicScript('తెలుగు')).toBe(true);
      expect(hasIndicScript('సిద్ శ్రీరామ్')).toBe(true);
    });

    it('should detect Tamil', () => {
      expect(hasIndicScript('தமிழ்')).toBe(true);
      expect(hasIndicScript('ரஹ்மான்')).toBe(true);
    });

    it('should detect Kannada', () => {
      expect(hasIndicScript('ಕನ್ನಡ')).toBe(true);
    });

    it('should detect Malayalam', () => {
      expect(hasIndicScript('മലയാളം')).toBe(true);
    });

    it('should detect Bengali', () => {
      expect(hasIndicScript('বাংলা')).toBe(true);
      expect(hasIndicScript('রবীন্দ্রনাথ')).toBe(true);
    });

    it('should detect Punjabi (Gurmukhi)', () => {
      expect(hasIndicScript('ਪੰਜਾਬੀ')).toBe(true);
    });

    it('should detect Gujarati', () => {
      expect(hasIndicScript('ગુજરાતી')).toBe(true);
    });

    it('should detect Odia', () => {
      expect(hasIndicScript('ଓଡ଼ିଆ')).toBe(true);
    });

    it('should not detect Latin script', () => {
      expect(hasIndicScript('English Text')).toBe(false);
    });

    it('should not detect Arabic/Urdu (not Indic)', () => {
      expect(hasIndicScript('اردو')).toBe(false);
    });

    it('should detect mixed content', () => {
      expect(hasIndicScript('Arijit अरिजीत')).toBe(true);
    });
  });

  describe('removeDiacritics', () => {
    it('should remove French diacritics', () => {
      expect(removeDiacritics('café')).toBe('cafe');
      expect(removeDiacritics('naïve')).toBe('naive');
    });

    it('should remove Spanish diacritics', () => {
      expect(removeDiacritics('niño')).toBe('nino');
    });

    it('should remove German umlauts', () => {
      expect(removeDiacritics('über')).toBe('uber');
    });

    it('should not affect ASCII text', () => {
      expect(removeDiacritics('hello world')).toBe('hello world');
    });

    it('should not affect Indic scripts', () => {
      const hindi = 'अरिजीत';
      expect(removeDiacritics(hindi)).toBe(hindi);
    });
  });
});
