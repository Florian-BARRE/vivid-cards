/* ====== Code Summary ======
 * A house package turned into a live scene: the 3D model, the fixtures that
 * follow the states (lights, openings) and which item a 3D object belongs to.
 * A node the manifest names and the model does not hold is ignored: the
 * item then only shows in the list under the view.
 */

import { LoadingManager, type Mesh, type Object3D, type Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { HousePackage } from '../package/house-package';
import { PackageError } from '../package/package-error';
import { Cutaway, isDrawn } from './cutaway';
import { shareLamps } from './lamp-budget';
import { LightFixture } from './light-fixture';
import { OpeningFixture } from './opening-fixture';

/** What the scene draws for one item; the card's model gives it. */
export interface SceneItemState {
  id: string;
  on: boolean;
  level: number;
  colour: string;
}

/**
 * The model must hold everything it shows: nothing is fetched from elsewhere.
 * An address that is not data of the file itself is replaced by an empty one.
 */
export function embeddedOnly(): LoadingManager {
  const manager = new LoadingManager();
  manager.setURLModifier((url) => (/^(data|blob):/i.test(url) ? url : 'data:,'));
  return manager;
}

export class HouseScene {
  readonly model: Object3D;
  private readonly lights = new Map<string, LightFixture>();
  private readonly openings = new Map<string, OpeningFixture>();
  /** Node name -> id of the item a click on it reaches. */
  private readonly clickable = new Map<string, string>();
  /** Item id -> the meshes of the nodes that take its press. */
  private readonly meshes = new Map<string, Mesh[]>();
  private readonly cutaway: Cutaway;

  private constructor(model: Object3D, housePackage: HousePackage) {
    this.model = model;
    this.cutaway = new Cutaway(housePackage.manifest.cutaway, model);
    for (const light of housePackage.manifest.lights) {
      this.lights.set(light.id, new LightFixture(light, model));
      for (const name of light.clickNodes) this.clickable.set(name, light.id);
    }
    for (const opening of housePackage.manifest.openings) {
      this.openings.set(opening.id, new OpeningFixture(opening, model));
      for (const part of opening.parts) this.clickable.set(part.node, opening.id);
    }
    for (const [name, id] of this.clickable) {
      const meshes = this.meshes.get(id) ?? [];
      model.getObjectByName(name)?.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.isMesh && !meshes.includes(mesh)) meshes.push(mesh);
      });
      this.meshes.set(id, meshes);
    }
  }

  /** Loads the model of a package. Throws a `PackageError` (`invalid-model`). */
  static async load(housePackage: HousePackage): Promise<HouseScene> {
    const bytes = housePackage.modelBytes;
    // The unpacked model owns its buffer: it is handed over without a copy.
    const whole = bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength;
    const buffer = (
      whole
        ? bytes.buffer
        : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    ) as ArrayBuffer;
    try {
      const gltf = await new GLTFLoader(embeddedOnly()).parseAsync(buffer, '');
      return new HouseScene(gltf.scene, housePackage);
    } catch (error) {
      throw new PackageError('invalid-model', String(error));
    }
  }

  /** The id of the item a 3D object belongs to, if any. */
  itemOf(object: Object3D | null): string | null {
    for (let current = object; current; current = current.parent) {
      const id = this.clickable.get(current.name);
      if (id) return id;
    }
    return null;
  }

  /**
   * The drawn meshes that take a press, of one item or of all of them: what
   * the view outlines. A part the cutaway removed from the picture is left out.
   */
  pressable(id?: string): Mesh[] {
    const meshes =
      id === undefined ? [...this.meshes.values()].flat() : (this.meshes.get(id) ?? []);
    return meshes.filter((mesh) => isDrawn(mesh));
  }

  /** Applies the states; `immediate` skips fades and swings. */
  apply(states: readonly SceneItemState[], immediate: boolean): void {
    for (const state of states) {
      this.lights.get(state.id)?.set(state.on, state.level, state.colour, immediate);
      this.openings.get(state.id)?.set(state.on, immediate);
    }
    this.shareLamps();
  }

  /**
   * Shares the lamp budget between the lights that are on: those going on
   * first, then those still fading out.
   */
  private shareLamps(): void {
    const lit = [...this.lights.values()].filter((light) => light.isLit);
    const ordered = [...lit.filter((light) => light.isOn), ...lit.filter((light) => !light.isOn)];
    const shares = shareLamps(ordered.map((light) => ({ id: light.id, lamps: light.lampCount })));
    for (const light of lit) {
      const share = shares.get(light.id);
      if (share) light.share(share);
    }
  }

  /** Hides the walls standing between the camera and the rooms; true when the picture changed. */
  lookFrom(cameraPosition: Vector3): boolean {
    return this.cutaway.lookFrom(cameraPosition);
  }

  /** Moves fades and swings forward; true while something is still moving. */
  update(seconds: number): boolean {
    let moving = false;
    for (const fixture of [...this.lights.values(), ...this.openings.values()]) {
      moving = fixture.update(seconds) || moving;
    }
    return moving;
  }
}
