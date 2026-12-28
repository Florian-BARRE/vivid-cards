/* ====== Code Summary ======
 * Contract tests between Vivid Pilot and the cards: `src/core/pilot/` reads
 * exactly the attributes and values Vivid Pilot documents
 * (`support/fixtures/pilot-contract.ts`), finds entities from those two
 * attributes only, and leaves alone what it does not know (label groups).
 */

import { describe, expect, it } from 'vitest';
import type { HassEntity, HomeAssistant } from '../../../src/core/hass-types';
import { PILOT_CATEGORIES, PilotIndex, type PilotKind } from '../../../src/core/pilot';
import { PILOT_CONTRACT } from '../../support/fixtures/pilot-contract';

type ContractKind = (typeof PILOT_CONTRACT.kinds)[number];

// Compile-time mirror: fails `npm run typecheck` when the kinds drift apart.
const KINDS_BOTH_WAYS: [ContractKind] extends [PilotKind]
  ? [PilotKind] extends [ContractKind]
    ? true
    : never
  : never = true;

function state(entityId: string, attributes: Record<string, unknown>, value = 'on'): HassEntity {
  return { entity_id: entityId, state: value, attributes } as HassEntity;
}

function hassOf(...states: HassEntity[]): HomeAssistant {
  return {
    states: Object.fromEntries(states.map((entity) => [entity.entity_id, entity])),
  } as unknown as HomeAssistant;
}

describe('Vivid Pilot card contract', () => {
  it('knows the same categories and kinds as Vivid Pilot', () => {
    expect([...PILOT_CATEGORIES]).toEqual([...PILOT_CONTRACT.categories]);
    expect(KINDS_BOTH_WAYS).toBe(true);
  });

  it('finds an entity from its two attributes, whatever its name', () => {
    const index = PilotIndex.of(
      hassOf(
        state('light.renamed_by_the_user', {
          [PILOT_CONTRACT.nodeAttribute]: 'salon__light',
          [PILOT_CONTRACT.kindAttribute]: 'group',
          entity_id: ['light.a', 'light.b'],
        }),
      ),
    );
    expect(index.entity('salon__light', 'group')).toBe('light.renamed_by_the_user');
    expect(index.members('salon__light')).toEqual(['light.a', 'light.b']);
  });

  it('never reads a name: an entity named like a generated one without the attributes is ignored', () => {
    const index = PilotIndex.of(hassOf(state('light.vivid_pilot_salon_light', {})));
    expect(index.available).toBe(false);
  });

  it('leaves label groups alone: they carry no node', () => {
    const index = PilotIndex.of(
      hassOf(
        state('sensor.vivid_pilot_phones_battery', {
          vivid_pilot_label: 'phones',
          vivid_pilot_category: 'battery',
          [PILOT_CONTRACT.kindAttribute]: 'battery',
        }),
      ),
    );
    expect(index.available).toBe(false);
    expect(index.locate('sensor.vivid_pilot_phones_battery')).toBeUndefined();
  });

  it('ignores malformed attributes instead of failing', () => {
    const index = PilotIndex.of(
      hassOf(
        state('sensor.broken', {
          [PILOT_CONTRACT.nodeAttribute]: 42,
          [PILOT_CONTRACT.kindAttribute]: null,
        }),
        state('light.group_without_members', {
          [PILOT_CONTRACT.nodeAttribute]: 'salon__led',
          [PILOT_CONTRACT.kindAttribute]: 'group',
          entity_id: 'not-a-list',
        }),
      ),
    );
    expect(index.locate('sensor.broken')).toBeUndefined();
    expect(index.members('salon__led')).toEqual([]);
  });

  it('links a strip to its computed power through the `light` attribute', () => {
    const index = PilotIndex.of(
      hassOf(
        state('sensor.any_name', {
          [PILOT_CONTRACT.nodeAttribute]: 'salon__led',
          [PILOT_CONTRACT.kindAttribute]: 'strip_power',
          light: 'light.wled_tv',
        }),
      ),
    );
    expect(index.stripPower('light.wled_tv')).toBe('sensor.any_name');
  });
});
