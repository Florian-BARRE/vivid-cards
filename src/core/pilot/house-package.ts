/* ====== Code Summary ======
 * The address at which Vivid Pilot serves a house package to signed-in users
 * (`/api/vivid_pilot/house/<name>.zip`). Part of the contract with Vivid
 * Pilot, which holds the same URL and the same shape of name: changing one
 * means changing the other.
 */

/** Where Vivid Pilot serves the packages of its `vivid_pilot/houses/` folder. */
export const PILOT_HOUSE_PACKAGE_URL = '/api/vivid_pilot/house';

// The names Vivid Pilot accepts: no folder, no dot but the extension's.
const ADDRESS = /^\/api\/vivid_pilot\/house\/[a-z0-9][a-z0-9_-]{0,63}\.zip$/;

/** True when `address` is a house package served by Vivid Pilot, behind the sign-in. */
export function isPilotHousePackage(address: string): boolean {
  return ADDRESS.test(address);
}
