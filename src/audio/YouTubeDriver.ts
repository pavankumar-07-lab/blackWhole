// [yt-patch] Official YouTube IFrame Player API driver (https://www.youtube.com/iframe_api)
import type { DriverEvent, PlaybackDriver } from './PlaybackDriver';
import type { SignalPathInfo, StreamInfo, Track } from '../types/music';

export interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void;
  mute(): void;
  unMute(): void;
  setPlaybackRate(suggestedRate: number): void;
  getPlaybackRate(): number;
  getCurrentTime(): number;
  getDuration(): number;
  getVideoLoadedFraction(): number;
  getPlayerState(): number;
  loadVideoById(videoId: string, startSeconds?: number): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  destroy(): void;
  getIframe(): HTMLIFrameElement;
}

export interface YTGlobal {
  Player: new (
    el: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (ev: { target: YTPlayerInstance }) => void;
        onStateChange?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onError?: (ev: { data: number; target: YTPlayerInstance }) => void;
        onPlaybackRateChange?: (ev: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';
let apiPromise: Promise<YTGlobal> | null = null;

export function resetYouTubeIframeLoaderForTests(): void {
  apiPromise = null;
}

export function loadYouTubeIframeApi(timeoutMs = 12000): Promise<YTGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube IFrame API requires a browser environment'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      apiPromise = null;
      reject(new Error('Timed out loading official YouTube IFrame API'));
    }, timeoutMs);

    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      prevReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        apiPromise = null;
        reject(new Error('YouTube IFrame API loaded without YT.Player'));
      }
    };

    const existing = document.querySelector(`script[src="${IFRAME_API_SRC}"]`);
    if (!existing) {
      const script = document.createElement('script');
      script.src = IFRAME_API_SRC;
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timer);
        apiPromise = null;
        reject(new Error('Failed to load YouTube IFrame API script (offline or blocked)'));
      };
      document.head.appendChild(script);
    }
  });

  return apiPromise;
}

export function extractYouTubeVideoId(track: Track, stream?: StreamInfo): string {
  if (track.sourceTrackId) return track.sourceTrackId;
  if (stream?.url.startsWith('youtube://')) {
    return stream.url.slice('youtube://'.length);
  }
  return track.id.replace(/^youtube:/, '');
}

export function describeYouTubeError(code: number): {
  message: string;
  embedRestricted: boolean;
} {
  switch (code) {
    case 2:
      return { message: 'Invalid YouTube video ID parameter.', embedRestricted: false };
    case 5:
      return { message: 'YouTube HTML5 player playback error.', embedRestricted: false };
    case 100:
      return { message: 'This YouTube video was removed or marked private.', embedRestricted: false };
    case 101:
    case 150:
      return {
        message: 'Embedding disabled by video owner — skipping track.',
        embedRestricted: true,
      };
    default:
      return { message: `YouTube player error (${code}).`, embedRestricted: false };
  }
}

export class YouTubeDriver implements PlaybackDriver {
  readonly id = 'youtube' as const;
  readonly kind = 'sdk' as const;
  readonly supportsDsp = false;

  private listeners = new Set<(ev: DriverEvent) => void>();
  private player: YTPlayerInstance | null = null;
  private hostEl: HTMLElement | null = null;
  private slotEl: HTMLDivElement | null = null;
  private pollTimer: number | null = null;
  private gestureTimer: number | null = null;
  private currentTrack: Track | null = null;
  private ready = false;
  private volume = 1;
  private muted = false;
  private playbackRate = 1;
  private pendingLoad: { videoId: string; autoplay: boolean; startPos: number } | null = null;

  subscribe(listener: (event: DriverEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(ev: DriverEvent): void {
    for (const fn of this.listeners) fn(ev);
  }

  /**
   * Attaches the visible >= 200x200 host container rendered by the player UI.
   */
  attachHostElement(container: HTMLElement | null): void {
    this.hostEl = container;
    if (container && this.slotEl && this.slotEl.parentElement !== container) {
      container.innerHTML = '';
      container.appendChild(this.slotEl);
    }
  }

  private ensureSlotElement(): HTMLDivElement {
    if (!this.slotEl) {
      this.slotEl = document.createElement('div');
      this.slotEl.style.width = '100%';
      this.slotEl.style.height = '100%';
      this.slotEl.style.minWidth = '200px';
      this.slotEl.style.minHeight = '200px';
    }
    if (this.hostEl && this.slotEl.parentElement !== this.hostEl) {
      this.hostEl.innerHTML = '';
      this.hostEl.appendChild(this.slotEl);
    } else if (!this.slotEl.isConnected && typeof document !== 'undefined') {
      // Fallback visible host (>=200x200) if UI container has not mounted yet
      const fallback = document.createElement('div');
      fallback.dataset.ytFallbackHost = 'true';
      fallback.style.position = 'fixed';
      fallback.style.right = '16px';
      fallback.style.bottom = '112px';
      fallback.style.width = '240px';
      fallback.style.height = '200px';
      fallback.style.zIndex = '35';
      fallback.style.borderRadius = '16px';
      fallback.style.overflow = 'hidden';
      fallback.appendChild(this.slotEl);
      document.body.appendChild(fallback);
    }
    return this.slotEl;
  }

  async loadAndPlay(
    track: Track,
    stream: StreamInfo,
    autoplay = true,
    startPosition = 0,
  ): Promise<void> {
    this.currentTrack = track;
    this.emit({ type: 'needsUserGesture', needed: false });
    this.emitSignalPath();

    const videoId = extractYouTubeVideoId(track, stream);
    const yt = await loadYouTubeIframeApi();

    if (!this.player) {
      this.pendingLoad = { videoId, autoplay, startPos: startPosition };
      const slot = this.ensureSlotElement();
      const targetDiv = document.createElement('div');
      targetDiv.style.width = '100%';
      targetDiv.style.height = '100%';
      slot.innerHTML = '';
      slot.appendChild(targetDiv);

      this.player = new yt.Player(targetDiv, {
        width: '100%',
        height: '100%',
        videoId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          origin: typeof location !== 'undefined' ? location.origin : '',
        },
        events: {
          onReady: () => {
            this.ready = true;
            this.applyVolumeToPlayer();
            this.player?.setPlaybackRate(this.playbackRate);
            const pending = this.pendingLoad;
            this.pendingLoad = null;
            if (pending) {
              if (pending.autoplay) {
                if (pending.startPos > 0) this.player?.seekTo(pending.startPos, true);
                this.player?.playVideo();
                this.armGestureGuard();
              } else {
                this.player?.cueVideoById(pending.videoId, pending.startPos);
              }
            }
            this.emitSignalPath();
          },
          onStateChange: (ev) => this.handleStateChange(ev.data),
          onError: (ev) => this.handleError(ev.data),
          onPlaybackRateChange: (ev) => {
            this.playbackRate = ev.data;
            this.emit({ type: 'playbackRate', rate: ev.data });
          },
        },
      });
      return;
    }

    if (!this.ready) {
      this.pendingLoad = { videoId, autoplay, startPos: startPosition };
      return;
    }

    if (autoplay) {
      this.player.loadVideoById(videoId, startPosition);
      this.armGestureGuard();
    } else {
      this.player.cueVideoById(videoId, startPosition);
    }
  }

  private handleStateChange(state: number): void {
    // 1 = PLAYING, 2 = PAUSED, 0 = ENDED, 3 = BUFFERING
    if (state === 1) {
      this.clearGestureGuard();
      this.emit({ type: 'needsUserGesture', needed: false });
      this.emit({ type: 'state', isPlaying: true });
      this.startPolling();
    } else if (state === 2) {
      this.clearGestureGuard();
      this.emit({ type: 'state', isPlaying: false });
      this.stopPolling();
    } else if (state === 0) {
      this.clearGestureGuard();
      this.stopPolling();
      this.emit({ type: 'state', isPlaying: false });
      this.emit({ type: 'ended' });
    } else if (state === 3) {
      this.clearGestureGuard();
    }
  }

  private handleError(code: number): void {
    this.clearGestureGuard();
    this.stopPolling();
    const desc = describeYouTubeError(code);
    if (desc.embedRestricted && this.currentTrack) {
      this.emit({
        type: 'embedRestricted',
        code,
        trackId: this.currentTrack.id,
      });
    } else {
      this.emit({ type: 'error', message: desc.message });
    }
  }

  private armGestureGuard(): void {
    this.clearGestureGuard();
    this.gestureTimer = window.setTimeout(() => {
      const state = this.player?.getPlayerState();
      if (state === -1 || state === 5) {
        this.emit({ type: 'needsUserGesture', needed: true });
      }
    }, 1800);
  }

  private clearGestureGuard(): void {
    if (this.gestureTimer !== null) {
      window.clearTimeout(this.gestureTimer);
      this.gestureTimer = null;
    }
  }

  private startPolling(): void {
    if (this.pollTimer !== null) return;
    this.pollTimer = window.setInterval(() => {
      if (!this.player || !this.ready) return;
      const cur = this.player.getCurrentTime() || 0;
      const dur = this.player.getDuration() || this.currentTrack?.duration || 0;
      const frac = this.player.getVideoLoadedFraction() || 0;
      this.emit({
        type: 'time',
        currentTime: cur,
        duration: dur,
        buffered: dur * frac,
      });
    }, 250);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  async play(): Promise<void> {
    this.player?.playVideo();
    this.emit({ type: 'needsUserGesture', needed: false });
  }

  pause(): void {
    this.player?.pauseVideo();
  }

  stop(): void {
    this.clearGestureGuard();
    this.stopPolling();
    try {
      this.player?.stopVideo();
    } catch {
      // ignore if player not ready
    }
    this.emit({ type: 'needsUserGesture', needed: false });
  }

  seek(seconds: number): void {
    if (!this.player || !this.ready) return;
    this.player.seekTo(Math.max(0, seconds), true);
  }

  setVolume(vol: number, muted = this.muted): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.muted = muted;
    this.applyVolumeToPlayer();
  }

  setPlaybackRate(rate: number): void {
    this.playbackRate = Math.max(0.75, Math.min(2, rate));
    if (this.player && this.ready) {
      this.player.setPlaybackRate(this.playbackRate);
    }
  }

  private applyVolumeToPlayer(): void {
    if (!this.player || !this.ready) return;
    if (this.muted) {
      this.player.mute();
    } else {
      this.player.unMute();
      this.player.setVolume(Math.round(this.volume * 100));
    }
  }

  getSignalPath(): SignalPathInfo {
    return {
      source: 'youtube',
      codec: 'YouTube Embedded Player',
      container: 'Official IFrame SDK',
      contextSampleRate: 0,
      lossless: false,
      badge: 'Lossy',
      activeDspStages: [],
      outputDevice: 'YouTube Player Output',
      resamplingActive: false,
      embeddedOnly: true,
      note: 'The audio is controlled by YouTube',
    };
  }

  private emitSignalPath(): void {
    this.emit({ type: 'signalPath', info: this.getSignalPath() });
  }

  dispose(): void {
    this.stop();
    try {
      this.player?.destroy();
    } catch {
      // ignore
    }
    this.player = null;
    this.ready = false;
    const fallback = this.slotEl?.parentElement;
    if (fallback?.dataset.ytFallbackHost === 'true') {
      fallback.remove();
    }
    this.slotEl?.remove();
    this.slotEl = null;
  }
}
