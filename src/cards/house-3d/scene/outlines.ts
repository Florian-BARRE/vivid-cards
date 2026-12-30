/* ====== Code Summary ======
 * Outlines: a thin line around the objects that take a press, drawn over the
 * finished picture (after the glow, so a line never shines), and a stronger
 * one around the object the pointer or the keyboard is on. Nothing of the
 * model changes: no material, no light. A part hidden behind something drawn
 * gets no line; what the picture does not draw (a wall the cutaway removed,
 * the ceiling that only stops the sun) hides nothing. The line covers the
 * picture instead of adding its light to it, so it reads on a bright wall as
 * on a dark one.
 */

import {
  Color,
  NormalBlending,
  Vector2,
  type Camera,
  type Mesh,
  type Object3D,
  type Scene,
} from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { isDrawn } from './cutaway';

/** Thin for every item, stronger for the pointed one. */
const LINES = {
  every: { strength: 2.4, thickness: 1 },
  pointed: { strength: 6, thickness: 1.6 },
};

/**
 * The two lines of three.js's outline shaders this file replaces, so that a
 * line covers what is under it: the pass adds its colour, which shows nothing
 * on a white surface and cannot draw a dark line.
 */
const EDGE = {
  from: 'gl_FragColor = vec4(edgeColor, 1.0) * vec4(d);',
  // A hidden edge is left out here, no longer by a black that adds nothing.
  to: 'gl_FragColor = vec4(visibleEdgeColor, 1.0) * vec4(d) * step(0.001, 1.0 - visibilityFactor);',
};
const OVERLAY = {
  from: 'gl_FragColor = finalColor;',
  to: 'gl_FragColor = vec4(finalColor.rgb / max(finalColor.a, 0.0001), min(finalColor.a, 1.0));',
};

/** The colours of the lines, as CSS colours. */
export interface OutlineColours {
  every: string;
  pointed: string;
}

/** A step of the picture that only runs a function, between two passes. */
class CallPass extends Pass {
  constructor(private readonly call: () => void) {
    super();
    this.needsSwap = false;
  }

  override render(): void {
    this.call();
  }
}

export class Outlines {
  private readonly passes: { every: OutlinePass; pointed: OutlinePass };
  private readonly steps: [CallPass, CallPass];
  /** The meshes taken out of the way while the lines are worked out. */
  private aside: Object3D[] = [];

  /** Adds its passes to `composer`: call it where the lines must be drawn. */
  constructor(
    composer: EffectComposer,
    private readonly scene: Scene,
    camera: Camera,
  ) {
    const make = (kind: keyof typeof LINES): OutlinePass => {
      const pass = new OutlinePass(new Vector2(1, 1), scene, camera);
      pass.edgeStrength = LINES[kind].strength;
      pass.edgeThickness = LINES[kind].thickness;
      pass.edgeGlow = 0;
      // No pulse: the view draws only when something changes.
      pass.pulsePeriod = 0;
      // Black adds nothing: where the shaders below are not the expected
      // ones, what stands behind something else still gets no line.
      pass.hiddenEdgeColor.set('#000000');
      coverInsteadOfAdding(pass);
      pass.enabled = false;
      return pass;
    };
    this.passes = { every: make('every'), pointed: make('pointed') };
    this.steps = [new CallPass(() => this.setAside()), new CallPass(() => this.putBack())];
    composer.addPass(this.steps[0]);
    composer.addPass(this.passes.every);
    composer.addPass(this.passes.pointed);
    composer.addPass(this.steps[1]);
    this.set([], []);
  }

  /**
   * Outlines `every` object thinly and the `pointed` ones strongly, from the
   * next picture on. Two empty lists draw no line and cost nothing.
   */
  set(every: Object3D[], pointed: Object3D[], colours?: OutlineColours): void {
    for (const [kind, objects] of [
      ['every', every],
      ['pointed', pointed],
    ] as const) {
      const pass = this.passes[kind];
      pass.selectedObjects = objects;
      pass.enabled = objects.length > 0;
      if (colours) pass.visibleEdgeColor.copy(readColour(colours[kind], pass.visibleEdgeColor));
    }
    const any = every.length > 0 || pointed.length > 0;
    for (const step of this.steps) step.enabled = any;
  }

  /** What the picture does not draw must not hide a line either. */
  private setAside(): void {
    this.aside = [];
    this.scene.traverse((object) => {
      if ((object as Mesh).isMesh && object.visible && !isDrawn(object)) {
        object.visible = false;
        this.aside.push(object);
      }
    });
  }

  /**
   * Shows again what was set aside. The last step of the lines does it; the
   * view calls it too after each picture, so that a pass that fails leaves
   * nothing of the model hidden.
   */
  putBack(): void {
    for (const object of this.aside) object.visible = true;
    this.aside = [];
  }
}

/**
 * Makes the lines of `pass` cover the picture. Both shaders must hold the
 * expected line, or the pass is left as three.js wrote it (lines that add).
 */
function coverInsteadOfAdding(pass: OutlinePass): void {
  const edge = pass.edgeDetectionMaterial;
  const overlay = pass.overlayMaterial;
  if (!edge.fragmentShader.includes(EDGE.from) || !overlay.fragmentShader.includes(OVERLAY.from))
    return;
  edge.fragmentShader = edge.fragmentShader.replace(EDGE.from, EDGE.to);
  overlay.fragmentShader = overlay.fragmentShader.replace(OVERLAY.from, OVERLAY.to);
  overlay.blending = NormalBlending;
  edge.needsUpdate = true;
  overlay.needsUpdate = true;
}

/** A colour of the theme, or `fallback` when three.js cannot read it. */
function readColour(style: string, fallback: Color): Color {
  const colour = new Color();
  const marker = -1;
  colour.r = marker;
  colour.setStyle(style);
  return colour.r === marker ? fallback : colour;
}
