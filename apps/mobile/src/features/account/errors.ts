/**
 * Errors of the account & privacy screens. The server parts (supabase/migrations/
 * 20261210060000_account_privacy.sql, Edge Functions export-data / delete-account) may not be
 * applied yet: those calls fail with "not found" and the screens show "not available yet".
 */

/** The migration or Edge Function behind a feature is not applied / deployed yet. */
export class BackendUnavailableError extends Error {
  constructor(what: string) {
    super(`${what} is not available on the server yet`);
    this.name = 'BackendUnavailableError';
  }
}

/**
 * PostgREST: PGRST202 = function not in the schema cache, PGRST205 = table not in the schema
 * cache. Postgres: 42P01 undefined table, 42883 undefined function.
 */
const MISSING_DB_CODES = new Set(['PGRST202', 'PGRST205', '42P01', '42883']);

type ErrorLike = { name?: unknown; code?: unknown; status?: unknown; message?: unknown; context?: unknown };

const asErrorLike = (error: unknown): ErrorLike | null =>
  error !== null && typeof error === 'object' ? (error as ErrorLike) : null;

/** HTTP status of a supabase-js FunctionsHttpError (its `context` is the fetch Response). */
function functionStatus(e: ErrorLike): number | undefined {
  const status = (e.context as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' ? status : undefined;
}

/** True when the error means "this server feature does not exist yet". */
export function isMissingBackend(error: unknown): boolean {
  if (error instanceof BackendUnavailableError) return true;
  const e = asErrorLike(error);
  if (!e) return false;
  if (typeof e.code === 'string' && MISSING_DB_CODES.has(e.code)) return true;
  // Edge Function not deployed: the gateway answers 404 NOT_FOUND (our functions never use 404).
  return e.name === 'FunctionsHttpError' && functionStatus(e) === 404;
}

export type AccountErrorKind =
  | 'unavailable'
  | 'network'
  | 'rateLimited'
  | 'emailExists'
  | 'sameEmail'
  | 'invalidEmail'
  | 'linkDisabled'
  | 'identityAlreadyLinked'
  | 'lastIdentity'
  | 'failed';

/** Classify a failure of the account screens so they can show the right message. */
export function classifyAccountError(error: unknown): AccountErrorKind {
  if (isMissingBackend(error)) return 'unavailable';
  if (error instanceof TypeError && /network|fetch|load failed/i.test(error.message)) return 'network';
  const e = asErrorLike(error);
  if (!e) return 'failed';
  const name = typeof e.name === 'string' ? e.name : '';
  const code = typeof e.code === 'string' ? e.code : '';
  const message = typeof e.message === 'string' ? e.message : '';
  if (name === 'ZodError') return 'invalidEmail';
  if (name === 'FunctionsFetchError' || name === 'AuthRetryableFetchError' || /network request failed|failed to fetch/i.test(message)) {
    return 'network';
  }
  if (name === 'FunctionsHttpError' && functionStatus(e) === 429) return 'rateLimited';
  if (e.status === 429 || code.startsWith('over_')) return 'rateLimited';
  if (code === 'email_exists' || code === 'user_already_exists') return 'emailExists';
  if (code === 'same_email' || /same.*email|new email.*different/i.test(message)) return 'sameEmail';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'invalidEmail';
  if (code === 'manual_linking_disabled' || /manual linking is disabled/i.test(message)) return 'linkDisabled';
  if (code === 'identity_already_exists') return 'identityAlreadyLinked';
  if (code === 'single_identity_not_deletable') return 'lastIdentity';
  return 'failed';
}
