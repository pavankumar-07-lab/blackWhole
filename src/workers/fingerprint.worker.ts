/**
 * Lightweight spectral-peak acoustic signature helper for the flagged
 * "What's this song?" local mic listener. Computes peak energy & zero-crossing
 * hash offline in a Web Worker without uploading raw audio anywhere.
 */
self.onmessage = (ev: MessageEvent<{ samples: Float32Array; sampleRate: number }>) => {
  const { samples, sampleRate } = ev.data;
  if (!samples || samples.length === 0) {
    self.postMessage({ signature: 'empty', rmsDb: -100, zeroCrossingsPerSec: 0 });
    return;
  }

  let sumSq = 0;
  let zc = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i] ?? 0;
    sumSq += s * s;
    if (i > 0 && (samples[i - 1] ?? 0) * s < 0) zc++;
  }
  const rms = Math.sqrt(sumSq / samples.length);
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -100;
  const duration = samples.length / Math.max(1, sampleRate);
  const zeroCrossingsPerSec = Math.round(zc / duration);
  const signature = `bwfp-${Math.abs(Math.round(rmsDb * 10)).toString(16)}-${zeroCrossingsPerSec.toString(16)}`;

  self.postMessage({ signature, rmsDb: Number(rmsDb.toFixed(1)), zeroCrossingsPerSec });
};
