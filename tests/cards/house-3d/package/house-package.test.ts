/* ====== Code Summary ======
 * Behaviour tests of the house package reader: a zip with its manifest and
 * its model opens, the demonstration package of the repository opens, and a
 * wrong file is refused with its public category.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import {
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
});
