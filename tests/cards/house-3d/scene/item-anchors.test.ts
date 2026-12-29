/* ====== Code Summary ======
 * Behaviour tests of the markers of the items, on the made-up demonstration
 * package: where each one goes on the picture, which ones are out of it or
 * hidden behind something drawn, and the item nearest to a press.
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { readManifest } from '../../../../src/cards/house-3d/package/house-manifest';
import { HouseScene } from '../../../../src/cards/house-3d/scene/house-scene';
import { ItemAnchors } from '../../../../src/cards/house-3d/scene/item-anchors';
import { rawHouseManifest } from '../../../support/fixtures/house-manifest';
import { demoHousePackage } from '../../../support/fixtures/house-model';

const SIZE = 400;
/** Where the demonstration package says the desk lamp shines from. */
const DESK_LAMP = new Vector3(0.65, 0.96, -1.6);

function cameraAt(position: Vector3, target = DESK_LAMP): PerspectiveCamera {
  const camera = new PerspectiveCamera(40, 1, 0.05, 200);
  camera.position.copy(position);
  // Looking straight down or up needs another "up" than the vertical.
  camera.up.set(0, 0, -1);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  return camera;
}

async function anchors() {
  const housePackage = demoHousePackage();
  const scene = await HouseScene.load(housePackage);
  return new ItemAnchors(housePackage.manifest, scene.model);
}

const ABOVE = new Vector3(DESK_LAMP.x, 2.2, DESK_LAMP.z);
const UNDER_THE_FLOOR = new Vector3(DESK_LAMP.x, -4, DESK_LAMP.z);

describe('ItemAnchors', () => {
  it('gives one marker per item of the package', async () => {
    const markers = (await anchors()).place(cameraAt(ABOVE), SIZE, SIZE, true);
    expect(markers.map((marker) => marker.id).sort()).toEqual(
      ['desk-lamp', 'door', 'floor-lamp', 'wall-strip', 'window'].sort(),
    );
  });

  it('puts the marker of a light where it shines from', async () => {
    const markers = (await anchors()).place(cameraAt(ABOVE), SIZE, SIZE, true);
    const lamp = markers.find((marker) => marker.id === 'desk-lamp');
    expect(lamp?.shown).toBe(true);
    expect(lamp?.x).toBeCloseTo(SIZE / 2, 0);
    expect(lamp?.y).toBeCloseTo(SIZE / 2, 0);
  });

  it('shows no marker for an item out of the picture or behind the camera', async () => {
    const away = cameraAt(ABOVE, new Vector3(DESK_LAMP.x, 10, DESK_LAMP.z));
    const markers = (await anchors()).place(away, SIZE, SIZE, true);
    expect(markers.every((marker) => !marker.shown)).toBe(true);
  });

  it('shows no marker for an item hidden behind something drawn', async () => {
    const markers = (await anchors()).place(cameraAt(UNDER_THE_FLOOR), SIZE, SIZE, true);
    expect(markers.find((marker) => marker.id === 'desk-lamp')?.shown).toBe(false);
  });

  it('keeps the last answer about what is hidden while the picture turns', async () => {
    const items = await anchors();
    items.place(cameraAt(UNDER_THE_FLOOR), SIZE, SIZE, true);
    const turning = items.place(cameraAt(ABOVE), SIZE, SIZE, false);
    expect(turning.find((marker) => marker.id === 'desk-lamp')?.shown).toBe(false);
    const resting = items.place(cameraAt(ABOVE), SIZE, SIZE, true);
    expect(resting.find((marker) => marker.id === 'desk-lamp')?.shown).toBe(true);
  });

  it('finds the item whose marker is near a press, never a hidden one', async () => {
    const items = await anchors();
    const above = cameraAt(ABOVE);
    expect(items.nearest(above, SIZE, SIZE, SIZE / 2 + 12, SIZE / 2, 20)).toBe('desk-lamp');
    expect(items.nearest(above, SIZE, SIZE, SIZE / 2 + 40, SIZE / 2, 20)).toBeNull();
    const under = cameraAt(UNDER_THE_FLOOR);
    expect(items.nearest(under, SIZE, SIZE, SIZE / 2, SIZE / 2, 20)).toBeNull();
  });

  it('places a light without a source in the middle of what takes its click', async () => {
    const raw = rawHouseManifest();
    raw.lights = [
      {
        id: 'lamp',
        name: 'Lamp',
        entity: 'light.test_lamp',
        colour: '#ffffff',
        glowNodes: [],
        clickNodes: ['desk-lamp-bulb'],
        sources: [],
      },
      {
        id: 'ghost',
        name: 'Ghost',
        entity: 'light.test_ghost',
        colour: '#ffffff',
        glowNodes: [],
        clickNodes: ['no-such-node'],
        sources: [],
      },
    ];
    raw.openings = [];
    const scene = await HouseScene.load(demoHousePackage());
    const items = new ItemAnchors(readManifest(raw), scene.model);
    const markers = items.place(cameraAt(ABOVE), SIZE, SIZE, true);
    // An item the model does not hold has no place, so no marker.
    expect(markers.map((marker) => marker.id)).toEqual(['lamp']);
    expect(markers[0]?.shown).toBe(true);
  });
});
