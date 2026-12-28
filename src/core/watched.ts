/* ====== Code Summary ======
 * Watched entities: every model lists the entities it reads (`watched`), and
 * an element renders again only when one of them changed. Shared by every
 * card and badge, so it lives in core.
 */

import type { HomeAssistant } from './hass-types';

/** True when any watched entity changed between two `hass` snapshots. */
export function watchedChanged(
  previous: HomeAssistant | undefined,
  next: HomeAssistant,
  watched: readonly string[],
): boolean {
  if (!previous) return true;
  if (previous.entities !== next.entities || previous.language !== next.language) return true;
  return watched.some((id) => previous.states[id] !== next.states[id]);
}
