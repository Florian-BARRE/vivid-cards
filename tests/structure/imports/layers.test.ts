/* ====== Code Summary ======
 * Structure guard: imports follow the layers of `docs/architecture.md`.
 * `core`, `i18n` and `integrations` know nothing above them; `components`
 * and `energy` never import a card or a badge; a card or a badge never
 * imports another one (a badge may extend `badges/base`). The imports that
 * broke the rule before it was written are frozen in
 * `ratchet/layer-exceptions.json`. Scope: static relative imports of `src/`;
 * it finds an import written by convenience, not logic copied to avoid one.
 */

import { describe, expect, it } from 'vitest';
import { RATCHET_HINT, importEdges, ratchet, unitOf } from '../../support/source-tree';

/** What each layer may import, besides itself. */
const ALLOWED: Record<string, readonly string[]> = {
  core: ['i18n'],
  i18n: ['core'],
  integrations: ['core', 'i18n'],
  components: ['core', 'i18n', 'integrations'],
  energy: ['core', 'i18n', 'integrations', 'components'],
  badges: ['core', 'i18n', 'integrations', 'components', 'energy', 'badges/base'],
  cards: ['core', 'i18n', 'integrations', 'components', 'energy'],
};

function allowed(from: string, to: string): boolean {
  if (from === to || from === 'entry') return true;
  const layer = from.split('/')[0] ?? from;
  return (ALLOWED[layer] ?? []).some((unit) => unit === to || unit === to.split('/')[0]);
}

describe('layers', () => {
  const breaking = [
    ...new Set(
      importEdges()
        .filter((edge) => !allowed(unitOf(edge.from), unitOf(edge.to)))
        .map((edge) => `${edge.from} -> ${edge.to}`),
    ),
  ].sort();
  const frozen = ratchet<string[]>('layer-exceptions', breaking);

  it('no new import goes against the layers', () => {
    const added = breaking.filter((edge) => !frozen.includes(edge));
    expect(
      added,
      'Move what is shared down (core, components, energy) instead of importing a sibling.',
    ).toEqual([]);
  });

  it('the frozen list only names imports still in the code', () => {
    const fixed = frozen.filter((edge) => !breaking.includes(edge));
    expect(fixed, `Import removed: ${RATCHET_HINT}.`).toEqual([]);
  });

  it('nothing imports the entry point', () => {
    const upward = importEdges().filter(
      (edge) => unitOf(edge.to) === 'entry' && unitOf(edge.from) !== 'entry',
    );
    expect(upward).toEqual([]);
  });
});
