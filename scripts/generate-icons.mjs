import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const iconsDir = path.join(root, 'public', 'icons');
await fs.mkdir(iconsDir, { recursive: true });

// Full-bleed square SVG for maskable & icon PNGs
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" fill="#000000" />
  <circle cx="256" cy="256" r="168" stroke="#262626" stroke-width="2" />
  <path d="M 104 282 C 110 164, 214 96, 326 122 C 378 134, 412 174, 420 222" stroke="#ffffff" stroke-width="14" stroke-linecap="round" />
  <path d="M 384 342 C 344 398, 266 420, 198 394" stroke="#a3a3a3" stroke-width="6" stroke-linecap="round" />
  <circle cx="256" cy="256" r="112" stroke="#ffffff" stroke-width="18" />
  <circle cx="256" cy="256" r="103" fill="#000000" />
  <circle cx="336" cy="176" r="8" fill="#ffffff" />
</svg>`;

// Maskable safe-zone (80% centered)
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" fill="#000000" />
  <g transform="translate(51.2 51.2) scale(0.8)">
    <circle cx="256" cy="256" r="168" stroke="#262626" stroke-width="2" />
    <path d="M 104 282 C 110 164, 214 96, 326 122 C 378 134, 412 174, 420 222" stroke="#ffffff" stroke-width="14" stroke-linecap="round" />
    <path d="M 384 342 C 344 398, 266 420, 198 394" stroke="#a3a3a3" stroke-width="6" stroke-linecap="round" />
    <circle cx="256" cy="256" r="112" stroke="#ffffff" stroke-width="18" />
    <circle cx="256" cy="256" r="103" fill="#000000" />
    <circle cx="336" cy="176" r="8" fill="#ffffff" />
  </g>
</svg>`;

const jobs = [
  { svg: iconSvg, out: 'icon-192.png', size: 192 },
  { svg: iconSvg, out: 'icon-512.png', size: 512 },
  { svg: iconSvg, out: 'apple-touch-icon.png', size: 180 },
  { svg: iconSvg, out: 'favicon-32.png', size: 32 },
  { svg: maskableSvg, out: 'maskable-192.png', size: 192 },
  { svg: maskableSvg, out: 'maskable-512.png', size: 512 },
];

for (const job of jobs) {
  await sharp(Buffer.from(job.svg))
    .resize(job.size, job.size)
    .png()
    .toFile(path.join(iconsDir, job.out));
}

console.log('Generated PWA icons in public/icons');
