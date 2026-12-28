/* ====== Code Summary ======
 * Behaviour tests of requests to Home Assistant: the answer comes back, a
 * failure is logged once with its request type and thrown again, and a
 * `hass` without a connection fails with a named error.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeAssistant } from '../../src/core/hass-types';
import { RequestUnavailableError, requestHass } from '../../src/core/request';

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

  it('logs a failure with the request type and throws it again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = new Error('timeout');
    const hass = hassWith(() => Promise.reject(raw));

    await expect(requestHass(hass, { type: 'history/history_during_period' })).rejects.toBe(raw);

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('history/history_during_period'),
      raw,
    );
  });

  it('fails with a named error when there is no connection', async () => {
    await expect(requestHass(hassWith(), { type: 'energy/get_prefs' })).rejects.toBeInstanceOf(
      RequestUnavailableError,
    );
  });
});
