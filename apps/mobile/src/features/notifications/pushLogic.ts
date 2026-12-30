/**
 * Pure helpers of Web Push on the client (NTF-03), unit-tested without a browser.
 * The browser side is push.web.ts; the native build has no web push (push.ts).
 */

/** What the notification settings show for this device. */
export type PushStatus =
  /** No service worker / Push API here (native app, dev server, old or embedded browser). */
  | 'unsupported'
  /** This build has no VAPID key: push is off on purpose. */
  | 'unconfigured'
  /** Supported, but this device is not registered (never enabled, switched off, or permission missing). */
  | 'off'
  | 'on';

export type EnablePushResult = 'on' | 'unsupported' | 'unconfigured' | 'denied' | 'error';
export type TestPushResult = 'sent' | 'not_registered' | 'unconfigured' | 'failed';

/** base64 or base64url → base64url without padding (what the server stores and checks). */
export function toBase64Url(value: string): string {
  return value.trim().replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function base64UrlToBytes(value: string): Uint8Array {
  const base64 = toBase64Url(value).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return toBase64Url(btoa(binary));
}

export type DeviceRegistration = { endpoint: string; p256dh: string; auth: string };

/** Reads `PushSubscription.toJSON()`; null when the browser left out a part we need. */
export function registrationOf(json: { endpoint?: string | null; keys?: Record<string, string> | null } | null | undefined): DeviceRegistration | null {
  const endpoint = json?.endpoint;
  const p256dh = json?.keys?.p256dh;
  const auth = json?.keys?.auth;
  if (!endpoint || !p256dh || !auth) return null;
  return { endpoint, p256dh: toBase64Url(p256dh), auth: toBase64Url(auth) };
}

/**
 * Routes a tapped push may open inside the app. The path comes from our own server through an
 * encrypted push, but the page still only follows routes it knows.
 */
const PUSH_ROUTES = new Set([
  '/',
  '/today',
  '/me',
  '/plan',
  '/plan/meeting',
  '/friends',
  '/food/add',
  '/coach/quests',
  '/progress/weight',
  '/notifications',
  '/notifications/settings',
  '/tasks',
  '/tasks/focus',
  '/notes',
  '/calendar',
]);
/** A session, or its review (the "still running" push). */
const WORKOUT_ROUTE = /^\/workout\/(summary\/)?[A-Za-z0-9-]{1,64}$/;

/** The path to navigate to (path + query), or null when the route is not one a push may open. */
export function pushRoute(path: unknown): string | null {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//') || path.length > 300) return null;
  const pathname = path.split(/[?#]/)[0]!.replace(/\/+$/, '') || '/';
  return PUSH_ROUTES.has(pathname) || WORKOUT_ROUTE.test(pathname) ? path : null;
}

/**
 * The route stored with a timer push (`scheduled_pushes.link`): where the user is now, so a tap
 * brings them back to the same screen. Must fit the column's check; otherwise the path alone, or
 * nothing (the server then uses the timer's default route).
 */
export function timerLink(pathname: string, search: string): string | null {
  const ok = (link: string) => /^\/[A-Za-z0-9/_?=&.%-]*$/.test(link) && link.length <= 200 && pushRoute(link) !== null;
  const full = `${pathname}${search}`;
  if (ok(full)) return full;
  return ok(pathname) ? pathname : null;
}
