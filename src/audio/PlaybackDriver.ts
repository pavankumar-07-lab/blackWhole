// [yt-patch] PlaybackDriver abstraction wrapping existing AudioEngine without modifying it
import type { AudioEngine, EngineEvent } from './AudioEngine';
import type { SignalPathInfo, StreamInfo, Track } from '../types/music';

export type DriverEvent =
  | EngineEvent
  | { type: 'embedRestricted'; code: number; trackId: string }
  | { type: 'needsUserGesture'; needed: boolean }
  | { type: 'playbackRate'; rate: number };

export interface PlaybackDriver {
  readonly id: 'element' | 'youtube';
  readonly kind: 'element' | 'sdk';
  readonly supportsDsp: boolean;
  loadAndPlay(
    track: Track,
    stream: StreamInfo,
    autoplay?: boolean,
    startPosition?: number,
  ): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  setVolume(vol: number, muted?: boolean): void;
  setPlaybackRate?(rate: number): void;
  subscribe(listener: (event: DriverEvent) => void): () => void;
  getSignalPath(): SignalPathInfo;
  dispose(): void;
}

export class ElementDriver implements PlaybackDriver {
  readonly id = 'element' as const;
  readonly kind = 'element' as const;
  readonly supportsDsp = true;
  private engine: AudioEngine;

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  loadAndPlay(
    track: Track,
    stream: StreamInfo,
    autoplay = true,
    startPosition = 0,
  ): Promise<void> {
    return this.engine.loadAndPlay(track, stream, autoplay, startPosition);
  }

  play(): Promise<void> {
    return this.engine.play();
  }

  pause(): void {
    this.engine.pause();
  }

  stop(): void {
    this.engine.pause();
  }

  seek(seconds: number): void {
    this.engine.seek(seconds);
  }

  setVolume(vol: number, muted?: boolean): void {
    this.engine.setVolume(vol, muted);
  }

  subscribe(listener: (event: DriverEvent) => void): () => void {
    return this.engine.subscribe(listener);
  }

  getSignalPath(): SignalPathInfo {
    return this.engine.getSignalPath();
  }

  dispose(): void {
    this.engine.dispose();
  }
}
