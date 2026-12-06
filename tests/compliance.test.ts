// [yt-patch] Legal & API compliance audit across src/ and built dist/ bundle
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'googlevideo.com', regex: /googlevideo\.com/i },
  { label: 'youtubei', regex: /\byoutubei\b/i },
  { label: 'innertube', regex: /\binnertube\b/i },
  { label: 'ytdl', regex: /\bytdl(?:-core)?\b/i },
  { label: 'yt-dlp', regex: /\byt-dlp\b/i },
  { label: 'invidious', regex: /\binvidious\b/i },
  { label: 'piped', regex: /\bpiped(?:api)?\b/i },
  { label: 'jiosaavn', regex: /jiosaavn|saavn\.com/i },
  { label: 'gaana.com', regex: /gaana\.com/i },
  { label: 'wynk.in', regex: /wynk\.in/i },
  { label: 'spotify.com', regex: /spotify\.com|scdn\.co/i },
  { label: 'deezer.com', regex: /deezer\.com|dzcdn\.net/i },
  { label: 'tidal.com', regex: /tidal\.com/i },
  { label: 'qobuz.com', regex: /qobuz\.com/i },
  { label: 'music.apple.com', regex: /music\.apple\.com/i },
];

const ALLOWED_YOUTUBE_URLS = [
  'https://www.googleapis.com/youtube/v3',
  'https://www.youtube.com/iframe_api',
  'https://www.youtube.com/watch',
  'https://www.youtube.com/embed',
];

function collectFiles(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'test') continue;
      results.push(...collectFiles(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

describe('Legal & content compliance', () => {
  it('contains zero references to restricted streaming domains or YouTube extractors in src/ and dist/', () => {
    const root = process.cwd();
    const files = [
      ...collectFiles(path.join(root, 'src'), ['.ts', '.tsx']),
      ...collectFiles(path.join(root, 'dist'), ['.js', '.html']),
    ];
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const pat of FORBIDDEN_PATTERNS) {
        expect(pat.regex.test(content), `Unexpected forbidden token "${pat.label}" in ${file}`).toBe(
          false,
        );
      }

      // Every youtube.com or googleapis.com/youtube URL must match official allowlist
      const urlMatches = content.toLowerCase().match(/https?:\/\/[^\s"'`)\\]+/g) ?? [];
      for (const u of urlMatches) {
        if (u.includes('youtube.com') || u.includes('googleapis.com/youtube')) {
          const isAllowed = ALLOWED_YOUTUBE_URLS.some((prefix) => u.startsWith(prefix));
          expect(isAllowed, `Disallowed YouTube URL "${u}" in ${file}`).toBe(true);
        }
      }
    }
  });
});
