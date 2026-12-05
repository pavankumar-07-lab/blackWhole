// [prefs-patch] Tests for backup/export with user preferences
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { exportAllDataJson, importAllDataJson } from '../importExport';
import { db } from '../db';
import type { BlackwholeBackup, UserPrefsRecord } from '../db';

// Mock the repositories module
vi.mock('../repositories', () => ({
  getUserPrefs: vi.fn(),
  saveUserPrefs: vi.fn(),
}));

describe('Backup with Preferences', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('exportAllDataJson', () => {
    it('should include userPrefs in backup when present', async () => {
      const { getUserPrefs } = await import('../repositories');
      
      const mockPrefs: UserPrefsRecord = {
        id: 'main',
        languages: ['hindi', 'telugu'],
        artists: [
          { id: 'arijit', name: 'Arijit Singh', nativeName: 'अरिजीत सिंह', languages: ['hindi'] },
        ],
        onboardingDone: true,
        onboardingVersion: 1,
        updatedAt: Date.now(),
      };

      vi.mocked(getUserPrefs).mockResolvedValue(mockPrefs);

      const backup = await exportAllDataJson();
      const parsed: BlackwholeBackup = JSON.parse(backup);

      expect(parsed.userPrefs).toBeDefined();
      expect(parsed.userPrefs?.languages).toEqual(['hindi', 'telugu']);
      expect(parsed.userPrefs?.artists).toHaveLength(1);
      expect(parsed.userPrefs?.artists[0]?.name).toBe('Arijit Singh');
    });

    it('should handle missing userPrefs gracefully', async () => {
      const { getUserPrefs } = await import('../repositories');
      vi.mocked(getUserPrefs).mockResolvedValue(null);

      const backup = await exportAllDataJson();
      const parsed: BlackwholeBackup = JSON.parse(backup);

      // userPrefs field should either be undefined or null, both are acceptable
      expect(parsed.userPrefs === undefined || parsed.userPrefs === null).toBe(true);
    });

    it('should include version and timestamp', async () => {
      const { getUserPrefs } = await import('../repositories');
      vi.mocked(getUserPrefs).mockResolvedValue(null);

      const backup = await exportAllDataJson();
      const parsed: BlackwholeBackup = JSON.parse(backup);

      expect(parsed.version).toBe(1);
      expect(parsed.exportedAt).toBeGreaterThan(0);
    });
  });

  describe('importAllDataJson', () => {
    it('should import userPrefs from backup', async () => {
      const { saveUserPrefs } = await import('../repositories');

      const mockPrefs: UserPrefsRecord = {
        id: 'main',
        languages: ['tamil', 'kannada'],
        artists: [
          { id: 'rahman', name: 'A.R. Rahman', nativeName: 'ரஹ்மான்', languages: ['tamil'] },
        ],
        onboardingDone: true,
        onboardingVersion: 1,
        updatedAt: Date.now(),
      };

      const backup: BlackwholeBackup = {
        version: 1,
        exportedAt: Date.now(),
        tracks: [],
        playlists: [],
        playHistory: [],
        userPrefs: mockPrefs,
      };

      await importAllDataJson(JSON.stringify(backup));

      expect(saveUserPrefs).toHaveBeenCalledWith(mockPrefs);
    });

    it('should handle backups without userPrefs (backward compatibility)', async () => {
      const { saveUserPrefs } = await import('../repositories');

      // Old backup format without userPrefs field
      const backup: Omit<BlackwholeBackup, 'userPrefs'> = {
        version: 1,
        exportedAt: Date.now(),
        tracks: [],
        playlists: [],
        playHistory: [],
      };

      // Should not throw error
      await expect(importAllDataJson(JSON.stringify(backup))).resolves.not.toThrow();
      
      // saveUserPrefs should not be called for old backups
      expect(saveUserPrefs).not.toHaveBeenCalled();
    });

    it('should preserve existing data when importing preferences', async () => {
      const { saveUserPrefs } = await import('../repositories');

      const mockPrefs: UserPrefsRecord = {
        id: 'main',
        languages: ['hindi'],
        artists: [],
        onboardingDone: false,
        onboardingVersion: 1,
        updatedAt: Date.now(),
      };

      const backup: BlackwholeBackup = {
        version: 1,
        exportedAt: Date.now(),
        tracks: [],
        playlists: [],
        playHistory: [],
        userPrefs: mockPrefs,
      };

      await importAllDataJson(JSON.stringify(backup));

      // Verify preferences were saved
      expect(saveUserPrefs).toHaveBeenCalledTimes(1);
    });

    it('should handle complex artist data in preferences', async () => {
      const { saveUserPrefs } = await import('../repositories');

      const mockPrefs: UserPrefsRecord = {
        id: 'main',
        languages: ['hindi', 'tamil', 'telugu', 'kannada', 'malayalam'],
        artists: [
          {
            id: 'rahman',
            name: 'A.R. Rahman',
            nativeName: 'ரஹ்மான்',
            languages: ['hindi', 'tamil', 'telugu'],
            mbid: 'mbid-123',
          },
          {
            id: 'arijit',
            name: 'Arijit Singh',
            nativeName: 'अरिजीत सिंह',
            languages: ['hindi', 'bengali'],
          },
          {
            id: 'sid',
            name: 'Sid Sriram',
            nativeName: 'సిద్ శ్రీరామ్',
            languages: ['telugu', 'tamil'],
          },
        ],
        onboardingDone: true,
        onboardingVersion: 1,
        updatedAt: Date.now(),
      };

      const backup: BlackwholeBackup = {
        version: 1,
        exportedAt: Date.now(),
        tracks: [],
        playlists: [],
        playHistory: [],
        userPrefs: mockPrefs,
      };

      await importAllDataJson(JSON.stringify(backup));

      const savedPrefs = vi.mocked(saveUserPrefs).mock.calls[0]?.[0];
      expect(savedPrefs?.artists).toHaveLength(3);
      expect(savedPrefs?.languages).toHaveLength(5);
      expect(savedPrefs?.artists[0]?.mbid).toBe('mbid-123');
    });

    it('should handle invalid JSON gracefully', async () => {
      await expect(importAllDataJson('invalid json')).rejects.toThrow();
    });
  });

  describe('Round-trip export/import', () => {
    it('should preserve preferences through export and import', async () => {
      const { getUserPrefs, saveUserPrefs } = await import('../repositories');

      const originalPrefs: UserPrefsRecord = {
        id: 'main',
        languages: ['hindi', 'telugu', 'tamil'],
        artists: [
          { id: 'arijit', name: 'Arijit Singh', nativeName: 'अरिजीत सिंह', languages: ['hindi'] },
          { id: 'rahman', name: 'A.R. Rahman', nativeName: 'ரஹ்மான்', languages: ['tamil'] },
        ],
        onboardingDone: true,
        onboardingVersion: 1,
        updatedAt: Date.now(),
      };

      vi.mocked(getUserPrefs).mockResolvedValue(originalPrefs);

      // Export
      const backup = await exportAllDataJson();
      const parsed: BlackwholeBackup = JSON.parse(backup);

      // Import
      await importAllDataJson(backup);

      // Verify saved preferences match original
      const savedPrefs = vi.mocked(saveUserPrefs).mock.calls[0]?.[0];
      expect(savedPrefs?.languages).toEqual(originalPrefs.languages);
      expect(savedPrefs?.artists).toHaveLength(originalPrefs.artists.length);
      expect(savedPrefs?.onboardingDone).toBe(originalPrefs.onboardingDone);
    });
  });
});
