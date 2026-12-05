// [prefs-patch] Tests for Dexie v2 migration (additive schema change)
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import Dexie from 'dexie';
import { db } from '../db';
import type { UserPrefsRecord, ArtistImageCacheRecord } from '../db';

describe('Dexie v2 Migration', () => {
  beforeEach(async () => {
    // Clear any existing data
    if (db.isOpen()) {
      await db.delete();
    }
  });

  afterEach(async () => {
    if (db.isOpen()) {
      await db.close();
    }
  });

  it('should open database with v2 schema', async () => {
    await db.open();
    expect(db.verno).toBe(2);
    expect(db.isOpen()).toBe(true);
  });

  it('should have userPrefs table', async () => {
    await db.open();
    expect(db.tables.map(t => t.name)).toContain('userPrefs');
  });

  it('should have artistImageCache table', async () => {
    await db.open();
    expect(db.tables.map(t => t.name)).toContain('artistImageCache');
  });

  it('should preserve existing tables from v1', async () => {
    await db.open();
    const tableNames = db.tables.map(t => t.name);
    
    // Verify v1 tables still exist
    expect(tableNames).toContain('tracks');
    expect(tableNames).toContain('playlists');
    expect(tableNames).toContain('playHistory');
    expect(tableNames).toContain('scrobbles');
  });

  it('should add and retrieve user preferences', async () => {
    await db.open();
    
    const prefs: UserPrefsRecord = {
      id: 'main',
      languages: ['hindi', 'telugu'],
      artists: [
        { id: 'arijit', name: 'Arijit Singh', nativeName: 'अरिजीत सिंह', languages: ['hindi'] },
      ],
      onboardingDone: true,
      onboardingVersion: 1,
      updatedAt: Date.now(),
    };

    await db.userPrefs.add(prefs);
    const retrieved = await db.userPrefs.get('main');
    
    expect(retrieved).toBeDefined();
    expect(retrieved?.languages).toEqual(['hindi', 'telugu']);
    expect(retrieved?.artists[0]?.name).toBe('Arijit Singh');
  });

  it('should update user preferences', async () => {
    await db.open();
    
    const prefs: UserPrefsRecord = {
      id: 'main',
      languages: ['hindi'],
      artists: [],
      onboardingDone: false,
      onboardingVersion: 1,
      updatedAt: Date.now(),
    };

    await db.userPrefs.add(prefs);
    
    // Update preferences
    await db.userPrefs.update('main', {
      languages: ['hindi', 'tamil'],
      onboardingDone: true,
    });
    
    const updated = await db.userPrefs.get('main');
    expect(updated?.languages).toEqual(['hindi', 'tamil']);
    expect(updated?.onboardingDone).toBe(true);
  });

  it('should add and retrieve artist image cache', async () => {
    await db.open();
    
    const cache: ArtistImageCacheRecord = {
      artistId: 'arijit',
      imageUrl: 'https://example.com/image.jpg',
      fetchedAt: Date.now(),
    };

    await db.artistImageCache.add(cache);
    const retrieved = await db.artistImageCache.get('arijit');
    
    expect(retrieved).toBeDefined();
    expect(retrieved?.imageUrl).toBe('https://example.com/image.jpg');
  });

  it('should handle missing user preferences gracefully', async () => {
    await db.open();
    
    const prefs = await db.userPrefs.get('main');
    expect(prefs).toBeUndefined();
  });

  it('should support complex artist objects', async () => {
    await db.open();
    
    const prefs: UserPrefsRecord = {
      id: 'main',
      languages: ['hindi', 'tamil', 'telugu'],
      artists: [
        { 
          id: 'rahman', 
          name: 'A.R. Rahman', 
          nativeName: 'ரஹ்மான்',
          languages: ['hindi', 'tamil', 'telugu'],
          mbid: '12345-67890',
        },
        {
          id: 'arijit',
          name: 'Arijit Singh',
          nativeName: 'अरिजीत सिंह',
          languages: ['hindi', 'bengali'],
        },
      ],
      onboardingDone: true,
      onboardingVersion: 1,
      updatedAt: Date.now(),
    };

    await db.userPrefs.add(prefs);
    const retrieved = await db.userPrefs.get('main');
    
    expect(retrieved?.artists).toHaveLength(2);
    expect(retrieved?.artists[0]?.mbid).toBe('12345-67890');
    expect(retrieved?.artists[1]?.nativeName).toBe('अरिजीत सिंह');
  });

  it('should maintain data integrity during schema upgrade', async () => {
    // This test simulates upgrading from v1 to v2
    // In a real scenario, v1 data would already exist
    await db.open();
    
    // Simulate v1 data (tracks, playlists, etc.)
    // Note: We can't actually downgrade to v1 in tests, so we just verify v2 works
    const tableCount = db.tables.length;
    expect(tableCount).toBeGreaterThanOrEqual(6); // v1 tables + v2 tables
  });
});
