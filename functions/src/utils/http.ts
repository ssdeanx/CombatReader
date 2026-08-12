/**
 * Resilient HTTP helper for outbound integration calls.
 *
 * Adds an abort timeout and exponential-backoff retries for transient failures
 * (5xx, 408, 429). Non-retryable responses (e.g. 401/403/404) are returned to
 * the caller, which enforces domain-specific error semantics.
 *
 * The fetch implementation is injectable so unit tests can stub network access
 * without touching globals.
 */

export interface RetryOptions {
  /** Number of retries after the first attempt. Default 3. */
  retries?: number;
  /** Per-request abort timeout in ms. Default 15_000. */
  timeoutMs?: number;
  /** Base backoff in ms; actual delay = base * 2^attempt. Default 400. */
  baseDelayMs?: number;
}

/**
 * Injectable fetch shape used across integration clients. Parameterised on a
 * plain `string` URL (not the wider `RequestInfo | URL`) so that both the
 * global `fetch` and our `fetchWithRetry` helper are assignable to it under
 * `strictFunctionTypes`.
 */
export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const RETRYABLE = new Set([408, 429, 500, 502, 503, 504]);

export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  fetchImpl: FetchImpl = fetch,
  options: RetryOptions = {},
): Promise<Response> {
  const retries = options.retries ?? 3;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const baseDelay = options.baseDelayMs ?? 400;

  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, { ...init, signal: controller.signal });
      clearTimeout(timer);
      if (RETRYABLE.has(response.status)) {
        lastError = new Error(`Retryable HTTP ${response.status} from ${url}`);
      } else {
        return response;
      }
    } catch (error) {
      clearTimeout(timer);
      lastError = error;
    }
    if (attempt < retries) {
      await sleep(baseDelay * 2 ** attempt);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}
