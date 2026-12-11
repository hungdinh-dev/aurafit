import { OTP_RESEND_SECONDS, OTP_TTL_SECONDS } from '@/lib/auth';
import { THEME_PRESETS, defaultThemeConfig } from '@/features/appConfig/theme';
import { ZodError } from '@/lib/zod';

import { parseAdminConfig } from '../api';
import { adminErrorKey, adminErrorKind, isNotAdmin, isReauthRequired } from '../errors';
import { codeState, maskEmail, rememberSentCode, usableSentCode } from '../reauth';
import { canEditConfig, canPublishConfig, parseAdminRole } from '../roles';
import { choiceOf, configFromDraft, formatRatio, normalizeHex, presetConfig, sameTheme } from '../themeEditor';

describe('admin errors', () => {
  it('maps the RPC exceptions', () => {
    const pg = (message: string, code = '42501') => ({ message, code, details: null, hint: null });
    expect(adminErrorKind(pg('reauth_required'))).toBe('reauthRequired');
    expect(isReauthRequired(pg('reauth_required'))).toBe(true);
    expect(adminErrorKind(pg('not_admin'))).toBe('notAdmin');
    expect(isNotAdmin(pg('not_admin'))).toBe(true);
    expect(adminErrorKind(pg('version_not_found', 'P0002'))).toBe('versionNotFound');
    expect(adminErrorKind(pg('Could not find the function', 'PGRST202'))).toBe('unavailable');
    expect(adminErrorKind(new TypeError('Failed to fetch'))).toBe('network');
    expect(adminErrorKind(new ZodError([]))).toBe('invalidBody');
    expect(adminErrorKind(new Error('boom'))).toBe('failed');
    expect(adminErrorKind(null)).toBe('failed');
    expect(adminErrorKey(pg('not_admin'))).toBe('errors.notAdmin');
  });
});

describe('roles', () => {
  it('parses and gates', () => {
    expect(parseAdminRole('owner')).toBe('owner');
    expect(parseAdminRole('root')).toBeNull();
    expect(parseAdminRole(null)).toBeNull();
    expect(canEditConfig('content_editor')).toBe(true);
    expect(canEditConfig('analyst')).toBe(false);
    expect(canPublishConfig('content_editor')).toBe(false);
    expect(canPublishConfig('admin')).toBe(true);
  });
});

describe('parseAdminConfig', () => {
  it('types live, draft and history; unreadable bodies become null', () => {
    const parsed = parseAdminConfig('theme', {
      live: { version: 3, body: { schema: 1, preset: 'orange', dark: { tint: '#FF9F45' }, light: { tint: '#B4530A' } }, published_at: '2026-12-11T07:20:00Z' },
      draft: { body: { nope: true }, base_version: 2, updated_at: '2026-12-11T08:00:00Z', updated_by_me: false },
      history: [
        { version: 3, note: ' Cam ', published_at: '2026-12-11T07:20:00Z', rolled_back_from: null, by: 'Lê Minh' },
        { version: 2, note: null, published_at: '2026-12-02T02:05:00Z', rolled_back_from: 1, by: '' },
      ],
    });
    expect(parsed.live?.body?.preset).toBe('orange');
    expect(parsed.draft).toEqual({ body: null, baseVersion: 2, updatedAt: '2026-12-11T08:00:00Z', updatedByMe: false });
    expect(parsed.history[0]).toMatchObject({ version: 3, note: 'Cam', by: 'Lê Minh', rolledBackFrom: null });
    expect(parsed.history[1]).toMatchObject({ note: null, by: 'Admin', rolledBackFrom: 1 });
  });

  it('accepts a never-published key', () => {
    expect(parseAdminConfig('survey', { live: null, draft: null, history: [] })).toEqual({ live: null, draft: null, history: [] });
  });
});

describe('re-auth helpers', () => {
  it('masks the email', () => {
    expect(maskEmail('hung.dev@gmail.com')).toBe('h•••v@gmail.com');
    expect(maskEmail('an@x.vn')).toBe('a•••@x.vn');
    expect(maskEmail('a@x.vn')).toBe('a•••@x.vn');
    expect(maskEmail('not-an-email')).toBe('not-an-email');
  });

  it('code state: resend countdown, expiry, wrong code', () => {
    const sentAt = 1_000_000;
    const sent = { email: 'a@b.co', sentAt };
    expect(codeState(sent, '', null, sentAt + 1000).resendIn).toBe(OTP_RESEND_SECONDS - 1);
    expect(codeState(sent, '', null, sentAt + OTP_RESEND_SECONDS * 1000).resendIn).toBe(0);
    expect(codeState(sent, '123456', '123456', sentAt + 5000).wrong).toBe(true);
    expect(codeState(sent, '123457', '123456', sentAt + 5000).wrong).toBe(false);
    const late = codeState(sent, '123456', '123456', sentAt + OTP_TTL_SECONDS * 1000);
    expect(late.expired).toBe(true);
    expect(late.wrong).toBe(false);
    expect(codeState(null, '', null, sentAt)).toEqual({ expired: false, resendIn: 0, wrong: false });
  });

  it('reuses a code sent to the same address while it is valid', () => {
    const now = 5_000_000;
    rememberSentCode({ email: 'A@b.co', sentAt: now - 1000 });
    expect(usableSentCode('a@b.co', now)).not.toBeNull();
    expect(usableSentCode('other@b.co', now)).toBeNull();
    expect(usableSentCode('a@b.co', now + OTP_TTL_SECONDS * 1000)).toBeNull();
    rememberSentCode(null);
    expect(usableSentCode('a@b.co', now)).toBeNull();
  });
});

describe('theme editor helpers', () => {
  it('normalizes hex input', () => {
    expect(normalizeHex(' 4be3a7 ')).toBe('#4BE3A7');
    expect(normalizeHex('#ff9f45')).toBe('#FF9F45');
    expect(normalizeHex('#12')).toBe('#12');
  });

  it('recognizes presets by their colors', () => {
    expect(choiceOf(defaultThemeConfig())).toBe('aurafit');
    expect(choiceOf(presetConfig('violet'))).toBe('violet');
    expect(choiceOf({ dark: { tint: '#123456' }, light: { tint: '#0B7A53' } })).toBe('custom');
    expect(THEME_PRESETS.every((p) => choiceOf(presetConfig(p.key)) === p.key)).toBe(true);
  });

  it('builds a config only from valid fields', () => {
    expect(configFromDraft({ dark: '#FF9F45', light: '#zzz' })).toBeNull();
    const c = configFromDraft({ dark: 'ff9f45', light: '#b4530a' });
    expect(c).toEqual({ schema: 1, preset: 'orange', dark: { tint: '#FF9F45' }, light: { tint: '#B4530A' } });
    expect(sameTheme(c, presetConfig('orange'))).toBe(true);
    expect(sameTheme(null, defaultThemeConfig())).toBe(true);
    expect(sameTheme(c, null)).toBe(false);
  });

  it('formats ratios per language, rounding down', () => {
    expect(formatRatio(4.86, 'vi')).toBe('4,8 : 1');
    expect(formatRatio(4.86, 'en')).toBe('4.8 : 1');
    expect(formatRatio(4.46, 'en')).toBe('4.4 : 1');
    expect(formatRatio(12, 'vi')).toBe('12,0 : 1');
  });
});
