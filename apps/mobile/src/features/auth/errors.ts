import { isAuthError, isAuthPKCECodeVerifierMissingError, isAuthRetryableFetchError } from '@supabase/supabase-js';
import type { TFunction } from 'i18next';

import { AuthCallbackElsewhereError, AuthRedirectError } from '@/lib/auth';
import { SupabaseNotConfiguredError } from '@/lib/supabase';
import { ZodError } from '@/lib/zod';

export type AuthErrorKind =
  | 'notConfigured'
  | 'invalidEmail'
  | 'invalidCode'
  /** verifyOtp: Supabase answers `otp_expired` for both a wrong and an expired code. */
  | 'wrongCode'
  | 'rateLimited'
  /** Sign-ups closed, address not allowed by the beta allowlist hook or by the default SMTP. */
  | 'notInvited'
  | 'network'
  | 'failed';

const NOT_INVITED_CODES = new Set(['signup_disabled', 'otp_disabled', 'email_address_not_authorized']);
const RATE_LIMIT_CODES = new Set(['over_email_send_rate_limit', 'over_request_rate_limit', 'over_sms_send_rate_limit']);

/** Classify an auth failure so screens can pick a state (wrong code, not invited…) and a message. */
export function classifyAuthError(error: unknown, field: 'email' | 'code' = 'email'): AuthErrorKind {
  if (error instanceof SupabaseNotConfiguredError) return 'notConfigured';
  if (error instanceof ZodError) return field === 'email' ? 'invalidEmail' : 'invalidCode';
  if (isAuthError(error)) {
    const code = error.code ?? '';
    if (code === 'otp_expired' || code === 'invalid_credentials') return 'wrongCode';
    if (RATE_LIMIT_CODES.has(code) || error.status === 429) return 'rateLimited';
    // The "Before User Created" hook (beta allowlist) should reject with a message containing "not invited".
    if (NOT_INVITED_CODES.has(code) || /not invited|allow ?list/i.test(error.message)) return 'notInvited';
    if (code === 'email_address_invalid' || code === 'validation_failed') {
      return field === 'email' ? 'invalidEmail' : 'invalidCode';
    }
    if (isAuthRetryableFetchError(error) || error.status === 0 || /network|fetch/i.test(error.message)) {
      return 'network';
    }
    return 'failed';
  }
  if (error instanceof TypeError && /network|fetch|load failed/i.test(error.message)) return 'network';
  return 'failed';
}

/** Map an auth failure to a translated, user-facing message. */
export function authErrorMessage(error: unknown, t: TFunction<['auth', 'common']>, field: 'email' | 'code' = 'email') {
  switch (classifyAuthError(error, field)) {
    case 'notConfigured':
      return t('common:errors.notConfigured');
    case 'invalidEmail':
      return t('auth:errors.invalidEmail');
    case 'invalidCode':
      return t('auth:errors.invalidCode');
    case 'wrongCode':
      return t('auth:errors.wrongCode');
    case 'rateLimited':
      return t('auth:errors.rateLimited');
    case 'notInvited':
      return t('auth:errors.notInvited');
    case 'network':
      return t('common:errors.network');
    default:
      return t('auth:errors.failed');
  }
}

/** Message for a failed /auth/callback (OAuth or email-link redirect). */
export function callbackErrorMessage(error: unknown, t: TFunction<['auth', 'common']>) {
  if (error instanceof AuthCallbackElsewhereError || isAuthPKCECodeVerifierMissingError(error)) {
    return t('auth:callback.elsewhere');
  }
  if (error instanceof AuthRedirectError) {
    if (error.errorCode === 'otp_expired') return t('auth:callback.linkExpired');
    if (error.error === 'access_denied') return t('auth:errors.cancelled');
    return t('auth:errors.failed');
  }
  return authErrorMessage(error, t);
}
