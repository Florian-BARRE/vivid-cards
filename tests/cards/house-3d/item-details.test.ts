/* ====== Code Summary ======
 * Behaviour tests of ItemDetails: a hold opens the details of the Vivid card
 * made for the light, through an element made by its name, and falls back on
 * Home Assistant's own details when there is no such card or it fails.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ItemDetails } from '../../../src/cards/house-3d/item-details';
import type { DetailsCard } from '../../../src/cards/house-3d/model';
import type { HomeAssistant } from '../../../src/core/hass-types';

const HASS = { states: {} } as unknown as HomeAssistant;
const CARD: DetailsCard = {
  tag: 'vivid-led-group',
  config: {
    type: 'custom:vivid-led-group',
    entity: 'light.test_strip',
    details: { enabled: true },
  },
};

/** Stands in for the element of another card. */
function fakeCard() {
  return {
    hass: undefined as HomeAssistant | undefined,
    isConnected: false,
    setConfig: vi.fn(),
    openDetails: vi.fn((): boolean | void => undefined),
    remove: vi.fn(),
    updateComplete: Promise.resolve(true),
  };
}

describe('ItemDetails', () => {
  let made: ReturnType<typeof fakeCard>[];
  let registered: Set<string>;
  let host: EventTarget;
  let moreInfo: unknown[];
  let details: ItemDetails;

  /** The only hidden card made so far. */
  function onlyCard() {
    const [card, ...others] = made;
    if (!card || others.length > 0) throw new Error(`${made.length} cards made, one expected`);
    return card;
  }

  beforeEach(() => {
    made = [];
    registered = new Set(['vivid-led-group']);
    vi.stubGlobal('customElements', { get: (tag: string) => registered.has(tag) || undefined });
    vi.stubGlobal('document', {
      createElement: () => {
        const card = fakeCard();
        made.push(card);
        return card;
      },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    host = new EventTarget();
    moreInfo = [];
    host.addEventListener('hass-more-info', (event) =>
      moreInfo.push((event as CustomEvent).detail),
    );
    const shelf = {
      append: (card: ReturnType<typeof fakeCard>) => (card.isConnected = true),
    };
    details = new ItemDetails(host as HTMLElement, () => shelf as unknown as HTMLElement);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('opens the details of the card made for the light, set up with it alone', async () => {
    await details.open(HASS, 'light.test_strip', CARD);
    expect(onlyCard().setConfig).toHaveBeenCalledWith(CARD.config);
    expect(onlyCard().hass).toBe(HASS);
    expect(onlyCard().openDetails).toHaveBeenCalledTimes(1);
    expect(moreInfo).toEqual([]);
  });

  it('keeps one hidden card per light, and gives it the new states', async () => {
    await details.open(HASS, 'light.test_strip', CARD);
    await details.open(HASS, 'light.test_strip', CARD);
    expect(onlyCard().openDetails).toHaveBeenCalledTimes(2);
    const next = { states: {} } as unknown as HomeAssistant;
    details.setHass(next);
    expect(onlyCard().hass).toBe(next);
    details.clear();
    expect(onlyCard().remove).toHaveBeenCalledTimes(1);
  });

  it("opens Home Assistant's details for an entity without a card", async () => {
    await details.open(HASS, 'switch.test_plug', undefined);
    expect(made).toEqual([]);
    expect(moreInfo).toEqual([{ entityId: 'switch.test_plug' }]);
  });

  it("opens Home Assistant's details when the other card is not on the page", async () => {
    registered.clear();
    await details.open(HASS, 'light.test_strip', CARD);
    expect(made).toEqual([]);
    expect(moreInfo).toEqual([{ entityId: 'light.test_strip' }]);
  });

  it("opens Home Assistant's details when the other card has nothing to open, and tries it again", async () => {
    vi.stubGlobal('document', {
      createElement: () => {
        const card = fakeCard();
        card.openDetails.mockReturnValue(made.length === 0 ? false : true);
        made.push(card);
        return card;
      },
    });
    await details.open(HASS, 'light.test_strip', CARD);
    expect(moreInfo).toEqual([{ entityId: 'light.test_strip' }]);
    expect(made).toHaveLength(1);
    expect(made[0]?.remove).toHaveBeenCalledTimes(1);

    await details.open(HASS, 'light.test_strip', CARD);
    expect(made).toHaveLength(2);
    expect(made[1]?.openDetails).toHaveBeenCalledTimes(1);
    expect(moreInfo).toHaveLength(1);
  });

  it("opens Home Assistant's details when the other card fails", async () => {
    vi.stubGlobal('document', {
      createElement: () => ({
        ...fakeCard(),
        setConfig: () => {
          throw new Error('refused');
        },
      }),
    });
    await details.open(HASS, 'light.test_strip', CARD);
    expect(moreInfo).toEqual([{ entityId: 'light.test_strip' }]);
  });
});
