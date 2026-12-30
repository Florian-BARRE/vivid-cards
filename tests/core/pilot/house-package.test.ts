/* ====== Code Summary ======
 * Behaviour tests of the address of a house package served by Vivid Pilot:
 * only its own URL with a name of the shape Vivid Pilot accepts.
 */

import { describe, expect, it } from 'vitest';
import { PILOT_HOUSE_PACKAGE_URL, isPilotHousePackage } from '../../../src/core/pilot';

describe('isPilotHousePackage', () => {
  it.each(['my-home.zip', 'flat_2.zip', '0.zip', `${'a'.repeat(64)}.zip`])(
    'accepts the package %s',
    (name) => expect(isPilotHousePackage(`${PILOT_HOUSE_PACKAGE_URL}/${name}`)).toBe(true),
  );

  it.each([
    '/api/vivid_pilot/house/',
    '/api/vivid_pilot/house/My-Home.zip',
    '/api/vivid_pilot/house/home.glb',
    '/api/vivid_pilot/house/a/home.zip',
    '/api/vivid_pilot/house/../states.zip',
    '/api/vivid_pilot/house/%2e%2e%2fhome.zip',
    '/api/vivid_pilot/house/home.zip?v=2',
    '/api/vivid_pilot/house/home.zip#x',
    `/api/vivid_pilot/house/${'a'.repeat(65)}.zip`,
    '/api/vivid_pilot/house/.zip',
    '/api/vivid_pilot/houses/home.zip',
    '/api/states',
    '/local/home.zip',
    'https://example.org/api/vivid_pilot/house/home.zip',
  ])('refuses %j', (address) => expect(isPilotHousePackage(address)).toBe(false));
});
