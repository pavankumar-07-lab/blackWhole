import { DEFAULT_EQ_BANDS, ISO_15_FREQUENCIES, type EqBand } from '../types/settings';

export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  'Harman Neutral': [2.5, 2.0, 1.2, 0.4, 0, -0.5, -0.3, 0, 0.5, 1.2, 2.0, 2.5, 2.0, 1.0, 0.5],
  'Warm Vinyl': [3.0, 2.5, 2.0, 1.5, 1.0, 0.5, 0, -0.5, -0.5, -1.0, -1.5, -2.0, -2.5, -3.0, -3.5],
  'Vocal Clarity': [-2.0, -1.5, -1.0, -0.5, 0, 0.8, 1.5, 2.5, 3.2, 3.0, 2.4, 1.5, 0.8, 0.5, 0],
  'Deep Bass': [6.0, 5.5, 4.5, 3.0, 1.5, 0.5, 0, 0, 0, 0.5, 0.8, 1.0, 1.0, 0.8, 0.5],
  Classical: [0, 0, 0, 0, 0, 0, -0.5, -0.5, 0, 0.5, 1.0, 1.8, 2.2, 2.5, 2.0],
  Electronic: [4.5, 4.0, 3.0, 1.5, 0, -1.0, -0.5, 0.5, 1.5, 2.0, 2.5, 3.0, 3.2, 3.0, 2.5],
  'Late Night': [3.5, 3.0, 2.0, 1.0, 0, -1.0, -1.5, -1.0, 0, 1.0, 1.5, 2.0, 1.5, 1.0, 0.5],
};

/**
 * Parses AutoEq / EqualizerAPO ParametricEQ text into preamp and 15-band ISO approximation.
 */
export function parseAutoEqParametric(text: string): {
  preampDb: number;
  bands: EqBand[];
  filterCount: number;
} {
  let preampDb = 0;
  const bands: EqBand[] = DEFAULT_EQ_BANDS.map((b) => ({ ...b }));
  let filterCount = 0;

  const preampMatch = text.match(/Preamp:\s*([+-]?\d+(?:\.\d+)?)\s*dB/i);
  if (preampMatch?.[1]) {
    preampDb = Math.max(-12, Math.min(6, Number(preampMatch[1])));
  }

  const filterRegex =
    /Filter\s+\d+:\s+ON\s+(?:PK|LSC|HSC|LP|HP)\s+Fc\s+(\d+(?:\.\d+)?)\s*Hz\s+Gain\s+([+-]?\d+(?:\.\d+)?)\s*dB(?:\s+Q\s+(\d+(?:\.\d+)?))?/gi;

  let match: RegExpExecArray | null;
  while ((match = filterRegex.exec(text)) !== null) {
    const fc = Number(match[1]);
    const gain = Number(match[2]);
    if (!Number.isFinite(fc) || !Number.isFinite(gain)) continue;
    filterCount++;

    // Map to nearest ISO band and accumulate bounded gain
    let bestIdx = 0;
    let bestDist = Infinity;
    ISO_15_FREQUENCIES.forEach((isoFc, idx) => {
      const dist = Math.abs(Math.log2(fc / isoFc));
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = idx;
      }
    });
    const band = bands[bestIdx];
    if (band) {
      band.gain = Math.max(-12, Math.min(12, Number((band.gain + gain).toFixed(2))));
    }
  }

  return { preampDb, bands, filterCount };
}
