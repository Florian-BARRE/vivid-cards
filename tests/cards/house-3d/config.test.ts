/* ====== Code Summary ======
 * Behaviour tests of the 3D house card options: defaults, bounds, and the
 * address of the package, which must stay on Home Assistant's own site.
 */

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HEIGHT,
  MAX_HEIGHT,
  MAX_PACKAGE_BYTES,
  MIN_HEIGHT,
  packageAddress,
  resolveHouse3dCard,
} from '../../../src/cards/house-3d/config';
import { MAX_ZIP_BYTES } from '../../../src/cards/house-3d/package/house-package';

const TYPE = 'custom:vivid-house-3d-card';

describe('resolveHouse3dCard', () => {
  it('applies the defaults', () => {
    expect(resolveHouse3dCard({ type: TYPE, package: ' /local/my-home.zip ' })).toEqual({
      package: '/local/my-home.zip',
      signedIn: false,
      name: undefined,
      height: DEFAULT_HEIGHT,
      ambience: 'auto',
      markers: true,
    });
  });

  it('keeps valid options and bounds the height', () => {
    const resolved = resolveHouse3dCard({
      type: TYPE,
      package: '/local/homes/flat.zip?v=2',
      name: ' Home ',
      height: 5000,
      ambience: 'day',
      markers: false,
    });
    expect(resolved).toEqual({
      package: '/local/homes/flat.zip?v=2',
      signedIn: false,
      name: 'Home',
      height: MAX_HEIGHT,
      ambience: 'day',
      markers: false,
    });
    expect(resolveHouse3dCard({ type: TYPE, package: '/local/a.zip', height: 1 }).height).toBe(
      MIN_HEIGHT,
    );
  });

  it('reads a package served by Vivid Pilot as the signed-in user', () => {
    const resolved = resolveHouse3dCard({
      type: TYPE,
      package: '/api/vivid_pilot/house/my-home.zip',
    });
    expect(resolved.package).toBe('/api/vivid_pilot/house/my-home.zip');
    expect(resolved.signedIn).toBe(true);
  });

  it.each([
    '/api/states',
    '/api/vivid_pilot/house/../../states',
    '/api/vivid_pilot/house/a/b.zip',
    '/api/vivid_pilot/house/Home.zip',
    '/API/vivid_pilot/house/home.zip',
    '/api',
  ])('refuses %s: the session of the user only goes to a house package', (address) => {
    expect(packageAddress(address)).toBeUndefined();
    expect(() => resolveHouse3dCard({ type: TYPE, package: address })).toThrow(/package/);
  });

  it('shows the markers unless they are turned off', () => {
    const resolve = (markers: unknown) =>
      resolveHouse3dCard({ type: TYPE, package: '/local/a.zip', markers }).markers;
    expect(resolve(false)).toBe(false);
    expect(resolve(true)).toBe(true);
    expect(resolve('no')).toBe(true);
  });

  it('falls back on the default for an unknown ambience or a height that is no number', () => {
    const resolved = resolveHouse3dCard({
      type: TYPE,
      package: '/local/a.zip',
      ambience: 'night',
      height: 'tall',
    });
    expect(resolved.ambience).toBe('auto');
    expect(resolved.height).toBe(DEFAULT_HEIGHT);
  });

  it('fails with a readable message without a package address', () => {
    expect(() => resolveHouse3dCard({ type: TYPE })).toThrow(/package/);
    expect(() => resolveHouse3dCard(null)).toThrow('Invalid configuration');
  });

  it.each([
    'https://example.org/home.zip',
    '//example.org/home.zip',
    '/\\example.org/home.zip',
    'local/home.zip',
    'javascript:alert(1)',
    'data:application/zip;base64,AAAA',
    '/local/my home.zip',
    '',
    `/${'a'.repeat(400)}`,
    42,
  ])('refuses %j: the package comes from this Home Assistant only', (address) => {
    expect(packageAddress(address)).toBeUndefined();
    expect(() => resolveHouse3dCard({ type: TYPE, package: address })).toThrow(/package/);
  });
});

describe('the size bound of a package', () => {
  it('is the same for the download and for the package reader', () => {
    expect(MAX_PACKAGE_BYTES).toBe(MAX_ZIP_BYTES);
  });
});
