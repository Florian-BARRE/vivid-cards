/* ====== Code Summary ======
 * Where each light and opening of the package sits on the picture: one point
 * per item (the middle of where a light shines from, else of the parts that
 * take a click), projected on the view so the card can draw a marker there,
 * and whether something drawn stands between the camera and it. An item
 * hidden behind a wall or a piece of furniture has no marker, as it takes no
 * click.
 */

import { Box3, Raycaster, Vector3, type Camera, type Object3D } from 'three';
import type { HouseManifest } from '../package/house-manifest';
import { isDrawn } from './cutaway';

/** The marker of an item, in pixels from the top left of the view. */
export interface Marker {
  id: string;
  x: number;
  y: number;
  /** False when the item is out of the picture or hidden behind something. */
  shown: boolean;
}

/** A surface this close in front of the point is the item itself, or what holds it. */
const OWN_DEPTH_M = 0.25;

interface Anchor {
  id: string;
  /** In the frame of the model. */
  at: Vector3;
  /** The objects of the item: they never hide their own marker. */
  own: Set<Object3D>;
  hidden: boolean;
}

export class ItemAnchors {
  private readonly anchors: Anchor[] = [];
  private readonly raycaster = new Raycaster();
  private readonly direction = new Vector3();

  constructor(
    manifest: HouseManifest,
    private readonly model: Object3D,
  ) {
    model.updateWorldMatrix(true, true);
    for (const light of manifest.lights) {
      const own = this.objects([...light.clickNodes, ...light.glowNodes]);
      const count = light.sources.length;
      const middle =
        count > 0
          ? new Vector3(
              ...[0, 1, 2].map(
                (axis) =>
                  light.sources.reduce((sum, source) => sum + (source[axis] ?? 0), 0) / count,
              ),
            )
          : this.middleOf(own);
      if (middle) this.anchors.push({ id: light.id, at: middle, own, hidden: false });
    }
    for (const opening of manifest.openings) {
      const own = this.objects(opening.parts.map((part) => part.node));
      const middle = this.middleOf(own);
      if (middle) this.anchors.push({ id: opening.id, at: middle, own, hidden: false });
    }
  }

  /**
   * The marker of every item for a view of `width` by `height` pixels.
   * `checkHidden` also looks again at what stands in front of each item:
   * one ray per item, so it is asked when the picture rests, not on every frame.
   */
  place(camera: Camera, width: number, height: number, checkHidden: boolean): Marker[] {
    return this.anchors.map((anchor) => {
      if (checkHidden) anchor.hidden = this.isHidden(anchor, camera);
      return this.marker(anchor, camera, width, height);
    });
  }

  /** The shown item whose marker is nearest to a point of the view, within `maxPx`. */
  nearest(
    camera: Camera,
    width: number,
    height: number,
    x: number,
    y: number,
    maxPx: number,
  ): string | null {
    const near = this.anchors
      .map((anchor) => {
        const marker = this.marker(anchor, camera, width, height);
        return { anchor, inside: marker.inside, distance: Math.hypot(marker.x - x, marker.y - y) };
      })
      .filter((candidate) => candidate.inside && candidate.distance <= maxPx)
      .sort((a, b) => a.distance - b.distance);
    // Only the few markers within reach are looked at again, with today's picture.
    return near.find(({ anchor }) => !this.isHidden(anchor, camera))?.anchor.id ?? null;
  }

  private marker(anchor: Anchor, camera: Camera, width: number, height: number) {
    const projected = this.worldOf(anchor).project(camera);
    const inside =
      projected.z > -1 &&
      projected.z < 1 &&
      Math.abs(projected.x) <= 1 &&
      Math.abs(projected.y) <= 1;
    return {
      id: anchor.id,
      x: ((projected.x + 1) / 2) * width,
      y: ((1 - projected.y) / 2) * height,
      inside,
      shown: inside && !anchor.hidden,
    };
  }

  private worldOf(anchor: Anchor): Vector3 {
    return this.model.localToWorld(anchor.at.clone());
  }

  private objects(names: readonly string[]): Set<Object3D> {
    const found = new Set<Object3D>();
    for (const name of names) {
      const object = this.model.getObjectByName(name);
      if (object) found.add(object);
    }
    return found;
  }

  /** The middle of the objects, in the frame of the model; none without an object. */
  private middleOf(objects: ReadonlySet<Object3D>): Vector3 | undefined {
    const box = new Box3();
    for (const object of objects) box.expandByObject(object);
    if (box.isEmpty()) return undefined;
    return this.model.worldToLocal(box.getCenter(new Vector3()));
  }

  private isHidden(anchor: Anchor, camera: Camera): boolean {
    const world = this.worldOf(anchor);
    const from = camera.getWorldPosition(new Vector3());
    const distance = from.distanceTo(world);
    this.raycaster.set(from, this.direction.copy(world).sub(from).normalize());
    this.raycaster.far = distance;
    const hit = this.raycaster
      .intersectObject(this.model, true)
      .find((found) => isDrawn(found.object));
    if (!hit || hit.distance >= distance - OWN_DEPTH_M) return false;
    for (let current: Object3D | null = hit.object; current; current = current.parent) {
      if (anchor.own.has(current)) return false;
    }
    return true;
  }
}
