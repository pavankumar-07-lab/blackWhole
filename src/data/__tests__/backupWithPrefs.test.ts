// [prefs-patch] Tests for backup/export with user preferences
import { beforeEach, describe, expect, it } from 'vitest';
import { db, type UserPrefsRecord } from '../db';
import { exportAllDataJson, importAllDataJson, type BlackwholeBackup } from '../importExport';

describe('Backup with Preferences', () => {
  beforeEach(async () => {
    await db.tracks.clear();
    await db.likes.clear();
    await db.playlists.clear();
    await db.history.clear();
    await db.settings.clear();
    await db.userPrefs.clear();
  });

  it('includes userPrefs in exportAllDataJson when present', async () => {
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
    await db.userPrefs.put(mockPrefs);

    const backup = await exportAllDataJson();
    const parsed = JSON.parse(backup) as BlackwholeBackup;

    expect(parsed.userPrefs).toBeDefined();
    expect(parsed.userPrefs?.languages).toEqual(['hindi', 'telugu']);
    expect(parsed.userPrefs?.artists[0]?.name).toBe('Arijit Singh');
  });

  it('omits userPrefs gracefully when not set', async () => {
    const backup = await exportAllDataJson();
    const parsed = JSON.parse(backup) as BlackwholeBackup;

    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toBeGreaterThan(0);
    expect(parsed.userPrefs).toBeUndefined();
  });

  it('imports userPrefs and preserves backward compatibility for old backups', async () => {
    const oldBackup: Omit<BlackwholeBackup, 'userPrefs'> = {
      version: 1,
      exportedAt: Date.now(),
      tracks: [],
      likes: [],
      playlists: [],
      history: [],
      settings: [],
    };
    await expect(importAllDataJson(JSON.stringify(oldBackup))).resolves.not.toThrow();
    expect(await db.userPrefs.get('main')).toBeUndefined();

    const newPrefs: UserPrefsRecord = {
      id: 'main',
      languages: ['tamil', 'kannada'],
      artists: [
        { id: 'rahman', name: 'A.R. Rahman', nativeName: 'ரஹ்மான்', languages: ['tamil'] },
      ],
      onboardingDone: true,
      onboardingVersion: 1,
      updatedAt: Date.now(),
    };
    const newBackup: BlackwholeBackup = { ...oldBackup, userPrefs: newPrefs };
    await importAllDataJson(JSON.stringify(newBackup));

    const restored = await db.userPrefs.get('main');
    expect(restored?.languages).toEqual(['tamil', 'kannada']);
    expect(restored?.artists[0]?.name).toBe('A.R. Rahman');
  });
});
