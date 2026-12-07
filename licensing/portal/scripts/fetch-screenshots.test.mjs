import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { ensureImages, imageState, importedImages } from './fetch-screenshots.mjs';

const image = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const pointer = 'version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n';
let directory;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'styrhous-screenshots-'));
});
afterEach(() => rmSync(directory, { recursive: true }));

function file(name, content) {
  const path = join(directory, name);
  writeFileSync(path, content);
  return path;
}

test('finds every screenshot the website imports, in the app snapshots', () => {
  const paths = importedImages(fileURLToPath(new URL('../src/lib/screenshots.ts', import.meta.url)));
  expect(paths).toHaveLength(8);
  for (const path of paths) {
    expect(path).toContain('/crates/styrhous/tests/snapshots/boards/');
    expect(['image', 'pointer']).toContain(imageState(path));
  }
});

test('pulls only the images that are still LFS pointers', () => {
  const present = file('present.png', image);
  const pending = file('pending.png', pointer);
  const pulled = [];
  ensureImages([present, pending], (paths) => {
    pulled.push(...paths);
    for (const path of paths) writeFileSync(path, image);
  });
  expect(pulled).toEqual([pending]);

  ensureImages([present, pending], () => expect.unreachable('Everything is already an image.'));
});

test('fails when an image is missing, unreadable or still a pointer', () => {
  const pull = () => {};
  expect(() => ensureImages([join(directory, 'gone.png')], pull)).toThrow(/gone\.png \(missing\)/);
  expect(() => ensureImages([file('a.png', 'text')], pull)).toThrow(/a\.png \(invalid\)/);
  expect(() => ensureImages([file('b.png', pointer)], pull)).toThrow(/b\.png \(pointer\)/);
  const failingPull = () => {
    throw new Error('git-lfs: not found');
  };
  expect(() => ensureImages([file('c.png', pointer)], failingPull)).toThrow(/Is git-lfs installed/);
  expect(() => ensureImages([], pull)).toThrow(/no screenshots/);
});
