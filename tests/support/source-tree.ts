/* ====== Code Summary ======
 * The source tree for the structure guards: the tracked source files, their
 * text, the unit each one belongs to and the imports between them. Reads the
 * files only, never runs them.
 */

import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

export const REPOSITORY_ROOT = resolve(import.meta.dirname, '..', '..');
const SOURCE_ROOT = join(REPOSITORY_ROOT, 'src');

/** A source file, by its path from the repository root (`src/core/color.ts`). */
export interface SourceFile {
  path: string;
  text: string;
}

/** One import between two source files. */
export interface ImportEdge {
  from: string;
  to: string;
}

function walk(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return walk(path);
    return path.endsWith('.ts') ? [path] : [];
  });
}

function fromRoot(path: string): string {
  return relative(REPOSITORY_ROOT, path).split(sep).join('/');
}

/** Every TypeScript file under `src/`, sorted. */
export function sourceFiles(): SourceFile[] {
  return walk(SOURCE_ROOT)
    .sort()
    .map((path) => ({ path: fromRoot(path), text: readFileSync(path, 'utf8') }));
}

/**
 * The unit a file belongs to: its top folder (`core`, `components`, `energy`,
 * `i18n`, `integrations`), one folder per card or badge (`cards/bill`,
 * `badges/base`), or `entry` for the files directly under `src/`.
 */
export function unitOf(path: string): string {
  const parts = path.split('/').slice(1);
  if (parts.length === 1) return 'entry';
  const [top = '', second = ''] = parts;
  return top === 'cards' || top === 'badges' ? `${top}/${second}` : top;
}

const IMPORT = /(?:\bfrom|\bimport)\s*\(?\s*'(\.{1,2}\/[^']+)'/g;

function resolveImport(from: string, specifier: string): string {
  const target = resolve(REPOSITORY_ROOT, dirname(from), specifier);
  for (const candidate of [`${target}.ts`, join(target, 'index.ts'), target]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return fromRoot(candidate);
  }
  return fromRoot(target);
}

/** Every relative import of the source files, resolved to the file it reaches. */
export function importEdges(files: readonly SourceFile[] = sourceFiles()): ImportEdge[] {
  return files.flatMap((file) =>
    [...file.text.matchAll(IMPORT)].map((match) => ({
      from: file.path,
      to: resolveImport(file.path, match[1] ?? ''),
    })),
  );
}

/** Set `VIVID_RATCHET=write` to rewrite the ratchet lists from the code as it is. */
const WRITE_RATCHETS = process.env.VIVID_RATCHET === 'write';

/** What `current` has that `frozen` did not allow: new entries, or larger sizes. */
function growth(frozen: unknown, current: unknown): string[] {
  if (Array.isArray(frozen) && Array.isArray(current)) {
    return current.filter((entry) => !frozen.includes(entry)).map(String);
  }
  const before = frozen as Record<string, number>;
  return Object.entries(current as Record<string, number>)
    .filter(([key, size]) => !(key in before) || size > (before[key] ?? 0))
    .map(([key, size]) => `${key}: ${size}`);
}

/**
 * A ratchet list: what does not follow a rule yet, frozen in a JSON file of
 * `tests/structure/ratchet/`. Returns the frozen value. With
 * `VIVID_RATCHET=write`, first replaces it by `current`, and refuses when
 * that would make the list grow: a list only shrinks.
 */
export function ratchet<T>(name: string, current: T): T {
  const file = join(REPOSITORY_ROOT, 'tests', 'structure', 'ratchet', `${name}.json`);
  const frozen = JSON.parse(readFileSync(file, 'utf8')) as T;
  if (!WRITE_RATCHETS) return frozen;
  const grown = growth(frozen, current);
  if (grown.length > 0) {
    throw new Error(
      `The ratchet list "${name}" would grow; fix the code instead:\n  ${grown.join('\n  ')}`,
    );
  }
  writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
  return current;
}

/** How to shorten a ratchet list once the code follows the rule. */
export const RATCHET_HINT = 'run `npm run ratchet` and commit the shorter list';
