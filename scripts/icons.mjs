// Renders the PNG icons from public/icon.svg.
//   npm run icons
//
// icon-192.png, icon-512.png   the rounded tile, for browsers and the install prompt
// icon-maskable-512.png        full bleed: Android cuts its own circle or squircle out of it
// apple-touch-icon.png         180 × 180, full bleed and fully opaque, as iOS wants
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
const svg = readFileSync(join(pub, 'icon.svg'), 'utf8');

// The same drawing with square corners. The artwork already sits inside the central safe
// zone (a circle of 40% radius), so nothing needs shrinking.
const square = svg.replace(/(<rect[^>]*?)\s+rx="[^"]*"/, '$1');
if (square === svg) throw new Error('Could not find the rounded background in icon.svg');

const render = (source, size) => sharp(Buffer.from(source), { density: 300 }).resize(size, size);

await render(svg, 192).png().toFile(join(pub, 'icon-192.png'));
await render(svg, 512).png().toFile(join(pub, 'icon-512.png'));
await render(square, 512).png().toFile(join(pub, 'icon-maskable-512.png'));
// flatten() drops the alpha channel; iOS shows transparency as black.
await render(square, 180).flatten({ background: '#c2553b' }).png().toFile(join(pub, 'apple-touch-icon.png'));

console.log('Icons written to public/');
