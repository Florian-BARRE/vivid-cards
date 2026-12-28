/* ====== Code Summary ======
 * Turns mouse or finger events on the 3D canvas into "this item is under the
 * pointer" and "this item was clicked". A drag (to turn the view) is not a
 * click.
 */

import { Raycaster, Vector2, type Camera } from 'three';
import { isDrawn } from './cutaway';
import type { HouseScene } from './house-scene';

const CLICK_MAX_MOVE_PX = 5;

export interface PickerHandlers {
  /** The item under the pointer, or `null`. */
  onHover(id: string | null): void;
  onPick(id: string): void;
}

export class Picker {
  private readonly raycaster = new Raycaster();
  private readonly stop = new AbortController();
  private downAt: { x: number; y: number } | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly scene: HouseScene,
    handlers: PickerHandlers,
  ) {
    const options = { signal: this.stop.signal };
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        this.downAt = { x: event.clientX, y: event.clientY };
      },
      options,
    );
    canvas.addEventListener(
      'pointerup',
      (event) => {
        const down = this.downAt;
        this.downAt = null;
        if (!down) return;
        if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_MAX_MOVE_PX) return;
        const id = this.itemAt(event);
        if (id) handlers.onPick(id);
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (event) => handlers.onHover(event.buttons === 0 ? this.itemAt(event) : null),
      options,
    );
    canvas.addEventListener('pointerleave', () => handlers.onHover(null), options);
  }

  dispose(): void {
    this.stop.abort();
  }

  private itemAt(event: PointerEvent): string | null {
    const box = this.canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    const pointer = new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(pointer, this.camera);
    // Only the nearest drawn surface counts: an item hidden behind a wall or a bed is not
    // clickable, but a wall the cutaway removed from the picture does not stop the click.
    const hit = this.raycaster
      .intersectObject(this.scene.model, true)
      .find((found) => isDrawn(found.object));
    return hit ? this.scene.itemOf(hit.object) : null;
  }
}
