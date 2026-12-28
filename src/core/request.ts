/* ====== Code Summary ======
 * Requests to Home Assistant over its WebSocket API (history, statistics,
 * energy preferences). The one place a failed request is logged: callers
 * catch the error and degrade (a chart without its curve, a fixed message),
 * and the raw error stays in the browser console, never on the screen.
 */

import type { HomeAssistant } from './hass-types';

const LOG_PREFIX = '[vivid-cards]';

/** Thrown when `hass` cannot send requests (a preview without a connection). */
export class RequestUnavailableError extends Error {
  constructor() {
    super('Home Assistant connection unavailable');
    this.name = 'RequestUnavailableError';
  }
}

/**
 * Sends `message` and returns Home Assistant's answer. A failure is logged
 * with the request type, then thrown again for the caller to handle.
 */
export async function requestHass<T>(
  hass: HomeAssistant,
  message: Record<string, unknown>,
): Promise<T> {
  if (!hass.callWS) throw new RequestUnavailableError();
  try {
    return await hass.callWS<T>(message);
  } catch (error) {
    console.warn(`${LOG_PREFIX} request "${String(message.type)}" failed`, error);
    throw error;
  }
}
