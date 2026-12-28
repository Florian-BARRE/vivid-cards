/* ====== Code Summary ======
 * Behaviour tests of the manifest reader: a valid manifest becomes the card's
 * own types, unknown fields are ignored, and a wrong one is refused with its
 * public category before anything is drawn.
 */

import { describe, expect, it } from 'vitest';
import {
  MAX_LIGHTS,
  MAX_SOURCES,
  MAX_SOURCES_PER_LIGHT,
  readManifest,
} from '../../../../src/cards/house-3d/package/house-manifest';
import { PackageError } from '../../../../src/cards/house-3d/package/package-error';
import { rawHouseManifest } from '../../../support/fixtures/house-manifest';

type Raw = Record<string, unknown>;

function categoryOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof PackageError ? error.category : `not a PackageError: ${String(error)}`;
  }
  return undefined;
}

function changed(change: (raw: Raw, light: Raw, opening: Raw) => void): Raw {
  const raw = rawHouseManifest();
  change(raw, (raw.lights as Raw[])[0]!, (raw.openings as Raw[])[0]!);
  return raw;
}

describe('readManifest', () => {
  it('maps a valid manifest to the types of the card', () => {
    const manifest = readManifest(rawHouseManifest());
    expect(manifest.name).toBe('Test studio');
    expect(manifest.model).toBe('model.glb');
    expect(manifest.view).toEqual({ polarDegrees: 50, azimuthDegrees: 20 });
    expect(manifest.sun).toEqual({ azimuthDegrees: -60, elevationDegrees: 30 });
    expect(manifest.cutaway).toEqual([
      { node: 'wall-front', point: [0, 1, 2], outward: [0, 0, 1] },
    ]);
    // The box around both rooms.
    expect(manifest.bounds).toEqual({ min: [-2, 0, -2], max: [3.5, 2.6, 2] });
    expect(manifest.lights.map((light) => light.entity)).toEqual([
      'light.test_strip',
      'switch.test_plug',
    ]);
    expect(manifest.lights[0]).toEqual({
      id: 'strip',
      name: 'Strip',
      entity: 'light.test_strip',
      colour: '#ffb060',
      glowNodes: ['strip'],
      clickNodes: ['strip'],
      sources: [[0, 1, 0]],
    });
    expect(manifest.openings).toEqual([
      {
        id: 'door',
        name: 'Door',
        entity: 'binary_sensor.test_door',
        parts: [{ node: 'door-hinge', axis: 'y', openDegrees: -75 }],
      },
    ]);
  });

  it('ignores the fields the card does not use, and reads a manifest without the optional ones', () => {
    const raw = changed((manifest) => {
      delete manifest.view;
      delete manifest.sun;
      delete manifest.cutaway;
      delete manifest.rooms;
      manifest.somethingNew = { later: true };
    });
    const manifest = readManifest(raw);
    expect(manifest.view).toBeUndefined();
    expect(manifest.sun).toBeUndefined();
    expect(manifest.bounds).toBeUndefined();
    expect(manifest.cutaway).toEqual([]);
  });

  it('gives no bounds when no room has any', () => {
    const raw = changed((manifest) => (manifest.rooms = [{ id: 'studio', name: 'Test studio' }]));
    expect(readManifest(raw).bounds).toBeUndefined();
  });

  it('refuses another version with its own category', () => {
    expect(categoryOf(() => readManifest(changed((raw) => (raw.version = 2))))).toBe(
      'unsupported-version',
    );
  });

  it.each<[string, (raw: Raw, light: Raw, opening: Raw) => void]>([
    ['another format', (raw) => (raw.format = 'something-else')],
    ['no model name', (raw) => delete raw.model],
    ['lights that are not a list', (raw) => (raw.lights = {})],
    [
      'too many openings',
      (raw, _light, opening) =>
        (raw.openings = Array.from({ length: 501 }, (_, index) => ({
          ...opening,
          id: `o${index}`,
        }))),
    ],
    [
      'more lights than a scene may hold',
      (raw, light) =>
        (raw.lights = Array.from({ length: MAX_LIGHTS + 1 }, (_, index) => ({
          ...light,
          id: `l${index}`,
          sources: [],
        }))),
    ],
    [
      'a light with too many sources',
      (_raw, light) => (light.sources = Array(MAX_SOURCES_PER_LIGHT + 1).fill([0, 1, 0])),
    ],
    [
      'too many sources over all the lights',
      (raw, light) =>
        (raw.lights = Array.from({ length: MAX_LIGHTS }, (_, index) => ({
          ...light,
          id: `l${index}`,
          sources: Array(MAX_SOURCES_PER_LIGHT).fill([0, 1, 0]),
        }))),
    ],
    ['an entity that is not an entity id', (_raw, light) => (light.entity = 'https://example.org')],
    ['a colour that is not #rrggbb', (_raw, light) => (light.colour = 'red')],
    ['a source that is not a point', (_raw, light) => (light.sources = [[0, 'a', 0]])],
    ['a node name that is not text', (_raw, light) => (light.glowNodes = [42])],
    ['an opening without parts', (_raw, _light, opening) => (opening.parts = [])],
    [
      'a part with an unknown axis',
      (_raw, _light, opening) => (opening.parts = [{ node: 'n', axis: 'w', openDegrees: 10 }]),
    ],
    [
      'a part without an angle',
      (_raw, _light, opening) => (opening.parts = [{ node: 'n', axis: 'y' }]),
    ],
    ['the same id twice', (_raw, light, opening) => (opening.id = light.id)],
    ['a view without angles', (raw) => (raw.view = { polarDegrees: 'high' })],
    ['a sun without angles', (raw) => (raw.sun = { azimuthDegrees: 10 })],
    ['a cutaway that is not a list', (raw) => (raw.cutaway = 'walls')],
    [
      'a cutaway part without a direction',
      (raw) => (raw.cutaway = [{ node: 'wall', point: [0, 0, 0] }]),
    ],
    ['room bounds that are not points', (raw) => (raw.rooms = [{ bounds: { min: [0], max: 1 } }])],
    ['a very long name', (raw) => (raw.name = 'x'.repeat(201))],
  ])('refuses %s as an invalid manifest', (_label, change) => {
    expect(categoryOf(() => readManifest(changed(change)))).toBe('invalid-manifest');
  });

  it('accepts as many lights and sources as the bounds allow', () => {
    const raw = changed((manifest, light) => {
      manifest.lights = Array.from({ length: MAX_LIGHTS }, (_, index) => ({
        ...light,
        id: `l${index}`,
        sources: Array(MAX_SOURCES / MAX_LIGHTS).fill([0, 1, 0]),
      }));
    });
    expect(readManifest(raw).lights).toHaveLength(MAX_LIGHTS);
    expect(MAX_LIGHTS * MAX_SOURCES_PER_LIGHT).toBeGreaterThan(MAX_SOURCES);
  });

  it.each([null, 'text', 3, []])('refuses %j, which is not a manifest', (value) => {
    expect(categoryOf(() => readManifest(value))).toBe('invalid-manifest');
  });
});
