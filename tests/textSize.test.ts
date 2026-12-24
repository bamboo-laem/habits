import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const src = join(import.meta.dirname, '../src');
/** Labels under narrow columns, which have no room to grow with the rest. */
const FIXED = ['ProgressPage.module.css', 'DayStrip.module.css'];

test('all text follows the chosen size', () => {
  const fixed = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.css') && !FIXED.some((name) => file.endsWith(name)))
    .flatMap((file) => [...readFileSync(join(src, file), 'utf8').matchAll(/font(?:-size)?: [^;]*?\d+px[^;]*/g)].map(([rule]) => `${file}: ${rule}`))
    .filter((rule) => !rule.includes('--type'));
  // The name on the opening screen stands alone, and is large already.
  expect(fixed.map((rule) => rule.split(/[\\/]/).at(-1))).toEqual(['Opening.module.css: font-size: 30px']);
});
