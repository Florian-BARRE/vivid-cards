/* ====== Code Summary ======
 * Requests to Home Assistant: over its WebSocket API (history, statistics,
 * energy preferences) and for a file it serves itself (`/local/...`, public,
 * or a path behind the sign-in, read as the signed-in user). The
 * one place a request is sent and its failure logged: a refused or failed
 * request and a `hass` without a connection are both logged here, then
 * thrown as a `RequestError`. Callers catch it and degrade (a chart without
 * its curve, a fixed message); an error that is not a `RequestError` was not
 * logged here and is theirs to log.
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

/** Why a file of Home Assistant could not be read; each has its own message on screen. */
export type LocalFileFailure = 'not-found' | 'refused' | 'too-large' | 'failed';

/** A file Home Assistant serves could not be read; `cause` is the raw error. */
export class LocalFileError extends RequestError {
  readonly reason: LocalFileFailure;

  constructor(reason: LocalFileFailure, cause?: unknown) {
    super(`File request failed (${reason})`, { cause });
    this.name = 'LocalFileError';
    this.reason = reason;
  }
}

export interface LocalFileOptions {
  /** The read stops, and fails, past this size. */
  maxBytes: number;
  /** The whole read fails after this time. */
  timeoutMs: number;
}

/**
 * True when `path` is served by Home Assistant's own site: it starts at the
 * root (`/local/...`) and cannot name another host (`//host`, `/\\host`, a
 * scheme) nor hide one behind a space or a backslash.
 */
export function isLocalPath(path: string): boolean {
  return path.startsWith('/') && !/^\/[/\\]/.test(path) && !/[\s\\]/.test(path);
}

/** Reads the body, and gives up as soon as it is larger than `maxBytes`. */
async function readBounded(response: Response, maxBytes: number): Promise<Uint8Array> {
  if (Number(response.headers.get('content-length')) > maxBytes) {
    throw new LocalFileError('too-large');
  }
  if (!response.body) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new LocalFileError('too-large');
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new LocalFileError('too-large');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

/** Sends the request of a file; `init` carries the bounds every read shares. */
type FileRequest = (path: string, init: RequestInit) => Promise<Response>;

/**
 * Reads `path` with `send`, within a size and a time. `path` starts at the
 * root of the site: an address that leaves it is refused, so no card fetches
 * from elsewhere. A failure is logged once, then thrown as a `LocalFileError`.
 */
async function readFile(
  path: string,
  options: LocalFileOptions,
  send: FileRequest,
): Promise<Uint8Array> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), options.timeoutMs);
  try {
    if (!isLocalPath(path)) throw new LocalFileError('failed');
    // `no-cache` asks Home Assistant whether the file changed: a replaced file shows at once.
    const response = await send(path, {
      signal: stop.signal,
      cache: 'no-cache',
      credentials: 'same-origin',
      redirect: 'error',
    });
    if (response.status === 404) throw new LocalFileError('not-found');
    if (response.status === 401 || response.status === 403) throw new LocalFileError('refused');
    if (response.status === 413) throw new LocalFileError('too-large');
    if (!response.ok) throw new LocalFileError('failed', `HTTP ${response.status}`);
    return await readBounded(response, options.maxBytes);
  } catch (error) {
    const failure = error instanceof LocalFileError ? error : new LocalFileError('failed', error);
    logFailure(`file "${path}" not read (${failure.reason})`, failure.cause ?? failure);
    throw failure;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads a file Home Assistant serves to anyone from its own site
 * (`/local/...`), within a size and a time.
 */
export function fetchLocalFile(path: string, options: LocalFileOptions): Promise<Uint8Array> {
  return readFile(path, options, (address, init) => fetch(address, init));
}

/**
 * Reads a file Home Assistant serves behind its sign-in, as the user signed
 * in: `hass` sends its own session token, so none is typed or stored. Same
 * bounds and same failures as `fetchLocalFile`; a `hass` that cannot send
 * such a request (a preview) fails like a request that did not answer.
 */
export function fetchSignedInFile(
  hass: HomeAssistant,
  path: string,
  options: LocalFileOptions,
): Promise<Uint8Array> {
  return readFile(path, options, (address, init) => {
    if (!hass.fetchWithAuth) throw new RequestUnavailableError(`file ${address}`);
    return hass.fetchWithAuth(address, init);
  });
}
