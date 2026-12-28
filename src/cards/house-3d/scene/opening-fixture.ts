/* ====== Code Summary ======
 * One door or window of the package inside the 3D scene: its leaves turn
 * around their hinge when it opens or closes.
 */

import { MathUtils, type Object3D } from 'three';
import type { Axis, HouseOpening } from '../package/house-manifest';

/** Share of the full swing done in one second. */
const SWING_PER_SECOND = 2.5;

interface Leaf {
  node: Object3D;
  axis: Axis;
  /** The angle of the node in the model, which is the closed position. */
  closedRadians: number;
  openRadians: number;
}

export class OpeningFixture {
  readonly id: string;
  private readonly leaves: Leaf[] = [];
  private level = 0;
  private target = 0;

  constructor(opening: HouseOpening, model: Object3D) {
    this.id = opening.id;
    for (const part of opening.parts) {
      const node = model.getObjectByName(part.node);
      if (!node) continue;
      this.leaves.push({
        node,
        axis: part.axis,
        closedRadians: node.rotation[part.axis],
        openRadians: MathUtils.degToRad(part.openDegrees),
      });
    }
  }

  /** `immediate` skips the swing. */
  set(open: boolean, immediate: boolean): void {
    this.target = open ? 1 : 0;
    if (immediate) this.show(this.target);
  }

  /** Moves the swing forward; true while the opening is still moving. */
  update(seconds: number): boolean {
    if (this.level === this.target) return false;
    const step = SWING_PER_SECOND * seconds;
    this.show(
      this.target > this.level
        ? Math.min(this.target, this.level + step)
        : Math.max(this.target, this.level - step),
    );
    return this.level !== this.target;
  }

  private show(level: number): void {
    this.level = level;
    const eased = MathUtils.smoothstep(level, 0, 1);
    for (const leaf of this.leaves) {
      leaf.node.rotation[leaf.axis] = leaf.closedRadians + leaf.openRadians * eased;
    }
  }
}
