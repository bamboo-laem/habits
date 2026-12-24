import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { expect, test } from 'vitest';

const src = join(import.meta.dirname, '../src');

/** What each layer may import, besides itself. main.tsx is the composition root and may import anything. */
const RULES: Record<string, { layers: string[]; packages: string[] }> = {
  domain: { layers: [], packages: [] },
  application: { layers: ['domain'], packages: ['zod'] },
  data: { layers: ['domain', 'application'], packages: ['dexie'] },
};
const UI = ['app', 'components', 'pages'];

const imports = readdirSync(src, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && file.includes(sep))
  .flatMap((file) =>
    [...readFileSync(join(src, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(([, target]) => ({
      file,
      layer: file.split(sep)[0]!,
      target: target!.startsWith('.') ? relative(src, join(src, dirname(file), target!)).split(sep) : target!,
    })),
  );

test('the scan finds imports', () => expect(imports.length).toBeGreaterThan(30));

test('inner layers import only what they are allowed to', () => {
  const broken = imports.filter(({ layer, target }) => {
    const rule = RULES[layer];
    if (!rule) return false;
    return typeof target === 'string' ? !rule.packages.includes(target) : target[0] !== layer && !rule.layers.includes(target[0]!);
  });
  expect(broken).toEqual([]);
});

test('screens never touch the database, and pages never import other pages', () => {
  const broken = imports.filter(({ layer, file, target }) => {
    if (!UI.includes(layer)) return false;
    if (typeof target === 'string') return target === 'dexie';
    if (target[0] === 'data') return target[1] !== 'settingsStore';
    return target[0] === 'pages' && (layer !== 'pages' || target[1] !== file.split(sep)[1]);
  });
  expect(broken).toEqual([]);
});
