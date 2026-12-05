import { estimateLufsFromPcm } from '../audio/loudness';

self.onmessage = (ev: MessageEvent<{ channels: Float32Array[] }>) => {
  const lufs = estimateLufsFromPcm(ev.data.channels);
  self.postMessage({ lufs });
};
