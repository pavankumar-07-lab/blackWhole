import type { ResolutionBadge, SignalPathInfo, StreamInfo, Track } from '../types/music';
import type { DspSettings } from '../types/settings';

const LOSSLESS_CODECS = new Set(['flac', 'alac', 'wav', 'pcm', 'aiff', 'ape', 'wv', 'dsd']);

export function classifyResolution(
  stream: Pick<StreamInfo, 'codec' | 'lossless' | 'bitDepth' | 'sampleRate'>,
): ResolutionBadge {
  const codecNorm = stream.codec.toLowerCase();
  const isLossless = stream.lossless || LOSSLESS_CODECS.has(codecNorm);
  if (!isLossless) return 'Lossy';
  const bitDepth = stream.bitDepth ?? 16;
  const sampleRate = stream.sampleRate ?? 44100;
  if (bitDepth >= 24 && sampleRate >= 44100) return 'Hi-Res';
  if (sampleRate > 48000) return 'Hi-Res';
  return 'Lossless';
}

export function getActiveDspStages(dsp: DspSettings): string[] {
  const active: string[] = [];
  if (Math.abs(dsp.preampDb) > 0.05) {
    active.push(`Preamp (${dsp.preampDb > 0 ? '+' : ''}${dsp.preampDb.toFixed(1)} dB)`);
  }
  if (dsp.eqEnabled && dsp.eqBands.some((b) => Math.abs(b.gain) > 0.05)) {
    active.push(`15-Band EQ (${dsp.eqPreset})`);
  }
  if (dsp.toneEnabled && (Math.abs(dsp.bassBoostDb) > 0.05 || Math.abs(dsp.trebleDb) > 0.05 || Math.abs(dsp.balance) > 0.02)) {
    active.push('Tone / Balance');
  }
  if (Math.abs(dsp.stereoWidth - 1) > 0.02) {
    active.push(`Stereo Width (${Math.round(dsp.stereoWidth * 100)}%)`);
  }
  if (dsp.clarityEnabled && dsp.clarityAmount > 0.01) {
    active.push('Clarity Curve');
  }
  if (dsp.remixEnabled || Math.abs(dsp.speed - 1) > 0.01 || dsp.reverbMix > 0.01) {
    active.push(`Remix (${dsp.speed.toFixed(2)}×${dsp.reverbMix > 0.01 ? ' + Reverb' : ''})`);
  }
  if (dsp.spatial8dEnabled) active.push('8D Spatial Orbit');
  if (dsp.spatial3dEnabled) active.push('3D HRTF');
  if (dsp.loudnessTarget !== 'off') active.push(`Loudness (${dsp.loudnessTarget})`);
  if (dsp.limiterEnabled) active.push('Soft Limiter');
  if (dsp.crossfadeSeconds > 0) active.push(`Crossfade (${dsp.crossfadeSeconds}s)`);
  if (dsp.skipSilence) active.push('Skip Silence');
  return active;
}

export function buildSignalPathInfo(params: {
  track: Track | null;
  stream: StreamInfo | null;
  contextSampleRate: number;
  dsp: DspSettings;
  outputDevice: string;
}): SignalPathInfo {
  const { track, stream, contextSampleRate, dsp, outputDevice } = params;
  if (!track || !stream) {
    return {
      source: 'none',
      codec: '—',
      container: '—',
      contextSampleRate,
      lossless: false,
      badge: 'Lossy',
      activeDspStages: getActiveDspStages(dsp),
      outputDevice,
      resamplingActive: false,
    };
  }

  const badge = classifyResolution(stream);
  const srcRate = stream.sampleRate ?? track.sampleRate;
  const resamplingActive = Boolean(srcRate && contextSampleRate && srcRate !== contextSampleRate);

  return {
    source: track.source,
    codec: stream.codec.toUpperCase(),
    container: stream.container ?? stream.codec.toUpperCase(),
    bitrate: stream.bitrate ?? track.bitrate,
    bitDepth: stream.bitDepth ?? track.bitDepth,
    sourceSampleRate: srcRate,
    contextSampleRate,
    lossless: badge !== 'Lossy',
    badge,
    activeDspStages: getActiveDspStages(dsp),
    outputDevice,
    resamplingActive,
  };
}
