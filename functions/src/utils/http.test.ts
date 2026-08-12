import { describe, it, expect, vi } from 'vitest';
import { fetchWithRetry, type FetchImpl, type RetryOptions } from './http';

/** Build a Response with the given status and JSON body. */
const jsonResponse = (status: number, body: Record<string, unknown> = {}): Response =>
  new Response(JSON.stringify(body), { status });

/**
 * Wrap a per-call producer in a vitest mock so call counts can be asserted.
 * The producer may return a Response or a Promise<Response>, and may throw to
 * simulate a network/abort failure.
 */
const mockFetch = (produce: () => Response | Promise<Response>): FetchImpl =>
  vi.fn(async () => produce()) as unknown as FetchImpl;

/** An error whose `.name` mimics a DOM AbortError. */
const abortError = (): never => {
  throw Object.assign(new Error('aborted'), { name: 'AbortError' });
};

describe('fetchWithRetry', () => {
  // Keep the suite fast: only 2 retries, ~1ms backoff. Total attempts = 3.
  const fastOptions: RetryOptions = { retries: 2, baseDelayMs: 1 };

  it('(a) returns the response on a successful (non-retryable) status', async () => {
    const fetchImpl = mockFetch(() => jsonResponse(200, { hello: 'world' }));

    const res = await fetchWithRetry('https://example.com/api', {}, fetchImpl, fastOptions);

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ hello: 'world' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('(b) does NOT retry on a non-retryable status (404)', async () => {
    const fetchImpl = mockFetch(() => jsonResponse(404, { error: 'not found' }));

    const res = await fetchWithRetry('https://example.com/missing', {}, fetchImpl, fastOptions);

    expect(res.status).toBe(404);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('(c) retries up to `retries` times on a retryable 503 then succeeds on the final attempt', async () => {
    let calls = 0;
    const fetchImpl = mockFetch(() => {
      calls += 1;
      // Fail with 503 for the first two attempts, succeed on the third.
      return calls < 3 ? jsonResponse(503) : jsonResponse(200, { ok: true });
    });

    const res = await fetchWithRetry('https://example.com/flaky', {}, fetchImpl, fastOptions);

    expect(res.status).toBe(200);
    expect(calls).toBe(3);
    // retries (2) + 1 initial attempt
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('(d) retries then throws when a retryable status persists beyond `retries`', async () => {
    const fetchImpl = mockFetch(() => jsonResponse(503));

    await expect(
      fetchWithRetry('https://example.com/down', {}, fetchImpl, fastOptions),
    ).rejects.toThrow(/Retryable HTTP 503/);

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('(e) treats a thrown AbortError as transient, retries, and surfaces it after exhausting retries', async () => {
    const fetchImpl = mockFetch(abortError);

    await expect(
      fetchWithRetry('https://example.com/slow', {}, fetchImpl, fastOptions),
    ).rejects.toThrow(/aborted/);

    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });

  it('(e2) recovers from a transient AbortError on early attempts', async () => {
    let calls = 0;
    const fetchImpl = mockFetch(() => {
      calls += 1;
      if (calls < 3) {
        return abortError();
      }
      return jsonResponse(200, { ok: true });
    });

    const res = await fetchWithRetry('https://example.com/slow', {}, fetchImpl, fastOptions);

    expect(res.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
  });
});
