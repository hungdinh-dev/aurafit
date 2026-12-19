/// <reference lib="dom" />
/**
 * Web Push without dependencies (NTF-03): message encryption (RFC 8291, `aes128gcm` content coding
 * of RFC 8188) and VAPID (RFC 8292), on Web Crypto only – the same code runs in Supabase Edge
 * Functions (Deno) and in the tests (Node).
 *
 * Not exported from the package index on purpose: only Edge Functions import it
 * (`packages/core/src/webpush/index.ts`), so it stays out of the app bundle.
 * No I/O here: `buildPushRequest` returns what to `fetch`; the caller sends it.
 */

// ---------------------------------------------------------------------------------------------
// base64url
// ---------------------------------------------------------------------------------------------

export function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Accepts base64url and plain base64 (some browsers hand out padded keys). Throws on bad input. */
export function base64UrlDecode(value: string): Uint8Array {
  const clean = value.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  if (!/^[A-Za-z0-9+/]*$/.test(clean) || clean.length % 4 === 1) throw new Error('webpush: invalid base64url');
  const binary = atob(clean + '='.repeat((4 - (clean.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

const utf8 = new TextEncoder();

function concat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/** Web Crypto wants an ArrayBuffer-backed view; this also detaches the value from its source. */
function buf(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.length);
  copy.set(bytes);
  return copy.buffer;
}

// ---------------------------------------------------------------------------------------------
// Subscription
// ---------------------------------------------------------------------------------------------

/** What the browser's `PushSubscription.toJSON()` gives (keys in base64url). */
export interface PushTarget {
  endpoint: string;
  /** The user agent's P-256 public key, uncompressed (65 bytes). */
  p256dh: string;
  /** Authentication secret (16 bytes). */
  auth: string;
}

/**
 * Push services we are willing to POST to. A subscription comes from the client, so without this
 * list the server could be pointed at any URL (SSRF). Same list as `private.is_push_endpoint` in
 * supabase/migrations/20261219000000_web_push.sql.
 */
const PUSH_HOSTS = [
  /^web\.push\.apple\.com$/,
  /^[a-z0-9-]+\.push\.apple\.com$/,
  /^fcm\.googleapis\.com$/,
  /^[a-z0-9-]+\.push\.services\.mozilla\.com$/,
  /^[a-z0-9-]+\.notify\.windows\.com$/,
];

export function isPushEndpoint(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username !== '' || url.password !== '' || (url.port !== '' && url.port !== '443')) return false;
  return PUSH_HOSTS.some((host) => host.test(url.hostname));
}

// ---------------------------------------------------------------------------------------------
// VAPID (RFC 8292)
// ---------------------------------------------------------------------------------------------

export interface VapidKeys {
  /** Uncompressed P-256 public key in base64url (65 bytes) – the browser's `applicationServerKey`. */
  publicKey: string;
  /** ECDSA P-256 signing key. */
  privateKey: CryptoKey;
  /** `mailto:` address or `https:` URL of the sender (push services reject anything else). */
  subject: string;
}

/**
 * Imports a VAPID key pair in the usual text form (what `web-push generate-vapid-keys` and
 * supabase/scripts/generate-vapid-keys.mjs print): public = 65-byte point, private = 32-byte
 * scalar, both base64url.
 */
export async function importVapidKeys(publicKey: string, privateKey: string, subject: string): Promise<VapidKeys> {
  const pub = base64UrlDecode(publicKey);
  const d = base64UrlDecode(privateKey);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error('webpush: VAPID public key must be a 65-byte uncompressed P-256 point');
  if (d.length !== 32) throw new Error('webpush: VAPID private key must be 32 bytes');
  const cleanSubject = subject.trim();
  if (!/^mailto:[^\s@<>]+@[^\s@<>]+$/.test(cleanSubject) && !/^https:\/\/[^\s]+$/.test(cleanSubject)) {
    throw new Error('webpush: VAPID subject must be "mailto:name@host" or an https URL');
  }
  const key = await crypto.subtle.importKey(
    'jwk',
    {
      kty: 'EC',
      crv: 'P-256',
      x: base64UrlEncode(pub.subarray(1, 33)),
      y: base64UrlEncode(pub.subarray(33, 65)),
      d: base64UrlEncode(d),
      ext: false,
    },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  return { publicKey: base64UrlEncode(pub), privateKey: key, subject: cleanSubject };
}

/** Tokens live 12 hours: push services refuse more than 24, and clocks drift. */
export const VAPID_TOKEN_TTL_SEC = 12 * 3600;

/** `Authorization` header value for one push service origin (`aud`). */
export async function vapidAuthorization(vapid: VapidKeys, endpoint: string, nowMs: number = Date.now()): Promise<string> {
  const header = { typ: 'JWT', alg: 'ES256' };
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + VAPID_TOKEN_TTL_SEC, sub: vapid.subject };
  const unsigned = `${base64UrlEncode(utf8.encode(JSON.stringify(header)))}.${base64UrlEncode(utf8.encode(JSON.stringify(claims)))}`;
  // Web Crypto returns the raw r || s form, which is exactly the JWS ES256 signature.
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.privateKey, buf(utf8.encode(unsigned)));
  return `vapid t=${unsigned}.${base64UrlEncode(new Uint8Array(signature))}, k=${vapid.publicKey}`;
}

// ---------------------------------------------------------------------------------------------
// Message encryption (RFC 8291)
// ---------------------------------------------------------------------------------------------

/** One record: push services accept up to 4096 bytes of body; the header takes 86, the tag 16. */
export const MAX_PLAINTEXT_BYTES = 3993;
const RECORD_SIZE = 4096;

async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, length: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', buf(ikm), 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: buf(salt), info: buf(info) }, key, length * 8);
  return new Uint8Array(bits);
}

export interface EncryptOptions {
  /** 16 random bytes. Tests only: a fixed value makes the output reproducible. */
  salt?: Uint8Array;
  /** The sender's one-time ECDH key pair. Tests only. */
  senderKeys?: CryptoKeyPair;
}

/**
 * Encrypts `plaintext` for one subscription. Returns the whole request body:
 * salt (16) | record size (4) | key id length (1) | sender public key (65) | ciphertext.
 */
export async function encryptPushMessage(plaintext: Uint8Array, target: Pick<PushTarget, 'p256dh' | 'auth'>, options: EncryptOptions = {}): Promise<Uint8Array> {
  if (plaintext.length > MAX_PLAINTEXT_BYTES) throw new Error(`webpush: payload too large (${plaintext.length} > ${MAX_PLAINTEXT_BYTES} bytes)`);
  const uaPublic = base64UrlDecode(target.p256dh);
  const authSecret = base64UrlDecode(target.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error('webpush: p256dh must be a 65-byte uncompressed P-256 point');
  if (authSecret.length !== 16) throw new Error('webpush: auth secret must be 16 bytes');

  const salt = options.salt ?? crypto.getRandomValues(new Uint8Array(16));
  if (salt.length !== 16) throw new Error('webpush: salt must be 16 bytes');
  const sender = options.senderKeys ?? (await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']));
  const senderPublic = new Uint8Array(await crypto.subtle.exportKey('raw', sender.publicKey));

  const uaKey = await crypto.subtle.importKey('raw', buf(uaPublic), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, sender.privateKey, 256));

  // RFC 8291 §3.4: mix the auth secret and both public keys into the input keying material.
  const keyInfo = concat(utf8.encode('WebPush: info\0'), uaPublic, senderPublic);
  const ikm = await hkdf(authSecret, shared, keyInfo, 32);
  // RFC 8188 §2.2 / §2.3: content-encryption key and nonce (record sequence number 0).
  const cek = await hkdf(salt, ikm, utf8.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, utf8.encode('Content-Encoding: nonce\0'), 12);

  // A single, last record: the data followed by the 0x02 delimiter (no extra padding).
  const record = concat(plaintext, new Uint8Array([2]));
  const aesKey = await crypto.subtle.importKey('raw', buf(cek), 'AES-GCM', false, ['encrypt']);
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(nonce), tagLength: 128 }, aesKey, buf(record)));

  const header = new Uint8Array(16 + 4 + 1 + senderPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE, false);
  header[20] = senderPublic.length;
  header.set(senderPublic, 21);
  return concat(header, ciphertext);
}

// ---------------------------------------------------------------------------------------------
// Request
// ---------------------------------------------------------------------------------------------

export type PushUrgency = 'very-low' | 'low' | 'normal' | 'high';

export interface PushRequestOptions {
  /** Seconds the push service keeps the message for an offline device. */
  ttlSec: number;
  urgency?: PushUrgency;
  /** Replaces an undelivered message with the same topic (≤ 32 base64url characters). */
  topic?: string;
  nowMs?: number;
}

export interface PushRequest {
  url: string;
  method: 'POST';
  headers: Record<string, string>;
  body: Uint8Array;
}

/** Everything needed to `fetch` one push message. `payload` is the plaintext (JSON for us). */
export async function buildPushRequest(target: PushTarget, payload: string, vapid: VapidKeys, options: PushRequestOptions): Promise<PushRequest> {
  if (!isPushEndpoint(target.endpoint)) throw new Error('webpush: endpoint is not a known push service');
  const body = await encryptPushMessage(utf8.encode(payload), target);
  const headers: Record<string, string> = {
    Authorization: await vapidAuthorization(vapid, target.endpoint, options.nowMs),
    'Content-Encoding': 'aes128gcm',
    'Content-Type': 'application/octet-stream',
    TTL: String(Math.max(0, Math.round(options.ttlSec))),
    Urgency: options.urgency ?? 'normal',
  };
  if (options.topic && /^[A-Za-z0-9_-]{1,32}$/.test(options.topic)) headers.Topic = options.topic;
  return { url: target.endpoint, method: 'POST', headers, body };
}

/** What a push service's answer means for the subscription. */
export type PushOutcome =
  /** Accepted (201 / 200 / 202 / 204). */
  | 'sent'
  /** 404 / 410: the subscription is gone for good – delete it. */
  | 'gone'
  /** 429 / 5xx / network error: try again later. */
  | 'retry'
  /** 400 / 401 / 403 / 413 …: our request is wrong (keys, token, size) – do not retry as is. */
  | 'rejected';

export function pushOutcome(status: number): PushOutcome {
  if (status >= 200 && status < 300) return 'sent';
  if (status === 404 || status === 410) return 'gone';
  if (status === 429 || status >= 500) return 'retry';
  return 'rejected';
}
