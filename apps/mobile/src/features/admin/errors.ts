/**
 * Errors of the admin RPCs (supabase/migrations/20261211020000_admin_config_survey.sql). PostgREST
 * returns the `raise exception` text as `message`: `not_admin`, `reauth_required`,
 * `version_not_found`.
 */
export type AdminErrorKind =
  /** The account has no admin role (or not one allowed for this call). */
  | 'notAdmin'
  /** Publish / roll back: the last sign-in is older than 15 minutes. */
  | 'reauthRequired'
  | 'versionNotFound'
  /** The body did not pass the Zod schema (never sent). */
  | 'invalidBody'
  /** The RPC does not exist (migration not applied). */
  | 'unavailable'
  | 'network'
  | 'failed';

type ErrorLike = { name?: unknown; code?: unknown; message?: unknown };

const asErrorLike = (error: unknown): ErrorLike | null =>
  error !== null && typeof error === 'object' ? (error as ErrorLike) : null;

/** PGRST202 = function not in the schema cache, 42883 = undefined function. */
const MISSING_CODES = new Set(['PGRST202', '42883']);

export function adminErrorKind(error: unknown): AdminErrorKind {
  const e = asErrorLike(error);
  if (!e) return 'failed';
  const message = typeof e.message === 'string' ? e.message : '';
  const code = typeof e.code === 'string' ? e.code : '';
  const name = typeof e.name === 'string' ? e.name : '';
  if (/\breauth_required\b/.test(message)) return 'reauthRequired';
  if (/\bnot_admin\b/.test(message)) return 'notAdmin';
  if (/\bversion_not_found\b/.test(message)) return 'versionNotFound';
  if (name === 'ZodError' || name === '$ZodError') return 'invalidBody';
  if (MISSING_CODES.has(code)) return 'unavailable';
  if (/network request failed|failed to fetch|load failed|networkerror/i.test(message)) return 'network';
  return 'failed';
}

export const isReauthRequired = (error: unknown) => adminErrorKind(error) === 'reauthRequired';
export const isNotAdmin = (error: unknown) => adminErrorKind(error) === 'notAdmin';

/** `admin` namespace key of the message for an error (screens: `t(adminErrorKey(e))`). */
export function adminErrorKey(error: unknown) {
  const keys = {
    notAdmin: 'errors.notAdmin',
    reauthRequired: 'errors.reauthRequired',
    versionNotFound: 'errors.versionNotFound',
    invalidBody: 'errors.invalidBody',
    unavailable: 'errors.unavailable',
    network: 'errors.network',
    failed: 'errors.failed',
  } as const;
  return keys[adminErrorKind(error)];
}
