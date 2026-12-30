import { base64UrlToBytes, bytesToBase64Url, pushRoute, registrationOf, timerLink, toBase64Url } from '../pushLogic';

describe('base64url helpers', () => {
  it('normalises base64 to unpadded base64url', () => {
    expect(toBase64Url(' ab+/cd== ')).toBe('ab-_cd');
    expect(toBase64Url('ab-_cd')).toBe('ab-_cd');
  });
  it('round-trips bytes', () => {
    const bytes = new Uint8Array([4, 0, 255, 254, 62, 63, 1]);
    expect(base64UrlToBytes(bytesToBase64Url(bytes))).toEqual(bytes);
    expect(bytesToBase64Url(bytes)).not.toMatch(/[+/=]/);
  });
  it('decodes a 65-byte VAPID public key', () => {
    const key = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';
    const bytes = base64UrlToBytes(key);
    expect(bytes.length).toBe(65);
    expect(bytes[0]).toBe(4);
    expect(bytesToBase64Url(bytes)).toBe(key);
  });
});

describe('registrationOf', () => {
  it('reads a subscription and strips padding from the keys', () => {
    expect(registrationOf({ endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'AB+/CD==', auth: 'xy_z' } })).toEqual({
      endpoint: 'https://web.push.apple.com/abc',
      p256dh: 'AB-_CD',
      auth: 'xy_z',
    });
  });
  it('is null when a part is missing', () => {
    expect(registrationOf(null)).toBeNull();
    expect(registrationOf({ endpoint: 'https://x', keys: { p256dh: 'a' } })).toBeNull();
    expect(registrationOf({ keys: { p256dh: 'a', auth: 'b' } })).toBeNull();
  });
});

describe('pushRoute', () => {
  it('lets a push open the routes notifications link to', () => {
    for (const path of ['/', '/today', '/me', '/plan', '/plan/meeting', '/notes', '/calendar', '/friends', '/food/add', '/coach/quests', '/progress/weight', '/notifications', '/notifications/settings', '/tasks/focus']) {
      expect(pushRoute(path)).toBe(path);
    }
    expect(pushRoute('/tasks/focus?taskId=abc&title=%C4%90%E1%BB%8Dc')).toBe('/tasks/focus?taskId=abc&title=%C4%90%E1%BB%8Dc');
    expect(pushRoute('/workout/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10')).toBe('/workout/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10');
    expect(pushRoute('/workout/summary/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10')).toBe('/workout/summary/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10');
    expect(pushRoute('/notifications/')).toBe('/notifications/');
  });
  it('refuses unknown routes, other sites and non-strings', () => {
    expect(pushRoute('/admin')).toBeNull();
    expect(pushRoute('/settings/account')).toBeNull();
    expect(pushRoute('//evil.test/today')).toBeNull();
    expect(pushRoute('https://evil.test/today')).toBeNull();
    expect(pushRoute('today')).toBeNull();
    expect(pushRoute('/workout/a/b')).toBeNull();
    expect(pushRoute(42)).toBeNull();
    expect(pushRoute(undefined)).toBeNull();
    expect(pushRoute(`/today?x=${'y'.repeat(400)}`)).toBeNull();
  });
});

describe('timerLink', () => {
  it('keeps the current screen with its query when the database accepts it', () => {
    expect(timerLink('/workout/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10', '')).toBe('/workout/3f1c2c1e-6c3b-4a55-9a51-0f6b0a6a2f10');
    expect(timerLink('/tasks/focus', '?taskId=abc&target=4')).toBe('/tasks/focus?taskId=abc&target=4');
  });
  it('drops a query that is too long or has characters the column refuses', () => {
    expect(timerLink('/tasks/focus', `?title=${'a'.repeat(250)}`)).toBe('/tasks/focus');
    expect(timerLink('/tasks/focus', '?title=a b')).toBe('/tasks/focus');
    expect(timerLink('/tasks/focus', "?title=it's")).toBe('/tasks/focus');
  });
  it('is null on a screen a push may not open', () => {
    expect(timerLink('/settings', '')).toBeNull();
  });
});
