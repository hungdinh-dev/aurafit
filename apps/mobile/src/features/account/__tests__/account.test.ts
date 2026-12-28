import { AuthApiError, AuthRetryableFetchError, FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { ZodError } from 'zod';

import { sessionIdFromAccessToken } from '@/lib/auth';

import { CONSENT_VERSIONS, consentInsert, consentStates, latestConsent, type ConsentRecord } from '../consents';
import { BackendUnavailableError, classifyAccountError, isMissingBackend } from '../errors';
import { ExportSchema, exportFileContents, exportFileName, summarizeExport } from '../exportData';
import { formatDate, whenParts } from '../format';
import { deleteConfirmWord, matchesDeleteConfirmation, securityChecks, securityLevel } from '../security';
import { deviceLabel, parseUserAgent } from '../userAgent';

const labels = { app: 'AuraFit app', unknown: 'Unknown device' };
const label = (ua: string | null) => deviceLabel(parseUserAgent(ua), labels);

describe('parseUserAgent / deviceLabel', () => {
  it('recognises iPhone and iPad browsers', () => {
    expect(
      label(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1'
      )
    ).toBe('iPhone · Safari');
    expect(
      label(
        'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1'
      )
    ).toBe('iPhone · Chrome');
    expect(parseUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Safari/604.1').kind).toBe(
      'tablet'
    );
  });

  it('recognises the native app (CFNetwork) and installed web app', () => {
    const app = parseUserAgent('AuraFit/1 CFNetwork/1568.100.1 Darwin/24.0.0');
    expect(app).toEqual({ device: 'iPhone', browser: null, app: true, kind: 'phone' });
    expect(deviceLabel(app, labels)).toBe('iPhone · AuraFit app');
  });

  it('recognises desktop browsers', () => {
    expect(
      label(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
      )
    ).toBe('Mac · Chrome');
    expect(
      label(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
      )
    ).toBe('Mac · Safari');
    expect(
      label(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'
      )
    ).toBe('Windows · Edge');
    expect(label('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Linux · Firefox');
    expect(parseUserAgent('Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 Chrome/131.0 Safari/537.36').device).toBe(
      'Chromebook'
    );
  });

  it('uses the Android model unless it is the reduced-UA placeholder', () => {
    expect(
      label('Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240305.019) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36')
    ).toBe('Pixel 8 · Chrome');
    expect(label('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36')).toBe(
      'Android · Chrome'
    );
    expect(
      label('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36')
    ).toBe('SM-S918B · Samsung Internet');
  });

  it('falls back to the unknown label', () => {
    expect(label(null)).toBe('Unknown device');
    expect(label('')).toBe('Unknown device');
    expect(label('curl/8.4.0')).toBe('Unknown device');
  });
});

describe('isMissingBackend / classifyAccountError', () => {
  it('detects a migration or Edge Function that is not applied yet', () => {
    expect(isMissingBackend({ code: 'PGRST202', message: 'Could not find the function public.my_sessions' })).toBe(true);
    expect(isMissingBackend({ code: 'PGRST205', message: 'Could not find the table public.consent_records' })).toBe(true);
    expect(isMissingBackend({ code: '42883' })).toBe(true);
    expect(isMissingBackend(new FunctionsHttpError({ status: 404 }))).toBe(true);
    expect(isMissingBackend(new BackendUnavailableError('export'))).toBe(true);
    expect(isMissingBackend(new FunctionsHttpError({ status: 500 }))).toBe(false);
    expect(isMissingBackend({ code: '42501' })).toBe(false);
    expect(isMissingBackend(null)).toBe(false);
  });

  it('maps failures to messages', () => {
    expect(classifyAccountError({ code: 'PGRST202' })).toBe('unavailable');
    expect(classifyAccountError(new FunctionsFetchError(new Error('offline')))).toBe('network');
    expect(classifyAccountError(new AuthRetryableFetchError('Failed to fetch', 0))).toBe('network');
    expect(classifyAccountError(new TypeError('Network request failed'))).toBe('network');
    expect(classifyAccountError(new AuthApiError('slow down', 429, 'over_email_send_rate_limit'))).toBe('rateLimited');
    expect(classifyAccountError(new FunctionsHttpError({ status: 429 }))).toBe('rateLimited');
    expect(classifyAccountError(new AuthApiError('exists', 422, 'email_exists'))).toBe('emailExists');
    expect(classifyAccountError(new AuthApiError('same', 422, 'same_email'))).toBe('sameEmail');
    expect(classifyAccountError(new ZodError([]))).toBe('invalidEmail');
    expect(classifyAccountError(new AuthApiError('Manual linking is disabled', 404, 'manual_linking_disabled'))).toBe(
      'linkDisabled'
    );
    expect(classifyAccountError(new AuthApiError('linked', 422, 'identity_already_exists'))).toBe('identityAlreadyLinked');
    expect(classifyAccountError(new AuthApiError('last', 422, 'single_identity_not_deletable'))).toBe('lastIdentity');
    expect(classifyAccountError(new Error('boom'))).toBe('failed');
    expect(classifyAccountError('nope')).toBe('failed');
  });
});

describe('consents', () => {
  const rec = (purpose: string, granted: boolean, created_at: string, policy_version = '1'): ConsentRecord => ({
    purpose,
    granted,
    policy_version,
    created_at,
  });

  it('uses defaults when nothing is recorded', () => {
    const s = consentStates([]);
    expect(s.health_data).toEqual({ granted: false, recorded: false, at: null, version: null, outdated: false });
    expect(s.story_sharing.granted).toBe(true);
    expect(s.analytics.granted).toBe(false);
    expect(s.ai_quality_research.granted).toBe(false);
  });

  it('takes the newest record per purpose, in any order', () => {
    const s = consentStates([
      rec('analytics', true, '2026-12-01T10:00:00Z'),
      rec('analytics', false, '2026-12-05T10:00:00Z'),
      rec('analytics', true, '2026-12-03T10:00:00Z'),
      rec('story_sharing', false, '2026-12-02T10:00:00Z'),
      rec('unknown_purpose', true, '2026-12-09T10:00:00Z'),
    ]);
    expect(s.analytics).toMatchObject({ granted: false, recorded: true, at: '2026-12-05T10:00:00Z' });
    expect(s.story_sharing.granted).toBe(false);
  });

  it('flags records of an older text version', () => {
    const s = consentStates([rec('health_data', true, '2026-10-02T08:00:00Z', '0')]);
    expect(s.health_data).toMatchObject({ granted: true, outdated: true, version: '0' });
  });

  it('finds the latest record and builds inserts', () => {
    expect(latestConsent([])).toBeNull();
    expect(
      latestConsent([rec('analytics', true, '2026-12-01T10:00:00Z'), rec('health_data', true, '2026-12-04T10:00:00Z')])
        ?.purpose
    ).toBe('health_data');
    expect(consentInsert('analytics', true)).toEqual({
      purpose: 'analytics',
      granted: true,
      policy_version: CONSENT_VERSIONS.analytics,
      source: 'settings',
    });
  });
});

describe('security', () => {
  it('scores the account', () => {
    const checks = securityChecks({ emailVerified: true, methodsOffered: 2, methodCount: 2, passkey: false, twoFactor: false });
    expect(checks.map((c) => c.done)).toEqual([true, true, false, false]);
    expect(securityLevel(checks)).toEqual({ score: 2, max: 4, level: 'medium' });
    expect(securityLevel(securityChecks({ emailVerified: true, methodsOffered: 2, methodCount: 1, passkey: false, twoFactor: false })).level).toBe(
      'low'
    );
    expect(securityLevel(securityChecks({ emailVerified: true, methodsOffered: 2, methodCount: 2, passkey: true, twoFactor: true })).level).toBe(
      'strong'
    );
  });

  it('does not ask for a second way to sign in when Google is the only one', () => {
    const checks = securityChecks({ emailVerified: true, methodsOffered: 1, methodCount: 1, passkey: false, twoFactor: false });
    expect(checks.map((c) => c.key)).toEqual(['emailVerified', 'passkey', 'twoFactor']);
    expect(securityLevel(checks)).toEqual({ score: 1, max: 3, level: 'medium' });
  });

  it('accepts the delete confirmation word in both spellings', () => {
    expect(deleteConfirmWord('vi')).toBe('XOÁ');
    expect(deleteConfirmWord('en')).toBe('DELETE');
    expect(matchesDeleteConfirmation('XOÁ', 'vi')).toBe(true);
    expect(matchesDeleteConfirmation(' xóa ', 'vi')).toBe(true);
    // Decomposed input (O + combining acute) as some keyboards produce it.
    expect(matchesDeleteConfirmation('XÓA', 'vi')).toBe(true);
    expect(matchesDeleteConfirmation('xoa', 'vi')).toBe(true);
    expect(matchesDeleteConfirmation('XO', 'vi')).toBe(false);
    expect(matchesDeleteConfirmation('delete', 'en')).toBe(true);
    expect(matchesDeleteConfirmation('XOÁ', 'en')).toBe(false);
    expect(matchesDeleteConfirmation('', 'en')).toBe(false);
  });
});

describe('export file', () => {
  const sample = {
    format: 'aurafit-export',
    version: 1,
    exported_at: '2026-12-10T08:00:00Z',
    links_expire_at: '2026-12-17T08:00:00Z',
    account: { id: 'u1', email: 'a@b.c' },
    data: { meal_entries: [{ id: 1 }, { id: 2 }], weigh_ins: [{ id: 3 }], friendships: [] },
    files: [{ bucket: 'meal-photos', path: 'u1/a.jpg', url: 'https://x/y', size: 10 }],
  };

  it('validates the Edge Function response and keeps unknown fields', () => {
    const parsed = ExportSchema.parse(sample);
    expect(parsed.account).toEqual({ id: 'u1', email: 'a@b.c' });
    expect(ExportSchema.safeParse({ ...sample, format: 'other' }).success).toBe(false);
  });

  it('summarises and serialises the export', () => {
    const parsed = ExportSchema.parse(sample);
    expect(summarizeExport(parsed)).toEqual({ tables: 2, rows: 3, files: 1 });
    const text = exportFileContents(parsed);
    expect(text.endsWith('\n')).toBe(true);
    expect(JSON.parse(text)).toEqual(sample);
  });

  it('names the file after the local date', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 59))).toBe('aurafit-data-2026-01-05.json');
  });
});

describe('format', () => {
  const now = new Date(2026, 11, 10, 12, 0);

  it('says today / yesterday / date', () => {
    expect(whenParts(new Date(2026, 11, 10, 8, 5).toISOString(), 'vi', now)).toMatchObject({ day: 'today', time: '08:05' });
    expect(whenParts(new Date(2026, 11, 9, 23, 41).toISOString(), 'en', now)).toMatchObject({
      day: 'yesterday',
      time: '23:41',
    });
    const older = whenParts(new Date(2026, 11, 1, 7, 0).toISOString(), 'vi', now);
    expect(older.day).toBe('date');
    expect(older.date).toBe('01/12');
    expect(whenParts(new Date(2026, 11, 1, 7, 0).toISOString(), 'en', now).date).toBe('Dec 1');
    expect(whenParts(new Date(2025, 4, 3, 7, 0).toISOString(), 'vi', now).date).toContain('2025');
  });

  it('formats full dates per language', () => {
    expect(formatDate(new Date(2026, 9, 2), 'vi')).toBe('02/10/2026');
    expect(formatDate(new Date(2026, 9, 2), 'en')).toBe('Oct 2, 2026');
  });
});

describe('sessionIdFromAccessToken', () => {
  const b64url = (o: object) =>
    btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

  it('reads the session_id claim', () => {
    const token = `${b64url({ alg: 'HS256' })}.${b64url({ sub: 'u', session_id: '6f1c2a4e-1111-4222-8333-944455556666' })}.sig`;
    expect(sessionIdFromAccessToken(token)).toBe('6f1c2a4e-1111-4222-8333-944455556666');
  });

  it('returns null for anything else', () => {
    expect(sessionIdFromAccessToken(undefined)).toBeNull();
    expect(sessionIdFromAccessToken('not-a-jwt')).toBeNull();
    expect(sessionIdFromAccessToken('a.%%%.c')).toBeNull();
    expect(sessionIdFromAccessToken(`x.${b64url({ sub: 'u' })}.y`)).toBeNull();
  });
});
