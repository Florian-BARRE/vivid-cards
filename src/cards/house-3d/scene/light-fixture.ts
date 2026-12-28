/* ====== Code Summary ======
 * One light of the package inside the 3D scene: its nodes glow, small lamps
 * placed along it light the room and one more, in their middle, casts the
 * shadows, in the colour and at the brightness of the entity. Fades between
 * two states. How many of its lamps really shine is decided for the whole
 * scene (`lamp-budget.ts`) and given by `share`.
 */

import { Color, PointLight, type Material, type Mesh, type Object3D } from 'three';
import type { HouseLight, Point } from '../package/house-manifest';
import type { LampShare } from './lamp-budget';

/** Shared between the lamps of the fixture, at full brightness. */
const TOTAL_INTENSITY = 1.9;
/** Part of it given to the lamp that casts the shadows. */
const SHADOW_SHARE = 0.5;
const GLOW_INTENSITY = 12;
const REACH_M = 6;
const FADE_PER_SECOND = 4;
const SHADOW_PX = 512;
/** A light on at its lowest brightness still shows. */
const MIN_LEVEL = 0.2;

type GlowMaterial = Material & { emissive: Color; emissiveIntensity: number };

function canGlow(material: Material): material is GlowMaterial {
  return 'emissive' in material && 'emissiveIntensity' in material;
}

export class LightFixture {
  readonly id: string;
  /** The lamps along the light, then the one in their middle (`middle: true`). */
  private readonly lamps: { lamp: PointLight; share: number; middle: boolean }[] = [];
  private lampShare: LampShare = { mode: 'full', shadow: true };
  private readonly glowMaterials: GlowMaterial[] = [];
  private level = 0;
  private target = 0;

  /** `model` is the loaded model; the lamps are added to it. */
  constructor(light: HouseLight, model: Object3D) {
    this.id = light.id;
    const colour = new Color(light.colour);
    // 1. Glow: each mesh gets its own material so that fixtures stay independent.
    //    A glowing part casts no shadow: its own lamps sit inside it.
    for (const name of light.glowNodes) {
      model.getObjectByName(name)?.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        const material = mesh.material.clone();
        if (!canGlow(material)) return;
        material.emissive = colour.clone();
        material.emissiveIntensity = 0;
        mesh.material = material;
        mesh.userData.noShadow = true;
        this.glowMaterials.push(material);
      });
    }
    // 2. Lamps where the manifest says the light shines from, without shadows (cheap).
    const count = light.sources.length;
    if (count === 0) return;
    for (const source of light.sources) {
      this.addLamp(model, colour, source, (1 - SHADOW_SHARE) / count, false);
    }
    // 3. One lamp in the middle of them casts the shadows of the whole fixture.
    const middle = [0, 1, 2].map(
      (axis) => light.sources.reduce((sum, source) => sum + (source[axis] ?? 0), 0) / count,
    ) as Point;
    this.addLamp(model, colour, middle, SHADOW_SHARE, true);
  }

  /** The lamps this light would light in full: none when it has no source. */
  get lampCount(): number {
    return this.lamps.length;
  }

  /** On, or still fading out. */
  get isLit(): boolean {
    return this.target > 0 || this.level > 0;
  }

  /** Going on or staying on (not fading out). */
  get isOn(): boolean {
    return this.target > 0;
  }

  /** What the scene's budget gives this light; shown at once. */
  share(lampShare: LampShare): void {
    this.lampShare = lampShare;
    this.show(this.level);
  }

  /** `level` is the brightness from 0 to 1; `immediate` skips the fade. */
  set(on: boolean, level: number, colour: string, immediate: boolean): void {
    this.target = on ? MIN_LEVEL + (1 - MIN_LEVEL) * level : 0;
    for (const { lamp } of this.lamps) lamp.color.set(colour);
    for (const material of this.glowMaterials) material.emissive.set(colour);
    if (immediate) this.show(this.target);
  }

  /** Moves the fade forward; true while the fixture is still changing. */
  update(seconds: number): boolean {
    if (this.level === this.target) return false;
    const step = FADE_PER_SECOND * seconds;
    this.show(
      this.target > this.level
        ? Math.min(this.target, this.level + step)
        : Math.max(this.target, this.level - step),
    );
    return this.level !== this.target;
  }

  private show(level: number): void {
    this.level = level;
    const { mode, shadow } = this.lampShare;
    for (const { lamp, share, middle } of this.lamps) {
      // With one lamp only, the middle one carries the whole light.
      const part = mode === 'full' ? share : mode === 'single' && middle ? 1 : 0;
      lamp.intensity = TOTAL_INTENSITY * part * level;
      // An unlit lamp costs nothing.
      lamp.visible = lamp.intensity > 0;
      if (middle) lamp.castShadow = shadow;
    }
    for (const material of this.glowMaterials) material.emissiveIntensity = GLOW_INTENSITY * level;
  }

  private addLamp(
    model: Object3D,
    colour: Color,
    [x, y, z]: Point,
    share: number,
    castsShadow: boolean,
  ): void {
    const lamp = new PointLight(colour, 0, REACH_M, 2);
    lamp.position.set(x, y, z);
    lamp.visible = false;
    if (castsShadow) {
      lamp.shadow.mapSize.set(SHADOW_PX, SHADOW_PX);
      lamp.shadow.camera.near = 0.03;
      lamp.shadow.camera.far = REACH_M;
      lamp.shadow.bias = -0.003;
      lamp.shadow.normalBias = 0.03;
    }
    model.add(lamp);
    this.lamps.push({ lamp, share, middle: castsShadow });
  }
}
