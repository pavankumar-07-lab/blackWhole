// [yt-patch] Unit & fake YT.Player integration tests for PlaybackDriver & YouTubeDriver
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ElementDriver, type DriverEvent } from '../PlaybackDriver';
import {
  describeYouTubeError,
  resetYouTubeIframeLoaderForTests,
  YouTubeDriver,
  type YTGlobal,
  type YTPlayerInstance,
} from '../YouTubeDriver';
import { AudioEngine } from '../AudioEngine';
import { DEFAULT_SETTINGS } from '../../types/settings';
import type { StreamInfo, Track } from '../../types/music';

const ytTrack: Track = {
  id: 'youtube:abc123',
  source: 'youtube',
  sourceTrackId: 'abc123',
  title: 'Samajavaragamana',
  artist: 'Aditya Music',
  duration: 210,
  lossless: false,
  license: {
    name: 'YouTube Standard / Creator Embed',
    attribution: 'Aditya Music',
    sourceUrl: 'https://www.youtube.com/watch?v=abc123',
  },
  drmFlags: {
    driverId: 'youtube',
    externalUrl: 'https://www.youtube.com/watch?v=abc123',
    brand: 'youtube',
    embeddedOnly: true,
  },
};

const ytStream: StreamInfo = {
  url: 'youtube://abc123',
  codec: 'youtube-embed',
  lossless: false,
  license: ytTrack.license,
  attribution: ytTrack.artist,
};

describe('YouTubeDriver & PlaybackDriver', () => {
  let fakePlayer: YTPlayerInstance;
  let capturedEvents: {
    onReady?: (ev: { target: YTPlayerInstance }) => void;
    onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
    onError?: (ev: { data: number; target: YTPlayerInstance }) => void;
    onPlaybackRateChange?: (ev: { data: number }) => void;
  };

  beforeEach(() => {
    resetYouTubeIframeLoaderForTests();
    document.body.innerHTML = '';
    fakePlayer = {
      playVideo: vi.fn(),
      pauseVideo: vi.fn(),
      stopVideo: vi.fn(),
      seekTo: vi.fn(),
      setVolume: vi.fn(),
      mute: vi.fn(),
      unMute: vi.fn(),
      setPlaybackRate: vi.fn(),
      getPlaybackRate: vi.fn(() => 1),
      getCurrentTime: vi.fn(() => 42),
      getDuration: vi.fn(() => 210),
      getVideoLoadedFraction: vi.fn(() => 0.5),
      getPlayerState: vi.fn(() => 1),
      loadVideoById: vi.fn(),
      cueVideoById: vi.fn(),
      destroy: vi.fn(),
      getIframe: vi.fn(() => document.createElement('iframe')),
    };

    const FakeYT: YTGlobal = {
      Player: vi.fn((_el, opts) => {
        capturedEvents = opts.events ?? {};
        return fakePlayer;
      }) as unknown as YTGlobal['Player'],
    };
    window.YT = FakeYT;
  });

  it('wraps AudioEngine cleanly as ElementDriver with DSP enabled', () => {
    const engine = new AudioEngine(DEFAULT_SETTINGS.dsp);
    const elDriver = new ElementDriver(engine);
    expect(elDriver.kind).toBe('element');
    expect(elDriver.supportsDsp).toBe(true);
    elDriver.dispose();
  });

  it('drives fake YT.Player lifecycle, seek, speed, DSP gating, and Signal Path', async () => {
    const driver = new YouTubeDriver();
    expect(driver.kind).toBe('sdk');
    expect(driver.supportsDsp).toBe(false);

    const host = document.createElement('div');
    document.body.appendChild(host);
    driver.attachHostElement(host);

    const events: DriverEvent[] = [];
    driver.subscribe((e) => events.push(e));

    await driver.loadAndPlay(ytTrack, ytStream, true, 0);
    capturedEvents.onReady?.({ target: fakePlayer });
    expect(fakePlayer.playVideo).toHaveBeenCalled();

    capturedEvents.onStateChange?.({ data: 1, target: fakePlayer });
    expect(events.some((e) => e.type === 'state' && e.isPlaying)).toBe(true);

    driver.seek(55);
    expect(fakePlayer.seekTo).toHaveBeenCalledWith(55, true);

    driver.setPlaybackRate(1.5);
    expect(fakePlayer.setPlaybackRate).toHaveBeenCalledWith(1.5);

    const sig = driver.getSignalPath();
    expect(sig.source).toBe('youtube');
    expect(sig.embeddedOnly).toBe(true);
    expect(sig.lossless).toBe(false);
    expect(sig.activeDspStages).toEqual([]);

    // Embed restriction errors 101 & 150 emit embedRestricted
    capturedEvents.onError?.({ data: 150, target: fakePlayer });
    expect(events.some((e) => e.type === 'embedRestricted' && e.code === 150)).toBe(true);

    // Other errors (2, 5, 100) emit error
    capturedEvents.onError?.({ data: 100, target: fakePlayer });
    expect(events.some((e) => e.type === 'error')).toBe(true);

    driver.dispose();
  });

  it('maps YouTube error codes accurately', () => {
    expect(describeYouTubeError(101).embedRestricted).toBe(true);
    expect(describeYouTubeError(150).embedRestricted).toBe(true);
    expect(describeYouTubeError(2).embedRestricted).toBe(false);
    expect(describeYouTubeError(5).embedRestricted).toBe(false);
    expect(describeYouTubeError(100).embedRestricted).toBe(false);
  });
});
