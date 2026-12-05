import type { Track } from '../types/music';

export interface MediaSessionCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSeekTo: (seconds: number) => void;
  onSeekBy: (delta: number) => void;
}

export function setupMediaSessionHandlers(callbacks: MediaSessionCallbacks): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;

  const trySet = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // Action not supported on this platform
    }
  };

  trySet('play', callbacks.onPlay);
  trySet('pause', callbacks.onPause);
  trySet('previoustrack', callbacks.onPrevious);
  trySet('nexttrack', callbacks.onNext);
  trySet('seekto', (details) => {
    if (typeof details.seekTime === 'number') {
      callbacks.onSeekTo(details.seekTime);
    }
  });
  trySet('seekbackward', (details) => {
    callbacks.onSeekBy(-(details.seekOffset ?? 10));
  });
  trySet('seekforward', (details) => {
    callbacks.onSeekBy(details.seekOffset ?? 10);
  });
}

export function updateMediaSessionMetadata(track: Track | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }

  const artwork: MediaImage[] = track.artwork
    ? [
        { src: track.artwork, sizes: '256x256', type: 'image/jpeg' },
        { src: track.artwork, sizes: '512x512', type: 'image/jpeg' },
      ]
    : [{ src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }];

  if (typeof MediaMetadata !== 'undefined') {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title,
      artist: track.artist,
      album: track.album ?? 'Blackwhole',
      artwork,
    });
  }
}

export function updateMediaSessionPlaybackState(isPlaying: boolean): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
}

export function updateMediaSessionPosition(
  duration: number,
  position: number,
  playbackRate = 1,
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  if (typeof ms.setPositionState !== 'function') return;
  if (!Number.isFinite(duration) || duration <= 0) return;

  try {
    ms.setPositionState({
      duration,
      playbackRate: Math.max(0.25, playbackRate),
      position: Math.max(0, Math.min(duration, position)),
    });
  } catch {
    // Ignore transient invalid state
  }
}
