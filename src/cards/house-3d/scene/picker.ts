/* ====== Code Summary ======
 * Turns mouse or finger events on the 3D canvas into "this item is under the
 * pointer", "this item was clicked" and "this item was held" (a long press,
 * or the secondary button of a mouse). A drag (to turn the view) is neither.
 * A press beside an item still reaches it when it lands near its marker, so
 * a small lamp is not a small target for a finger.
 */

import { Raycaster, Vector2, type Camera } from 'three';
import { isDrawn } from './cutaway';
import type { HouseScene } from './house-scene';
import type { ItemAnchors } from './item-anchors';

const CLICK_MAX_MOVE_PX = 5;
/** A finger held still trembles more than a click moves. */
const HOLD_MAX_MOVE_PX = 10;
/** How far from its marker a press still reaches an item. */
const MARKER_REACH_PX = 20;

export interface PickerHandlers {
  /** The item under the pointer, or `null`. */
  onHover(id: string | null): void;
  onPick(id: string): void;
  /** A long press on the item, or the secondary button of a mouse. */
  onHold(id: string): void;
  /** How long a press is held before it is a hold, in milliseconds. */
  holdMs: number;
}

interface ViewPoint {
  clientX: number;
  clientY: number;
}

export class Picker {
  private readonly raycaster = new Raycaster();
  private readonly stop = new AbortController();
  private downAt: { x: number; y: number } | null = null;
  private holdTimer: ReturnType<typeof setTimeout> | undefined;
  /** The press under way already gave a hold: its release is not a click. */
  private held = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly camera: Camera,
    private readonly scene: HouseScene,
    private readonly anchors: ItemAnchors,
    handlers: PickerHandlers,
  ) {
    const options = { signal: this.stop.signal };
    canvas.addEventListener(
      'pointerdown',
      (event) => {
        this.endHold();
        this.held = false;
        if (event.button !== 0) return;
        this.downAt = { x: event.clientX, y: event.clientY };
        const id = this.itemAt(event);
        if (!id) return;
        this.holdTimer = setTimeout(() => {
          this.holdTimer = undefined;
          this.held = true;
          handlers.onHold(id);
        }, handlers.holdMs);
      },
      options,
    );
    canvas.addEventListener(
      'pointerup',
      (event) => {
        const down = this.downAt;
        this.downAt = null;
        this.endHold();
        if (!down || this.held) return;
        if (this.moved(down, event)) return;
        const id = this.itemAt(event);
        if (id) handlers.onPick(id);
      },
      options,
    );
    canvas.addEventListener(
      'pointermove',
      (event) => {
        if (this.downAt && this.moved(this.downAt, event, HOLD_MAX_MOVE_PX)) this.endHold();
        handlers.onHover(event.buttons === 0 ? this.itemAt(event) : null);
      },
      options,
    );
    const leave = (): void => {
      this.endHold();
      this.downAt = null;
      handlers.onHover(null);
    };
    canvas.addEventListener('pointerleave', leave, options);
    canvas.addEventListener('pointercancel', leave, options);
    canvas.addEventListener(
      'contextmenu',
      (event) => {
        // A phone sends this at the end of a long press: the hold already answered it.
        if (this.held) return event.preventDefault();
        const id = this.itemAt(event);
        if (!id) return;
        event.preventDefault();
        // A phone may send it before our own delay ends: the press under way is
        // held from now on, so neither its timer nor its release answers again.
        this.endHold();
        this.held = true;
        handlers.onHold(id);
      },
      options,
    );
  }

  dispose(): void {
    this.endHold();
    this.stop.abort();
  }

  private endHold(): void {
    clearTimeout(this.holdTimer);
    this.holdTimer = undefined;
  }

  private moved(
    down: { x: number; y: number },
    event: ViewPoint,
    tolerance = CLICK_MAX_MOVE_PX,
  ): boolean {
    return Math.hypot(event.clientX - down.x, event.clientY - down.y) > tolerance;
  }

  private itemAt(event: ViewPoint): string | null {
    const box = this.canvas.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return null;
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const pointer = new Vector2((x / box.width) * 2 - 1, -(y / box.height) * 2 + 1);
    this.raycaster.setFromCamera(pointer, this.camera);
    // Only the nearest drawn surface counts: an item hidden behind a wall or a bed is not
    // clickable, but a wall the cutaway removed from the picture does not stop the click.
    const hit = this.raycaster
      .intersectObject(this.scene.model, true)
      .find((found) => isDrawn(found.object));
    const id = hit ? this.scene.itemOf(hit.object) : null;
    return id ?? this.anchors.nearest(this.camera, box.width, box.height, x, y, MARKER_REACH_PX);
  }
}
