// Makes sure the app screenshots the website imports are real images before Vite reads them.
//
// They are egui snapshots stored in Git LFS. A checkout without LFS support, which Cloudflare
// Workers Builds may produce, holds small pointer files instead, so those are pulled here.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const pointerPrefix = Buffer.from('version https://git-lfs.github.com/spec/');

/** The PNG files a module imports, as absolute paths. */
export function importedImages(modulePath) {
  const source = readFileSync(modulePath, 'utf8');
  return [...source.matchAll(/from '([^'?]+\.png)(?:\?[^']*)?'/g)].map(([, specifier]) =>
    resolve(dirname(modulePath), specifier)
  );
}

/** @returns {'image' | 'pointer' | 'missing' | 'invalid'} */
export function imageState(path) {
  if (!existsSync(path)) return 'missing';
  const content = readFileSync(path);
  if (content.subarray(0, pngSignature.length).equals(pngSignature)) return 'image';
  return content.subarray(0, pointerPrefix.length).equals(pointerPrefix) ? 'pointer' : 'invalid';
}

/** Replaces LFS pointers with their images, and throws unless every path ends up an image. */
export function ensureImages(paths, pull = pullFromLfs) {
  if (paths.length === 0) throw new Error('The website imports no screenshots.');
  const pointers = paths.filter((path) => imageState(path) === 'pointer');
  if (pointers.length > 0) {
    try {
      pull(pointers);
    } catch (cause) {
      throw new Error('Git LFS could not fetch the website screenshots. Is git-lfs installed?', { cause });
    }
  }

  const broken = paths.filter((path) => imageState(path) !== 'image');
  if (broken.length > 0) {
    throw new Error(
      `These website screenshots are not images:\n${broken
        .map((path) => `  ${path} (${imageState(path)})`)
        .join('\n')}\nCheck the imports in src/lib/screenshots.ts, or run "git lfs pull".`
    );
  }
}

function pullFromLfs(paths) {
  const root = execFileSync('git', ['rev-parse', '--show-toplevel'], {
    cwd: dirname(fileURLToPath(import.meta.url)),
    encoding: 'utf8'
  }).trim();
  const include = paths.map((path) => relative(root, path)).join(',');
  console.log(`Pulling ${paths.length} website screenshots from Git LFS`);
  execFileSync(
    'git',
    [
      // `git lfs pull` only writes files when the LFS filter is configured, as `git lfs install` does.
      ...['-c', 'filter.lfs.clean=git-lfs clean -- %f'],
      ...['-c', 'filter.lfs.smudge=git-lfs smudge -- %f'],
      ...['-c', 'filter.lfs.process=git-lfs filter-process'],
      ...['-c', 'filter.lfs.required=true'],
      ...['lfs', 'pull', `--include=${include}`, '--exclude=']
    ],
    { cwd: root, stdio: 'inherit' }
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const screenshots = fileURLToPath(new URL('../src/lib/screenshots.ts', import.meta.url));
  ensureImages(importedImages(screenshots));
}
