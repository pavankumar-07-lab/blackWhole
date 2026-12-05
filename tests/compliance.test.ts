import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const FORBIDDEN_DOMAINS = [
  'youtube.com',
  'youtu.be',
  'googlevideo.com',
  'ytimg.com',
  'spotify.com',
  'scdn.co',
  'deezer.com',
  'dzcdn.net',
  'tidal.com',
  'qobuz.com',
  'music.apple.com',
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
  it('contains zero references to restricted streaming domains in src/ and dist/', () => {
    const root = process.cwd();
    const files = [
      ...collectFiles(path.join(root, 'src'), ['.ts', '.tsx']),
      ...collectFiles(path.join(root, 'dist'), ['.js', '.html']),
    ];
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8').toLowerCase();
      for (const domain of FORBIDDEN_DOMAINS) {
        expect(content, `Unexpected restricted domain "${domain}" in ${file}`).not.toContain(
          domain,
        );
      }
    }
  });
});
