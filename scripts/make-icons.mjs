// Phones remember an icon by its file name, so a new design needs new names.
// Draws the app icon and writes each size that iOS and the manifest need. Run with: npm run icons
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const colors = ['#ff6f64', '#f4bd1f', '#5cc878', '#6cc8f2'];
const missed = new Set(['1,0', '3,1', '0,2']);
const dots = colors.flatMap((color, row) =>
  colors.map((_, col) => {
    const opacity = missed.has(`${col},${row}`) ? 0.25 : 1;
    return `<rect x="${104 + col * 80}" y="${104 + row * 80}" width="64" height="64" rx="17" fill="${color}" opacity="${opacity}"/>`;
  }),
);
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><path fill="#0e0f12" d="M0 0h512v512H0z"/>${dots.join('')}</svg>`;

writeFileSync('public/app-icon.svg', svg);
for (const [name, size] of [['app-icon-180', 180], ['app-icon-192', 192], ['app-icon-512', 512]])
  await sharp(Buffer.from(svg)).resize(size).flatten({ background: '#0e0f12' }).png().toFile(`public/${name}.png`);
