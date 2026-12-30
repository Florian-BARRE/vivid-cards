/* ====== Code Summary ======
 * HoldPress: a press held on a button of the item list is a hold, as on the
 * other cards (`HOLD_MS`). It only keeps the timer and whether the click
 * that follows the release must be skipped; what a hold does is the card's.
 */

import { HOLD_MS } from '../../core/gestures';

const MOVE_TOLERANCE_PX = 10;

export class HoldPress {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private start: { x: number; y: number } | undefined;
  private held = false;

  /** `onHold` gets the id given to `down` once the press lasted long enough. */
  constructor(private readonly onHold: (id: string) => void) {}

  down(event: PointerEvent, id: string): void {
    this.cancel();
    this.held = false;
    if (event.button !== 0) return;
    this.start = { x: event.clientX, y: event.clientY };
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.held = true;
      this.onHold(id);
    }, HOLD_MS);
  }

  move(event: PointerEvent): void {
    if (!this.start || this.timer === undefined) return;
    const moved = Math.hypot(event.clientX - this.start.x, event.clientY - this.start.y);
    if (moved > MOVE_TOLERANCE_PX) this.cancel();
  }

  /** The press ended, was taken away by the browser or left the button. */
  cancel(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.start = undefined;
  }

  /** True once after a hold: the click of its release does nothing more. */
  skipsClick(): boolean {
    const held = this.held;
    this.held = false;
    return held;
  }
}
