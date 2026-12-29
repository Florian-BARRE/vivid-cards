/* ====== Code Summary ======
 * Options of the 3D house card, checked in one place: the address of the
 * house package (a file Home Assistant serves itself, never another site:
 * public under `/local/`, or behind the sign-in when Vivid Pilot serves it),
 * the height of the view, its ambience, the markers of the items and an
 * optional title.
 */

import type { LovelaceCardConfig } from '../../core/hass-types';
import { isPilotHousePackage } from '../../core/pilot';
import { isLocalPath } from '../../core/request';

export const AMBIENCES = ['auto', 'day', 'evening'] as const;
export type Ambience = (typeof AMBIENCES)[number];

export const DEFAULT_HEIGHT = 360;
export const MIN_HEIGHT = 200;
export const MAX_HEIGHT = 900;
const MAX_ADDRESS_LENGTH = 300;
/**
 * Bounds of the download of a package. The size is the one the package
 * reader accepts (`MAX_ZIP_BYTES`, in the part loaded on demand, which this
 * file cannot import); `tests/cards/house-3d/config.test.ts` keeps them equal.
 */
export const MAX_PACKAGE_BYTES = 100 * 1024 * 1024;
export const PACKAGE_TIMEOUT_MS = 30_000;

export interface House3dCardConfig extends LovelaceCardConfig {
  /**
   * Address of the house package on this Home Assistant: behind the sign-in
   * (`/api/vivid_pilot/house/my-home.zip`) or public (`/local/my-home.zip`).
   */
  package?: string;
  name?: string;
  /** Height of the 3D view, in pixels. */
  height?: number;
  /** `auto` follows the theme: day in a light theme, evening in a dark one. */
  ambience?: Ambience;
  /** A marker over the view where each item takes a tap; shown unless `false`. */
  markers?: boolean;
}

export interface ResolvedHouse3dCard {
  package: string;
  /** The package is behind the sign-in: it is read as the signed-in user. */
  signedIn: boolean;
  name?: string;
  height: number;
  ambience: Ambience;
  markers: boolean;
}

/**
 * The address when Home Assistant itself serves it: a path from the root of
 * the site, so the card never fetches from another site. Under `/api/`, only
 * the house packages of Vivid Pilot: the signed-in user's token is sent there
 * and nowhere else.
 */
export function packageAddress(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const address = value.trim();
  if (address.length === 0 || address.length > MAX_ADDRESS_LENGTH) return undefined;
  if (!isLocalPath(address)) return undefined;
  if (/^\/api(\/|$)/i.test(address) && !isPilotHousePackage(address)) return undefined;
  return address;
}

export function resolveHouse3dCard(raw: unknown): ResolvedHouse3dCard {
  if (!raw || typeof raw !== 'object') throw new Error('Invalid configuration');
  const config = raw as House3dCardConfig;
  const address = packageAddress(config.package);
  if (!address) {
    throw new Error(
      'Set `package` to the address of a house package on this Home Assistant, such as /api/vivid_pilot/house/my-home.zip or /local/my-home.zip.',
    );
  }
  const height = Number(config.height);
  const name = typeof config.name === 'string' ? config.name.trim() : '';
  return {
    package: address,
    signedIn: isPilotHousePackage(address),
    name: name || undefined,
    height: Number.isFinite(height)
      ? Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(height)))
      : DEFAULT_HEIGHT,
    ambience: AMBIENCES.includes(config.ambience as Ambience)
      ? (config.ambience as Ambience)
      : 'auto',
    markers: config.markers !== false,
  };
}
