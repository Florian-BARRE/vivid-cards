/* ====== Code Summary ======
 * Behaviour tests of the house package reader: a zip with its manifest and
 * its model opens, the demonstration package of the repository opens, and a
 * wrong file is refused with its public category. A zip built to make the
 * reader work for nothing (the same file many times, a huge manifest or
 * model) is refused before it is unpacked.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
  MAX_MANIFEST_BYTES,
  MAX_MODEL_BYTES,
  MAX_ZIP_BYTES,
  openHousePackage,
} from '../../../../src/cards/house-3d/package/house-package';
import { PackageError } from '../../../../src/cards/house-3d/package/package-error';
import { rawHouseManifest } from '../../../support/fixtures/house-manifest';
import { REPOSITORY_ROOT } from '../../../support/source-tree';

const MODEL = new Uint8Array([1, 2, 3, 4]);

function zipOf(files: Record<string, Uint8Array>): Uint8Array {
  return zipSync(files);
}

function manifestBytes(change: (raw: Record<string, unknown>) => void = () => undefined) {
  const raw = rawHouseManifest();
  change(raw);
  return strToU8(JSON.stringify(raw));
}

/** The offset of `text` in `bytes` from `start`, or -1. */
function find(bytes: Uint8Array, text: string, start = 0): number {
  const wanted = strToU8(text);
  for (let at = start; at <= bytes.length - wanted.length; at += 1) {
    if (wanted.every((byte, index) => bytes[at + index] === byte)) return at;
  }
  return -1;
}

/** A zip where every file called `from` is called `to` (same length): a name twice. */
function renamed(zipBytes: Uint8Array, from: string, to: string): Uint8Array {
  const bytes = zipBytes.slice();
  for (let at = find(bytes, from); at !== -1; at = find(bytes, from, at + 1)) {
    bytes.set(strToU8(to), at);
  }
  return bytes;
}

/** A zip whose directory says `name` unpacks to `size` bytes, whatever it holds. */
function declaring(zipBytes: Uint8Array, name: string, size: number): Uint8Array {
  const bytes = zipBytes.slice();
  // The directory entry of a file: its signature, then the size 24 bytes in, the name 46 in.
  const signature = String.fromCharCode(0x50, 0x4b, 0x01, 0x02);
  for (let at = find(bytes, signature); at !== -1; at = find(bytes, signature, at + 1)) {
    if (find(bytes, name, at + 46) !== at + 46) continue;
    new DataView(bytes.buffer).setUint32(at + 24, size, true);
    return bytes;
  }
  throw new Error(`no ${name} in the zip`);
}

function categoryOf(zipBytes: Uint8Array): string | undefined {
  try {
    openHousePackage(zipBytes);
  } catch (error) {
    return error instanceof PackageError ? error.category : `not a PackageError: ${String(error)}`;
  }
  return undefined;
}

describe('openHousePackage', () => {
  it('opens a zip with its manifest and the model it names', () => {
    const opened = openHousePackage(
      zipOf({ 'manifest.json': manifestBytes(), 'model.glb': MODEL, 'notes.txt': strToU8('x') }),
    );
    expect(opened.manifest.name).toBe('Test studio');
    expect([...opened.modelBytes]).toEqual([...MODEL]);
  });

  it('opens the demonstration package of the preview page', () => {
    const bytes = readFileSync(join(REPOSITORY_ROOT, 'dev', 'assets', 'demo-house.zip'));
    const opened = openHousePackage(new Uint8Array(bytes));
    expect(opened.manifest.name).toBe('Demo studio');
    expect(opened.manifest.lights.map((light) => light.entity)).toEqual([
      'light.demo_wall_strip',
      'light.demo_desk_lamp',
      'switch.demo_floor_lamp',
    ]);
    expect(opened.manifest.openings.map((opening) => opening.entity)).toEqual([
      'binary_sensor.demo_door',
      'binary_sensor.demo_window',
    ]);
    // "glTF": the model is a glTF binary file.
    expect(new TextDecoder().decode(opened.modelBytes.slice(0, 4))).toBe('glTF');
  });

  it('refuses what is not a zip', () => {
    expect(categoryOf(strToU8('<html>404 Not Found</html>'))).toBe('not-a-zip');
    expect(categoryOf(new Uint8Array())).toBe('not-a-zip');
  });

  it('refuses a zip without a manifest, or without the model it names', () => {
    expect(categoryOf(zipOf({ 'model.glb': MODEL }))).toBe('missing-file');
    expect(categoryOf(zipOf({ 'manifest.json': manifestBytes() }))).toBe('missing-file');
  });

  it('refuses a manifest that is not JSON, or not valid', () => {
    expect(categoryOf(zipOf({ 'manifest.json': strToU8('{oops'), 'model.glb': MODEL }))).toBe(
      'invalid-manifest',
    );
    const wrong = manifestBytes((raw) => (raw.lights = 'none'));
    expect(categoryOf(zipOf({ 'manifest.json': wrong, 'model.glb': MODEL }))).toBe(
      'invalid-manifest',
    );
  });

  it('refuses a manifest made for another version', () => {
    const later = manifestBytes((raw) => (raw.version = 99));
    expect(categoryOf(zipOf({ 'manifest.json': later, 'model.glb': MODEL }))).toBe(
      'unsupported-version',
    );
  });

  it('refuses a file over the size bound without unpacking it', () => {
    // Only the length is read: a sparse array stands for a huge file.
    const huge = { byteLength: MAX_ZIP_BYTES + 1 } as Uint8Array;
    expect(categoryOf(huge)).toBe('too-large');
  });

  it('refuses a zip that holds the manifest or the model twice', () => {
    const twoManifests = renamed(
      zipOf({
        'manifest.json': manifestBytes(),
        'manifest.jsoX': manifestBytes(),
        'model.glb': MODEL,
      }),
      'manifest.jsoX',
      'manifest.json',
    );
    expect(categoryOf(twoManifests)).toBe('not-a-zip');
    const twoModels = renamed(
      zipOf({ 'manifest.json': manifestBytes(), 'model.glb': MODEL, 'model.glX': MODEL }),
      'model.glX',
      'model.glb',
    );
    expect(categoryOf(twoModels)).toBe('not-a-zip');
  });

  it('unpacks one file at most when a name comes many times', () => {
    // Ten manifests of nearly the bound each: unpacking them all would take ten times the memory.
    const large = new Uint8Array(MAX_MANIFEST_BYTES - 1).fill(0x20);
    const files: Record<string, Uint8Array> = { 'model.glb': MODEL };
    for (let index = 0; index < 10; index += 1) files[`manifest.jso${index}`] = large;
    let zipBytes = zipOf(files);
    for (let index = 0; index < 10; index += 1) {
      zipBytes = renamed(zipBytes, `manifest.jso${index}`, 'manifest.json');
    }
    const before = process.memoryUsage().arrayBuffers;
    expect(categoryOf(zipBytes)).toBe('not-a-zip');
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(3 * MAX_MANIFEST_BYTES);
  });

  it('refuses a manifest over its own bound, far under the bound of a model', () => {
    const huge = new Uint8Array(MAX_MANIFEST_BYTES + 1).fill(0x20);
    expect(categoryOf(zipOf({ 'manifest.json': huge, 'model.glb': MODEL }))).toBe('too-large');
    expect(MAX_MANIFEST_BYTES).toBeLessThan(MAX_MODEL_BYTES / 10);
  });

  it('refuses a model that says it unpacks over the bound, without unpacking it', () => {
    // 120 kB that do not compress: enough for the zip reader to believe a huge size.
    const noise = new Uint8Array(120_000);
    let seed = 7;
    for (let index = 0; index < noise.length; index += 1) {
      seed ^= seed << 13;
      seed ^= seed >>> 17;
      seed ^= seed << 5;
      noise[index] = seed;
    }
    const zipBytes = zipOf({ 'manifest.json': manifestBytes(), 'model.glb': noise });
    expect(categoryOf(zipBytes)).toBeUndefined();

    const before = process.memoryUsage().arrayBuffers;
    expect(categoryOf(declaring(zipBytes, 'model.glb', MAX_MODEL_BYTES + 1))).toBe('too-large');
    expect(process.memoryUsage().arrayBuffers - before).toBeLessThan(MAX_MODEL_BYTES / 10);
  });

  it('holds no more than the zip and one model of the same bound', () => {
    expect(MAX_MODEL_BYTES).toBeLessThanOrEqual(MAX_ZIP_BYTES);
  });
});
