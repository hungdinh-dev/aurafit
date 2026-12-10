import { AuthApiError, AuthPKCECodeVerifierMissingError, AuthRetryableFetchError } from '@supabase/supabase-js';
import { ZodError } from 'zod';

import { AuthCallbackElsewhereError, AuthRedirectError, OTP_TTL_SECONDS, parseAuthParams } from '@/lib/auth';

import { callbackErrorMessage, classifyAuthError } from '../errors';
import { formatCountdown, parsePendingOtp, sanitizeOtp, secondsLeft } from '../otp';

const t = ((key: string) => key) as unknown as Parameters<typeof callbackErrorMessage>[1];

describe('classifyAuthError', () => {
  it('maps Supabase auth error codes to screen states', () => {
    expect(classifyAuthError(new AuthApiError('Token has expired or is invalid', 403, 'otp_expired'), 'code')).toBe(
      'wrongCode'
    );
    expect(classifyAuthError(new AuthApiError('slow down', 429, 'over_email_send_rate_limit'))).toBe('rateLimited');
    expect(classifyAuthError(new AuthApiError('Signups not allowed', 422, 'signup_disabled'))).toBe('notInvited');
    expect(classifyAuthError(new AuthApiError('Email address not authorized', 400, 'email_address_not_authorized'))).toBe(
      'notInvited'
    );
    expect(classifyAuthError(new AuthApiError('This email is not invited to the beta', 403, 'unexpected_failure'))).toBe(
      'notInvited'
    );
    expect(classifyAuthError(new AuthRetryableFetchError('Failed to fetch', 0))).toBe('network');
    expect(classifyAuthError(new ZodError([]), 'code')).toBe('invalidCode');
    expect(classifyAuthError(new Error('boom'))).toBe('failed');
  });
});

describe('callbackErrorMessage', () => {
  it('explains a redirect opened in another browser', () => {
    expect(callbackErrorMessage(new AuthCallbackElsewhereError(), t)).toBe('auth:callback.elsewhere');
    expect(callbackErrorMessage(new AuthPKCECodeVerifierMissingError(), t)).toBe('auth:callback.elsewhere');
  });

  it('maps provider errors from the URL', () => {
    expect(callbackErrorMessage(new AuthRedirectError('denied', 'access_denied', undefined), t)).toBe(
      'auth:errors.cancelled'
    );
    expect(callbackErrorMessage(new AuthRedirectError('expired', 'access_denied', 'otp_expired'), t)).toBe(
      'auth:callback.linkExpired'
    );
  });
});

describe('parseAuthParams', () => {
  it('reads query and hash params of a web callback URL', () => {
    expect(parseAuthParams('https://app.example/auth/callback?code=abc&sb_flow_id=1')).toMatchObject({ code: 'abc' });
    expect(
      parseAuthParams('https://app.example/auth/callback#error=access_denied&error_code=otp_expired')
    ).toMatchObject({ error: 'access_denied', error_code: 'otp_expired' });
  });
});

describe('OTP helpers', () => {
  it('keeps only six digits from typed or pasted text', () => {
    expect(sanitizeOtp('Your code: 123 456')).toBe('123456');
    expect(sanitizeOtp('12-34-56-78')).toBe('123456');
    expect(sanitizeOtp('abc')).toBe('');
  });

  it('restores a pending request only while the code is valid', () => {
    const now = 1_000_000_000;
    const fresh = JSON.stringify({ email: 'a@b.co', sentAt: now - 60_000 });
    const old = JSON.stringify({ email: 'a@b.co', sentAt: now - OTP_TTL_SECONDS * 1000 });
    expect(parsePendingOtp(fresh, now)).toEqual({ email: 'a@b.co', sentAt: now - 60_000 });
    expect(parsePendingOtp(old, now)).toBeNull();
    expect(parsePendingOtp('{bad json', now)).toBeNull();
    expect(parsePendingOtp(JSON.stringify({ email: 1, sentAt: now }), now)).toBeNull();
  });

  it('counts down in whole seconds and formats m:ss', () => {
    expect(secondsLeft(0, 60, 18_000)).toBe(42);
    expect(secondsLeft(0, 60, 61_000)).toBe(0);
    expect(secondsLeft(10_000, 60, 0)).toBe(60); // stale clock never overshoots
    expect(formatCountdown(42)).toBe('0:42');
    expect(formatCountdown(75)).toBe('1:15');
  });
});
