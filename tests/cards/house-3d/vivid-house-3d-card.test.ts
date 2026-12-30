/* ====== Code Summary ======
 * Behaviour tests of the 3D house card element, without a page: the hidden
 * cards behind an open details window get every new `hass`, even one that
 * changes nothing the house card itself draws.
 */

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ItemDetails } from '../../../src/cards/house-3d/item-details';
import type { VividHouse3dCard } from '../../../src/cards/house-3d/vivid-house-3d-card';
import type { HomeAssistant } from '../../../src/core/hass-types';

/** The parts of the card a test reaches past its public face. */
interface CardInside {
  itemDetails: ItemDetails;
  watched: string[];
  shouldUpdate(changed: Map<string, unknown>): boolean;
}

function hassWith(states: Record<string, string>): HomeAssistant {
  return {
    states: Object.fromEntries(
      Object.entries(states).map(([entity_id, state]) => [
        entity_id,
        { entity_id, state, attributes: {}, last_changed: '', last_updated: '' },
      ]),
    ),
  } as unknown as HomeAssistant;
}

describe('VividHouse3dCard', () => {
  let Card: typeof VividHouse3dCard;

  beforeAll(async () => {
    // The card lists itself for Home Assistant's picker when its file is read.
    vi.stubGlobal('window', globalThis);
    ({ VividHouse3dCard: Card } = await import('../../../src/cards/house-3d/vivid-house-3d-card'));
  });

  afterAll(() => vi.unstubAllGlobals());

  it('gives every new hass to the hidden cards, whatever the card itself watches', () => {
    const card = new Card();
    const inside = card as unknown as CardInside;
    const given = vi.spyOn(inside.itemDetails, 'setHass').mockImplementation(() => undefined);
    card.setConfig({ type: 'custom:vivid-house-3d-card', package: '/local/test-house.zip' });
    inside.watched = ['light.test_strip'];

    const before = hassWith({ 'light.test_strip': 'on', 'sensor.test_power': '4' });
    // The light keeps its state object, as in Home Assistant; only the sensor moves.
    const after = {
      ...before,
      states: { ...before.states, ...hassWith({ 'sensor.test_power': '9' }).states },
    } as HomeAssistant;
    card.hass = after;

    // Nothing the house card draws has changed: it does not render again...
    expect(inside.shouldUpdate(new Map([['hass', before]]))).toBe(false);
    // ...but the open details window reads the power sensor.
    expect(given).toHaveBeenCalledWith(after);

    given.mockClear();
    inside.shouldUpdate(new Map([['_hover', undefined]]));
    expect(given).not.toHaveBeenCalled();
  });
});
