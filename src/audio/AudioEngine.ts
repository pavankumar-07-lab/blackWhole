import { DspGraph } from './dsp/DspGraph';
import { cacheAudioFromUrl, getCachedAudioObjectUrl } from './audioCache';
import { getOrMeasureTrackLufs } from './loudness';
import {
  setupMediaSessionHandlers,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from './mediaSession';
import { buildSignalPathInfo } from './signalPath';
import type { SignalPathInfo, StreamInfo, Track } from '../types/music';
import type { DspSettings } from '../types/settings';

export type EngineEvent =
  | { type: 'time'; currentTime: number; duration: number; buffered: number }
  | { type: 'state'; isPlaying: boolean }
  | { type: 'ended' }
  | { type: 'gaplessAdvance'; track: Track; stream: StreamInfo }
  | { type: 'signalPath'; info: SignalPathInfo }
  | { type: 'visualizer'; bass: number; bins: Uint8Array }
  | { type: 'error'; message: string };

interface Deck {
  audio: HTMLAudioElement;
  sourceNode: MediaElementAudioSourceNode | null;
  gainNode: GainNode | null;
  track: Track | null;
  stream: StreamInfo | null;
  objectUrl: string | null;
  measuredLufs?: number;
}

const SUPPORTED_RATES = [44100, 48000, 88200, 96000, 176400, 192000];

function pickClosestSupportedRate(rate?: number): number | undefined {
  if (!rate || !Number.isFinite(rate)) return undefined;
  if (SUPPORTED_RATES.includes(rate)) return rate;
  return SUPPORTED_RATES.reduce((best, r) =>
    Math.abs(r - rate) < Math.abs(best - rate) ? r : best,
  );
}

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private dspGraph: DspGraph | null = null;
  private decks: [Deck, Deck];
  private activeDeckIndex: 0 | 1 = 0;
  private listeners = new Set<(event: EngineEvent) => void>();
  private dspSettings: DspSettings;
  private masterVolume = 1;
  private muted = false;
  private isCrossfading = false;
  private crossfadeInterval: number | null = null;
  private visualizerRaf: number | null = null;
  private silenceStartMs: number | null = null;
  private sleepTimeout: number | null = null;
  private sleepFadeTimer: number | null = null;
  private sleepAfterTrack = false;
  private outputDeviceLabel = 'System Default Output';
  private cacheLimitMb = 512;
  private preloadedTrackId: string | null = null;
  private directFallbackAudio: HTMLAudioElement | null = null;
  private usingDirectFallback = false;

  constructor(initialDsp: DspSettings) {
    this.dspSettings = initialDsp;
    this.decks = [this.createDeck(), this.createDeck()];
    this.attachDeckListeners(0);
    this.attachDeckListeners(1);
    void this.refreshOutputDeviceLabel();
  }

  private createDeck(): Deck {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    return {
      audio,
      sourceNode: null,
      gainNode: null,
      track: null,
      stream: null,
      objectUrl: null,
    };
  }

  private get activeDeck(): Deck {
    return this.decks[this.activeDeckIndex];
  }

  private get standbyDeck(): Deck {
    return this.decks[this.activeDeckIndex === 0 ? 1 : 0];
  }

  subscribe(listener: (event: EngineEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(event: EngineEvent) {
    for (const fn of this.listeners) fn(event);
  }

  initMediaSession(callbacks: {
    onPlay: () => void;
    onPause: () => void;
    onPrevious: () => void;
    onNext: () => void;
    onSeekTo: (s: number) => void;
    onSeekBy: (delta: number) => void;
  }): void {
    setupMediaSessionHandlers(callbacks);
  }

  private async refreshOutputDeviceLabel(): Promise<void> {
    try {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) return;
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = devices.filter((d) => d.kind === 'audiooutput');
      const def = outputs.find((d) => d.deviceId === 'default') ?? outputs[0];
      if (def?.label) this.outputDeviceLabel = def.label;
    } catch {
      // Ignore permission restrictions
    }
  }

  private async ensureContext(desiredSampleRate?: number): Promise<void> {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const targetRate = pickClosestSupportedRate(desiredSampleRate);
    if (this.ctx && targetRate && Math.abs(this.ctx.sampleRate - targetRate) > 100) {
      await this.recreateContext(targetRate);
      return;
    }

    if (!this.ctx) {
      this.ctx = this.createAudioContext(AudioCtx, targetRate);
      this.dspGraph = new DspGraph(this.ctx);
      this.dspGraph.applySettings(this.dspSettings);
      this.applyMasterVolume();
      this.connectDecksToGraph();
    }

    if (this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
  }

  private createAudioContext(
    AudioCtx: typeof AudioContext,
    sampleRate?: number,
  ): AudioContext {
    if (sampleRate) {
      try {
        return new AudioCtx({ sampleRate, latencyHint: 'playback' });
      } catch {
        // Browser does not allow custom sampleRate; fall back to hardware default
      }
    }
    return new AudioCtx({ latencyHint: 'playback' });
  }

  private async recreateContext(targetRate: number): Promise<void> {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const oldDeckA = this.decks[0];
    const oldDeckB = this.decks[1];
    const wasPlaying = !this.activeDeck.audio.paused;
    const pos = this.activeDeck.audio.currentTime;
    const activeTrack = this.activeDeck.track;
    const activeStream = this.activeDeck.stream;
    const activeSrc = this.activeDeck.audio.src;

    this.dspGraph?.dispose();
    await this.ctx?.close().catch(() => {});

    this.ctx = this.createAudioContext(AudioCtx, targetRate);
    this.dspGraph = new DspGraph(this.ctx);

    // MediaElementAudioSourceNode cannot be re-bound across contexts, so create fresh elements
    oldDeckA.audio.pause();
    oldDeckB.audio.pause();
    this.decks = [this.createDeck(), this.createDeck()];
    this.attachDeckListeners(0);
    this.attachDeckListeners(1);
    this.connectDecksToGraph();

    if (activeTrack && activeStream && activeSrc) {
      const deck = this.activeDeck;
      deck.track = activeTrack;
      deck.stream = activeStream;
      deck.audio.src = activeSrc;
      deck.audio.currentTime = pos;
      this.applyPlaybackSpeed(deck.audio);
      if (wasPlaying) {
        await deck.audio.play().catch(() => {});
      }
    }

    this.dspGraph.applySettings(
      this.dspSettings,
      this.activeDeck.track?.replayGainDb,
      this.activeDeck.measuredLufs,
    );
    this.applyMasterVolume();
  }

  private connectDecksToGraph(): void {
    if (!this.ctx || !this.dspGraph) return;
    for (const deck of this.decks) {
      if (!deck.sourceNode) {
        deck.sourceNode = this.ctx.createMediaElementSource(deck.audio);
        deck.gainNode = this.ctx.createGain();
        deck.gainNode.gain.value = deck === this.activeDeck ? 1 : 0;
        deck.sourceNode.connect(deck.gainNode);
        deck.gainNode.connect(this.dspGraph.input);
      }
    }
  }

  private attachDeckListeners(index: 0 | 1): void {
    const audio = this.decks[index].audio;

    audio.addEventListener('timeupdate', () => {
      if (index !== this.activeDeckIndex || this.usingDirectFallback) return;
      const duration = Number.isFinite(audio.duration)
        ? audio.duration
        : (this.activeDeck.track?.duration ?? 0);
      const buffered =
        audio.buffered.length > 0 ? audio.buffered.end(audio.buffered.length - 1) : 0;
      this.emit({
        type: 'time',
        currentTime: audio.currentTime,
        duration,
        buffered,
      });
      updateMediaSessionPosition(duration, audio.currentTime, audio.playbackRate);
      this.checkCrossfadeWindow(audio.currentTime, duration);
      this.checkSkipSilence();
    });

    audio.addEventListener('play', () => {
      if (index !== this.activeDeckIndex) return;
      this.emit({ type: 'state', isPlaying: true });
      updateMediaSessionPlaybackState(true);
      this.startVisualizerLoop();
    });

    audio.addEventListener('pause', () => {
      if (index !== this.activeDeckIndex || this.isCrossfading) return;
      this.emit({ type: 'state', isPlaying: false });
      updateMediaSessionPlaybackState(false);
    });

    audio.addEventListener('ended', () => {
      if (index !== this.activeDeckIndex) return;
      if (this.sleepAfterTrack) {
        this.sleepAfterTrack = false;
        this.emit({ type: 'state', isPlaying: false });
        return;
      }
      if (this.standbyDeck.track && this.standbyDeck.stream && this.standbyDeck.audio.src) {
        void this.activateStandbyGapless();
      } else {
        this.emit({ type: 'ended' });
      }
    });

    audio.addEventListener('error', () => {
      if (index !== this.activeDeckIndex) return;
      const track = this.activeDeck.track;
      const stream = this.activeDeck.stream;
      // If a live stream fails under CORS anonymous mode, retry on direct fallback audio element
      if (track?.isLive && stream?.url && !this.usingDirectFallback) {
        this.playDirectFallback(track, stream);
        return;
      }
      this.emit({
        type: 'error',
        message: 'Unable to decode or stream this audio source.',
      });
    });
  }

  private playDirectFallback(track: Track, stream: StreamInfo): void {
    this.usingDirectFallback = true;
    this.activeDeck.audio.pause();
    if (!this.directFallbackAudio) {
      this.directFallbackAudio = new Audio();
      this.directFallbackAudio.addEventListener('play', () => {
        this.emit({ type: 'state', isPlaying: true });
      });
      this.directFallbackAudio.addEventListener('pause', () => {
        this.emit({ type: 'state', isPlaying: false });
      });
      this.directFallbackAudio.addEventListener('timeupdate', () => {
        if (!this.directFallbackAudio || !this.usingDirectFallback) return;
        this.emit({
          type: 'time',
          currentTime: this.directFallbackAudio.currentTime,
          duration: track.duration || 0,
          buffered: 0,
        });
      });
      this.directFallbackAudio.addEventListener('error', () => {
        this.emit({ type: 'error', message: 'Stream unavailable or blocked by server.' });
      });
    }
    this.directFallbackAudio.src = stream.url;
    this.directFallbackAudio.volume = this.muted ? 0 : this.masterVolume;
    void this.directFallbackAudio.play().catch(() => {});
  }

  async loadAndPlay(track: Track, stream: StreamInfo, autoplay = true, startPosition = 0): Promise<void> {
    this.stopDirectFallback();
    this.cancelCrossfade();

    // Check if already preloaded on standby deck for instant start
    if (this.standbyDeck.track?.id === track.id && this.standbyDeck.audio.src) {
      await this.activateStandbyGapless(autoplay, startPosition);
      return;
    }

    await this.ensureContext(stream.sampleRate ?? track.sampleRate);
    const deck = this.activeDeck;
    this.revokeDeckObjectUrl(deck);

    const cachedUrl = await getCachedAudioObjectUrl(track.id);
    const resolvedUrl = cachedUrl ?? stream.url;
    if (cachedUrl) deck.objectUrl = cachedUrl;

    deck.track = track;
    deck.stream = stream;
    deck.measuredLufs = undefined;
    deck.audio.crossOrigin = resolvedUrl.startsWith('blob:') ? null : 'anonymous';
    deck.audio.src = resolvedUrl;
    if (deck.gainNode && this.ctx) {
      deck.gainNode.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    this.applyPlaybackSpeed(deck.audio);

    if (startPosition > 0) {
      deck.audio.addEventListener(
        'loadedmetadata',
        () => {
          deck.audio.currentTime = startPosition;
        },
        { once: true },
      );
    }

    updateMediaSessionMetadata(track);
    this.emitSignalPath();

    // Measure LUFS asynchronously in background if loudness normalization is enabled
    if (this.dspSettings.loudnessTarget !== 'off') {
      void getOrMeasureTrackLufs(track, resolvedUrl).then((lufs) => {
        if (this.activeDeck.track?.id === track.id && lufs !== undefined) {
          this.activeDeck.measuredLufs = lufs;
          this.dspGraph?.applySettings(this.dspSettings, track.replayGainDb, lufs);
        }
      });
    }

    if (autoplay) {
      await deck.audio.play().catch((err) => {
        if (track.isLive) {
          this.playDirectFallback(track, stream);
        } else {
          this.emit({ type: 'error', message: String(err?.message ?? 'Playback blocked') });
        }
      });
    }

    // Cache non-live remote audio in background for instant seek / LRU cache
    if (!cachedUrl && !track.isLive && !resolvedUrl.startsWith('blob:')) {
      void cacheAudioFromUrl({
        track,
        url: resolvedUrl,
        limitMb: this.cacheLimitMb,
        pinAsDownload: false,
      }).catch(() => {});
    }
  }

  async preloadNext(track: Track | null, stream: StreamInfo | null): Promise<void> {
    if (!track || !stream) {
      this.clearStandbyDeck();
      return;
    }
    if (this.preloadedTrackId === track.id) return;
    this.preloadedTrackId = track.id;

    const deck = this.standbyDeck;
    this.revokeDeckObjectUrl(deck);
    const cachedUrl = await getCachedAudioObjectUrl(track.id);
    const url = cachedUrl ?? stream.url;
    if (cachedUrl) deck.objectUrl = cachedUrl;

    deck.track = track;
    deck.stream = stream;
    deck.audio.crossOrigin = url.startsWith('blob:') ? null : 'anonymous';
    deck.audio.src = url;
    this.applyPlaybackSpeed(deck.audio);
    deck.audio.load();

    // Prefetch into Cache Storage in background for gapless + offline readiness
    if (!cachedUrl && !track.isLive && !url.startsWith('blob:')) {
      void cacheAudioFromUrl({
        track,
        url,
        limitMb: this.cacheLimitMb,
        pinAsDownload: false,
      }).catch(() => {});
    }
  }

  private async activateStandbyGapless(autoplay = true, startPosition = 0): Promise<void> {
    const prevDeck = this.activeDeck;
    const nextIdx: 0 | 1 = this.activeDeckIndex === 0 ? 1 : 0;
    const nextDeck = this.decks[nextIdx];
    if (!nextDeck.track || !nextDeck.stream) return;

    this.activeDeckIndex = nextIdx;
    if (nextDeck.gainNode && this.ctx) {
      nextDeck.gainNode.gain.setValueAtTime(1, this.ctx.currentTime);
    }
    if (prevDeck.gainNode && this.ctx) {
      prevDeck.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
    }
    prevDeck.audio.pause();
    prevDeck.audio.currentTime = 0;

    if (startPosition > 0) nextDeck.audio.currentTime = startPosition;
    this.applyPlaybackSpeed(nextDeck.audio);

    if (autoplay) {
      await nextDeck.audio.play().catch(() => {});
    }
    updateMediaSessionMetadata(nextDeck.track);
    this.emit({ type: 'gaplessAdvance', track: nextDeck.track, stream: nextDeck.stream });
    this.emitSignalPath();

    // Handle sample rate switch if the new track has a different native rate
    const targetRate = pickClosestSupportedRate(
      nextDeck.stream.sampleRate ?? nextDeck.track.sampleRate,
    );
    if (this.ctx && targetRate && Math.abs(this.ctx.sampleRate - targetRate) > 100) {
      await this.recreateContext(targetRate);
    }
  }

  private checkCrossfadeWindow(currentTime: number, duration: number): void {
    const cf = this.dspSettings.crossfadeSeconds;
    if (cf <= 0 || this.isCrossfading || !duration || !this.standbyDeck.track) return;
    if (this.activeDeck.track?.isLive) return;
    const remaining = duration - currentTime;
    if (remaining > 0.15 && remaining <= cf) {
      this.startEqualPowerCrossfade(cf);
    }
  }

  private startEqualPowerCrossfade(seconds: number): void {
    if (!this.ctx || !this.activeDeck.gainNode || !this.standbyDeck.gainNode) return;
    if (!this.standbyDeck.track || !this.standbyDeck.stream) return;

    this.isCrossfading = true;
    const outDeck = this.activeDeck;
    const inDeck = this.standbyDeck;
    const nextIdx: 0 | 1 = this.activeDeckIndex === 0 ? 1 : 0;

    this.applyPlaybackSpeed(inDeck.audio);
    void inDeck.audio.play().catch(() => {});

    const startMs = performance.now();
    const totalMs = Math.max(500, seconds * 1000);

    this.crossfadeInterval = window.setInterval(() => {
      const elapsed = performance.now() - startMs;
      const t = Math.min(1, elapsed / totalMs);
      const outGain = Math.cos(t * Math.PI * 0.5);
      const inGain = Math.sin(t * Math.PI * 0.5);

      if (this.ctx && outDeck.gainNode && inDeck.gainNode) {
        outDeck.gainNode.gain.setValueAtTime(outGain, this.ctx.currentTime);
        inDeck.gainNode.gain.setValueAtTime(inGain, this.ctx.currentTime);
      }

      if (t >= 1) {
        this.cancelCrossfade();
        outDeck.audio.pause();
        outDeck.audio.currentTime = 0;
        this.activeDeckIndex = nextIdx;
        if (inDeck.track && inDeck.stream) {
          updateMediaSessionMetadata(inDeck.track);
          this.emit({ type: 'gaplessAdvance', track: inDeck.track, stream: inDeck.stream });
          this.emitSignalPath();
        }
      }
    }, 40);
  }

  private cancelCrossfade(): void {
    if (this.crossfadeInterval !== null) {
      window.clearInterval(this.crossfadeInterval);
      this.crossfadeInterval = null;
    }
    this.isCrossfading = false;
  }

  private checkSkipSilence(): void {
    if (!this.dspSettings.skipSilence || !this.dspGraph || this.activeDeck.audio.paused) {
      this.silenceStartMs = null;
      return;
    }
    if (this.activeDeck.track?.isLive) return;
    const dbFs = this.dspGraph.getInstantDbFs();
    if (dbFs < -48) {
      if (this.silenceStartMs === null) {
        this.silenceStartMs = performance.now();
      } else if (performance.now() - this.silenceStartMs > 1200) {
        this.silenceStartMs = null;
        const dur = this.activeDeck.audio.duration || 0;
        if (dur > 0 && this.activeDeck.audio.currentTime + 1.5 < dur) {
          this.activeDeck.audio.currentTime += 1.2;
        }
      }
    } else {
      this.silenceStartMs = null;
    }
  }

  async play(): Promise<void> {
    if (this.usingDirectFallback && this.directFallbackAudio) {
      await this.directFallbackAudio.play().catch(() => {});
      return;
    }
    await this.ensureContext();
    await this.activeDeck.audio.play().catch(() => {});
  }

  pause(): void {
    if (this.usingDirectFallback && this.directFallbackAudio) {
      this.directFallbackAudio.pause();
      return;
    }
    this.activeDeck.audio.pause();
  }

  seek(seconds: number): void {
    if (this.usingDirectFallback && this.directFallbackAudio) return;
    const audio = this.activeDeck.audio;
    if (!Number.isFinite(seconds)) return;
    const max = Number.isFinite(audio.duration) ? audio.duration : seconds;
    audio.currentTime = Math.max(0, Math.min(max, seconds));
    this.emit({
      type: 'time',
      currentTime: audio.currentTime,
      duration: max,
      buffered: audio.buffered.length > 0 ? audio.buffered.end(audio.buffered.length - 1) : 0,
    });
  }

  setVolume(vol: number, muted = this.muted): void {
    this.masterVolume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    this.applyMasterVolume();
  }

  private applyMasterVolume(): void {
    const gain = this.muted ? 0 : this.masterVolume;
    if (this.dspGraph && this.ctx) {
      this.dspGraph.masterGain.gain.setTargetAtTime(gain, this.ctx.currentTime, 0.02);
    }
    if (this.directFallbackAudio) {
      this.directFallbackAudio.volume = gain;
    }
  }

  updateDsp(dsp: DspSettings): void {
    this.dspSettings = dsp;
    this.applyPlaybackSpeed(this.activeDeck.audio);
    this.applyPlaybackSpeed(this.standbyDeck.audio);
    this.dspGraph?.applySettings(
      dsp,
      this.activeDeck.track?.replayGainDb,
      this.activeDeck.measuredLufs,
    );
    this.emitSignalPath();
  }

  setCacheLimitMb(mb: number): void {
    this.cacheLimitMb = Math.max(64, mb);
  }

  private applyPlaybackSpeed(audio: HTMLAudioElement): void {
    const dsp = this.dspSettings;
    let rate = dsp.speed;
    let preservesPitch = dsp.preservesPitch;

    if (dsp.remixEnabled) {
      if (dsp.remixPreset === 'nightcore') {
        rate = 1.25;
        preservesPitch = false;
      } else if (dsp.remixPreset === 'slowedReverb') {
        rate = 0.85;
        preservesPitch = false;
      }
    }

    audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
    const anyAudio = audio as HTMLAudioElement & {
      preservesPitch?: boolean;
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ('preservesPitch' in anyAudio) anyAudio.preservesPitch = preservesPitch;
    if ('webkitPreservesPitch' in anyAudio) anyAudio.webkitPreservesPitch = preservesPitch;
  }

  setSleepTimer(minutes: number | 'endOfSong' | null): number | null {
    this.clearSleepTimer();
    if (minutes === null) return null;
    if (minutes === 'endOfSong') {
      this.sleepAfterTrack = true;
      return null;
    }
    const ms = minutes * 60 * 1000;
    const endsAt = Date.now() + ms;
    const fadeLead = Math.min(5000, ms / 2);

    this.sleepFadeTimer = window.setTimeout(() => {
      if (this.dspGraph && this.ctx) {
        this.dspGraph.masterGain.gain.linearRampToValueAtTime(
          0.001,
          this.ctx.currentTime + fadeLead / 1000,
        );
      }
    }, ms - fadeLead);

    this.sleepTimeout = window.setTimeout(() => {
      this.pause();
      this.applyMasterVolume();
      this.clearSleepTimer();
    }, ms);

    return endsAt;
  }

  clearSleepTimer(): void {
    this.sleepAfterTrack = false;
    if (this.sleepTimeout !== null) {
      window.clearTimeout(this.sleepTimeout);
      this.sleepTimeout = null;
    }
    if (this.sleepFadeTimer !== null) {
      window.clearTimeout(this.sleepFadeTimer);
      this.sleepFadeTimer = null;
    }
  }

  getSignalPath(): SignalPathInfo {
    return buildSignalPathInfo({
      track: this.activeDeck.track,
      stream: this.activeDeck.stream,
      contextSampleRate: this.ctx?.sampleRate ?? 48000,
      dsp: this.dspSettings,
      outputDevice: this.outputDeviceLabel,
    });
  }

  getAudioElementForCast(): HTMLAudioElement {
    return this.usingDirectFallback && this.directFallbackAudio
      ? this.directFallbackAudio
      : this.activeDeck.audio;
  }

  private emitSignalPath(): void {
    this.emit({ type: 'signalPath', info: this.getSignalPath() });
  }

  private startVisualizerLoop(): void {
    if (this.visualizerRaf !== null) return;
    const tick = () => {
      if (this.activeDeck.audio.paused || !this.dspGraph) {
        this.visualizerRaf = null;
        return;
      }
      const { bass, bins } = this.dspGraph.sampleVisualizer();
      this.emit({ type: 'visualizer', bass, bins });
      this.visualizerRaf = requestAnimationFrame(tick);
    };
    this.visualizerRaf = requestAnimationFrame(tick);
  }

  private stopDirectFallback(): void {
    this.usingDirectFallback = false;
    if (this.directFallbackAudio) {
      this.directFallbackAudio.pause();
      this.directFallbackAudio.src = '';
    }
  }

  private clearStandbyDeck(): void {
    const deck = this.standbyDeck;
    deck.audio.pause();
    deck.audio.removeAttribute('src');
    deck.track = null;
    deck.stream = null;
    this.preloadedTrackId = null;
    this.revokeDeckObjectUrl(deck);
  }

  private revokeDeckObjectUrl(deck: Deck): void {
    if (deck.objectUrl) {
      URL.revokeObjectURL(deck.objectUrl);
      deck.objectUrl = null;
    }
  }

  dispose(): void {
    this.clearSleepTimer();
    this.cancelCrossfade();
    if (this.visualizerRaf !== null) cancelAnimationFrame(this.visualizerRaf);
    this.decks.forEach((d) => {
      d.audio.pause();
      this.revokeDeckObjectUrl(d);
    });
    this.dspGraph?.dispose();
    void this.ctx?.close().catch(() => {});
  }
}
