// Draws the app icon, a spectrum of eight lines, in each size that iOS and the manifest need. Run with: npm run icons
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const tokens = readFileSync('src/theme/tokens.css', 'utf8');
const colors = [...tokens.matchAll(/--wave-\d: (#\w{6})/g)].map(([, color]) => color);
// Kept away from the edges, because Android may crop the icon to a circle.
const x = (i) => 116 + i * 40;
const line = (i, width, height, color) => `<ellipse cx="${x(i)}" cy="256" rx="${width}" ry="${height}" fill="${color}"/>`;
const blur = (id, size) => `<filter id="${id}" x="-60" y="-60" width="632" height="632" filterUnits="userSpaceOnUse"><feGaussianBlur stdDeviation="${size}"/></filter>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${blur('halo', '11 16')}${blur('core', 2.5)}</defs>
<path d="M0 0h512v512H0z"/>
<g filter="url(#halo)" opacity="0.8">${colors.map((color, i) => line(i, 15, 146, color)).join('')}</g>
<g filter="url(#core)">${colors.map((color, i) => line(i, 9, 156, color) + line(i, 4, 112, '#fff')).join('')}</g>
</svg>`;

writeFileSync('public/icon.svg', svg);
for (const [name, size] of [['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]])
  await sharp(Buffer.from(svg)).resize(size).flatten({ background: '#000' }).png().toFile(`public/${name}.png`);
