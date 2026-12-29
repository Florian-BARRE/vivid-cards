/* ====== Code Summary ======
 * Behaviour tests of the presses on the 3D view, on the made-up demonstration
 * package and a stand-in for the canvas: a click picks an item, a press held
 * holds it without a click, a drag does neither, the secondary button holds,
 * and a press beside an item reaches it through its marker.
 */

import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HouseScene } from '../../../../src/cards/house-3d/scene/house-scene';
import { ItemAnchors } from '../../../../src/cards/house-3d/scene/item-anchors';
import { Picker } from '../../../../src/cards/house-3d/scene/picker';
import { demoHousePackage } from '../../../support/fixtures/house-model';

const SIZE = 400;
const HOLD_MS = 450;
const CENTRE = SIZE / 2;
const DESK_LAMP = new Vector3(0.65, 0.96, -1.6);

/** A canvas of 400 px that only takes events. */
function fakeCanvas(): HTMLCanvasElement {
  const canvas = new EventTarget();
  return Object.assign(canvas, {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: SIZE, height: SIZE }),
  }) as unknown as HTMLCanvasElement;
}

async function setUp() {
  const housePackage = demoHousePackage();
  const scene = await HouseScene.load(housePackage);
  scene.model.updateWorldMatrix(true, true);
  // Straight above the desk lamp: it is at the centre of the picture.
  const camera = new PerspectiveCamera(40, 1, 0.05, 200);
  camera.position.set(DESK_LAMP.x, 2.2, DESK_LAMP.z);
  camera.up.set(0, 0, -1);
  camera.lookAt(DESK_LAMP);
  camera.updateMatrixWorld(true);
  const canvas = fakeCanvas();
  const handlers = { onHover: vi.fn(), onPick: vi.fn(), onHold: vi.fn(), holdMs: HOLD_MS };
  const anchors = new ItemAnchors(housePackage.manifest, scene.model);
  const picker = new Picker(canvas, camera, scene, anchors, handlers);
  const send = (type: string, x: number, y: number, more: Record<string, unknown> = {}) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, { clientX: x, clientY: y, button: 0, buttons: 0, ...more });
    canvas.dispatchEvent(event);
    return event;
  };
  return { picker, handlers, send };
}

describe('Picker', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('picks the item under a click', async () => {
    const { handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE);
    send('pointerup', CENTRE, CENTRE);
    expect(handlers.onPick).toHaveBeenCalledExactlyOnceWith('desk-lamp');
    expect(handlers.onHold).not.toHaveBeenCalled();
  });

  it('holds the item under a long press, and its release is no click', async () => {
    const { handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE);
    vi.advanceTimersByTime(HOLD_MS);
    expect(handlers.onHold).toHaveBeenCalledExactlyOnceWith('desk-lamp');
    // A phone sends its own menu at the end of a long press: it is answered already.
    expect(send('contextmenu', CENTRE, CENTRE).defaultPrevented).toBe(true);
    send('pointerup', CENTRE, CENTRE);
    expect(handlers.onHold).toHaveBeenCalledTimes(1);
    expect(handlers.onPick).not.toHaveBeenCalled();
  });

  it.each([
    ['before', HOLD_MS - 30],
    ['after', HOLD_MS + 50],
  ])(
    'answers once when a phone sends its menu before our delay, released %s it',
    async (_when, releasedAt) => {
      const { handlers, send } = await setUp();
      send('pointerdown', CENTRE, CENTRE);
      vi.advanceTimersByTime(HOLD_MS - 50);
      expect(send('contextmenu', CENTRE, CENTRE).defaultPrevented).toBe(true);
      vi.advanceTimersByTime(releasedAt - (HOLD_MS - 50));
      send('pointerup', CENTRE, CENTRE);
      vi.advanceTimersByTime(HOLD_MS * 2);
      expect(handlers.onHold).toHaveBeenCalledExactlyOnceWith('desk-lamp');
      expect(handlers.onPick).not.toHaveBeenCalled();
    },
  );

  it('picks again at the next press after such a hold', async () => {
    const { handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE);
    send('contextmenu', CENTRE, CENTRE);
    send('pointerup', CENTRE, CENTRE);
    send('pointerdown', CENTRE, CENTRE);
    send('pointerup', CENTRE, CENTRE);
    expect(handlers.onPick).toHaveBeenCalledExactlyOnceWith('desk-lamp');
  });

  it('neither picks nor holds while the view is dragged', async () => {
    const { handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE);
    send('pointermove', CENTRE + 30, CENTRE, { buttons: 1 });
    vi.advanceTimersByTime(HOLD_MS * 2);
    send('pointerup', CENTRE + 30, CENTRE);
    expect(handlers.onHold).not.toHaveBeenCalled();
    expect(handlers.onPick).not.toHaveBeenCalled();
  });

  it('holds on the secondary button of a mouse, without a click', async () => {
    const { handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE, { button: 2 });
    expect(send('contextmenu', CENTRE, CENTRE).defaultPrevented).toBe(true);
    send('pointerup', CENTRE, CENTRE, { button: 2 });
    expect(handlers.onHold).toHaveBeenCalledExactlyOnceWith('desk-lamp');
    expect(handlers.onPick).not.toHaveBeenCalled();
  });

  it('leaves the menu of the browser where there is no item', async () => {
    const { handlers, send } = await setUp();
    expect(send('contextmenu', 5, 5).defaultPrevented).toBe(false);
    expect(handlers.onHold).not.toHaveBeenCalled();
  });

  it('says which item is under the pointer, and none while a button is down', async () => {
    const { handlers, send } = await setUp();
    send('pointermove', CENTRE, CENTRE);
    expect(handlers.onHover).toHaveBeenLastCalledWith('desk-lamp');
    send('pointermove', CENTRE, CENTRE, { buttons: 1 });
    expect(handlers.onHover).toHaveBeenLastCalledWith(null);
    send('pointerleave', CENTRE, CENTRE);
    expect(handlers.onHover).toHaveBeenLastCalledWith(null);
  });

  it('stops a hold when the press is taken away or the picker goes', async () => {
    const { picker, handlers, send } = await setUp();
    send('pointerdown', CENTRE, CENTRE);
    send('pointercancel', CENTRE, CENTRE);
    send('pointerdown', CENTRE, CENTRE);
    picker.dispose();
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(handlers.onHold).not.toHaveBeenCalled();
  });
});
