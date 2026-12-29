/* ====== Code Summary ======
 * Behaviour tests of requests to Home Assistant: the answer comes back, a
 * failure and a `hass` without a connection are each logged once and thrown
 * as a named error; a file of Home Assistant is read within a size and a
 * time, from its own site only.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HomeAssistant } from '../../src/core/hass-types';
import {
  LocalFileError,
  RequestError,
  RequestFailedError,
  RequestUnavailableError,
  fetchLocalFile,
  fetchSignedInFile,
  isLocalPath,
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

describe('fetchLocalFile', () => {
  const OPTIONS = { maxBytes: 8, timeoutMs: 1000 };

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function answer(body: BodyInit | null, init?: ResponseInit) {
    const fetched = vi.fn((_input: RequestInfo | URL, _init?: RequestInit) =>
      Promise.resolve(new Response(body, init)),
    );
    vi.stubGlobal('fetch', fetched);
    return fetched;
  }

  async function failureOf(path: string, options = OPTIONS): Promise<unknown> {
    return fetchLocalFile(path, options).catch((caught: unknown) => caught);
  }

  it('returns the bytes of the file, asked from the same site without following a redirect', async () => {
    const fetched = answer(new Uint8Array([1, 2, 3]));
    await expect(fetchLocalFile('/local/home.zip', OPTIONS)).resolves.toEqual(
      new Uint8Array([1, 2, 3]),
    );
    expect(fetched).toHaveBeenCalledTimes(1);
    expect(fetched.mock.calls[0]?.[0]).toBe('/local/home.zip');
    expect(fetched.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'same-origin',
      redirect: 'error',
    });
  });

  it.each(['https://example.org/home.zip', '//example.org/home.zip', '/\\example.org/a.zip'])(
    'never fetches %s, which leaves the site',
    async (address) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
      const fetched = answer(new Uint8Array([1]));
      const error = await failureOf(address);
      expect(error).toBeInstanceOf(LocalFileError);
      expect((error as LocalFileError).reason).toBe('failed');
      expect(fetched).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(1);
    },
  );

  it('names a missing file, and logs once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answer('Not Found', { status: 404 });
    const error = await failureOf('/local/missing.zip');
    expect(error).toBeInstanceOf(RequestError);
    expect((error as LocalFileError).reason).toBe('not-found');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('/local/missing.zip'), error);
  });

  it('fails on a refused request without carrying the answer of the server', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answer('Traceback: /config/secret/path', { status: 500 });
    const error = (await failureOf('/local/home.zip')) as LocalFileError;
    expect(error.reason).toBe('failed');
    expect(error.message).not.toContain('Traceback');
    expect(String(error.cause)).toBe('HTTP 500');
  });

  it('stops reading a file larger than the bound', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answer(new Uint8Array(9));
    expect(((await failureOf('/local/big.zip')) as LocalFileError).reason).toBe('too-large');
  });

  it('refuses a file announced larger than the bound before reading it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    answer(new Uint8Array([1]), { headers: { 'content-length': '9000' } });
    expect(((await failureOf('/local/big.zip')) as LocalFileError).reason).toBe('too-large');
  });

  it('fails when the network fails, and keeps the raw error as the cause', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const raw = new TypeError('network down');
    vi.stubGlobal('fetch', () => Promise.reject(raw));
    const error = (await failureOf('/local/home.zip')) as LocalFileError;
    expect(error.reason).toBe('failed');
    expect(error.cause).toBe(raw);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('/local/home.zip'), raw);
  });

  it('gives up after the time allowed', async () => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.stubGlobal(
      'fetch',
      (_input: RequestInfo | URL, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const pending = failureOf('/local/slow.zip');
    await vi.advanceTimersByTimeAsync(OPTIONS.timeoutMs + 1);
    expect(((await pending) as LocalFileError).reason).toBe('failed');
  });
});

describe('fetchSignedInFile', () => {
  const OPTIONS = { maxBytes: 8, timeoutMs: 1000 };
  const ADDRESS = '/api/vivid_pilot/house/home.zip';

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  function hassAnswering(body: BodyInit | null, init?: ResponseInit) {
    const fetchWithAuth = vi.fn((_path: string, _init?: RequestInit) =>
      Promise.resolve(new Response(body, init)),
    );
    return { hass: { states: {}, fetchWithAuth } as unknown as HomeAssistant, fetchWithAuth };
  }

  async function failureOf(hass: HomeAssistant, path = ADDRESS): Promise<LocalFileError> {
    return fetchSignedInFile(hass, path, OPTIONS).then(
      () => Promise.reject(new Error('the read should have failed')),
      (caught: unknown) => caught as LocalFileError,
    );
  }

  it('reads the file as the signed-in user, never with a request of its own', async () => {
    const plain = vi.fn();
    vi.stubGlobal('fetch', plain);
    const { hass, fetchWithAuth } = hassAnswering(new Uint8Array([4, 5]));
    await expect(fetchSignedInFile(hass, ADDRESS, OPTIONS)).resolves.toEqual(
      new Uint8Array([4, 5]),
    );
    expect(fetchWithAuth).toHaveBeenCalledTimes(1);
    expect(fetchWithAuth.mock.calls[0]?.[0]).toBe(ADDRESS);
    expect(fetchWithAuth.mock.calls[0]?.[1]).toMatchObject({ redirect: 'error' });
    expect(plain).not.toHaveBeenCalled();
  });

  it.each([
    [401, 'refused'],
    [403, 'refused'],
    [404, 'not-found'],
    [413, 'too-large'],
    [500, 'failed'],
  ] as const)('names the answer %i as "%s"', async (status, reason) => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { hass } = hassAnswering('401: Unauthorized /config/secret/path', { status });
    const error = await failureOf(hass);
    expect(error).toBeInstanceOf(LocalFileError);
    expect(error.reason).toBe(reason);
    expect(error.message).not.toContain('secret');
  });

  it('keeps the size bound', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { hass } = hassAnswering(new Uint8Array(9));
    expect((await failureOf(hass)).reason).toBe('too-large');
  });

  it('never sends the session of the user to an address that leaves the site', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { hass, fetchWithAuth } = hassAnswering(new Uint8Array([1]));
    expect((await failureOf(hass, '//example.org/api/vivid_pilot/house/home.zip')).reason).toBe(
      'failed',
    );
    expect(fetchWithAuth).not.toHaveBeenCalled();
  });

  it('fails, without a request of its own, when hass cannot send one', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const plain = vi.fn();
    vi.stubGlobal('fetch', plain);
    const error = await failureOf({ states: {} } as unknown as HomeAssistant);
    expect(error.reason).toBe('failed');
    expect(plain).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('isLocalPath', () => {
  it.each(['/local/home.zip', '/local/homes/flat.zip?v=2', '/hacsfiles/a/b.js'])(
    'accepts %s',
    (path) => expect(isLocalPath(path)).toBe(true),
  );

  it.each([
    'https://example.org/home.zip',
    '//example.org/home.zip',
    '/\\example.org/home.zip',
    'local/home.zip',
    'javascript:alert(1)',
    '/local/my home.zip',
    '/local\\home.zip',
    '',
  ])('refuses %j', (path) => expect(isLocalPath(path)).toBe(false));
});
