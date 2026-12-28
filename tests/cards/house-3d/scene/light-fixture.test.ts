/* ====== Code Summary ======
 * Behaviour tests of a light in the scene: its parts glow and its lamps
 * shine in the colour and at the brightness given, it fades between two
 * states, and it lights only what the scene's budget gives it.
 */

import { Group, Mesh, MeshStandardMaterial, type PointLight } from 'three';
import { describe, expect, it } from 'vitest';
import type { HouseLight } from '../../../../src/cards/house-3d/package/house-manifest';
import { LightFixture } from '../../../../src/cards/house-3d/scene/light-fixture';

const LIGHT: HouseLight = {
  id: 'strip',
  name: 'Strip',
  entity: 'light.test_strip',
  colour: '#ffb060',
  glowNodes: ['strip'],
  clickNodes: ['strip'],
  sources: [
    [0, 2, 0],
    [2, 2, 0],
  ],
};

function build(light: HouseLight = LIGHT) {
  const model = new Group();
  const shared = new MeshStandardMaterial();
  const strip = new Mesh(undefined, shared);
  strip.name = 'strip';
  const other = new Mesh(undefined, shared);
  other.name = 'shelf';
  model.add(strip, other);
  const fixture = new LightFixture(light, model);
  const lamps = model.children.filter(
    (child) => (child as PointLight).isPointLight,
  ) as PointLight[];
  return { fixture, lamps, strip, other, shared };
}

function total(lamps: PointLight[]): number {
  return lamps.filter((lamp) => lamp.visible).reduce((sum, lamp) => sum + lamp.intensity, 0);
}

describe('LightFixture', () => {
  it('starts off: no lamp shines, nothing glows', () => {
    const { fixture, lamps, strip } = build();
    expect(lamps).toHaveLength(3);
    expect(lamps.every((lamp) => !lamp.visible)).toBe(true);
    expect((strip.material as MeshStandardMaterial).emissiveIntensity).toBe(0);
    expect(fixture.isLit).toBe(false);
    expect(fixture.lampCount).toBe(3);
  });

  it('puts the lamp that casts shadows in the middle of the sources', () => {
    const { lamps } = build();
    expect(lamps[2]?.position.toArray()).toEqual([1, 2, 0]);
  });

  it('glows on a material of its own, so a part sharing it stays dark', () => {
    const { fixture, strip, other, shared } = build();
    fixture.set(true, 1, '#ff0000', true);
    const material = strip.material as MeshStandardMaterial;
    expect(material).not.toBe(shared);
    expect(other.material).toBe(shared);
    expect(material.emissiveIntensity).toBeGreaterThan(0);
    expect(material.emissive.getHexString()).toBe('ff0000');
    expect(shared.emissiveIntensity).toBe(1);
    expect(shared.emissive.getHexString()).toBe('000000');
  });

  it('shines in the colour given, less at a lower brightness, but never unseen', () => {
    const full = build();
    full.fixture.set(true, 1, '#00ff00', true);
    const low = build();
    low.fixture.set(true, 0, '#00ff00', true);
    expect(full.lamps.every((lamp) => lamp.visible)).toBe(true);
    expect(full.lamps[0]?.color.getHexString()).toBe('00ff00');
    expect(total(low.lamps)).toBeGreaterThan(0);
    expect(total(low.lamps)).toBeLessThan(total(full.lamps));
  });

  it('fades in, then out, and says while it is still changing', () => {
    const { fixture, lamps } = build();
    fixture.set(true, 1, '#ffffff', false);
    expect(total(lamps)).toBe(0);
    expect(fixture.update(0.1)).toBe(true);
    const partial = total(lamps);
    expect(partial).toBeGreaterThan(0);
    expect(fixture.update(1)).toBe(false);
    expect(total(lamps)).toBeGreaterThan(partial);
    expect(fixture.update(1)).toBe(false);

    fixture.set(false, 1, '#ffffff', false);
    expect(fixture.isOn).toBe(false);
    expect(fixture.isLit).toBe(true);
    fixture.update(1);
    expect(fixture.isLit).toBe(false);
    expect(lamps.every((lamp) => !lamp.visible)).toBe(true);
  });

  it('keeps the same light with one lamp only, and none with its glow alone', () => {
    const { fixture, lamps, strip } = build();
    fixture.set(true, 1, '#ffffff', true);
    const whole = total(lamps);

    fixture.share({ mode: 'single', shadow: false });
    expect(lamps.map((lamp) => lamp.visible)).toEqual([false, false, true]);
    expect(total(lamps)).toBeCloseTo(whole);
    expect(lamps[2]?.castShadow).toBe(false);

    fixture.share({ mode: 'glow', shadow: false });
    expect(lamps.every((lamp) => !lamp.visible)).toBe(true);
    expect((strip.material as MeshStandardMaterial).emissiveIntensity).toBeGreaterThan(0);

    fixture.share({ mode: 'full', shadow: true });
    expect(lamps.every((lamp) => lamp.visible)).toBe(true);
    expect(lamps.map((lamp) => lamp.castShadow)).toEqual([false, false, true]);
  });

  it('only glows when the package gives it no source, or names a node the model lacks', () => {
    const { fixture, lamps } = build({ ...LIGHT, sources: [], glowNodes: ['strip', 'missing'] });
    fixture.set(true, 1, '#ffffff', true);
    expect(lamps).toHaveLength(0);
    expect(fixture.lampCount).toBe(0);
    expect(fixture.isLit).toBe(true);
  });
});
