/* ====== Code Summary ======
 * The log of the cards: what failed goes to the browser console with one
 * prefix, so a user can find it and nothing technical reaches the screen.
 */

const LOG_PREFIX = '[vivid-cards]';

/** Logs a failure the card recovers from: what was attempted, and the raw error. */
export function logFailure(what: string, error: unknown): void {
  console.warn(`${LOG_PREFIX} ${what}`, error);
}
