/* ====== Code Summary ======
 * A house package once opened: its checked manifest and the bytes of its 3D
 * model. The package is a zip holding `manifest.json` and the model the
 * manifest names; only these two files are unpacked, and their sizes are
 * checked before any decompression.
 */

import { unzipSync, type UnzipFileInfo } from 'fflate';
import { readManifest, type HouseManifest } from './house-manifest';
import { PackageError } from './package-error';

const MANIFEST_NAME = 'manifest.json';
/** Bounds of a package: the zip itself, and what is unpacked from it. */
export const MAX_ZIP_BYTES = 100 * 1024 * 1024;
export const MAX_UNPACKED_BYTES = 300 * 1024 * 1024;

export interface HousePackage {
  manifest: HouseManifest;
  /** The glTF binary model. */
  modelBytes: Uint8Array;
}

/** Unpacks one file of the zip, or `undefined` when the zip does not hold it. */
function unpack(zipBytes: Uint8Array, name: string): Uint8Array | undefined {
  const select = (file: UnzipFileInfo): boolean => {
    if (file.name !== name) return false;
    if (file.originalSize > MAX_UNPACKED_BYTES) {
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
  const manifestBytes = unpack(zipBytes, MANIFEST_NAME);
  if (!manifestBytes) throw new PackageError('missing-file', MANIFEST_NAME);
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(manifestBytes));
  } catch (error) {
    throw new PackageError('invalid-manifest', String(error));
  }
  const manifest = readManifest(parsed);

  // 2. The model.
  const modelBytes = unpack(zipBytes, manifest.model);
  if (!modelBytes) throw new PackageError('missing-file', manifest.model);
  return { manifest, modelBytes };
}
