import { describe, expect, it } from 'vitest';
import { parseLrc } from '../../metadata/lrclib';
import { createCustomRadioTrack, mapStation } from '../radioBrowser';
import { ALL_PROVIDERS } from '../registry';

describe('LRCLIB parser & sync accuracy', () => {
  it('parses standard and word-level LRC timestamps accurately', () => {
    const sample = `
[00:12.50] <00:12.50> Light <00:13.00> bends <00:13.45> around
[00:15.20] The event horizon
`;
    const lines = parseLrc(sample);
    expect(lines).toHaveLength(2);
    expect(lines[0]?.time).toBeCloseTo(12.5, 3);
    expect(lines[0]?.words?.length).toBe(3);
    expect(lines[0]?.words?.[1]?.text).toBe('bends');
    expect(lines[0]?.words?.[1]?.time).toBeCloseTo(13.0, 3);
    expect(lines[1]?.time).toBeCloseTo(15.2, 3);
    expect(lines[1]?.text).toBe('The event horizon');
  });
});

describe('SourceProvider registry & Radio Browser', () => {
  it('registers all 8 open/user-owned and official embed providers', () => {
    expect(Object.keys(ALL_PROVIDERS).sort()).toEqual([
      'audius',
      'internetArchive',
      'jamendo',
      'local',
      'musopen',
      'radioBrowser',
      'subsonic',
      // [yt-patch] Official YouTube embed provider
      'youtube',
    ]);
  });

  it('maps Radio Browser station and custom URL tracks with license attribution', () => {
    const station = mapStation({
      stationuuid: 'uuid-1',
      name: 'SomaFM Groove Salad',
      url: 'https://ice1.somafm.com/groovesalad-256-mp3',
      country: 'United States',
      tags: 'ambient,chill',
      codec: 'MP3',
      bitrate: 256,
    });
    expect(station.name).toBe('SomaFM Groove Salad');
    const custom = createCustomRadioTrack('My Stream', 'https://example.org/live.flac');
    expect(custom.isLive).toBe(true);
    expect(custom.license.attribution).toBe('My Stream');
  });
});
