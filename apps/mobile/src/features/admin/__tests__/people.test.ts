import {
  auditActionKey,
  auditDetail,
  auditTarget,
  dayAtNoon,
  feedbackCount,
  isDraftDirty,
  providerLabel,
  shortValue,
  signInDevice,
  signInMethodLabel,
} from '../people';

const ID = '1f2e3d4c-5b6a-4789-90ab-cdef0123a1b2';

describe('feedback', () => {
  const counts = { new: 2, in_progress: 1, done: 4 };

  it('counts each filter', () => {
    expect(feedbackCount('open', counts)).toBe(3);
    expect(feedbackCount('all', counts)).toBe(7);
    expect(feedbackCount('done', counts)).toBe(4);
  });

  it('is dirty only when status or trimmed note differ', () => {
    const saved = { status: 'new', note: null } as const;
    expect(isDraftDirty({ status: 'new', note: '  ' }, saved)).toBe(false);
    expect(isDraftDirty({ status: 'new', note: 'x' }, saved)).toBe(true);
    expect(isDraftDirty({ status: 'done', note: '' }, saved)).toBe(true);
  });
});

describe('labels', () => {
  it('keeps a calendar day', () => {
    expect(new Date(dayAtNoon('2026-12-29')).getDate()).toBe(29);
  });

  it('names providers and methods, unknown ones as sent', () => {
    expect(providerLabel('google', 'E-mail')).toBe('Google');
    expect(providerLabel('email', 'E-mail')).toBe('E-mail');
    expect(providerLabel('github', 'E-mail')).toBe('github');
    const labels = { email: 'E-mail', unknown: '?' };
    expect(signInMethodLabel('oauth', labels)).toBe('Google');
    expect(signInMethodLabel('otp', labels)).toBe('E-mail');
    expect(signInMethodLabel('magiclink', labels)).toBe('E-mail');
    expect(signInMethodLabel('password', labels)).toBe('password');
    expect(signInMethodLabel(null, labels)).toBe('?');
  });

  it('reads the device from the user agent', () => {
    const labels = { app: 'App', unknown: '?' };
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Safari/604.1';
    expect(signInDevice(ua, labels)).toBe('iPhone · Safari');
    expect(signInDevice(null, labels)).toBe('?');
  });
});

describe('audit log', () => {
  it('knows the actions of the migrations', () => {
    expect(auditActionKey('config.publish')).toBe('publish');
    expect(auditActionKey('users.search')).toBe('userSearch');
    expect(auditActionKey('config.unknown')).toBeNull();
    expect(auditActionKey('toString')).toBeNull();
  });

  it('cuts long ids and texts', () => {
    expect(shortValue(ID)).toBe('1f2e3d4c…');
    expect(shortValue('a'.repeat(50))).toHaveLength(41);
  });

  it('names the target', () => {
    expect(auditTarget('config.publish', 'survey')).toEqual({ config: 'survey' });
    expect(auditTarget('config.publish', 'training')).toEqual({ config: 'training' });
    expect(auditTarget('users.search', ID)).toEqual({ text: 'u_a1b2' });
    expect(auditTarget('feedback.update', ID)).toEqual({ text: '1f2e3d4c…' });
    expect(auditTarget('users.search', null)).toBeNull();
  });

  it('writes the detail as key: value', () => {
    expect(auditDetail({ status: 'done', note_changed: false })).toBe('status: done · note_changed: false');
    expect(auditDetail({ version: 3, note: null })).toBe('version: 3');
    expect(auditDetail(null)).toBe('');
    const words = (key: string, value: string) => (key === 'version' ? `v${value}` : key === 'note_changed' ? '' : undefined);
    expect(auditDetail({ version: 3, note_changed: false, other: 1 }, words)).toBe('v3 · other: 1');
  });
});
