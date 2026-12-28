/* ====== Code Summary ======
 * The manifest of a house package, as the card uses it, and the one place
 * that reads the `manifest.json` of the file format (`house-package`,
 * version 1). `readManifest` checks the raw JSON and maps it to the card's
 * own types: when the file format changes, only this file follows. Fields the
 * card does not use are ignored, and the optional ones (the first view, the
 * sun, the walls to cut away, the bounds of the rooms) may be left out.
 */

import { PackageError } from './package-error';

export const MANIFEST_FORMAT = 'house-package';
export const MANIFEST_VERSION = 1;
/** Bounds of what a manifest may list. */
const MAX_ITEMS = 500;
/**
 * Every source of a light is a lamp the graphics card lights the whole room
 * with: a home has a few dozen lights, each with a handful of sources. What
 * is lit at once is bounded again when it is drawn (`scene/lamp-budget.ts`).
 */
export const MAX_LIGHTS = 64;
export const MAX_SOURCES_PER_LIGHT = 8;
export const MAX_SOURCES = 128;
const MAX_TEXT = 200;
const COLOUR = /^#[0-9a-f]{6}$/i;
const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
const AXES = ['x', 'y', 'z'] as const;

export type Axis = (typeof AXES)[number];
export type Point = [number, number, number];

/** A light: the nodes that glow, the nodes that take a click, where it shines from. */
export interface HouseLight {
  id: string;
  name: string;
  entity: string;
  /** `#rrggbb`, used when the entity gives no colour. */
  colour: string;
  glowNodes: string[];
  clickNodes: string[];
  sources: Point[];
}

/** A leaf of a door or a window: the node that turns around its hinge. */
export interface OpeningPart {
  node: string;
  axis: Axis;
  openDegrees: number;
}

/** A door or a window. */
export interface HouseOpening {
  id: string;
  name: string;
  entity: string;
  parts: OpeningPart[];
}

/** Where the camera stands first, in degrees from the vertical and around it. */
export interface HouseView {
  polarDegrees: number;
  azimuthDegrees: number;
}

/** Where the daytime sun stands, in degrees around the vertical and above the horizon. */
export interface HouseSun {
  azimuthDegrees: number;
  elevationDegrees: number;
}

/**
 * A part of the model (a wall) left out of the picture while the camera
 * stands on its outer side, as in a doll's house.
 */
export interface CutawayPart {
  node: string;
  /** A point of the part, and the direction pointing away from the rooms. */
  point: Point;
  outward: Point;
}

/** The box around the rooms, in model coordinates. */
export interface HouseBounds {
  min: Point;
  max: Point;
}

export interface HouseManifest {
  name: string;
  /** Name of the glTF binary model inside the package. */
  model: string;
  view?: HouseView;
  sun?: HouseSun;
  /** The box around every room; the model's own box frames the view without it. */
  bounds?: HouseBounds;
  cutaway: CutawayPart[];
  lights: HouseLight[];
  openings: HouseOpening[];
}

type Raw = Record<string, unknown>;

function fail(detail: string): never {
  throw new PackageError('invalid-manifest', detail);
}

function object(value: unknown, where: string): Raw {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail(`${where} must be an object`);
  }
  return value as Raw;
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > MAX_TEXT) {
    fail(`${where} must be a short text`);
  }
  return value;
}

function list(value: unknown, where: string, max = MAX_ITEMS): unknown[] {
  if (!Array.isArray(value)) fail(`${where} must be a list`);
  if (value.length > max) fail(`${where} has more than ${max} items`);
  return value;
}

function names(value: unknown, where: string): string[] {
  return list(value, where).map((name, index) => text(name, `${where}[${index}]`));
}

function point(value: unknown, where: string): Point {
  const valid =
    Array.isArray(value) && value.length === 3 && value.every((item) => Number.isFinite(item));
  if (!valid) fail(`${where} must be [x, y, z]`);
  return value as Point;
}

function entity(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.length > MAX_TEXT || !ENTITY_ID.test(value)) {
    fail(`${where} must be an entity id`);
  }
  return value;
}

function readLight(value: unknown, where: string): HouseLight {
  const raw = object(value, where);
  if (typeof raw.colour !== 'string' || !COLOUR.test(raw.colour)) {
    fail(`${where}.colour must look like #ffa000`);
  }
  return {
    id: text(raw.id, `${where}.id`),
    name: text(raw.name, `${where}.name`),
    entity: entity(raw.entity, `${where}.entity`),
    colour: raw.colour,
    glowNodes: names(raw.glowNodes, `${where}.glowNodes`),
    clickNodes: names(raw.clickNodes, `${where}.clickNodes`),
    sources: list(raw.sources, `${where}.sources`, MAX_SOURCES_PER_LIGHT).map((item, index) =>
      point(item, `${where}.sources[${index}]`),
    ),
  };
}

function readPart(value: unknown, where: string): OpeningPart {
  const raw = object(value, where);
  if (!AXES.includes(raw.axis as Axis)) fail(`${where}.axis must be x, y or z`);
  if (!Number.isFinite(raw.openDegrees)) fail(`${where}.openDegrees must be a number`);
  return {
    node: text(raw.node, `${where}.node`),
    axis: raw.axis as Axis,
    openDegrees: raw.openDegrees as number,
  };
}

function readOpening(value: unknown, where: string): HouseOpening {
  const raw = object(value, where);
  const parts = list(raw.parts, `${where}.parts`);
  if (parts.length === 0) fail(`${where}.parts must not be empty`);
  return {
    id: text(raw.id, `${where}.id`),
    name: text(raw.name, `${where}.name`),
    entity: entity(raw.entity, `${where}.entity`),
    parts: parts.map((part, index) => readPart(part, `${where}.parts[${index}]`)),
  };
}

function readView(value: unknown): HouseView | undefined {
  if (value === undefined) return undefined;
  const raw = object(value, 'view');
  if (!Number.isFinite(raw.polarDegrees) || !Number.isFinite(raw.azimuthDegrees)) {
    fail('view must give polarDegrees and azimuthDegrees');
  }
  return {
    polarDegrees: raw.polarDegrees as number,
    azimuthDegrees: raw.azimuthDegrees as number,
  };
}

function readSun(value: unknown): HouseSun | undefined {
  if (value === undefined) return undefined;
  const raw = object(value, 'sun');
  if (!Number.isFinite(raw.azimuthDegrees) || !Number.isFinite(raw.elevationDegrees)) {
    fail('sun must give azimuthDegrees and elevationDegrees');
  }
  return {
    azimuthDegrees: raw.azimuthDegrees as number,
    elevationDegrees: raw.elevationDegrees as number,
  };
}

function readCutaway(value: unknown): CutawayPart[] {
  if (value === undefined) return [];
  return list(value, 'cutaway').map((item, index) => {
    const where = `cutaway[${index}]`;
    const raw = object(item, where);
    return {
      node: text(raw.node, `${where}.node`),
      point: point(raw.point, `${where}.point`),
      outward: point(raw.outward, `${where}.outward`),
    };
  });
}

/** The box around the rooms that give their bounds; none when no room does. */
function readBounds(value: unknown): HouseBounds | undefined {
  if (value === undefined) return undefined;
  const boxes = list(value, 'rooms').flatMap((item, index) => {
    const where = `rooms[${index}]`;
    const bounds = object(item, where).bounds;
    if (bounds === undefined) return [];
    const raw = object(bounds, `${where}.bounds`);
    return [
      { min: point(raw.min, `${where}.bounds.min`), max: point(raw.max, `${where}.bounds.max`) },
    ];
  });
  if (boxes.length === 0) return undefined;
  const merged = (pick: (...values: number[]) => number, side: 'min' | 'max'): Point => [
    pick(...boxes.map((box) => box[side][0])),
    pick(...boxes.map((box) => box[side][1])),
    pick(...boxes.map((box) => box[side][2])),
  ];
  return { min: merged(Math.min, 'min'), max: merged(Math.max, 'max') };
}

function unique(ids: string[], where: string): void {
  if (new Set(ids).size !== ids.length) fail(`${where} ids must be unique`);
}

/**
 * The manifest the card uses, from the parsed `manifest.json`.
 * Throws a `PackageError`: `invalid-manifest` or `unsupported-version`.
 */
export function readManifest(value: unknown): HouseManifest {
  const raw = object(value, 'the manifest');
  if (raw.format !== MANIFEST_FORMAT) fail(`format must be "${MANIFEST_FORMAT}"`);
  if (raw.version !== MANIFEST_VERSION) {
    throw new PackageError('unsupported-version', `version ${String(raw.version)}`);
  }
  const lights = list(raw.lights, 'lights', MAX_LIGHTS).map((item, index) =>
    readLight(item, `lights[${index}]`),
  );
  const sources = lights.reduce((sum, light) => sum + light.sources.length, 0);
  if (sources > MAX_SOURCES) fail(`lights have more than ${MAX_SOURCES} sources in all`);
  const openings = list(raw.openings, 'openings').map((item, index) =>
    readOpening(item, `openings[${index}]`),
  );
  unique(
    [...lights, ...openings].map((item) => item.id),
    'lights and openings',
  );
  return {
    name: text(raw.name, 'name'),
    model: text(raw.model, 'model'),
    view: readView(raw.view),
    sun: readSun(raw.sun),
    bounds: readBounds(raw.rooms),
    cutaway: readCutaway(raw.cutaway),
    lights,
    openings,
  };
}
