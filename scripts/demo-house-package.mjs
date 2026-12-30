// ====== Code Summary ======
// Writes the demonstration house package of the preview page and of the
// documentation: `dev/assets/demo-house.zip`, a zip with `manifest.json` and
// `model.glb`. The home is made up (one studio drawn with boxes, invented
// entities): it shows the format, it describes nobody's home.
//
// Run: npm run demo:house

import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { zipSync } from 'fflate';

const OUTPUT = join(resolve(import.meta.dirname, '..'), 'dev', 'assets', 'demo-house.zip');
/** A fixed date, so the same model always gives the same file. */
const FILE_DATE = new Date(2026, 0, 1);

/** Height of the walls and half sizes of the studio, in metres. */
const WALL_HEIGHT = 2.4;
const HALF_WIDTH = 2.5;
const HALF_DEPTH = 2;
const WALL_COLOUR = [0.82, 0.8, 0.76];

/** Materials of the studio: linear RGB, and an opacity for the glass. */
const MATERIALS = {
  floor: { colour: [0.52, 0.38, 0.24] },
  // One material per wall: a wall is cut away alone.
  'wall-back': { colour: WALL_COLOUR },
  'wall-front': { colour: WALL_COLOUR },
  'wall-left': { colour: WALL_COLOUR },
  'wall-right': { colour: WALL_COLOUR },
  door: { colour: [0.42, 0.29, 0.18] },
  glass: { colour: [0.6, 0.78, 0.86], opacity: 0.35 },
  wood: { colour: [0.38, 0.26, 0.16] },
  fabric: { colour: [0.25, 0.36, 0.5] },
  linen: { colour: [0.9, 0.9, 0.86] },
  rug: { colour: [0.55, 0.3, 0.28] },
  metal: { colour: [0.2, 0.2, 0.22] },
  shade: { colour: [0.85, 0.82, 0.72] },
};

/** A box: its name, material, centre and size (metres, Y up). */
function box(name, material, centre, size) {
  return { name, material, translation: centre, scale: size };
}

/** A group: a node without a shape that holds others (a wall and what it carries). */
function group(name, children, position = [0, 0, 0]) {
  return { name, translation: position, children };
}

const NODES = [
  box('floor', 'floor', [0, -0.05, 0], [5.2, 0.1, 4.2]),
  box('rug', 'rug', [0.4, 0.01, 0.6], [2, 0.02, 1.4]),
  // Back wall, with the door in its gap. The hinge is a group that turns around Y.
  group('wall-back', [
    box('wall-back-main', 'wall-back', [-0.65, 1.2, -2.05], [3.7, WALL_HEIGHT, 0.1]),
    box('wall-back-side', 'wall-back', [2.3, 1.2, -2.05], [0.4, WALL_HEIGHT, 0.1]),
    box('wall-back-lintel', 'wall-back', [1.65, 2.2, -2.05], [0.9, 0.4, 0.1]),
    group('door-hinge', [box('door-leaf', 'door', [0.45, 1, 0], [0.9, 2, 0.06])], [1.2, 0, -2.05]),
  ]),
  // Left wall, with the window above a sill.
  group('wall-left', [
    box('wall-left-back', 'wall-left', [-2.55, 1.2, -1.35], [0.1, WALL_HEIGHT, 1.5]),
    box('wall-left-front', 'wall-left', [-2.55, 1.2, 1.35], [0.1, WALL_HEIGHT, 1.5]),
    box('wall-left-sill', 'wall-left', [-2.55, 0.45, 0], [0.1, 0.9, 1.2]),
    box('wall-left-lintel', 'wall-left', [-2.55, 2.2, 0], [0.1, 0.4, 1.2]),
    group(
      'window-hinge',
      [box('window-leaf', 'glass', [0, 0.55, 0.6], [0.04, 1.1, 1.2])],
      [-2.55, 0.9, -0.6],
    ),
  ]),
  group('wall-right', [
    box('wall-right-main', 'wall-right', [2.55, 1.2, 0], [0.1, WALL_HEIGHT, 4.2]),
  ]),
  group('wall-front', [
    box('wall-front-main', 'wall-front', [0, 1.2, 2.05], [5.2, WALL_HEIGHT, 0.1]),
  ]),
  // Bed.
  box('bed-base', 'wood', [-1.6, 0.15, -1.0], [1.5, 0.3, 2.0]),
  box('bed-cover', 'fabric', [-1.6, 0.36, -0.85], [1.5, 0.12, 1.7]),
  box('bed-pillow', 'linen', [-1.6, 0.4, -1.75], [1.1, 0.14, 0.4]),
  // Desk and its lamp.
  box('desk-top', 'wood', [0.2, 0.74, -1.65], [1.3, 0.05, 0.6]),
  box('desk-leg-left', 'metal', [-0.4, 0.36, -1.65], [0.05, 0.72, 0.55]),
  box('desk-leg-right', 'metal', [0.8, 0.36, -1.65], [0.05, 0.72, 0.55]),
  box('desk-lamp-stem', 'metal', [0.65, 0.9, -1.8], [0.04, 0.28, 0.04]),
  box('desk-lamp-bulb', 'shade', [0.65, 1.06, -1.75], [0.16, 0.08, 0.2]),
  // Strip high on the back wall.
  box('wall-strip', 'shade', [-0.9, 2.15, -1.97], [2.6, 0.04, 0.04]),
  // Floor lamp.
  box('floor-lamp-pole', 'metal', [1.9, 0.6, 1.3], [0.05, 1.2, 0.05]),
  box('floor-lamp-bulb', 'shade', [1.9, 1.24, 1.3], [0.12, 0.12, 0.12]),
  box('floor-lamp-shade', 'linen', [1.9, 1.36, 1.3], [0.36, 0.06, 0.36]),
];

const MANIFEST = {
  format: 'house-package',
  version: 1,
  name: 'Demo studio',
  model: 'model.glb',
  units: 'metres',
  upAxis: 'Y',
  view: { polarDegrees: 55, azimuthDegrees: 32 },
  // The daytime sun stands on the side of the window.
  sun: { azimuthDegrees: -70, elevationDegrees: 35 },
  // A wall is left out of the picture while the camera stands on its outer side.
  cutaway: [
    { node: 'wall-back', point: [0, 1.2, -HALF_DEPTH], outward: [0, 0, -1] },
    { node: 'wall-front', point: [0, 1.2, HALF_DEPTH], outward: [0, 0, 1] },
    { node: 'wall-left', point: [-HALF_WIDTH, 1.2, 0], outward: [-1, 0, 0] },
    { node: 'wall-right', point: [HALF_WIDTH, 1.2, 0], outward: [1, 0, 0] },
  ],
  rooms: [
    {
      id: 'studio',
      name: 'Demo studio',
      bounds: { min: [-HALF_WIDTH, 0, -HALF_DEPTH], max: [HALF_WIDTH, WALL_HEIGHT, HALF_DEPTH] },
    },
  ],
  lights: [
    {
      id: 'wall-strip',
      name: 'Wall strip',
      room: 'studio',
      kind: 'strip',
      entity: 'light.demo_wall_strip',
      colour: '#ffb060',
      glowNodes: ['wall-strip'],
      clickNodes: ['wall-strip'],
      sources: [
        [-1.9, 2.05, -1.75],
        [-0.9, 2.05, -1.75],
        [0.1, 2.05, -1.75],
      ],
    },
    {
      id: 'desk-lamp',
      name: 'Desk lamp',
      room: 'studio',
      kind: 'lamp',
      entity: 'light.demo_desk_lamp',
      colour: '#ffe2b0',
      glowNodes: ['desk-lamp-bulb'],
      clickNodes: ['desk-lamp-bulb', 'desk-lamp-stem'],
      sources: [[0.65, 0.96, -1.6]],
    },
    {
      id: 'floor-lamp',
      name: 'Floor lamp',
      room: 'studio',
      kind: 'lamp',
      entity: 'switch.demo_floor_lamp',
      colour: '#ffd9a0',
      glowNodes: ['floor-lamp-bulb'],
      clickNodes: ['floor-lamp-bulb', 'floor-lamp-shade', 'floor-lamp-pole'],
      sources: [[1.9, 1.1, 1.3]],
    },
  ],
  openings: [
    {
      id: 'door',
      name: 'Door',
      room: 'studio',
      kind: 'door',
      entity: 'binary_sensor.demo_door',
      parts: [{ node: 'door-hinge', axis: 'y', openDegrees: -75 }],
    },
    {
      id: 'window',
      name: 'Window',
      room: 'studio',
      kind: 'window',
      entity: 'binary_sensor.demo_window',
      parts: [{ node: 'window-hinge', axis: 'y', openDegrees: 70 }],
    },
  ],
};

/** The six faces of a cube of side 1 around the origin: normal, then its four corners. */
const FACES = [
  [
    [1, 0, 0],
    [
      [0.5, -0.5, 0.5],
      [0.5, -0.5, -0.5],
      [0.5, 0.5, -0.5],
      [0.5, 0.5, 0.5],
    ],
  ],
  [
    [-1, 0, 0],
    [
      [-0.5, -0.5, -0.5],
      [-0.5, -0.5, 0.5],
      [-0.5, 0.5, 0.5],
      [-0.5, 0.5, -0.5],
    ],
  ],
  [
    [0, 1, 0],
    [
      [-0.5, 0.5, 0.5],
      [0.5, 0.5, 0.5],
      [0.5, 0.5, -0.5],
      [-0.5, 0.5, -0.5],
    ],
  ],
  [
    [0, -1, 0],
    [
      [-0.5, -0.5, -0.5],
      [0.5, -0.5, -0.5],
      [0.5, -0.5, 0.5],
      [-0.5, -0.5, 0.5],
    ],
  ],
  [
    [0, 0, 1],
    [
      [-0.5, -0.5, 0.5],
      [0.5, -0.5, 0.5],
      [0.5, 0.5, 0.5],
      [-0.5, 0.5, 0.5],
    ],
  ],
  [
    [0, 0, -1],
    [
      [0.5, -0.5, -0.5],
      [-0.5, -0.5, -0.5],
      [-0.5, 0.5, -0.5],
      [0.5, 0.5, -0.5],
    ],
  ],
];

/** The binary buffer of the one cube every box reuses: positions, normals, indices. */
function cubeBuffer() {
  const positions = new Float32Array(FACES.flatMap(([, corners]) => corners.flat()));
  const normals = new Float32Array(
    FACES.flatMap(([normal]) => [normal, normal, normal, normal].flat()),
  );
  const indices = new Uint16Array(
    FACES.flatMap((_, face) => [0, 1, 2, 0, 2, 3].map((corner) => face * 4 + corner)),
  );
  const bytes = new Uint8Array(positions.byteLength + normals.byteLength + indices.byteLength);
  bytes.set(new Uint8Array(positions.buffer), 0);
  bytes.set(new Uint8Array(normals.buffer), positions.byteLength);
  bytes.set(new Uint8Array(indices.buffer), positions.byteLength + normals.byteLength);
  return { bytes, positions, normals, indices };
}

/** The glTF document: one cube mesh per material, one node per box. */
function gltfDocument(cube) {
  const materialNames = Object.keys(MATERIALS);
  const nodes = [];
  const add = (node) => {
    const entry = { name: node.name, translation: node.translation };
    // Children are placed from their parent: a group stays at the origin unless it is a hinge.
    if (node.scale) entry.scale = node.scale;
    if (node.material) entry.mesh = materialNames.indexOf(node.material);
    const index = nodes.push(entry) - 1;
    if (node.children) entry.children = node.children.map(add);
    return index;
  };
  const roots = NODES.map(add);
  const positionsLength = cube.positions.byteLength;
  const normalsLength = cube.normals.byteLength;
  return {
    asset: { version: '2.0', generator: 'vivid-cards demo house' },
    scene: 0,
    scenes: [{ name: MANIFEST.name, nodes: roots }],
    nodes,
    meshes: materialNames.map((name, material) => ({
      name: `cube-${name}`,
      primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material }],
    })),
    materials: materialNames.map((name) => {
      const { colour, opacity = 1 } = MATERIALS[name];
      return {
        name,
        pbrMetallicRoughness: {
          baseColorFactor: [...colour, opacity],
          metallicFactor: 0,
          roughnessFactor: 0.9,
        },
        ...(opacity < 1 ? { alphaMode: 'BLEND' } : {}),
      };
    }),
    accessors: [
      {
        bufferView: 0,
        componentType: 5126,
        count: 24,
        type: 'VEC3',
        min: [-0.5, -0.5, -0.5],
        max: [0.5, 0.5, 0.5],
      },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5123, count: 36, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positionsLength, target: 34962 },
      { buffer: 0, byteOffset: positionsLength, byteLength: normalsLength, target: 34962 },
      {
        buffer: 0,
        byteOffset: positionsLength + normalsLength,
        byteLength: cube.indices.byteLength,
        target: 34963,
      },
    ],
    buffers: [{ byteLength: cube.bytes.byteLength }],
  };
}

/** `bytes` padded to a multiple of four, as a glTF binary chunk asks. */
function padded(bytes, filler) {
  const result = new Uint8Array(Math.ceil(bytes.byteLength / 4) * 4).fill(filler);
  result.set(bytes);
  return result;
}

/** The glTF binary file: a header, the JSON chunk, the binary chunk. */
function glb(document, buffer) {
  const json = padded(new TextEncoder().encode(JSON.stringify(document)), 0x20);
  const binary = padded(buffer, 0);
  const file = new Uint8Array(12 + 8 + json.byteLength + 8 + binary.byteLength);
  const view = new DataView(file.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, file.byteLength, true);
  view.setUint32(12, json.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  file.set(json, 20);
  view.setUint32(20 + json.byteLength, binary.byteLength, true);
  view.setUint32(24 + json.byteLength, 0x004e4942, true); // "BIN"
  file.set(binary, 28 + json.byteLength);
  return file;
}

const cube = cubeBuffer();
const zip = zipSync(
  {
    'manifest.json': new TextEncoder().encode(`${JSON.stringify(MANIFEST, null, 2)}\n`),
    'model.glb': glb(gltfDocument(cube), cube.bytes),
  },
  { level: 9, mtime: FILE_DATE },
);
writeFileSync(OUTPUT, zip);
console.info(`Wrote ${OUTPUT} (${zip.byteLength} bytes)`);
