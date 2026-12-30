/* ====== Code Summary ======
 * The 3D window: renderer, camera, mouse and finger controls, surrounding
 * light, sun, shadows and the glow of what shines; `outlines.ts` adds the
 * lines around the objects it is told to mark. It knows nothing about
 * houses: it shows the model it is given. It draws a frame only when asked
 * (`render`), never in a loop of its own, and draws the shadows again only
 * after `invalidateShadows`.
 */

import {
  ACESFilmicToneMapping,
  Box3,
  BoxGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HalfFloatType,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { HouseBounds, HouseSun, HouseView } from '../package/house-manifest';
import { Outlines, type OutlineColours } from './outlines';

export type SceneAmbience = 'day' | 'evening';

/** Each ambience: strengths of the surrounding light, the sky and the sun, and the backdrop. */
const AMBIENCES: Record<
  SceneAmbience,
  { surround: number; sky: number; sun: number; background: string }
> = {
  day: { surround: 0.6, sky: 0.2, sun: 2.6, background: '#cfd8e2' },
  evening: { surround: 0.07, sky: 0.08, sun: 0, background: '#14171c' },
};
const DEFAULT_VIEW: HouseView = { polarDegrees: 52, azimuthDegrees: 30 };
const DEFAULT_SUN: HouseSun = { azimuthDegrees: 40, elevationDegrees: 45 };
/** The camera never goes under the floor. */
const MAX_POLAR_DEGREES = 86;
const MAX_PIXEL_RATIO = 2;
const SUN_SHADOW_PX = 2048;
const MAX_ANISOTROPY = 8;
/** Only light sources pass the threshold. */
const GLOW = { strength: 0.45, radius: 0.5, threshold: 1.6 };
/** The distance that frames the model, in radii, in a view at least this wide for its height. */
const FRAMING_DISTANCE = 3.1;
const FRAMING_ASPECT = 1.3;

/**
 * Keeps brightness finite: a mirror next to a lamp can give an infinite
 * highlight, which the glow would then smear into large black blocks.
 */
const BRIGHTNESS_LIMIT = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader:
    'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 colour = texture2D(tDiffuse, vUv);
      if (any(isnan(colour.rgb))) colour.rgb = vec3(0.0);
      gl_FragColor = vec4(min(colour.rgb, vec3(30.0)), colour.a);
    }`,
};

/** What suits one model: its first view, its sun, the box around its rooms. */
export interface ModelSetting {
  view?: HouseView;
  sun?: HouseSun;
  bounds?: HouseBounds;
}

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Frees what an object and its children hold on the graphics card. */
function release(root: Object3D): void {
  root.traverse((object) => {
    const mesh = object as Mesh;
    mesh.geometry?.dispose();
    (object as { shadow?: { dispose(): void } }).shadow?.dispose();
    for (const material of [mesh.material].flat() as (Material | undefined)[]) {
      (material as { map?: Texture | null } | undefined)?.map?.dispose();
      material?.dispose();
    }
  });
}

export class SceneView {
  readonly camera = new PerspectiveCamera(38, 1, 0.05, 200);
  private readonly renderer: WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly scene = new Scene();
  private readonly controls: OrbitControls;
  private readonly outlines: Outlines;
  private readonly sky = new HemisphereLight('#ffffff', '#8a8378', 1);
  private readonly sun = new DirectionalLight('#fff1dc', 1);
  /** What the view adds around a model (the hidden ceiling). */
  private readonly extras = new Group();
  private readonly resizes: ResizeObserver;
  private readonly stop = new AbortController();
  private readonly centre = new Vector3();
  private radius = 5;
  private view = DEFAULT_VIEW;
  private model: Object3D | null = null;

  /**
   * `container` is the element the canvas fills; `onChange` is called when
   * the picture must be drawn again (the view turned, the size changed);
   * `onContextLost` when the browser took the WebGL context back (memory
   * needed elsewhere, too many 3D views): nothing can be drawn after that.
   * Throws when the browser gives no WebGL.
   */
  constructor(
    private readonly container: HTMLElement,
    private readonly onChange: () => void,
    onContextLost: () => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: false });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    // Shadows are drawn again only when a light, a door or the model changes.
    this.renderer.shadowMap.autoUpdate = false;
    container.append(this.canvas);

    // The picture is drawn off screen with smoothing, bright parts glow, then it is shown.
    const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, target);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(new ShaderPass(BRIGHTNESS_LIMIT));
    this.composer.addPass(
      new UnrealBloomPass(new Vector2(1, 1), GLOW.strength, GLOW.radius, GLOW.threshold),
    );
    // After the glow, so an outline stays a thin line and never shines.
    this.outlines = new Outlines(this.composer, this.scene, this.camera);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.maxPolarAngle = radians(MAX_POLAR_DEGREES);
    this.controls.addEventListener('change', onChange);
    // The wheel scrolls the dashboard until the view was touched: it zooms after that.
    this.controls.enableZoom = false;
    const options = { signal: this.stop.signal };
    this.canvas.addEventListener('webglcontextlost', onContextLost, options);
    this.canvas.addEventListener('pointerdown', () => (this.controls.enableZoom = true), options);
    this.canvas.addEventListener('pointerleave', () => (this.controls.enableZoom = false), options);

    // A neutral surrounding light gives soft shading and something for mirrors to reflect.
    const surround = new PMREMGenerator(this.renderer);
    this.scene.environment = surround.fromScene(new RoomEnvironment(), 0.04).texture;
    surround.dispose();

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(SUN_SHADOW_PX, SUN_SHADOW_PX);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.sky, this.sun, this.sun.target, this.extras);
    this.setAmbience('evening');

    this.resizes = new ResizeObserver(() => this.resize());
    this.resizes.observe(container);
    this.resize();
  }

  get canvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  /** The shadows are drawn again at the next `render`. */
  invalidateShadows(): void {
    this.renderer.shadowMap.needsUpdate = true;
  }

  setAmbience(name: SceneAmbience): void {
    const ambience = AMBIENCES[name];
    this.scene.environmentIntensity = ambience.surround;
    this.sky.intensity = ambience.sky;
    this.sun.intensity = ambience.sun;
    this.sun.visible = ambience.sun > 0;
    this.scene.background = new Color(ambience.background);
    this.invalidateShadows();
  }

  /** Shows the model and frames it as `setting` says, or from a default direction. */
  showModel(model: Object3D, setting: ModelSetting): void {
    this.model = model;
    this.view = setting.view ?? DEFAULT_VIEW;
    this.prepare(model);
    this.scene.add(model);

    const box = setting.bounds
      ? new Box3(new Vector3(...setting.bounds.min), new Vector3(...setting.bounds.max))
      : new Box3().setFromObject(model);
    if (box.isEmpty()) box.set(new Vector3(-2, 0, -2), new Vector3(2, 2.5, 2));
    box.getCenter(this.centre);
    this.radius = Math.max(1, box.min.distanceTo(box.max) / 2);
    this.extras.add(this.hiddenCeiling(box));
    this.placeSun(setting.sun ?? DEFAULT_SUN);

    this.centre.y = box.min.y + (box.max.y - box.min.y) * 0.3;
    this.controls.minDistance = this.radius * 0.3;
    this.controls.maxDistance = this.radius * 12;
    this.invalidateShadows();
    this.resetView();
  }

  /** Puts the camera back where the package first shows the house from. */
  resetView(): void {
    const polar = radians(Math.min(MAX_POLAR_DEGREES, Math.max(0.5, this.view.polarDegrees)));
    const azimuth = radians(this.view.azimuthDegrees);
    // A narrow view (a phone) steps back so the sides of the model still fit.
    const narrowness = Math.min(1, this.camera.aspect / FRAMING_ASPECT);
    const distance = (this.radius * FRAMING_DISTANCE) / narrowness;
    this.controls.target.copy(this.centre);
    this.camera.position.set(
      this.centre.x + distance * Math.sin(polar) * Math.sin(azimuth),
      this.centre.y + distance * Math.cos(polar),
      this.centre.z + distance * Math.sin(polar) * Math.cos(azimuth),
    );
    this.controls.update();
    this.onChange();
  }

  render(): void {
    try {
      this.composer.render();
    } finally {
      this.outlines.putBack();
    }
  }

  /** Outlines `every` object thinly and the `pointed` ones strongly, from the next picture on. */
  setOutlines(every: Object3D[], pointed: Object3D[], colours?: OutlineColours): void {
    this.outlines.set(every, pointed, colours);
  }

  /** Frees the model, the listeners and the WebGL context. */
  dispose(): void {
    this.stop.abort();
    this.resizes.disconnect();
    this.controls.dispose();
    for (const object of [this.model, this.extras, this.sun]) if (object) release(object);
    this.model = null;
    this.scene.environment?.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  /** Makes every mesh of a model cast and receive shadows, and sharpens its images. */
  private prepare(model: Object3D): void {
    const anisotropy = Math.min(MAX_ANISOTROPY, this.renderer.capabilities.getMaxAnisotropy());
    model.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      const materials = [mesh.material].flat() as (Material & { map?: Texture | null })[];
      mesh.castShadow =
        !mesh.userData.noShadow && materials.every((material) => !material.transparent);
      mesh.receiveShadow = true;
      for (const material of materials) {
        // Walls are drawn on one side only, but they stop light from both sides.
        material.shadowSide = DoubleSide;
        if (material.map) material.map.anisotropy = anisotropy;
      }
    });
  }

  /** An invisible lid over the rooms: without it, the sun would shine in from above. */
  private hiddenCeiling(box: Box3): Mesh {
    const margin = 0.5;
    const lid = new Mesh(
      new BoxGeometry(box.max.x - box.min.x + 2 * margin, 0.05, box.max.z - box.min.z + 2 * margin),
      new MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
    );
    lid.position.set((box.min.x + box.max.x) / 2, box.max.y + 0.03, (box.min.z + box.max.z) / 2);
    lid.castShadow = true;
    return lid;
  }

  private placeSun(sun: HouseSun): void {
    const elevation = radians(sun.elevationDegrees);
    const azimuth = radians(sun.azimuthDegrees);
    const distance = this.radius * 3;
    this.sun.target.position.copy(this.centre);
    this.sun.position.set(
      this.centre.x + distance * Math.cos(elevation) * Math.sin(azimuth),
      this.centre.y + distance * Math.sin(elevation),
      this.centre.z + distance * Math.cos(elevation) * Math.cos(azimuth),
    );
    const reach = this.radius * 1.3;
    Object.assign(this.sun.shadow.camera, {
      left: -reach,
      right: reach,
      top: reach,
      bottom: -reach,
      near: 0.1,
      far: distance * 2,
    });
    this.sun.shadow.camera.updateProjectionMatrix();
  }

  private resize(): void {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.onChange();
  }
}
