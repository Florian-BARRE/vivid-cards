/* ====== Code Summary ======
 * Structure guard: a source file starts with a `====== Code Summary ======`
 * header that says what it holds. The files written before the rule are
 * frozen in `ratchet/missing-code-summary.json`; the guard fails on a new
 * file without a header and on a listed file that now has one. Scope: the
 * presence of the header in `src/`, not the quality of its text.
 */

import { describe, expect, it } from 'vitest';
import { RATCHET_HINT, ratchet, sourceFiles } from '../../support/source-tree';

const HEADER = '====== Code Summary ======';
/** Declarations only, no code to introduce. */
const EXEMPT = new Set(['src/env.d.ts']);

describe('code summary header', () => {
  const missing = sourceFiles()
    .filter((file) => !EXEMPT.has(file.path) && !file.text.slice(0, 200).includes(HEADER))
    .map((file) => file.path);
  const frozen = ratchet<string[]>('missing-code-summary', missing);

  it('every new source file has its header', () => {
    const added = missing.filter((path) => !frozen.includes(path));
    expect(added, `Start the file with a /* ${HEADER} ... */ comment.`).toEqual([]);
  });

  it('the frozen list only names files still without a header', () => {
    const fixed = frozen.filter((path) => !missing.includes(path));
    expect(fixed, `Header added: ${RATCHET_HINT}.`).toEqual([]);
  });
});
