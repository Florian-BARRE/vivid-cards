/* ====== Code Summary ======
 * Structure guard on names and places: no file or folder with a catch-all
 * name, tests at the path of what they test, shared test code without tests.
 * Scope: tracked code of `src/`, `tests/`, `dev/` and `scripts/`; it finds a
 * file named or placed by mistake, not one renamed only to get past it.
 */

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPOSITORY_ROOT } from '../../support/source-tree';

/** Names that say nothing about a role. */
const BANNED_NAMES = new Set(['misc', 'common', 'helpers', 'utils', 'util']);
const CODE_FOLDERS = ['src', 'tests', 'dev', 'scripts'];
/** Test folders that mirror nothing: the guards and the shared test code. */
const UNMIRRORED = new Set(['structure', 'support']);

function walk(folder: string): string[] {
  return readdirSync(join(REPOSITORY_ROOT, folder)).flatMap((name) => {
    const path = `${folder}/${name}`;
    return statSync(join(REPOSITORY_ROOT, path)).isDirectory() ? walk(path) : [path];
  });
}

describe('names and places', () => {
  const files = CODE_FOLDERS.flatMap(walk);
  const tests = files.filter((path) => path.startsWith('tests/') && path.endsWith('.test.ts'));

  it('no file or folder has a catch-all name', () => {
    const banned = files.filter((path) =>
      path.split('/').some((part) => BANNED_NAMES.has(part.replace(/\..*$/, ''))),
    );
    expect(banned, 'Name it after what it provides (source-tree.ts, not helpers.ts).').toEqual([]);
  });

  it('a test sits at the path of what it tests', () => {
    const misplaced = tests.filter((path) => {
      const folders = path.split('/').slice(1, -1);
      if (UNMIRRORED.has(folders[0] ?? '')) return false;
      return folders.length === 0 || !existsSync(join(REPOSITORY_ROOT, 'src', ...folders));
    });
    expect(misplaced, 'Put it under tests/<the folder of src/ it tests>/.').toEqual([]);
  });

  it('shared test code holds no test', () => {
    expect(tests.filter((path) => path.startsWith('tests/support/'))).toEqual([]);
  });
});
