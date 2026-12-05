import { parseM3U, parsePlaylistCsv } from '../data/importExport';

self.onmessage = (ev: MessageEvent<{ kind: 'csv' | 'm3u'; content: string }>) => {
  const { kind, content } = ev.data;
  if (kind === 'm3u') {
    const items = parseM3U(content);
    self.postMessage({ detectedFormat: 'M3U', items });
  } else {
    const parsed = parsePlaylistCsv(content);
    self.postMessage(parsed);
  }
};
