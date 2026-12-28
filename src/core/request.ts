/* ====== Code Summary ======
 * Requests to Home Assistant over its WebSocket API (history, statistics,
 * energy preferences). The one place a request is sent and its failure
 * logged: a refused or failed request and a `hass` without a connection are
 * both logged here, then thrown as a `RequestError`. Callers catch it and
 * degrade (a chart without its curve, a fixed message); an error that is not
 * a `RequestError` was not logged here and is theirs to log.
 */

import type { HomeAssistant } from './hass-types';
import { logFailure } from './log';

/** A request that did not give an answer; already logged when thrown. */
export abstract class RequestError extends Error {}

/** `hass` cannot send requests (a preview without a connection). */
export class RequestUnavailableError extends RequestError {
  constructor(type: string) {
    super(`No connection to Home Assistant for "${type}"`);
    this.name = 'RequestUnavailableError';
  }
}

/** Home Assistant refused the request or did not answer; `cause` is its raw error. */
export class RequestFailedError extends RequestError {
  constructor(type: string, cause: unknown) {
    super(`Request "${type}" failed`, { cause });
    this.name = 'RequestFailedError';
  }
}

/**
 * Sends `message` and returns Home Assistant's answer. A failure is logged
 * once with the request type, then thrown as a `RequestError`.
 */
export async function requestHass<T>(
  hass: HomeAssistant,
  message: Record<string, unknown>,
): Promise<T> {
  const type = String(message.type);
  if (!hass.callWS) {
    const unavailable = new RequestUnavailableError(type);
    logFailure(`request "${type}" not sent`, unavailable);
    throw unavailable;
  }
  try {
    return await hass.callWS<T>(message);
  } catch (error) {
    logFailure(`request "${type}" failed`, error);
    throw new RequestFailedError(type, error);
  }
}
