/* ====== Code Summary ======
 * Behaviour tests of a door or a window in the scene: its leaves turn from
 * the angle they have in the model to their open angle, at once or by
 * swinging, and a node the model lacks is ignored.
 */

import { Group, MathUtils } from 'three';
import { describe, expect, it } from 'vitest';
import type { HouseOpening } from '../../../../src/cards/house-3d/package/house-manifest';
import { OpeningFixture } from '../../../../src/cards/house-3d/scene/opening-fixture';

const DOOR: HouseOpening = {
  id: 'door',
  name: 'Door',
  entity: 'binary_sensor.test_door',
  parts: [
    { node: 'left-hinge', axis: 'y', openDegrees: -90 },
    { node: 'right-hinge', axis: 'y', openDegrees: 90 },
    { node: 'missing-hinge', axis: 'x', openDegrees: 45 },
  ],
};

function build() {
  const model = new Group();
  const left = new Group();
  left.name = 'left-hinge';
  left.rotation.y = MathUtils.degToRad(10);
  const right = new Group();
  right.name = 'right-hinge';
  model.add(left, right);
  return { fixture: new OpeningFixture(DOOR, model), left, right };
}

function degrees(radians: number): number {
  return MathUtils.radToDeg(radians);
}

describe('OpeningFixture', () => {
  it('opens each leaf from its own closed angle, at once', () => {
    const { fixture, left, right } = build();
    fixture.set(true, true);
    expect(degrees(left.rotation.y)).toBeCloseTo(-80);
    expect(degrees(right.rotation.y)).toBeCloseTo(90);
    expect(fixture.update(1)).toBe(false);
  });

  it('swings open then shut, and says while it is still moving', () => {
    const { fixture, left, right } = build();
    fixture.set(true, false);
    expect(degrees(right.rotation.y)).toBeCloseTo(0);
    expect(fixture.update(0.2)).toBe(true);
    const partial = degrees(right.rotation.y);
    expect(partial).toBeGreaterThan(0);
    expect(partial).toBeLessThan(90);
    expect(fixture.update(1)).toBe(false);
    expect(degrees(right.rotation.y)).toBeCloseTo(90);

    fixture.set(false, false);
    fixture.update(1);
    expect(degrees(right.rotation.y)).toBeCloseTo(0);
    expect(degrees(left.rotation.y)).toBeCloseTo(10);
  });
});
