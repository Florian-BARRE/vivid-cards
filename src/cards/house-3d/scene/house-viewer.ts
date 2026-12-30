/* ====== Code Summary ======
 * The facade of the 3D part of the house card, and the only module the card
 * loads on demand: it opens a house package, shows it in an element, draws
 * the states it is given and says where the marker of each item goes. Everything heavy (three.js, the zip reader)
 * is behind it, in a file of its own that the other cards never load.
 *
 * It imports nothing the main bundle also holds: a shared module would make
 * this file load the main bundle a second time (see the guard
 * `tests/structure/imports/lazy-house-viewer.test.ts`).
 */

import type { HouseManifest } from '../package/house-manifest';
import { openHousePackage } from '../package/house-package';
import { PackageError, type PackageErrorCategory } from '../package/package-error';
import { HouseScene, type SceneItemState } from './house-scene';
import { ItemAnchors, type Marker } from './item-anchors';
import { Picker, type PickerHandlers } from './picker';
import type { OutlineColours } from './outlines';
import { SceneView, type SceneAmbience } from './scene-view';

/** Why the viewer shows nothing: a package failure, or a browser without WebGL. */
export type ViewerFailureCategory = PackageErrorCategory | 'no-webgl';

/**
 * The viewer once open, or the public category of what failed and its raw
 * cause. A failure that comes after the package was read (no WebGL, a model
 * that cannot be read) still gives the manifest, so the card can list the
 * items without the view.
 */
export type OpenResult =
  | { ok: true; viewer: HouseViewer; manifest: HouseManifest }
  | { ok: false; category: ViewerFailureCategory; cause: unknown; manifest?: HouseManifest };

/** What the viewer tells the card. */
export interface ViewerHandlers extends PickerHandlers {
  /** The browser took the 3D view back: the viewer draws nothing any more. */
  onContextLost(): void;
  /** Where the marker of each item goes, after each picture drawn. */
  onMarkers(markers: readonly Marker[]): void;
}

/** The longest step of a fade, so a tab that slept does not jump. */
const MAX_STEP_SECONDS = 0.1;
/** The picture rests this long before the markers hidden behind something are looked for. */
const REST_MS = 150;

export type { Marker, OutlineColours };

export class HouseViewer {
  private readonly picker: Picker;
  private frame = 0;
  private lastFrameAt: number | undefined;
  private applied = false;
  private disposed = false;
  private restTimer: ReturnType<typeof setTimeout> | undefined;
  private markersShown = true;
  private pointed: string | undefined;
  private outlineColours: OutlineColours | undefined;

  private constructor(
    private readonly view: SceneView,
    private readonly scene: HouseScene,
    private readonly anchors: ItemAnchors,
    private readonly handlers: ViewerHandlers,
  ) {
    this.picker = new Picker(view.canvas, view.camera, scene, anchors, handlers);
  }

  /**
   * Opens the package held in `zipBytes` and shows it in `container`. Never
   * throws: a failure comes back with its category.
   */
  static async open(
    container: HTMLElement,
    zipBytes: Uint8Array,
    handlers: ViewerHandlers,
  ): Promise<OpenResult> {
    let view: SceneView | undefined;
    let manifest: HouseManifest | undefined;
    try {
      const housePackage = openHousePackage(zipBytes);
      manifest = housePackage.manifest;
      const scene = await HouseScene.load(housePackage);
      // The view asks for frames while it is built, before the viewer exists.
      const frames = { request: (): void => undefined };
      try {
        view = new SceneView(container, () => frames.request(), handlers.onContextLost);
      } catch (cause) {
        return { ok: false, category: 'no-webgl', cause, manifest };
      }
      view.showModel(scene.model, housePackage.manifest);
      const anchors = new ItemAnchors(housePackage.manifest, scene.model);
      const viewer = new HouseViewer(view, scene, anchors, handlers);
      frames.request = () => viewer.requestFrame();
      viewer.requestFrame();
      return { ok: true, viewer, manifest };
    } catch (cause) {
      view?.dispose();
      const category = cause instanceof PackageError ? cause.category : 'invalid-model';
      return { ok: false, category, cause, manifest };
    }
  }

  /** Draws the states; the first ones show at once, later ones fade or swing. */
  apply(states: readonly SceneItemState[]): void {
    this.scene.apply(states, !this.applied);
    this.applied = true;
    this.view.invalidateShadows();
    this.requestFrame();
  }

  setAmbience(ambience: SceneAmbience): void {
    this.view.setAmbience(ambience);
    this.requestFrame();
  }

  /**
   * Whether the items that take a press are marked (a ring from the card, an
   * outline around the object here), and in which colours. When they are
   * not, nothing is worked out for them.
   */
  setMarkers(shown: boolean, colours?: OutlineColours): void {
    const same = shown === this.markersShown && colours?.every === this.outlineColours?.every;
    if (same && colours?.pointed === this.outlineColours?.pointed) return;
    this.markersShown = shown;
    this.outlineColours = colours;
    clearTimeout(this.restTimer);
    this.requestFrame();
  }

  /** The item the pointer or the keyboard is on: its outline is the strong one. */
  setPointed(id: string | undefined): void {
    if (id === this.pointed) return;
    this.pointed = id;
    if (this.markersShown) this.requestFrame();
  }

  resetView(): void {
    this.view.resetView();
  }

  /** Stops drawing and frees the WebGL context. */
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.restTimer);
    this.picker.dispose();
    this.view.dispose();
  }

  /** Draws one frame soon, then goes on only while something moves. */
  private requestFrame(): void {
    if (this.frame !== 0 || this.disposed) return;
    this.frame = requestAnimationFrame((now) => {
      this.frame = 0;
      const elapsed = this.lastFrameAt === undefined ? 0 : (now - this.lastFrameAt) / 1000;
      const moving = this.scene.update(Math.min(MAX_STEP_SECONDS, elapsed));
      const cut = this.scene.lookFrom(this.view.camera.position);
      // Shadows are drawn again only when a light or a door moved.
      if (moving || cut) this.view.invalidateShadows();
      // After the cutaway: a wall it removed takes its door out of the outlines.
      this.view.setOutlines(
        this.markersShown ? this.scene.pressable() : [],
        this.markersShown && this.pointed ? this.scene.pressable(this.pointed) : [],
        this.outlineColours,
      );
      this.view.render();
      this.placeMarkers(false);
      this.lastFrameAt = moving ? now : undefined;
      if (moving) this.requestFrame();
    });
  }

  /**
   * Tells the card where the markers go. What hides an item is looked for
   * once the picture rests: while it turns, the last answer is kept.
   */
  private placeMarkers(checkHidden: boolean): void {
    if (!this.markersShown) return;
    const { clientWidth, clientHeight } = this.view.canvas;
    this.handlers.onMarkers(
      this.anchors.place(this.view.camera, clientWidth, clientHeight, checkHidden),
    );
    clearTimeout(this.restTimer);
    if (!checkHidden && !this.disposed) {
      this.restTimer = setTimeout(() => this.placeMarkers(true), REST_MS);
    }
  }
}
