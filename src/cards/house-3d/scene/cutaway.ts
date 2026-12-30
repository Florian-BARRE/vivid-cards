/* ====== Code Summary ======
 * Leaves out of the picture the parts of the model that stand between the
 * camera and the rooms (the near walls), as in a doll's house. A part left
 * out still stops light: only its picture is removed.
 */

import { Vector3, type Material, type Mesh, type Object3D } from 'three';
import type { CutawayPart } from '../package/house-manifest';

interface Part {
  point: Vector3;
  outward: Vector3;
  materials: Material[];
  hidden: boolean;
}

/** True when the object is drawn: a part the cutaway removed from the picture is not. */
export function isDrawn(object: Object3D): boolean {
  const material = (object as Mesh).material as Material | Material[] | undefined;
  return [material].flat().every((item) => item?.colorWrite !== false);
}

export class Cutaway {
  private readonly parts: Part[] = [];
  private readonly offset = new Vector3();

  constructor(entries: readonly CutawayPart[], model: Object3D) {
    for (const entry of entries) {
      // A part gets materials of its own: one shared with another part would hide both.
      const materials: Material[] = [];
      model.getObjectByName(entry.node)?.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh || Array.isArray(mesh.material)) return;
        mesh.material = mesh.material.clone();
        materials.push(mesh.material);
      });
      this.parts.push({
        point: new Vector3(...entry.point),
        outward: new Vector3(...entry.outward),
        materials,
        hidden: false,
      });
    }
  }

  /** Hides what the camera looks at from behind; true when the picture changed. */
  lookFrom(cameraPosition: Vector3): boolean {
    let changed = false;
    for (const part of this.parts) {
      const hidden = this.offset.copy(cameraPosition).sub(part.point).dot(part.outward) > 0;
      if (hidden === part.hidden) continue;
      part.hidden = hidden;
      changed = true;
      for (const material of part.materials) {
        // Not `visible = false`: an invisible object would let the sun through.
        material.colorWrite = !hidden;
        material.depthWrite = !hidden;
      }
    }
    return changed;
  }
}
