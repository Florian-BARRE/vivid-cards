/* ====== Code Summary ======
 * Behaviour tests of the lamp budget: lights that fit are lit in full, a
 * crowd of lights falls back on one lamp each then on their glow alone, and
 * the shadows never pass their bound.
 */

import { describe, expect, it } from 'vitest';
import {
  MAX_LIT_LAMPS,
  MAX_SHADOW_LAMPS,
  shareLamps,
} from '../../../../src/cards/house-3d/scene/lamp-budget';

function lights(count: number, lamps: number) {
  return Array.from({ length: count }, (_, index) => ({ id: `light-${index}`, lamps }));
}

function lampsLit(lit: { id: string; lamps: number }[]): number {
  const shares = shareLamps(lit);
  return lit.reduce((sum, light) => {
    const mode = shares.get(light.id)?.mode;
    return sum + (mode === 'full' ? light.lamps : mode === 'single' ? 1 : 0);
  }, 0);
}

function shadows(lit: { id: string; lamps: number }[]): number {
  return [...shareLamps(lit).values()].filter((share) => share.shadow).length;
}

describe('shareLamps', () => {
  it('lights in full the lights that fit, the first ones with shadows', () => {
    const lit = lights(6, 4);
    const shares = shareLamps(lit);
    expect([...shares.values()].map((share) => share.mode)).toEqual(Array(6).fill('full'));
    expect([...shares.values()].map((share) => share.shadow)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
    ]);
    expect(lampsLit(lit)).toBe(MAX_LIT_LAMPS);
  });

  it('gives one lamp each when all the lamps do not fit', () => {
    const lit = lights(20, 2);
    expect([...shareLamps(lit).values()].every((share) => share.mode === 'single')).toBe(true);
    expect(lampsLit(lit)).toBe(20);
    expect(shadows(lit)).toBe(MAX_SHADOW_LAMPS);
  });

  it('leaves their glow alone to the lights past the budget', () => {
    const lit = lights(64, 9);
    const modes = [...shareLamps(lit).values()].map((share) => share.mode);
    expect(modes.filter((mode) => mode === 'single')).toHaveLength(MAX_LIT_LAMPS);
    expect(modes.filter((mode) => mode === 'glow')).toHaveLength(64 - MAX_LIT_LAMPS);
    expect(modes.slice(0, MAX_LIT_LAMPS)).toEqual(Array(MAX_LIT_LAMPS).fill('single'));
    expect(lampsLit(lit)).toBe(MAX_LIT_LAMPS);
    expect(shadows(lit)).toBe(MAX_SHADOW_LAMPS);
  });

  it('spends nothing on a light without a source, and never gives it the shadows', () => {
    const lit = [{ id: 'glow-only', lamps: 0 }, ...lights(5, 2)];
    const shares = shareLamps(lit);
    expect(shares.get('glow-only')).toEqual({ mode: 'glow', shadow: false });
    expect(shadows(lit)).toBe(MAX_SHADOW_LAMPS);
    expect(shares.get('light-0')).toEqual({ mode: 'full', shadow: true });
  });

  it('gives nothing to share when no light is on', () => {
    expect(shareLamps([]).size).toBe(0);
  });
});
