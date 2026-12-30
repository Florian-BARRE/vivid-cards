/* ====== Code Summary ======
 * Behaviour tests of a hold on a button of the item list: a press held long
 * enough is a hold and its release is no click; a short press, a press that
 * moved or one taken away is a plain click.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS } from '../../../src/core/gestures';
import { HoldPress } from '../../../src/cards/house-3d/hold-press';

function pointer(x = 0, y = 0, button = 0): PointerEvent {
  return { clientX: x, clientY: y, button } as PointerEvent;
}

describe('HoldPress', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('calls a hold once the press lasted, and skips the click of its release', () => {
    const onHold = vi.fn();
    const press = new HoldPress(onHold);
    press.down(pointer(), 'strip');
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(onHold).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onHold).toHaveBeenCalledExactlyOnceWith('strip');
    press.cancel();
    expect(press.skipsClick()).toBe(true);
    expect(press.skipsClick()).toBe(false);
  });

  it('leaves a short press a click', () => {
    const onHold = vi.fn();
    const press = new HoldPress(onHold);
    press.down(pointer(), 'strip');
    vi.advanceTimersByTime(HOLD_MS - 50);
    press.cancel();
    vi.advanceTimersByTime(HOLD_MS);
    expect(onHold).not.toHaveBeenCalled();
    expect(press.skipsClick()).toBe(false);
  });

  it('gives up when the finger moves away, as when a page is scrolled', () => {
    const onHold = vi.fn();
    const press = new HoldPress(onHold);
    press.down(pointer(10, 10), 'strip');
    press.move(pointer(12, 13));
    press.move(pointer(10, 40));
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('ignores the other buttons of a mouse', () => {
    const onHold = vi.fn();
    new HoldPress(onHold).down(pointer(0, 0, 2), 'strip');
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('forgets a hold when another press starts', () => {
    const press = new HoldPress(() => undefined);
    press.down(pointer(), 'strip');
    vi.advanceTimersByTime(HOLD_MS);
    press.down(pointer(), 'strip');
    press.cancel();
    expect(press.skipsClick()).toBe(false);
  });
});
