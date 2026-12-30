/* ====== Code Summary ======
 * The pure model of the 3D house card: what each light and opening of the
 * package shows, from the states of Home Assistant (on or open, brightness,
 * colour, missing or unavailable), the entities to watch, and what a tap on
 * an item does, and what holding it does. No DOM and no 3D here: the scene only draws these states.
 */

import { lightColor, rgbHex } from '../../core/color';
import { domainOf } from '../../core/entities';
import type { HomeAssistant, LightAttributes } from '../../core/hass-types';
import { PilotIndex, parseNodeKey } from '../../core/pilot';
import type { HouseManifest } from './package/house-manifest';

export type ItemFamily = 'light' | 'opening';

/** What one light or opening of the package shows now. */
export interface ItemState {
  id: string;
  family: ItemFamily;
  entity: string;
  /** The name Home Assistant gives the entity, else the one of the package. */
  name: string;
  /** A light is on, an opening is open. */
  on: boolean;
  /** False when the entity is missing or unavailable: the item rests. */
  available: boolean;
  /** Lights: brightness from 0 to 1 (1 when the entity gives none). */
  level: number;
  /**
   * Lights: `#rrggbb`, the colour the entity gives (its colour, or the one of
   * its white temperature), else the one of the package.
   */
  colour: string;
}

export interface HouseModel {
  items: ItemState[];
  /** Entities whose changes draw the card again. */
  watched: string[];
}

/** What a tap on an item does. */
export type ItemAction = { kind: 'toggle'; entity: string } | { kind: 'more-info'; entity: string };

const ON_STATES = new Set(['on', 'open', 'opening']);
const RESTING_STATES = new Set(['unavailable', 'unknown']);
/** Domains a tap may switch; anything else opens its details. */
const SWITCHABLE = new Set(['light', 'switch', 'input_boolean', 'fan']);

/** The colour a light gives, when every part of it is a number a screen can show. */
function entityColour(state: HomeAssistant['states'][string] | undefined): string | undefined {
  const rgb = lightColor(state);
  const valid = rgb?.every((part) => Number.isFinite(part) && part >= 0 && part <= 255);
  return rgb && valid
    ? rgbHex([Math.round(rgb[0]), Math.round(rgb[1]), Math.round(rgb[2])])
    : undefined;
}

function itemState(
  hass: HomeAssistant,
  family: ItemFamily,
  entry: { id: string; name: string; entity: string },
  fallbackColour: string,
): ItemState {
  const state = hass.states[entry.entity];
  const available = !!state && !RESTING_STATES.has(state.state);
  const attributes = (state?.attributes ?? {}) as LightAttributes;
  const brightness = Number(attributes.brightness);
  return {
    id: entry.id,
    family,
    entity: entry.entity,
    name: attributes.friendly_name || entry.name,
    on: available && ON_STATES.has(state.state),
    available,
    level:
      Number.isFinite(brightness) && brightness > 0
        ? Math.min(1, Math.max(0, brightness / 255))
        : 1,
    colour: entityColour(state) ?? fallbackColour,
  };
}

/** The state of every item of the package, lights first. */
export function houseModel(hass: HomeAssistant, manifest: HouseManifest): HouseModel {
  const items = [
    ...manifest.lights.map((light) => itemState(hass, 'light', light, light.colour)),
    ...manifest.openings.map((opening) => itemState(hass, 'opening', opening, '#ffffff')),
  ];
  return { items, watched: [...new Set(items.map((item) => item.entity))] };
}

/**
 * A tap switches a light Home Assistant can switch; a door or a window is a
 * sensor, so a tap shows its details. An item at rest does nothing.
 */
export function itemAction(item: ItemState): ItemAction | undefined {
  if (!item.available) return undefined;
  return item.family === 'light' && SWITCHABLE.has(domainOf(item.entity))
    ? { kind: 'toggle', entity: item.entity }
    : { kind: 'more-info', entity: item.entity };
}

/**
 * Holding an item (a long press, the secondary button of a mouse, or its
 * "details" button) opens the details of its entity, where Home Assistant
 * gives every setting: colour, brightness, effect. A tap that already opens
 * them needs no second way.
 */
export function itemHoldAction(item: ItemState): ItemAction | undefined {
  return itemAction(item)?.kind === 'toggle'
    ? { kind: 'more-info', entity: item.entity }
    : undefined;
}

/** The Vivid card whose details window suits a light, and the config that shows that light alone. */
export interface DetailsCard {
  tag: 'vivid-led-group' | 'vivid-lamp-group';
  config: Record<string, unknown>;
}

/**
 * The card whose details a hold on `item` opens: the LED group card for a
 * light Vivid Pilot sorted as a LED strip, the lamp group card for one it
 * sorted as a lamp. None for an entity Vivid Pilot does not know (Home
 * Assistant's own details then), or for an item a hold does nothing on.
 */
export function itemDetailsCard(hass: HomeAssistant, item: ItemState): DetailsCard | undefined {
  if (!itemHoldAction(item)) return undefined;
  const index = PilotIndex.of(hass);
  const categories = new Set(
    index
      .nodes()
      .filter((node) => index.members(node).includes(item.entity))
      .map((node) => parseNodeKey(node).category),
  );
  if (categories.has('led')) {
    return {
      tag: 'vivid-led-group',
      config: { type: 'custom:vivid-led-group', entity: item.entity, details: { enabled: true } },
    };
  }
  if (categories.has('light')) {
    return {
      tag: 'vivid-lamp-group',
      config: { type: 'custom:vivid-lamp-group', entities: [item.entity] },
    };
  }
  return undefined;
}
