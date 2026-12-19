/// <reference lib="dom" />
import {
  MAX_PLAINTEXT_BYTES,
  base64UrlDecode,
  base64UrlEncode,
  buildPushRequest,
  encryptPushMessage,
  importVapidKeys,
  isPushEndpoint,
  pushOutcome,
  vapidAuthorization,
} from './index';

const utf8 = new TextEncoder();
const ab = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
};

/** P-256 key pair from the raw text form (public point + private scalar, base64url). */
async function ecdhPair(publicKey: string, privateKey: string): Promise<CryptoKeyPair> {
  const pub = base64UrlDecode(publicKey);
  const jwk = { kty: 'EC', crv: 'P-256', x: base64UrlEncode(pub.subarray(1, 33)), y: base64UrlEncode(pub.subarray(33, 65)) };
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
  return {
    publicKey: await crypto.subtle.importKey('jwk', jwk, algorithm, true, []),
    privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: privateKey }, algorithm, true, ['deriveBits']),
  };
}

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', ab(ikm), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: ab(salt), info: ab(info) }, key, length * 8));
}

/** The receiving side (what a browser does), written from RFC 8291 §3.3–3.4 with the UA's private key. */
async function decrypt(body: Uint8Array, ua: CryptoKeyPair, auth: string): Promise<string> {
  const salt = body.subarray(0, 16);
  const recordSize = new DataView(body.buffer, body.byteOffset).getUint32(16, false);
  const idLength = body[20]!;
  const senderPublic = body.subarray(21, 21 + idLength);
  const ciphertext = body.subarray(21 + idLength);
  expect(recordSize).toBe(4096);
  expect(idLength).toBe(65);
  expect(ciphertext.length).toBeLessThanOrEqual(recordSize);

  const senderKey = await crypto.subtle.importKey('raw', ab(senderPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: senderKey }, ua.privateKey, 256));
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey));
  const info = new Uint8Array([...utf8.encode('WebPush: info\0'), ...uaPublic, ...senderPublic]);
  const ikm = await hkdf(base64UrlDecode(auth), shared, info, 32);
  const cek = await hkdf(salt, ikm, utf8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, utf8.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', ab(cek), 'AES-GCM', false, ['decrypt']);
  const record = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: ab(nonce), tagLength: 128 }, key, ab(ciphertext)));
  // Strip the padding: zeros back to the 0x02 "last record" delimiter.
  let end = record.length - 1;
  while (end >= 0 && record[end] === 0) end--;
  expect(record[end]).toBe(2);
  return new TextDecoder().decode(record.subarray(0, end));
}

// RFC 8291, Appendix A ("Intermediate Values for Encryption").
const RFC = {
  plaintext: 'When I grow up, I want to be a watermelon',
  senderPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  senderPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

describe('base64url', () => {
  it('round-trips and accepts padded base64', () => {
    const bytes = new Uint8Array([0, 250, 251, 252, 253, 254, 255, 62, 63]);
    expect(base64UrlDecode(base64UrlEncode(bytes))).toEqual(bytes);
    expect(base64UrlEncode(bytes)).not.toMatch(/[+/=]/);
    expect(base64UrlDecode('AQI=')).toEqual(new Uint8Array([1, 2]));
    expect(base64UrlDecode('+/8')).toEqual(base64UrlDecode('-_8'));
  });
  it('rejects text that is not base64', () => {
    expect(() => base64UrlDecode('not base64!')).toThrow();
    expect(() => base64UrlDecode('A')).toThrow();
  });
});

describe('encryptPushMessage', () => {
  it('reproduces the RFC 8291 example byte for byte', async () => {
    const body = await encryptPushMessage(
      utf8.encode(RFC.plaintext),
      { p256dh: RFC.uaPublic, auth: RFC.auth },
      { salt: base64UrlDecode(RFC.salt), senderKeys: await ecdhPair(RFC.senderPublic, RFC.senderPrivate) },
    );
    expect(base64UrlEncode(body)).toBe(RFC.body);
  });

  it('produces a body the subscriber can decrypt, with fresh keys and salt each time', async () => {
    const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const p256dh = base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey)));
    const auth = base64UrlEncode(crypto.getRandomValues(new Uint8Array(16)));
    const message = JSON.stringify({ web_push: 8030, notification: { title: 'Bữa trưa đâu rồi?', navigate: 'https://example.test/food/add' } });

    const first = await encryptPushMessage(utf8.encode(message), { p256dh, auth });
    const second = await encryptPushMessage(utf8.encode(message), { p256dh, auth });
    expect(await decrypt(first, ua, auth)).toBe(message);
    expect(await decrypt(second, ua, auth)).toBe(message);
    expect(base64UrlEncode(first)).not.toBe(base64UrlEncode(second));
    // header 86 + data + delimiter 1 + tag 16
    expect(first.length).toBe(86 + utf8.encode(message).length + 17);
  });

  it('keeps the whole request within 4096 bytes and refuses more', async () => {
    const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
    const target = {
      p256dh: base64UrlEncode(new Uint8Array(await crypto.subtle.exportKey('raw', ua.publicKey))),
      auth: base64UrlEncode(new Uint8Array(16)),
    };
    const largest = await encryptPushMessage(new Uint8Array(MAX_PLAINTEXT_BYTES), target);
    expect(largest.length).toBe(4096);
    await expect(encryptPushMessage(new Uint8Array(MAX_PLAINTEXT_BYTES + 1), target)).rejects.toThrow(/too large/);
  });

  it('rejects malformed subscription keys', async () => {
    await expect(encryptPushMessage(utf8.encode('x'), { p256dh: 'AAAA', auth: RFC.auth })).rejects.toThrow(/p256dh/);
    await expect(encryptPushMessage(utf8.encode('x'), { p256dh: RFC.uaPublic, auth: 'AAAA' })).rejects.toThrow(/auth/);
  });
});

describe('VAPID', () => {
  // A throwaway pair in the text form of `web-push generate-vapid-keys` (the RFC's sender keys).
  const publicKey = RFC.senderPublic;
  const privateKey = RFC.senderPrivate;

  it('signs a token the public key verifies, bound to the push service origin', async () => {
    const vapid = await importVapidKeys(publicKey, privateKey, 'mailto:push@example.test');
    const now = Date.UTC(2026, 11, 19, 8, 0, 0);
    const header = await vapidAuthorization(vapid, 'https://web.push.apple.com/QGuQyavXutnMH9', now);
    const match = /^vapid t=([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+), k=([A-Za-z0-9_-]+)$/.exec(header);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match!;
    expect(k).toBe(publicKey);
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(head!)))).toEqual({ typ: 'JWT', alg: 'ES256' });
    expect(JSON.parse(new TextDecoder().decode(base64UrlDecode(claims!)))).toEqual({
      aud: 'https://web.push.apple.com',
      exp: now / 1000 + 12 * 3600,
      sub: 'mailto:push@example.test',
    });

    const pub = base64UrlDecode(publicKey);
    const verifyKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'EC', crv: 'P-256', x: base64UrlEncode(pub.subarray(1, 33)), y: base64UrlEncode(pub.subarray(33, 65)) },
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify'],
    );
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      verifyKey,
      ab(base64UrlDecode(signature!)),
      ab(utf8.encode(`${head}.${claims}`)),
    );
    expect(ok).toBe(true);
    expect(base64UrlDecode(signature!).length).toBe(64);
  });

  it('refuses keys and subjects a push service would reject', async () => {
    await expect(importVapidKeys(publicKey, privateKey, 'push@example.test')).rejects.toThrow(/subject/);
    await expect(importVapidKeys(publicKey, privateKey, 'mailto: push@example.test')).rejects.toThrow(/subject/);
    await expect(importVapidKeys(publicKey, privateKey, 'mailto:<push@example.test>')).rejects.toThrow(/subject/);
    await expect(importVapidKeys(privateKey, privateKey, 'mailto:push@example.test')).rejects.toThrow(/public key/);
    await expect(importVapidKeys(publicKey, publicKey, 'mailto:push@example.test')).rejects.toThrow(/private key/);
    await expect(importVapidKeys(publicKey, privateKey, ' https://example.test/contact ')).resolves.toMatchObject({ subject: 'https://example.test/contact' });
  });
});

describe('isPushEndpoint', () => {
  it('accepts the push services of Apple, Google, Mozilla and Microsoft', () => {
    expect(isPushEndpoint('https://web.push.apple.com/QGuQyavXutnMH9')).toBe(true);
    expect(isPushEndpoint('https://api.push.apple.com/3/device/abc')).toBe(true);
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc:def')).toBe(true);
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/abc')).toBe(true);
    expect(isPushEndpoint('https://wns2-sg2p.notify.windows.com/w/?token=abc')).toBe(true);
  });
  it('refuses anything else (the server must not be pointed at arbitrary URLs)', () => {
    expect(isPushEndpoint('http://web.push.apple.com/x')).toBe(false);
    expect(isPushEndpoint('https://web.push.apple.com.evil.test/x')).toBe(false);
    expect(isPushEndpoint('https://evil.test/web.push.apple.com')).toBe(false);
    expect(isPushEndpoint('https://user@fcm.googleapis.com/x')).toBe(false);
    expect(isPushEndpoint('https://fcm.googleapis.com:8443/x')).toBe(false);
    expect(isPushEndpoint('https://localhost/x')).toBe(false);
    expect(isPushEndpoint('https://169.254.169.254/latest')).toBe(false);
    expect(isPushEndpoint('not a url')).toBe(false);
  });
});

describe('buildPushRequest', () => {
  it('builds an encrypted POST with VAPID, TTL, urgency and a valid topic', async () => {
    const vapid = await importVapidKeys(RFC.senderPublic, RFC.senderPrivate, 'mailto:push@example.test');
    const ua = await ecdhPair(RFC.uaPublic, RFC.uaPrivate);
    const target = { endpoint: 'https://web.push.apple.com/abc', p256dh: RFC.uaPublic, auth: RFC.auth };
    const request = await buildPushRequest(target, '{"web_push":8030}', vapid, { ttlSec: 3600.4, urgency: 'high', topic: 'rest_done' });
    expect(request.url).toBe(target.endpoint);
    expect(request.method).toBe('POST');
    expect(request.headers).toMatchObject({
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: '3600',
      Urgency: 'high',
      Topic: 'rest_done',
    });
    expect(request.headers.Authorization).toMatch(/^vapid t=.+, k=.+$/);
    expect(await decrypt(request.body, ua, RFC.auth)).toBe('{"web_push":8030}');

    const plain = await buildPushRequest(target, '{}', vapid, { ttlSec: 60, topic: 'has spaces and is far too long for a topic header' });
    expect(plain.headers.Topic).toBeUndefined();
    expect(plain.headers.Urgency).toBe('normal');
  });

  it('never builds a request for an unknown host', async () => {
    const vapid = await importVapidKeys(RFC.senderPublic, RFC.senderPrivate, 'mailto:push@example.test');
    await expect(
      buildPushRequest({ endpoint: 'https://evil.test/push', p256dh: RFC.uaPublic, auth: RFC.auth }, '{}', vapid, { ttlSec: 60 }),
    ).rejects.toThrow(/known push service/);
  });
});

describe('pushOutcome', () => {
  it('maps push service answers to what to do with the subscription', () => {
    expect([200, 201, 202, 204].map(pushOutcome)).toEqual(['sent', 'sent', 'sent', 'sent']);
    expect([404, 410].map(pushOutcome)).toEqual(['gone', 'gone']);
    expect([429, 500, 502, 503].map(pushOutcome)).toEqual(['retry', 'retry', 'retry', 'retry']);
    expect([400, 401, 403, 413].map(pushOutcome)).toEqual(['rejected', 'rejected', 'rejected', 'rejected']);
  });
});
