/* ====== Code Summary ======
 * Rewrites the ratchet lists of the structure guards (tests/structure/ratchet/)
 * from the code as it is. Run it after bringing a file back to the rule, then
 * commit the shorter list; the guards refuse to write a longer one.
 */

import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const vitest = join(root, 'node_modules', 'vitest', 'vitest.mjs');

const run = spawnSync(process.execPath, [vitest, 'run', 'tests/structure'], {
  cwd: root,
  stdio: 'inherit',
  env: { ...process.env, VIVID_RATCHET: 'write' },
});
process.exit(run.status ?? 1);
