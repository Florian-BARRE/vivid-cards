/* ====== Code Summary ======
 * Structure guard: the 3D part of the house card (`scene/` and `package/`,
 * with three.js and the zip reader) stays in a file loaded on demand.
 *   - Nothing outside it imports it, except the one `import()` of the card:
 *     a static import would put three.js in the bundle every card loads.
 *   - It imports nothing of the rest of `src/`: a shared module would make
 *     the file loaded on demand load the main bundle a second time.
 * Types are free both ways (`import type` and `export type` leave no code).
 * Scope: the imports and re-exports written in `src/` (`import x from`,
 * `import './x'`, `export … from`, `import()`); it does not read the built
 * files.
 */

import { describe, expect, it } from 'vitest';
import { sourceFiles } from '../../support/source-tree';

const CARD = 'src/cards/house-3d/';
const LAZY_FOLDERS = [`${CARD}scene/`, `${CARD}package/`];
/** The only modules the lazy part may take from outside itself. */
const LAZY_DEPENDENCIES = /^(three|three\/addons\/.+|fflate)$/;
/** `import … from '…'` and `import '…'`, with code in them (`import type` is left out). */
const IMPORT = /^import\s+(?!type\b)(?:[^;'"]*?\bfrom\s+)?'([^']+)'/gms;
/** `export * from '…'`, `export * as x from '…'`, `export { … } from '…'` (not `export type`). */
const REEXPORT = /^export\s+(?:\*(?:\s+as\s+\w+)?|\{[^}]*\})\s*from\s+'([^']+)'/gms;
const DYNAMIC_IMPORT = /\bimport\(\s*'([^']+)'\s*\)/g;

function isLazy(path: string): boolean {
  return LAZY_FOLDERS.some((folder) => path.startsWith(folder));
}

function specifiers(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((match) => match[1] ?? '');
}

/** Every module a file loads with its own code: imported or re-exported. */
function staticSpecifiers(text: string): string[] {
  return [...specifiers(text, IMPORT), ...specifiers(text, REEXPORT)];
}

/** The path under `src/` a relative specifier reaches, without its extension. */
function reached(from: string, specifier: string): string {
  const parts = from.split('/').slice(0, -1);
  for (const part of specifier.split('/')) {
    if (part === '..') parts.pop();
    else if (part !== '.') parts.push(part);
  }
  return parts.join('/');
}

describe('the 3D part of the house card is loaded on demand', () => {
  const files = sourceFiles();

  it('the lazy part exists and is reached by one import() of the card', () => {
    expect(files.some((file) => isLazy(file.path))).toBe(true);
    const dynamic = files.flatMap((file) =>
      specifiers(file.text, DYNAMIC_IMPORT)
        .filter((specifier) => isLazy(`${reached(file.path, specifier)}.ts`))
        .map((specifier) => `${file.path} -> ${specifier}`),
    );
    expect(dynamic).toEqual([`${CARD}vivid-house-3d-card.ts -> ./scene/house-viewer`]);
  });

  it('nothing outside the lazy part imports its code statically', () => {
    const leaks = files
      .filter((file) => !isLazy(file.path))
      .flatMap((file) =>
        staticSpecifiers(file.text)
          .filter((specifier) => specifier.startsWith('.'))
          .filter((specifier) => isLazy(`${reached(file.path, specifier)}.ts`))
          .map((specifier) => `${file.path} -> ${specifier}`),
      );
    expect(leaks, 'Use `import type`, or go through the import() of the card.').toEqual([]);
  });

  it('no other file of src/ imports three.js or the zip reader', () => {
    const heavy = files
      .filter((file) => !isLazy(file.path))
      .flatMap((file) =>
        [...staticSpecifiers(file.text), ...specifiers(file.text, DYNAMIC_IMPORT)]
          .filter((specifier) => LAZY_DEPENDENCIES.test(specifier))
          .map((specifier) => `${file.path} -> ${specifier}`),
      );
    expect(heavy, 'three.js and fflate belong to the part loaded on demand.').toEqual([]);
  });

  it('the lazy part imports only itself, three.js and the zip reader', () => {
    const outside = files
      .filter((file) => isLazy(file.path))
      .flatMap((file) =>
        staticSpecifiers(file.text)
          .filter((specifier) =>
            specifier.startsWith('.')
              ? !isLazy(`${reached(file.path, specifier)}.ts`)
              : !LAZY_DEPENDENCIES.test(specifier),
          )
          .map((specifier) => `${file.path} -> ${specifier}`),
      );
    expect(outside, 'A module shared with the main bundle would load it twice.').toEqual([]);
  });
});

describe('what the guard reads', () => {
  it('sees every way a file loads the code of another', () => {
    const text = [
      "import { a } from './a';",
      "import b, { type B } from './b';",
      'import {',
      '  c,',
      "} from './c';",
      "import './d';",
      "import * as e from 'three';",
      "export * from './f';",
      "export * as g from './g';",
      "export { h } from './h';",
      'export {',
      '  i,',
      "} from './i';",
    ].join('\n');
    expect(staticSpecifiers(text)).toEqual([
      './a',
      './b',
      './c',
      './d',
      'three',
      './f',
      './g',
      './h',
      './i',
    ]);
  });

  it('leaves out what carries no code', () => {
    const text = [
      "import type { A } from './a';",
      "export type { B } from './b';",
      "export const text = 'three';",
      "const later = () => import('./c');",
      "// import { d } from './d';",
    ].join('\n');
    expect(staticSpecifiers(text)).toEqual([]);
  });
});
