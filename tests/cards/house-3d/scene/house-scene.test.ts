/* ====== Code Summary ======
 * Behaviour tests of the scene of a house package, on the made-up
 * demonstration package: which item a 3D object belongs to, states drawn,
 * the lamp budget held with many lights on, and the safety rule of the
 * model: it shows nothing that is not inside the package, and asks no other
 * address for it.
 */

import type { Object3D, PointLight } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  readManifest,
  type HouseManifest,
} from '../../../../src/cards/house-3d/package/house-manifest';
import { PackageError } from '../../../../src/cards/house-3d/package/package-error';
import { HouseScene, embeddedOnly } from '../../../../src/cards/house-3d/scene/house-scene';
import { MAX_LIT_LAMPS, MAX_SHADOW_LAMPS } from '../../../../src/cards/house-3d/scene/lamp-budget';
import { rawHouseManifest } from '../../../support/fixtures/house-manifest';
import { demoHousePackage, glbOf } from '../../../support/fixtures/house-model';

const OUTSIDE = 'https://example.org/outside.bin';

function node(scene: HouseScene, name: string): Object3D {
  const found = scene.model.getObjectByName(name);
  if (!found) throw new Error(`no node ${name}`);
  return found;
}

function litLamps(scene: HouseScene): PointLight[] {
  const lamps: PointLight[] = [];
  scene.model.traverse((object) => {
    const lamp = object as PointLight;
    if (lamp.isPointLight && lamp.visible) lamps.push(lamp);
  });
  return lamps;
}

function on(id: string) {
  return { id, on: true, level: 1, colour: '#ffffff' };
}

/** A manifest with `count` lights of two sources each, for the demonstration model. */
function crowded(count: number): HouseManifest {
  const raw = rawHouseManifest();
  const [light] = raw.lights as Record<string, unknown>[];
  raw.lights = Array.from({ length: count }, (_, index) => ({
    ...light,
    id: `light-${index}`,
    glowNodes: [],
    clickNodes: [],
    sources: [
      [index * 0.1, 2, 0],
      [index * 0.1, 2, 1],
    ],
  }));
  raw.openings = [];
  return readManifest(raw);
}

describe('HouseScene', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('finds the item of a 3D object, through its parents', async () => {
    const scene = await HouseScene.load(demoHousePackage());
    expect(scene.itemOf(node(scene, 'desk-lamp-stem'))).toBe('desk-lamp');
    // The leaf is a child of the hinge the manifest names.
    expect(scene.itemOf(node(scene, 'door-leaf'))).toBe('door');
    expect(scene.itemOf(node(scene, 'floor'))).toBeNull();
    expect(scene.itemOf(null)).toBeNull();
  });

  it('draws the states at once, then moves towards the next ones', async () => {
    const scene = await HouseScene.load(demoHousePackage());
    const hinge = node(scene, 'door-hinge');
    scene.apply([on('desk-lamp'), { id: 'door', on: false, level: 1, colour: '#ffffff' }], true);
    expect(litLamps(scene).length).toBeGreaterThan(0);
    expect(hinge.rotation.y).toBe(0);
    expect(scene.update(0.1)).toBe(false);

    scene.apply([on('door'), { id: 'unknown-item', on: true, level: 1, colour: '#ffffff' }], false);
    expect(scene.update(0.1)).toBe(true);
    expect(hinge.rotation.y).toBeLessThan(0);
    while (scene.update(0.1));
    expect(hinge.rotation.y).toBeCloseTo((-75 * Math.PI) / 180);
  });

  it('gives the drawn meshes that take a press, of one item or of all', async () => {
    const scene = await HouseScene.load(demoHousePackage());
    const stem = node(scene, 'desk-lamp-stem');
    expect(scene.pressable('desk-lamp')).toContain(stem);
    expect(scene.pressable('desk-lamp').every((mesh) => scene.itemOf(mesh) === 'desk-lamp')).toBe(
      true,
    );
    expect(scene.pressable().length).toBeGreaterThan(scene.pressable('desk-lamp').length);
    expect(scene.pressable().every((mesh) => scene.itemOf(mesh) !== null)).toBe(true);
    expect(scene.pressable('unknown-item')).toEqual([]);
  });

  it('hides the wall the camera stands behind', async () => {
    const scene = await HouseScene.load(demoHousePackage());
    expect(scene.lookFrom(node(scene, 'floor').position.clone().setZ(9))).toBe(true);
  });

  it('holds the lamp budget with twenty lights on, and gives it back when they go off', async () => {
    const housePackage = { ...demoHousePackage(), manifest: crowded(20) };
    const scene = await HouseScene.load(housePackage);
    const ids = housePackage.manifest.lights.map((light) => light.id);

    scene.apply(ids.map(on), true);
    expect(litLamps(scene)).toHaveLength(20);
    expect(litLamps(scene).filter((lamp) => lamp.castShadow)).toHaveLength(MAX_SHADOW_LAMPS);

    // Few lights on: each gets all its lamps (two sources and the middle one).
    scene.apply(
      ids.map((id, index) => ({ ...on(id), on: index < 3 })),
      true,
    );
    expect(litLamps(scene)).toHaveLength(9);
  });

  it('never lights more lamps than the budget, whatever the package asks', async () => {
    const housePackage = { ...demoHousePackage(), manifest: crowded(64) };
    const scene = await HouseScene.load(housePackage);
    scene.apply(
      housePackage.manifest.lights.map((light) => on(light.id)),
      false,
    );
    for (let step = 0; step < 5; step += 1) {
      scene.update(0.1);
      expect(litLamps(scene).length).toBeLessThanOrEqual(MAX_LIT_LAMPS);
      expect(litLamps(scene).filter((lamp) => lamp.castShadow).length).toBeLessThanOrEqual(
        MAX_SHADOW_LAMPS,
      );
    }
  });

  it('refuses a model that names a resource outside the package, without asking for it', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
      asked.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
      return Promise.resolve(new Response(new Uint8Array()));
    });
    const modelBytes = glbOf({
      asset: { version: '2.0' },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
      bufferViews: [{ buffer: 0, byteLength: 36 }],
      buffers: [{ uri: OUTSIDE, byteLength: 36 }],
    });

    const error = await HouseScene.load({ manifest: crowded(0), modelBytes }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(PackageError);
    expect((error as PackageError).category).toBe('invalid-model');
    expect(asked.filter((address) => !address.startsWith('data:'))).toEqual([]);
  });

  it('refuses bytes that are not a model', async () => {
    const error = await HouseScene.load({
      manifest: crowded(0),
      modelBytes: new Uint8Array([1, 2, 3, 4]),
    }).catch((caught: unknown) => caught);
    expect((error as PackageError).category).toBe('invalid-model');
  });
});

describe('embeddedOnly', () => {
  it.each([
    OUTSIDE,
    'http://192.0.2.10/texture.png',
    '//example.org/a.png',
    '/local/a.png',
    'textures/wall.png',
    'file:///etc/hosts',
  ])('replaces %s by an empty address', (address) => {
    expect(embeddedOnly().resolveURL(address)).toBe('data:,');
  });

  it.each(['data:image/png;base64,AAAA', 'blob:https://example.org/1b2c'])(
    'keeps %s, which is data of the file itself',
    (address) => {
      expect(embeddedOnly().resolveURL(address)).toBe(address);
    },
  );
});
