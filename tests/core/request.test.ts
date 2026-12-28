/* ====== Code Summary ======
 * Behaviour tests of requests to Home Assistant: the answer comes back, a
 * failure and a `hass` without a connection are each logged once and thrown
 * as a named error.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeAssistant } from '../../src/core/hass-types';
import {
  RequestError,
  RequestFailedError,
  RequestUnavailableError,
  requestHass,
} from '../../src/core/request';

function hassWith(callWS?: (message: Record<string, unknown>) => Promise<unknown>): HomeAssistant {
  return { states: {}, callWS } as unknown as HomeAssistant;
}

describe('requestHass', () => {
  afterEach(() => vi.restoreAllMocks());

  it('returns the answer of Home Assistant', async () => {
    const hass = hassWith((message) => Promise.resolve({ echoed: message.type }));
    await expect(requestHass(hass, { type: 'energy/get_prefs' })).resolves.toEqual({
      echoed: 'energy/get_prefs',
    });
  });

  it('logs a failure once with the request type and throws a named error', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = new Error('timeout');
    const hass = hassWith(() => Promise.reject(raw));

    const error = await requestHass(hass, { type: 'history/history_during_period' }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(RequestFailedError);
    expect(error).toBeInstanceOf(RequestError);
    expect((error as Error).cause).toBe(raw);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('history/history_during_period'),
      raw,
    );
  });

  it('logs and fails with a named error when there is no connection', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const error = await requestHass(hassWith(), { type: 'energy/get_prefs' }).catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(RequestUnavailableError);
    expect(error).toBeInstanceOf(RequestError);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('energy/get_prefs'), error);
  });
});
