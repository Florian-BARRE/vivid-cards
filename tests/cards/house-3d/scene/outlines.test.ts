/* ====== Code Summary ======
 * Behaviour tests of the outlines, without a graphics card: when they cost
 * nothing, that their lines cover the picture (which needs two lines of
 * three.js's shaders to still be the ones this card replaces), and that what
 * the picture does not draw is out of the way while they are worked out.
 */

import {
  BoxGeometry,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PerspectiveCamera,
  Scene,
} from 'three';
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import type { OutlinePass } from 'three/addons/postprocessing/OutlinePass.js';
import type { Pass } from 'three/addons/postprocessing/Pass.js';
import { describe, expect, it } from 'vitest';
import { Outlines } from '../../../../src/cards/house-3d/scene/outlines';

function build() {
  const passes: Pass[] = [];
  const composer = { addPass: (pass: Pass) => passes.push(pass) } as unknown as EffectComposer;
  const scene = new Scene();
  const outlines = new Outlines(composer, scene, new PerspectiveCamera());
  const [before, every, pointed, after] = passes as [Pass, OutlinePass, OutlinePass, Pass];
  return { scene, outlines, passes, before, every, pointed, after };
}

function render(pass: Pass): void {
  (pass.render as () => void)();
}

describe('Outlines', () => {
  it('costs nothing until there is something to outline', () => {
    const { outlines, passes, every, pointed } = build();
    expect(passes).toHaveLength(4);
    expect(passes.some((pass) => pass.enabled)).toBe(false);

    const box = new Mesh(new BoxGeometry());
    outlines.set([box], []);
    expect(passes.map((pass) => pass.enabled)).toEqual([true, true, false, true]);
    expect(every.selectedObjects).toEqual([box]);

    outlines.set([box], [box], { every: '#102030', pointed: 'not a colour' });
    expect(pointed.enabled).toBe(true);
    expect(every.visibleEdgeColor.getHexString()).toBe('102030');
    // A colour three.js cannot read leaves the line as it was.
    expect(pointed.visibleEdgeColor.getHexString()).toBe('ffffff');

    outlines.set([], []);
    expect(passes.some((pass) => pass.enabled)).toBe(false);
  });

  it('draws lines that cover the picture, and none for a hidden edge', () => {
    const { every, pointed } = build();
    for (const pass of [every, pointed]) {
      expect(pass.overlayMaterial.blending).toBe(NormalBlending);
      expect(pass.overlayMaterial.fragmentShader).toContain('min(finalColor.a, 1.0)');
      expect(pass.edgeDetectionMaterial.fragmentShader).toContain(
        'step(0.001, 1.0 - visibilityFactor)',
      );
    }
  });

  it('takes what the picture does not draw out of the way, then puts it back', () => {
    const { scene, outlines, before, after } = build();
    const drawn = new Mesh(new BoxGeometry());
    const shadowOnly = new Mesh(new BoxGeometry(), new MeshBasicMaterial({ colorWrite: false }));
    const hidden = new Mesh(new BoxGeometry());
    hidden.visible = false;
    scene.add(drawn, shadowOnly, hidden);

    render(before);
    expect([drawn.visible, shadowOnly.visible, hidden.visible]).toEqual([true, false, false]);
    render(after);
    expect([drawn.visible, shadowOnly.visible, hidden.visible]).toEqual([true, true, false]);

    // A pass that fails never reaches the last step: the view puts them back.
    render(before);
    outlines.putBack();
    expect([drawn.visible, shadowOnly.visible, hidden.visible]).toEqual([true, true, false]);
  });
});
