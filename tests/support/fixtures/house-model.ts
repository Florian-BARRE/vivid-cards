/* ====== Code Summary ======
 * 3D models for the tests of the house card: the made-up demonstration
 * package of the repository, and a glTF binary file written from a JSON
 * document (to try a model that names a resource outside itself).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  openHousePackage,
  type HousePackage,
} from '../../../src/cards/house-3d/package/house-package';
import { REPOSITORY_ROOT } from '../source-tree';

/** The demonstration package, opened afresh (a scene changes the model it is given). */
export function demoHousePackage(): HousePackage {
  const bytes = readFileSync(join(REPOSITORY_ROOT, 'dev', 'assets', 'demo-house.zip'));
  return openHousePackage(new Uint8Array(bytes));
}

/** A glTF binary file holding only the JSON document `gltf`. */
export function glbOf(gltf: Record<string, unknown>): Uint8Array {
  const text = new TextEncoder().encode(JSON.stringify(gltf));
  const json = new Uint8Array(Math.ceil(text.byteLength / 4) * 4).fill(0x20);
  json.set(text);
  const file = new Uint8Array(20 + json.byteLength);
  const view = new DataView(file.buffer);
  view.setUint32(0, 0x46546c67, true); // "glTF"
  view.setUint32(4, 2, true);
  view.setUint32(8, file.byteLength, true);
  view.setUint32(12, json.byteLength, true);
  view.setUint32(16, 0x4e4f534a, true); // "JSON"
  file.set(json, 20);
  return file;
}
