// [prefs-patch] Unit tests for PreferenceRanker
import { describe, it, expect } from 'vitest';
import { scoreTrack, rankTracks, rankWithDiversity } from '../recommend/PreferenceRanker';
import type { Track } from '../../../types/music';
import type { UserPrefsRecord } from '../../../data/db';

const mockTrack = (overrides: Partial<Track>): Track => ({
  id: 'track-1',
  source: 'jamendo',
  sourceTrackId: '1',
  title: 'Test Song',
  artist: 'Test Artist',
  duration: 180,
  codec: 'mp3',
  lossless: false,
  license: {
    name: 'CC BY',
    attribution: 'Test Artist',
  },
  ...overrides,
});

const mockPrefs = (overrides: Partial<UserPrefsRecord> = {}): UserPrefsRecord => ({
  id: 'main',
  languages: ['hindi', 'telugu'],
  artists: [
    { id: 'arijit', name: 'Arijit Singh', nativeName: 'अरिजीत सिंह', languages: ['hindi'] },
    { id: 'rahman', name: 'A.R. Rahman', nativeName: 'ரஹ்மான்', languages: ['hindi', 'tamil'] },
  ],
  onboardingDone: true,
  onboardingVersion: 1,
  updatedAt: Date.now(),
  ...overrides,
});

describe('PreferenceRanker', () => {
  describe('scoreTrack', () => {
    it('should give higher score for exact artist match', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ artist: 'Arijit Singh' });
      const result = scoreTrack(track, { userPrefs: prefs });
      
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons).toContain('Artist: Arijit Singh');
    });

    it('should match artist by native name', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ artist: 'अरिजीत सिंह' });
      const result = scoreTrack(track, { userPrefs: prefs });
      
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons).toContain('Artist: Arijit Singh');
    });

    it('should match language by tags', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ tags: ['hindi', 'bollywood'] });
      const result = scoreTrack(track, { userPrefs: prefs });
      
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons).toContain('Language: hindi');
    });

    it('should match language by genre', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ genre: 'Hindi Pop' });
      const result = scoreTrack(track, { userPrefs: prefs });
      
      expect(result.score).toBeGreaterThan(0);
      expect(result.reasons).toContain('Language: hindi');
    });

    it('should boost liked tracks', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ id: 'liked-track' });
      const likedTrackIds = new Set(['liked-track']);
      const result = scoreTrack(track, { userPrefs: prefs, likedTrackIds });
      
      expect(result.reasons).toContain('Liked');
      expect(result.score).toBeGreaterThan(10);
    });

    it('should penalize recently played tracks', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ id: 'recent-track' });
      const recentTrackIds = new Set(['recent-track']);
      const result = scoreTrack(track, { userPrefs: prefs, recentTrackIds });
      
      expect(result.reasons).toContain('Recently played');
    });

    it('should boost tracks from frequently played artists', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ artist: 'Arijit Singh' });
      const playCountMap = new Map([['Arijit Singh', 50]]);
      const result = scoreTrack(track, { userPrefs: prefs, playCountMap });
      
      expect(result.reasons).toContain('Previously played');
    });

    it('should give exploration bonus when no prefs', () => {
      const track = mockTrack({});
      const result = scoreTrack(track, { userPrefs: null });
      
      expect(result.reasons).toContain('Exploration');
      expect(result.score).toBeGreaterThan(0);
    });

    it('should detect featured artist credits', () => {
      const prefs = mockPrefs();
      const track = mockTrack({ 
        title: 'Song Title (feat. Arijit Singh)',
        artist: 'Other Artist'
      });
      const result = scoreTrack(track, { userPrefs: prefs });
      
      expect(result.reasons).toContain('Featured: Arijit Singh');
    });
  });

  describe('rankTracks', () => {
    it('should rank tracks by score descending', () => {
      const prefs = mockPrefs();
      const tracks = [
        mockTrack({ id: '1', artist: 'Unknown Artist' }),
        mockTrack({ id: '2', artist: 'Arijit Singh' }),
        mockTrack({ id: '3', artist: 'A.R. Rahman' }),
      ];
      
      const ranked = rankTracks(tracks, { userPrefs: prefs }, 10);
      
      expect(ranked[0]?.track.artist).toContain('Arijit');
      expect(ranked.length).toBe(3);
    });

    it('should respect limit parameter', () => {
      const prefs = mockPrefs();
      const tracks = Array.from({ length: 50 }, (_, i) =>
        mockTrack({ id: `track-${i}`, artist: 'Test Artist' })
      );
      
      const ranked = rankTracks(tracks, { userPrefs: prefs }, 10);
      
      expect(ranked.length).toBe(10);
    });

    it('should handle empty candidate list', () => {
      const prefs = mockPrefs();
      const ranked = rankTracks([], { userPrefs: prefs }, 10);
      
      expect(ranked).toEqual([]);
    });
  });

  describe('rankWithDiversity', () => {
    it('should include exploration tracks', () => {
      const prefs = mockPrefs();
      const tracks = Array.from({ length: 20 }, (_, i) =>
        mockTrack({ id: `track-${i}`, artist: i < 10 ? 'Arijit Singh' : 'Unknown Artist' })
      );
      
      const result = rankWithDiversity(tracks, { userPrefs: prefs }, 20);
      
      expect(result.length).toBe(20);
      // Should have mix of high-scored and exploration tracks
      const unknownCount = result.filter(t => t.artist === 'Unknown Artist').length;
      expect(unknownCount).toBeGreaterThan(0);
    });

    it('should respect limit', () => {
      const prefs = mockPrefs();
      const tracks = Array.from({ length: 50 }, (_, i) =>
        mockTrack({ id: `track-${i}` })
      );
      
      const result = rankWithDiversity(tracks, { userPrefs: prefs }, 10);
      
      expect(result.length).toBe(10);
    });
  });
});
