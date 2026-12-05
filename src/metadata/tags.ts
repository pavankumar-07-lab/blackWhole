import type { Track } from '../types/music';

const LOSSLESS_CODECS = ['flac', 'alac', 'pcm', 'wav', 'aiff', 'ape', 'wavpack'];

function uint8ToBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export async function parseLocalAudioFile(
  file: File,
  id: string,
  localFileKey: string,
): Promise<Track> {
  const fallbackTitle = file.name.replace(/\.[^.]+$/, '');
  const ext = file.name.split('.').pop()?.toLowerCase() ?? 'audio';

  try {
    const { parseBlob } = await import('music-metadata-browser');
    const meta = await parseBlob(file, { duration: true });
    const fmt = meta.format;
    const common = meta.common;
    const codec = (fmt.codec ?? ext).toLowerCase();
    const lossless = Boolean(
      fmt.lossless || LOSSLESS_CODECS.some((c) => codec.includes(c) || ext.includes(c)),
    );

    let artwork: string | undefined;
    const pic = common.picture?.[0];
    if (pic?.data) {
      artwork = `data:${pic.format || 'image/jpeg'};base64,${uint8ToBase64(pic.data)}`;
    }

    const rgTrack = common.replaygain_track_gain?.dB;

    return {
      id,
      source: 'local',
      sourceTrackId: localFileKey,
      localFileKey,
      title: common.title?.trim() || fallbackTitle,
      artist: common.artist?.trim() || common.albumartist?.trim() || 'Local Artist',
      album: common.album?.trim() || 'Local Files',
      duration: fmt.duration ?? 0,
      artwork,
      genre: common.genre?.[0],
      year: common.year,
      trackNumber: common.track?.no ?? undefined,
      codec: codec.toUpperCase(),
      bitrate: fmt.bitrate ? Math.round(fmt.bitrate / 1000) : undefined,
      sampleRate: fmt.sampleRate,
      bitDepth: fmt.bitsPerSample,
      lossless,
      replayGainDb: typeof rgTrack === 'number' ? rgTrack : undefined,
      license: {
        name: 'Local Personal Audio File',
        attribution: common.artist?.trim() || 'Local Library',
      },
    };
  } catch {
    const lossless = LOSSLESS_CODECS.includes(ext);
    return {
      id,
      source: 'local',
      sourceTrackId: localFileKey,
      localFileKey,
      title: fallbackTitle,
      artist: 'Local Artist',
      album: 'Local Files',
      duration: 0,
      codec: ext.toUpperCase(),
      lossless,
      license: {
        name: 'Local Personal Audio File',
        attribution: 'Local Library',
      },
    };
  }
}
