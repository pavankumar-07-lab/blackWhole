import { describe, expect, it, vi, beforeEach } from 'vitest';
import { buildSignalPathInfo, classifyResolution, getActiveDspStages } from '../signalPath';
import { computeNormalizationGainDb, estimateLufsFromPcm } from '../loudness';
import { parseAutoEqParametric } from '../eqPresets';
import { AudioEngine } from '../AudioEngine';
import { DEFAULT_SETTINGS } from '../../types/settings';
import type { StreamInfo, Track } from '../../types/music';

const sampleTrack: Track = {
  id: 'ia:test:01',
  source: 'internetArchive',
  sourceTrackId: 'test:01',
  title: 'Event Horizon',
  artist: 'Kepler',
  duration: 210,
  sampleRate: 96000,
  bitDepth: 24,
  codec: 'FLAC',
  lossless: true,
  license: {
    name: 'CC BY-SA 4.0',
    attribution: 'Kepler',
  },
};

const sampleStream: StreamInfo = {
  url: 'https://archive.org/download/test/track.flac',
  codec: 'flac',
  container: 'FLAC',
  sampleRate: 96000,
  bitDepth: 24,
  lossless: true,
  license: sampleTrack.license,
  attribution: 'Kepler',
};

describe('Signal path & resolution classification', () => {
  it('classifies 24-bit / 96kHz FLAC as Hi-Res', () => {
    expect(classifyResolution(sampleStream)).toBe('Hi-Res');
  });

  it('classifies 16-bit / 44.1kHz FLAC as Lossless', () => {
    expect(
      classifyResolution({
        codec: 'flac',
        lossless: true,
        bitDepth: 16,
        sampleRate: 44100,
      }),
    ).toBe('Lossless');
  });

  it('classifies MP3 320 kbps as Lossy', () => {
    expect(
      classifyResolution({
        codec: 'mp3',
        lossless: false,
        bitrate: 320,
        sampleRate: 44100,
      }),
    ).toBe('Lossy');
  });

  it('reports empty active DSP stages when all stages are off/default', () => {
    expect(getActiveDspStages(DEFAULT_SETTINGS.dsp)).toEqual([]);
  });

  it('reports resampling when context sample rate differs from source sample rate', () => {
    const info = buildSignalPathInfo({
      track: sampleTrack,
      stream: sampleStream,
      contextSampleRate: 48000,
      dsp: { ...DEFAULT_SETTINGS.dsp, spatial8dEnabled: true },
      outputDevice: 'USB DAC',
    });
    expect(info.badge).toBe('Hi-Res');
    expect(info.resamplingActive).toBe(true);
    expect(info.activeDspStages).toContain('8D Spatial Orbit');
    expect(info.outputDevice).toBe('USB DAC');
  });
});

describe('Loudness & AutoEq', () => {
  it('computes normalization gain from ReplayGain and LUFS', () => {
    expect(computeNormalizationGainDb('off', -5, -12)).toBe(0);
    // -5 dB ReplayGain targets -18 LUFS; Normal (-14) shifts +4 => -1 dB
    expect(computeNormalizationGainDb('normal', -5)).toBe(-1);
    // -20 LUFS track with Normal (-14) needs +6 dB
    expect(computeNormalizationGainDb('normal', undefined, -20)).toBe(6);
  });

  it('estimates LUFS for a full-scale sine wave near -3.7 LUFS', () => {
    const len = 4096;
    const ch = new Float32Array(len);
    for (let i = 0; i < len; i++) ch[i] = Math.sin((2 * Math.PI * 440 * i) / 44100);
    const lufs = estimateLufsFromPcm([ch, ch]);
    expect(lufs).toBeGreaterThan(-5);
    expect(lufs).toBeLessThan(-3);
  });

  it('parses AutoEq parametric EQ text into preamp and ISO bands', () => {
    const text = `
Preamp: -4.5 dB
Filter 1: ON PK Fc 100 Hz Gain 3.0 dB Q 1.41
Filter 2: ON PK Fc 4000 Hz Gain -2.5 dB Q 2.00
`;
    const parsed = parseAutoEqParametric(text);
    expect(parsed.preampDb).toBe(-4.5);
    expect(parsed.filterCount).toBe(2);
    const band100 = parsed.bands.find((b) => b.frequency === 100);
    const band4000 = parsed.bands.find((b) => b.frequency === 4000);
    expect(band100?.gain).toBe(3);
    expect(band4000?.gain).toBe(-2.5);
  });
});

describe('AudioEngine core', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes, updates speed/DSP, manages sleep timer, and reports signal path', async () => {
    const engine = new AudioEngine(DEFAULT_SETTINGS.dsp);
    const events: string[] = [];
    const unsub = engine.subscribe((ev) => events.push(ev.type));

    engine.updateDsp({ ...DEFAULT_SETTINGS.dsp, speed: 1.25, eqEnabled: true });
    const endsAt = engine.setSleepTimer(15);
    expect(endsAt).toBeTypeOf('number');
    engine.clearSleepTimer();

    const sig = engine.getSignalPath();
    expect(sig.source).toBe('none');
    expect(sig.activeDspStages.some((s) => s.includes('Remix'))).toBe(true);

    unsub();
    engine.dispose();
  });
});
