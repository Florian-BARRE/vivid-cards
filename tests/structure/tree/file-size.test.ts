/* ====== Code Summary ======
 * Structure guard: a source file holds 400 lines at most. The files already
 * over are frozen with their size in `ratchet/oversized-files.json`; the
 * guard fails on a new one, on a listed one that grew, and on a listed one
 * that is back under the limit. Scope: `src/` only; it finds a file left to
 * grow by omission, not code split to dodge the count.
 */

import { describe, expect, it } from 'vitest';
import { RATCHET_HINT, ratchet, sourceFiles } from '../../support/source-tree';

const MAX_LINES = 400;

function lineCount(text: string): number {
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
}

describe('file size', () => {
  const oversized = Object.fromEntries(
    sourceFiles()
      .map((file) => [file.path, lineCount(file.text)] as const)
      .filter(([, lines]) => lines > MAX_LINES),
  );
  const frozen = ratchet<Record<string, number>>('oversized-files', oversized);

  it(`no source file goes over ${MAX_LINES} lines, none already over grows`, () => {
    const grown = Object.entries(oversized)
      .filter(([path, lines]) => lines > (frozen[path] ?? MAX_LINES))
      .map(([path, lines]) => `${path}: ${lines} lines (limit ${frozen[path] ?? MAX_LINES})`);
    expect(grown, 'Put the new code in a new unit and call it.').toEqual([]);
  });

  it('the frozen list only names files still over the limit', () => {
    const fixed = Object.keys(frozen).filter((path) => !(path in oversized));
    expect(fixed, `Back under the limit: ${RATCHET_HINT}.`).toEqual([]);
  });
});
