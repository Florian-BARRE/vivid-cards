/* ====== Code Summary ======
 * Vivid Pilot for the cards: the index of what the integration generated and
 * its node keys, the `pilot` option of cards, and the address of the house
 * packages it serves. The one facade cards and
 * editors import.
 */

export { PILOT_HOUSE_PACKAGE_URL, isPilotHousePackage } from './house-package';
export {
  HOME_NODE,
  PILOT_CATEGORIES,
  isPilotCategory,
  nodeKey,
  parseNodeKey,
  type PilotCategory,
  type PilotNodeKey,
} from './node-key';
export { PilotIndex, type PilotKind, type PilotRoom } from './pilot-index';
export { pilotStub, pilotTarget, withPilotEntity, type PilotTargetConfig } from './target';
