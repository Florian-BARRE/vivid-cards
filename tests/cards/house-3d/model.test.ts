/* ====== Code Summary ======
 * Behaviour tests of the 3D house card model: what each item shows from the
 * states of Home Assistant (missing and unavailable entities included), the
 * entities watched, what a tap does, and which details a hold opens.
 */

import { describe, expect, it } from 'vitest';
import type { HassEntity, HomeAssistant } from '../../../src/core/hass-types';
import {
  houseModel,
  itemAction,
  itemDetailsCard,
  itemHoldAction,
} from '../../../src/cards/house-3d/model';
import { readManifest } from '../../../src/cards/house-3d/package/house-manifest';
import { rawHouseManifest } from '../../support/fixtures/house-manifest';

const MANIFEST = readManifest(rawHouseManifest());

function hassWith(states: Record<string, [string, Record<string, unknown>?]>): HomeAssistant {
  return {
    states: Object.fromEntries(
      Object.entries(states).map(([entity_id, [state, attributes = {}]]) => [
        entity_id,
        { entity_id, state, attributes, last_changed: '', last_updated: '' } satisfies HassEntity,
      ]),
    ),
  } as unknown as HomeAssistant;
}

function itemOf(hass: HomeAssistant, id: string) {
  const item = houseModel(hass, MANIFEST).items.find((candidate) => candidate.id === id);
  if (!item) throw new Error(`no item ${id}`);
  return item;
}

describe('houseModel', () => {
  it('reads lights and openings from the states', () => {
    const hass = hassWith({
      'light.test_strip': [
        'on',
        { friendly_name: 'Shelf strip', brightness: 51, rgb_color: [255, 0, 128] },
      ],
      'switch.test_plug': ['off'],
      'binary_sensor.test_door': ['on'],
    });
    expect(itemOf(hass, 'strip')).toEqual({
      id: 'strip',
      family: 'light',
      entity: 'light.test_strip',
      name: 'Shelf strip',
      on: true,
      available: true,
      level: 0.2,
      colour: '#ff0080',
    });
    expect(itemOf(hass, 'plug')).toMatchObject({ on: false, available: true, name: 'Plug lamp' });
    expect(itemOf(hass, 'door')).toMatchObject({ family: 'opening', on: true, available: true });
  });

  it('uses the colour of the package and full brightness when the entity gives none', () => {
    const hass = hassWith({ 'light.test_strip': ['on', { rgb_color: null, brightness: null }] });
    expect(itemOf(hass, 'strip')).toMatchObject({ level: 1, colour: '#ffb060' });
  });

  it('ignores a colour or a brightness that is not what Home Assistant sends', () => {
    const hass = hassWith({
      'light.test_strip': ['on', { rgb_color: [300, 'x', 0], brightness: 'bright' }],
    });
    expect(itemOf(hass, 'strip')).toMatchObject({ level: 1, colour: '#ffb060' });
  });

  it('shows the colour of a light that gives a hue or a white temperature', () => {
    const hue = hassWith({ 'light.test_strip': ['on', { hs_color: [240, 100] }] });
    expect(itemOf(hue, 'strip').colour).toBe('#0000ff');
    const warm = itemOf(
      hassWith({ 'light.test_strip': ['on', { color_temp_kelvin: 2200 }] }),
      'strip',
    ).colour;
    const cold = itemOf(
      hassWith({ 'light.test_strip': ['on', { color_temp_kelvin: 6500 }] }),
      'strip',
    ).colour;
    expect(warm).toMatch(/^#[0-9a-f]{6}$/);
    expect(cold).toMatch(/^#[0-9a-f]{6}$/);
    // A warm white is redder than blue; a cold one is not.
    const blue = (colour: string) => Number.parseInt(colour.slice(5), 16);
    expect(blue(warm)).toBeLessThan(blue(cold));
  });

  it('rounds a colour Home Assistant gives with decimals', () => {
    const hass = hassWith({ 'light.test_strip': ['on', { rgb_color: [254.6, 0.4, 16] }] });
    expect(itemOf(hass, 'strip').colour).toBe('#ff0010');
  });

  it('reads a cover that is open as an open opening', () => {
    expect(itemOf(hassWith({ 'binary_sensor.test_door': ['open'] }), 'door').on).toBe(true);
    expect(itemOf(hassWith({ 'binary_sensor.test_door': ['closed'] }), 'door').on).toBe(false);
  });

  it.each(['unavailable', 'unknown'])('rests an entity that is %s', (state) => {
    const hass = hassWith({ 'light.test_strip': [state], 'binary_sensor.test_door': [state] });
    expect(itemOf(hass, 'strip')).toMatchObject({ on: false, available: false });
    expect(itemOf(hass, 'door')).toMatchObject({ on: false, available: false });
  });

  it('rests an entity Home Assistant does not know, without throwing', () => {
    const model = houseModel(hassWith({}), MANIFEST);
    expect(model.items.map((item) => item.available)).toEqual([false, false, false]);
    expect(model.items[0]?.name).toBe('Strip');
  });

  it('watches every entity of the package once', () => {
    expect(houseModel(hassWith({}), MANIFEST).watched).toEqual([
      'light.test_strip',
      'switch.test_plug',
      'binary_sensor.test_door',
    ]);
  });
});

describe('itemAction', () => {
  const hass = hassWith({
    'light.test_strip': ['off'],
    'switch.test_plug': ['on'],
    'binary_sensor.test_door': ['off'],
  });

  it('switches a light and a plug', () => {
    expect(itemAction(itemOf(hass, 'strip'))).toEqual({
      kind: 'toggle',
      entity: 'light.test_strip',
    });
    expect(itemAction(itemOf(hass, 'plug'))).toEqual({
      kind: 'toggle',
      entity: 'switch.test_plug',
    });
  });

  it('shows the details of a door, which is a sensor', () => {
    expect(itemAction(itemOf(hass, 'door'))).toEqual({
      kind: 'more-info',
      entity: 'binary_sensor.test_door',
    });
  });

  it('shows the details of a light that cannot be switched', () => {
    const item = { ...itemOf(hass, 'strip'), entity: 'sensor.test_lamp_state' };
    expect(itemAction(item)).toEqual({ kind: 'more-info', entity: 'sensor.test_lamp_state' });
  });

  it('does nothing for an item at rest', () => {
    expect(itemAction(itemOf(hassWith({}), 'strip'))).toBeUndefined();
  });
});

describe('itemHoldAction', () => {
  const hass = hassWith({
    'light.test_strip': ['on'],
    'switch.test_plug': ['off'],
    'binary_sensor.test_door': ['off'],
  });

  it('opens the details of an item a tap switches, where its colour is set', () => {
    expect(itemHoldAction(itemOf(hass, 'strip'))).toEqual({
      kind: 'more-info',
      entity: 'light.test_strip',
    });
    expect(itemHoldAction(itemOf(hass, 'plug'))).toEqual({
      kind: 'more-info',
      entity: 'switch.test_plug',
    });
  });

  it('adds nothing to an item whose tap already opens its details', () => {
    expect(itemHoldAction(itemOf(hass, 'door'))).toBeUndefined();
  });

  it('does nothing for an item at rest', () => {
    expect(itemHoldAction(itemOf(hassWith({}), 'strip'))).toBeUndefined();
  });
});

describe('itemDetailsCard', () => {
  /** Vivid Pilot's group of `category`, with `members`. */
  function group(category: string, members: string[]): [string, Record<string, unknown>] {
    return [
      'on',
      { vivid_pilot_node: `den__${category}`, vivid_pilot_kind: 'group', entity_id: members },
    ];
  }

  it('opens the LED group card for a light Vivid Pilot sorted as a LED strip', () => {
    const hass = hassWith({
      'light.test_strip': ['on'],
      'light.any_name': group('led', ['light.test_strip']),
    });
    expect(itemDetailsCard(hass, itemOf(hass, 'strip'))).toEqual({
      tag: 'vivid-led-group',
      config: {
        type: 'custom:vivid-led-group',
        entity: 'light.test_strip',
        details: { enabled: true },
      },
    });
  });

  it('opens the lamp group card for a light Vivid Pilot sorted as a lamp', () => {
    const hass = hassWith({
      'light.test_strip': ['off'],
      'light.any_name': group('light', ['light.other', 'light.test_strip']),
    });
    expect(itemDetailsCard(hass, itemOf(hass, 'strip'))).toEqual({
      tag: 'vivid-lamp-group',
      config: { type: 'custom:vivid-lamp-group', entities: ['light.test_strip'] },
    });
  });

  it('leaves an entity Vivid Pilot does not know to Home Assistant', () => {
    const hass = hassWith({
      'light.test_strip': ['on'],
      'switch.test_plug': ['on'],
      'light.any_name': group('led', ['light.other']),
    });
    expect(itemDetailsCard(hass, itemOf(hass, 'strip'))).toBeUndefined();
    expect(itemDetailsCard(hass, itemOf(hass, 'plug'))).toBeUndefined();
  });

  it('opens nothing where a hold does nothing', () => {
    const hass = hassWith({
      'binary_sensor.test_door': ['off'],
      'light.any_name': group('led', ['light.test_strip', 'binary_sensor.test_door']),
    });
    expect(itemDetailsCard(hass, itemOf(hass, 'door'))).toBeUndefined();
    expect(itemDetailsCard(hass, itemOf(hass, 'strip'))).toBeUndefined();
  });
});
