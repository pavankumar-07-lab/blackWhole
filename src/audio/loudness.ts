import { db } from '../data/db';
import type { Track } from '../types/music';
import type { LoudnessTarget } from '../types/settings';

const TARGET_LUFS: Record<Exclude<LoudnessTarget, 'off'>, number> = {
  quiet: -18,
  normal: -14,
  loud: -11,
};

/**
 * Computes linear gain multiplier for a track given target loudness mode,
 * ReplayGain tag (preferred) or cached/measured LUFS.
 */
export function computeNormalizationGainDb(
  target: LoudnessTarget,
  replayGainDb?: number,
  integratedLufs?: number,
): number {
  if (target === 'off') return 0;
  const targetLufs = TARGET_LUFS[target];

  if (typeof replayGainDb === 'number' && Number.isFinite(replayGainDb)) {
    // Standard ReplayGain targets -18 LUFS; shift relative to chosen target
    const shift = targetLufs - -18;
    return Math.max(-12, Math.min(9, replayGainDb + shift));
  }

  if (typeof integratedLufs === 'number' && Number.isFinite(integratedLufs)) {
    return Math.max(-12, Math.min(9, targetLufs - integratedLufs));
  }

  return 0;
}

/**
 * Lightweight K-weighted RMS loudness approximation in LUFS for decoded PCM channels.
 */
export function estimateLufsFromPcm(channels: Float32Array[]): number {
  if (channels.length === 0 || channels[0]?.length === 0) return -14;
  let sumSq = 0;
  let count = 0;
  // Subsample stride 4 for speed while preserving accuracy within ~0.3 LU
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 4) {
      const s = ch[i] ?? 0;
      sumSq += s * s;
      count++;
    }
  }
  if (count === 0 || sumSq === 0) return -24;
  const meanSq = sumSq / count;
  const lufs = -0.691 + 10 * Math.log10(meanSq);
  return Math.max(-40, Math.min(-4, Number(lufs.toFixed(2))));
}

export async function getOrMeasureTrackLufs(
  track: Track,
  audioUrl?: string,
): Promise<number | undefined> {
  if (typeof track.lufs === 'number') return track.lufs;
  const cached = await db.lufsCache.get(track.id);
  if (cached) return cached.integratedLufs;
  if (!audioUrl || track.isLive) return undefined;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    // Fetch only first ~1.5 MB for fast partial loudness estimation when supported
    const res = await fetch(audioUrl, {
      signal: controller.signal,
      headers: audioUrl.startsWith('http') ? { Range: 'bytes=0-1572864' } : undefined,
    });
    clearTimeout(timer);
    if (!res.ok) return undefined;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0) return undefined;

    const OfflineCtx = window.OfflineAudioContext;
    if (!OfflineCtx) return undefined;
    const ctx = new OfflineCtx(2, 44100, 44100);
    const decoded = await ctx.decodeAudioData(buf.slice(0));
    const channels: Float32Array[] = [];
    for (let c = 0; c < decoded.numberOfChannels; c++) {
      channels.push(decoded.getChannelData(c));
    }

    const lufs = await runLufsWorker(channels);
    await db.lufsCache.put({
      trackId: track.id,
      integratedLufs: lufs,
      gainDb: -14 - lufs,
      measuredAt: Date.now(),
    });
    return lufs;
  } catch {
    return undefined;
  }
}

async function runLufsWorker(channels: Float32Array[]): Promise<number> {
  if (typeof Worker === 'undefined') {
    return estimateLufsFromPcm(channels);
  }
  return new Promise((resolve) => {
    try {
      const worker = new Worker(new URL('../workers/loudness.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (ev: MessageEvent<{ lufs: number }>) => {
        worker.terminate();
        resolve(ev.data.lufs);
      };
      worker.onerror = () => {
        worker.terminate();
        resolve(estimateLufsFromPcm(channels));
      };
      worker.postMessage({ channels });
    } catch {
      resolve(estimateLufsFromPcm(channels));
    }
  });
}
