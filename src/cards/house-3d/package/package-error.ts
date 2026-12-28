/* ====== Code Summary ======
 * Why a house package cannot be used: a closed list of public categories
 * (each has a translated message on the card) and the error that carries one
 * with its technical detail, which only goes to the browser console.
 */

/** The public categories of a package failure. */
export const PACKAGE_ERROR_CATEGORIES = [
  'not-a-zip',
  'too-large',
  'missing-file',
  'invalid-manifest',
  'unsupported-version',
  'invalid-model',
] as const;
export type PackageErrorCategory = (typeof PACKAGE_ERROR_CATEGORIES)[number];

/** A house package that cannot be used; `detail` is for the console only. */
export class PackageError extends Error {
  readonly category: PackageErrorCategory;

  constructor(category: PackageErrorCategory, detail: string) {
    super(`${category}: ${detail}`);
    this.name = 'PackageError';
    this.category = category;
  }
}
