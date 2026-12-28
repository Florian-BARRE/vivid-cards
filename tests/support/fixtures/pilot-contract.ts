/* ====== Code Summary ======
 * The card contract of Vivid Pilot, as its documentation states it
 * (vivid-pilot `docs/reference/entities.md`, read at Vivid Pilot 0.7.1): the
 * attributes every generated entity carries and the values they take. The
 * one copy the contract tests compare `src/core/pilot/` with: a change here
 * is a change of the contract, made in Vivid Pilot first.
 */

export const PILOT_CONTRACT = {
  /** Where the entity sits: `all`, `<area>`, `all__<category>`, `<area>__<category>`. */
  nodeAttribute: 'vivid_pilot_node',
  /** What the entity is for its node. */
  kindAttribute: 'vivid_pilot_kind',
  /** Label groups carry these and no node: cards that only know rooms skip them. */
  labelAttributes: ['vivid_pilot_label', 'vivid_pilot_category'],
  /** Categories a room or the home can have (label-only ones left out). */
  categories: [
    'light',
    'led',
    'switch',
    'door',
    'window',
    'presence',
    'temperature',
    'humidity',
    'pressure',
    'co2',
    'illuminance',
    'battery',
    'power',
  ],
  /** Kinds of the entities of a room or of the home. */
  kinds: [
    'group',
    'state',
    'any',
    'mean',
    'min',
    'max',
    'power',
    'energy',
    'battery',
    'strip_power',
  ],
  /** Kinds only label groups have. */
  labelKinds: ['notify', 'any_home', 'all_home'],
} as const;
