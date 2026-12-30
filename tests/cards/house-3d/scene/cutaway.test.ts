/* ====== Code Summary ======
 * Behaviour tests of the cutaway: a wall is left out of the picture while
 * the camera stands on its outer side, alone (not what shares its material),
 * and it comes back when the camera returns inside.
 */

import { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Cutaway, isDrawn } from '../../../../src/cards/house-3d/scene/cutaway';

function build() {
  const model = new Group();
  const shared = new MeshStandardMaterial();
  const wall = new Group();
  wall.name = 'wall-front';
  const panel = new Mesh(undefined, shared);
  const door = new Mesh(undefined, new MeshStandardMaterial());
  wall.add(panel, door);
  const floor = new Mesh(undefined, shared);
  model.add(wall, floor);
  const cutaway = new Cutaway(
    [
      { node: 'wall-front', point: [0, 1, 2], outward: [0, 0, 1] },
      { node: 'wall-missing', point: [0, 1, -2], outward: [0, 0, -1] },
    ],
    model,
  );
  return { cutaway, panel, door, floor };
}

describe('Cutaway', () => {
  it('draws everything while the camera is inside', () => {
    const { cutaway, panel, door, floor } = build();
    expect(cutaway.lookFrom(new Vector3(0, 1, 0))).toBe(false);
    expect([panel, door, floor].map(isDrawn)).toEqual([true, true, true]);
  });

  it('hides a wall and what it carries from its outer side, and nothing else', () => {
    const { cutaway, panel, door, floor } = build();
    expect(cutaway.lookFrom(new Vector3(0, 3, 6))).toBe(true);
    expect([panel, door, floor].map(isDrawn)).toEqual([false, false, true]);
    // Still in the scene: a hidden wall keeps stopping the light.
    expect(panel.visible).toBe(true);
    expect((panel.material as MeshStandardMaterial).depthWrite).toBe(false);
  });

  it('says nothing changed while the camera stays on the same side, then shows the wall again', () => {
    const { cutaway, panel } = build();
    cutaway.lookFrom(new Vector3(0, 3, 6));
    expect(cutaway.lookFrom(new Vector3(1, 2, 5))).toBe(false);
    expect(cutaway.lookFrom(new Vector3(0, 1, 0))).toBe(true);
    expect(isDrawn(panel)).toBe(true);
  });
});

describe('isDrawn', () => {
  it('is true for an object without a material', () => {
    expect(isDrawn(new Group())).toBe(true);
  });
});
