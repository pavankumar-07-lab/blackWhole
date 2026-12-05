import { ISO_15_FREQUENCIES, type DspSettings } from '../../types/settings';
import { computeNormalizationGainDb } from '../loudness';

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

/**
 * Generates a realistic decaying stereo room impulse response for the ConvolverNode.
 */
function createImpulseResponse(ctx: AudioContext, durationSec = 2.2, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * durationSec));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const env = Math.pow(1 - i / length, decay);
      data[i] = (Math.random() * 2 - 1) * env * 0.45;
    }
  }
  return impulse;
}

export class DspGraph {
  readonly ctx: AudioContext;
  readonly input: GainNode;
  readonly analyser: AnalyserNode;
  readonly masterGain: GainNode;

  private preampGain: GainNode;
  private eqNodes: BiquadFilterNode[];
  private bassNode: BiquadFilterNode;
  private trebleNode: BiquadFilterNode;
  private balancePanner: StereoPannerNode;
  private clarityPresence: BiquadFilterNode;
  private clarityAir: BiquadFilterNode;

  // Mid-side stereo width network
  private widthSplitter: ChannelSplitterNode;
  private widthMerger: ChannelMergerNode;
  private midGain: GainNode;
  private sideGainL: GainNode;
  private sideGainR: GainNode;

  // Reverb dry/wet
  private reverbDry: GainNode;
  private reverbWet: GainNode;
  private convolver: ConvolverNode;

  // 8D & 3D spatial
  private panner8d: StereoPannerNode;
  private spatialDelay: DelayNode;
  private spatialDelayWet: GainNode;
  private panner3d: PannerNode;

  // Limiter
  private limiter: DynamicsCompressorNode;

  private spatialTimer: number | null = null;
  private spatialPhase = 0;
  private frequencyBins: Uint8Array;
  private currentNormalizationDb = 0;
  private lastSettings: DspSettings | null = null;

  constructor(ctx: AudioContext) {
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.preampGain = ctx.createGain();

    // 15-band ISO graphic EQ
    this.eqNodes = ISO_15_FREQUENCIES.map((freq) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = 0;
      return f;
    });

    // Tone & Balance
    this.bassNode = ctx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 85;
    this.bassNode.gain.value = 0;

    this.trebleNode = ctx.createBiquadFilter();
    this.trebleNode.type = 'highshelf';
    this.trebleNode.frequency.value = 10000;
    this.trebleNode.gain.value = 0;

    this.balancePanner = ctx.createStereoPanner();
    this.balancePanner.pan.value = 0;

    // Clarity tone curve
    this.clarityPresence = ctx.createBiquadFilter();
    this.clarityPresence.type = 'peaking';
    this.clarityPresence.frequency.value = 3200;
    this.clarityPresence.Q.value = 0.9;
    this.clarityPresence.gain.value = 0;

    this.clarityAir = ctx.createBiquadFilter();
    this.clarityAir.type = 'highshelf';
    this.clarityAir.frequency.value = 12000;
    this.clarityAir.gain.value = 0;

    // Stereo width M/S matrix:
    // L_out = 0.5*(L+R) + width*0.5*(L-R)
    // R_out = 0.5*(L+R) - width*0.5*(L-R)
    this.widthSplitter = ctx.createChannelSplitter(2);
    this.widthMerger = ctx.createChannelMerger(2);
    this.midGain = ctx.createGain();
    this.midGain.gain.value = 0.5;
    this.sideGainL = ctx.createGain();
    this.sideGainL.gain.value = 0.5;
    this.sideGainR = ctx.createGain();
    this.sideGainR.gain.value = 0.5;

    const invSideR = ctx.createGain();
    invSideR.gain.value = -1;

    // Mid = L + R -> both L & R output
    this.widthSplitter.connect(this.midGain, 0);
    this.widthSplitter.connect(this.midGain, 1);
    this.midGain.connect(this.widthMerger, 0, 0);
    this.midGain.connect(this.widthMerger, 0, 1);

    // Side = L - R
    const lMinusR = ctx.createGain();
    const negR = ctx.createGain();
    negR.gain.value = -1;
    this.widthSplitter.connect(lMinusR, 0);
    this.widthSplitter.connect(negR, 1);
    negR.connect(lMinusR);

    lMinusR.connect(this.sideGainL);
    lMinusR.connect(this.sideGainR);
    this.sideGainL.connect(this.widthMerger, 0, 0);
    this.sideGainR.connect(invSideR);
    invSideR.connect(this.widthMerger, 0, 1);

    // Reverb dry/wet
    this.reverbDry = ctx.createGain();
    this.reverbDry.gain.value = 1;
    this.reverbWet = ctx.createGain();
    this.reverbWet.gain.value = 0;
    this.convolver = ctx.createConvolver();
    this.convolver.buffer = createImpulseResponse(ctx);
    const reverbSum = ctx.createGain();

    // 8D & 3D
    this.panner8d = ctx.createStereoPanner();
    this.spatialDelay = ctx.createDelay(0.1);
    this.spatialDelay.delayTime.value = 0.014;
    this.spatialDelayWet = ctx.createGain();
    this.spatialDelayWet.gain.value = 0;

    this.panner3d = ctx.createPanner();
    this.panner3d.panningModel = 'HRTF';
    this.panner3d.distanceModel = 'inverse';
    this.panner3d.positionX.value = 0;
    this.panner3d.positionY.value = 0;
    this.panner3d.positionZ.value = -1;

    // Soft limiter
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = 0;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 1;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.15;

    this.masterGain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.82;
    this.frequencyBins = new Uint8Array(this.analyser.frequencyBinCount);

    // Wire serial chain
    this.input.connect(this.preampGain);
    let cursor: AudioNode = this.preampGain;
    for (const eq of this.eqNodes) {
      cursor.connect(eq);
      cursor = eq;
    }
    cursor.connect(this.bassNode);
    this.bassNode.connect(this.trebleNode);
    this.trebleNode.connect(this.balancePanner);
    this.balancePanner.connect(this.clarityPresence);
    this.clarityPresence.connect(this.clarityAir);
    this.clarityAir.connect(this.widthSplitter);

    // Width output -> Reverb dry/wet
    this.widthMerger.connect(this.reverbDry);
    this.widthMerger.connect(this.convolver);
    this.convolver.connect(this.reverbWet);
    this.reverbDry.connect(reverbSum);
    this.reverbWet.connect(reverbSum);

    // Reverb sum -> 8D + subtle spatial delay -> 3D -> Limiter -> Master -> Analyser -> Destination
    reverbSum.connect(this.panner8d);
    reverbSum.connect(this.spatialDelay);
    this.spatialDelay.connect(this.spatialDelayWet);
    this.spatialDelayWet.connect(this.panner8d);

    this.panner8d.connect(this.panner3d);
    this.panner3d.connect(this.limiter);
    this.limiter.connect(this.masterGain);
    this.masterGain.connect(this.analyser);
    this.analyser.connect(ctx.destination);
  }

  applySettings(dsp: DspSettings, replayGainDb?: number, measuredLufs?: number): void {
    this.lastSettings = dsp;
    const now = this.ctx.currentTime;
    const smooth = (param: AudioParam, value: number) => {
      param.setTargetAtTime(value, now, 0.025);
    };

    // Loudness normalization + preamp
    this.currentNormalizationDb = computeNormalizationGainDb(
      dsp.loudnessTarget,
      replayGainDb,
      measuredLufs,
    );
    smooth(this.preampGain.gain, dbToGain(dsp.preampDb + this.currentNormalizationDb));

    // 15-band EQ
    this.eqNodes.forEach((node, idx) => {
      const band = dsp.eqBands[idx];
      const gain = dsp.eqEnabled && band ? band.gain : 0;
      smooth(node.gain, gain);
      if (band?.q) node.Q.value = band.q;
    });

    // Tone & balance
    smooth(this.bassNode.gain, dsp.toneEnabled ? dsp.bassBoostDb : 0);
    smooth(this.trebleNode.gain, dsp.toneEnabled ? dsp.trebleDb : 0);
    smooth(this.balancePanner.pan, dsp.toneEnabled ? dsp.balance : 0);

    // Clarity curve
    const clarityAmt = dsp.clarityEnabled ? dsp.clarityAmount : 0;
    smooth(this.clarityPresence.gain, clarityAmt * 3.8);
    smooth(this.clarityAir.gain, clarityAmt * 4.5);

    // Stereo width (1.0 = unity L/R)
    const widthHalf = 0.5 * Math.max(0, Math.min(2, dsp.stereoWidth));
    smooth(this.sideGainL.gain, widthHalf);
    smooth(this.sideGainR.gain, widthHalf);

    // Reverb (from remix preset or custom)
    const effectiveReverb =
      dsp.remixEnabled && dsp.remixPreset === 'slowedReverb'
        ? Math.max(dsp.reverbMix, 0.35)
        : dsp.remixEnabled
          ? dsp.reverbMix
          : 0;
    smooth(this.reverbDry.gain, 1 - effectiveReverb * 0.45);
    smooth(this.reverbWet.gain, effectiveReverb);

    // Soft Limiter
    if (dsp.limiterEnabled) {
      this.limiter.threshold.setTargetAtTime(-1.5, now, 0.02);
      this.limiter.knee.setTargetAtTime(6, now, 0.02);
      this.limiter.ratio.setTargetAtTime(12, now, 0.02);
    } else {
      this.limiter.threshold.setTargetAtTime(0, now, 0.02);
      this.limiter.knee.setTargetAtTime(0, now, 0.02);
      this.limiter.ratio.setTargetAtTime(1, now, 0.02);
    }

    // 8D / 3D spatial loop
    this.updateSpatialLoop(dsp);
  }

  private updateSpatialLoop(dsp: DspSettings) {
    const needSpatial = dsp.spatial8dEnabled || dsp.spatial3dEnabled;
    if (!needSpatial) {
      if (this.spatialTimer !== null) {
        window.clearInterval(this.spatialTimer);
        this.spatialTimer = null;
      }
      const now = this.ctx.currentTime;
      this.panner8d.pan.setTargetAtTime(0, now, 0.05);
      this.spatialDelayWet.gain.setTargetAtTime(0, now, 0.05);
      this.panner3d.positionX.setTargetAtTime(0, now, 0.05);
      this.panner3d.positionZ.setTargetAtTime(-1, now, 0.05);
      return;
    }

    this.spatialDelayWet.gain.setTargetAtTime(dsp.spatial8dEnabled ? 0.16 : 0, this.ctx.currentTime, 0.05);
    if (this.spatialTimer !== null) return;

    this.spatialTimer = window.setInterval(() => {
      const cur = this.lastSettings;
      if (!cur) return;
      const speedHz = Math.max(0.05, Math.min(0.6, cur.spatial8dSpeed || 0.14));
      this.spatialPhase += speedHz * 0.05 * Math.PI * 2;
      const now = this.ctx.currentTime;

      if (cur.spatial8dEnabled) {
        this.panner8d.pan.setTargetAtTime(Math.sin(this.spatialPhase) * 0.9, now, 0.03);
      } else {
        this.panner8d.pan.setTargetAtTime(0, now, 0.05);
      }

      if (cur.spatial3dEnabled) {
        const radius = 1.6;
        this.panner3d.positionX.setTargetAtTime(Math.cos(this.spatialPhase) * radius, now, 0.03);
        this.panner3d.positionZ.setTargetAtTime(Math.sin(this.spatialPhase) * radius, now, 0.03);
      } else {
        this.panner3d.positionX.setTargetAtTime(0, now, 0.05);
        this.panner3d.positionZ.setTargetAtTime(-1, now, 0.05);
      }
    }, 50);
  }

  /**
   * Returns normalized bass energy (0..1) and frequency bins for visualizer & Halo glow.
   */
  sampleVisualizer(): { bass: number; bins: Uint8Array } {
    this.analyser.getByteFrequencyData(this.frequencyBins);
    let bassSum = 0;
    const bassCount = 6;
    for (let i = 0; i < bassCount; i++) {
      bassSum += this.frequencyBins[i] ?? 0;
    }
    const bass = Math.min(1, bassSum / (bassCount * 255));
    return { bass, bins: this.frequencyBins };
  }

  /**
   * Estimates instantaneous RMS level in dBFS for skip-silence detection.
   */
  getInstantDbFs(): number {
    const buf = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i] ?? 0;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / buf.length);
    if (rms < 1e-6) return -100;
    return 20 * Math.log10(rms);
  }

  dispose(): void {
    if (this.spatialTimer !== null) {
      window.clearInterval(this.spatialTimer);
      this.spatialTimer = null;
    }
    this.input.disconnect();
    this.analyser.disconnect();
  }
}
