/**
 * In-memory Home Assistant of the 3D house preview: the made-up entities the
 * demonstration package names (two lights, a plug, a door and a window
 * sensor), and the two groups Vivid Pilot would generate for the strip and
 * the desk lamp, so a hold opens the details of their Vivid card; the floor
 * lamp is unknown to it and opens Home Assistant's. Service calls switch them and publish a new `hass` snapshot.
 */
import type { HassEntity, HomeAssistant } from '../src/core/hass-types';

interface Seed {
  state: string;
  attributes: Record<string, unknown>;
}

const SEEDS: Record<string, Seed> = {
  'light.demo_wall_strip': {
    state: 'on',
    attributes: {
      friendly_name: 'Wall strip',
      brightness: 200,
      rgb_color: [255, 150, 70],
      color_mode: 'rgb',
      supported_color_modes: ['rgb'],
      effect_list: ['Solid', 'Rainbow', 'Fire'],
      effect: 'Solid',
    },
  },
  'light.demo_desk_lamp': { state: 'off', attributes: { friendly_name: 'Desk lamp' } },
  'switch.demo_floor_lamp': { state: 'on', attributes: { friendly_name: 'Floor lamp' } },
  'binary_sensor.demo_door': {
    state: 'off',
    attributes: { friendly_name: 'Door', device_class: 'door' },
  },
  'light.vivid_pilot_studio_led': {
    state: 'on',
    attributes: {
      friendly_name: 'Studio LEDs',
      vivid_pilot_node: 'studio__led',
      vivid_pilot_kind: 'group',
      entity_id: ['light.demo_wall_strip'],
    },
  },
  'light.vivid_pilot_studio_light': {
    state: 'off',
    attributes: {
      friendly_name: 'Studio lamps',
      vivid_pilot_node: 'studio__light',
      vivid_pilot_kind: 'group',
      entity_id: ['light.demo_desk_lamp'],
    },
  },
  'binary_sensor.demo_window': {
    state: 'on',
    attributes: { friendly_name: 'Window', device_class: 'window' },
  },
};

export interface HouseMock {
  readonly hass: HomeAssistant;
  subscribe(listener: (hass: HomeAssistant) => void): void;
  /** Sets the state of an entity, as a sensor would. */
  setState(entityId: string, state: string): void;
  /** Flips an entity between `on` and `off`. */
  flip(entityId: string): void;
}

export function createHouseMock(language: string, dark: boolean): HouseMock {
  const listeners = new Set<(hass: HomeAssistant) => void>();
  const stamp = new Date().toISOString();
  let states: Record<string, HassEntity> = Object.fromEntries(
    Object.entries(SEEDS).map(([entity_id, seed]) => [
      entity_id,
      { entity_id, ...seed, last_changed: stamp, last_updated: stamp },
    ]),
  );
  let hass: HomeAssistant;

  const setState = (entityId: string, state: string): void => {
    const current = states[entityId];
    if (!current) return;
    const now = new Date().toISOString();
    states = { ...states, [entityId]: { ...current, state, last_changed: now, last_updated: now } };
    hass = { ...hass, states };
    for (const listener of listeners) listener(hass);
  };
  const flip = (entityId: string): void =>
    setState(entityId, states[entityId]?.state === 'on' ? 'off' : 'on');

  hass = {
    states,
    entities: {},
    devices: {},
    language,
    themes: { darkMode: dark },
    // Stands in for Vivid Pilot: the demonstration package behind the sign-in.
    fetchWithAuth: (path, init) =>
      path === '/api/vivid_pilot/house/demo-house.zip'
        ? fetch('/dev/assets/demo-house.zip', init)
        : Promise.resolve(new Response('404: Not Found', { status: 404 })),
    callService: async (_domain, service, _data, target) => {
      for (const entityId of [target?.entity_id ?? []].flat()) {
        if (service === 'toggle') flip(entityId);
        else if (service === 'turn_on') setState(entityId, 'on');
        else if (service === 'turn_off') setState(entityId, 'off');
      }
    },
  };

  return {
    get hass() {
      return hass;
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(hass);
    },
    setState,
    flip,
  };
}
