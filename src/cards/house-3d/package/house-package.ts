/* ====== Code Summary ======
 * A house package once opened: its checked manifest and the bytes of its 3D
 * model. The package is a zip holding `manifest.json` and the model the
 * manifest names; only these two files are unpacked, each once and within
 * its own size, checked before any decompression. A zip that holds one of
 * them twice is refused: a package is never a reason to unpack more than
 * one manifest and one model.
 */

import { unzipSync, type UnzipFileInfo } from 'fflate';
import { readManifest, type HouseManifest } from './house-manifest';
import { PackageError } from './package-error';

const MANIFEST_NAME = 'manifest.json';
/** The zip itself. The card downloads no more (`MAX_PACKAGE_BYTES` in `config.ts`). */
export const MAX_ZIP_BYTES = 100 * 1024 * 1024;
/** A manifest is a short description: a few kilobytes for a whole home. */
export const MAX_MANIFEST_BYTES = 1024 * 1024;
/**
 * The model once unpacked. With the zip, the most a package holds in memory
 * while it loads; the model is handed to the 3D loader without a copy.
 */
export const MAX_MODEL_BYTES = 100 * 1024 * 1024;

export interface HousePackage {
  manifest: HouseManifest;
  /** The glTF binary model. */
  modelBytes: Uint8Array;
}

/**
 * Unpacks the one file called `name`, or gives `undefined` when the zip does
 * not hold it. At most one file is decompressed, of `maxBytes` at most: a
 * second file of that name stops the reading, and so does a file that says
 * it unpacks to more (the zip reader never writes past the size a file says,
 * and refuses a size its compressed bytes cannot reach).
 */
function unpack(zipBytes: Uint8Array, name: string, maxBytes: number): Uint8Array | undefined {
  let found = 0;
  const select = (file: UnzipFileInfo): boolean => {
    if (file.name !== name) return false;
    found += 1;
    if (found > 1) throw new PackageError('not-a-zip', `${name} is in the zip more than once`);
    if (file.originalSize > maxBytes) {
      throw new PackageError('too-large', `${name} unpacks to ${file.originalSize} bytes`);
    }
    return true;
  };
  try {
    return unzipSync(zipBytes, { filter: select })[name];
  } catch (error) {
    if (error instanceof PackageError) throw error;
    throw new PackageError('not-a-zip', String(error));
  }
}

/** Opens a package from the bytes of its zip file. Throws a `PackageError`. */
export function openHousePackage(zipBytes: Uint8Array): HousePackage {
  if (zipBytes.byteLength > MAX_ZIP_BYTES) {
    throw new PackageError('too-large', `${zipBytes.byteLength} bytes`);
  }
  // 1. The manifest first: it names the model file.
  const manifestBytes = unpack(zipBytes, MANIFEST_NAME, MAX_MANIFEST_BYTES);
  if (!manifestBytes) throw new PackageError('missing-file', MANIFEST_NAME);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
  } catch (error) {
    throw new PackageError('invalid-manifest', String(error));
  }
  const manifest = readManifest(parsed);

  // 2. The model.
  const modelBytes = unpack(zipBytes, manifest.model, MAX_MODEL_BYTES);
  if (!modelBytes) throw new PackageError('missing-file', manifest.model);
  return { manifest, modelBytes };
}
