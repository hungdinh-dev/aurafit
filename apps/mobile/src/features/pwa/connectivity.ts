/**
 * Recognises "the request never reached the server" errors, as thrown by `fetch` in each browser
 * and wrapped by supabase-js (PostgREST puts the TypeError text in `message`, Functions and Auth
 * use their own error names). Pure – used to double-check the connection when `navigator.onLine`
 * still says online (captive portals, "lie-fi").
 */
const NETWORK_NAMES = new Set(['FunctionsFetchError', 'AuthRetryableFetchError']);

const NETWORK_MESSAGE =
  /Failed to fetch|NetworkError when attempting|Load failed|Network request failed|network connection was lost|Internet connection appears to be offline|ERR_INTERNET_DISCONNECTED|ERR_NETWORK_CHANGED/i;

export function isNetworkError(error: unknown, depth = 0): boolean {
  if (!error || depth > 2) return false;
  if (typeof error === 'string') return NETWORK_MESSAGE.test(error);
  if (typeof error !== 'object') return false;
  const e = error as { name?: unknown; message?: unknown; details?: unknown; cause?: unknown; context?: unknown };
  if (typeof e.name === 'string' && NETWORK_NAMES.has(e.name)) return true;
  if (typeof e.message === 'string' && NETWORK_MESSAGE.test(e.message)) return true;
  if (typeof e.details === 'string' && NETWORK_MESSAGE.test(e.details)) return true;
  return isNetworkError(e.cause, depth + 1) || isNetworkError(e.context, depth + 1);
}
