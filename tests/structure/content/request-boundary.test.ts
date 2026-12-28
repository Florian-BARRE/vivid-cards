/* ====== Code Summary ======
 * Structure guard: a request to Home Assistant is sent from
 * `src/core/request.ts` only, where its failure is logged. Scope: a direct
 * `.callWS(...)` call written by habit in `src/`; testing that `hass.callWS`
 * exists is allowed. It does not try to catch a call hidden behind an alias.
 */

import { describe, expect, it } from 'vitest';
import { sourceFiles } from '../../support/source-tree';

const BOUNDARY = 'src/core/request.ts';
/** `.callWS(`, `.callWS<T>(`, `.callWS!(`: a call, not a presence test. */
const DIRECT_CALL = /\.callWS\s*!?\s*[<(]/;

describe('request boundary', () => {
  it('no source file calls callWS outside core/request', () => {
    const callers = sourceFiles()
      .filter((file) => file.path !== BOUNDARY && DIRECT_CALL.test(file.text))
      .map((file) => file.path);
    expect(callers, 'Send the request with requestHass (src/core/request.ts).').toEqual([]);
  });

  it('the boundary itself still sends the request', () => {
    const boundary = sourceFiles().find((file) => file.path === BOUNDARY);
    expect(boundary && DIRECT_CALL.test(boundary.text)).toBe(true);
  });
});
