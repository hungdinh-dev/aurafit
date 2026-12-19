/**
 * Web Push (NTF-03) – web build. Same exports as the native no-op in push.ts.
 *
 * - `enablePush` (after the permission prompt, or the switch in the notification settings):
 *   subscribes with the server's public VAPID key and registers the device
 *   (`register_push_subscription`: endpoint, keys, this origin).
 * - `syncPush` on every app start / sign-in while push is on: iOS can drop a subscription silently
 *   (app removed, data cleared), and a device belongs to whoever is signed in on it now.
 * - `disablePush`: the switch (remembered on this device) and sign-out (not remembered – the next
 *   sign-in registers again). Unsubscribing also works offline; the server then gets 410 and
 *   deletes the row.
 * - iPhone / iPad: only a Home Screen app has a service worker with `pushManager`; a Safari tab
 *   reports `unsupported` and the permission screen sends people to the install guide first.
 * - The service worker only runs in production builds (features/pwa/serviceWorker.web.ts), so the
 *   dev server reports `unsupported` as well.
 */
import { getBrowserInfo } from '@/features/pwa/environment';
import { env } from '@/lib/env';
import { kv } from '@/lib/storage';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

import type { PushClientHandlers } from './push';
import {
  base64UrlToBytes,
  bytesToBase64Url,
  pushRoute,
  registrationOf,
  type EnablePushResult,
  type PushStatus,
  type TestPushResult,
} from './pushLogic';

/** '1' = the user switched push off on this device: do not register it again by ourselves. */
const OPT_OUT_KEY = 'aurafit.push.optOut';
/** '1' = this device is registered (read synchronously by the timers). */
const ACTIVE_KEY = 'aurafit.push.active';
const READY_TIMEOUT_MS = 5000;

function supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator &&
    typeof PushManager !== 'undefined' &&
    typeof Notification !== 'undefined' &&
    window.isSecureContext
  );
}

/** The active registration, or null (no worker in dev, private mode, browsers that stub it). */
async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!supported()) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration('/');
    if (!existing) return null;
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => setTimeout(() => resolve(null), READY_TIMEOUT_MS)),
    ]);
    return ready?.pushManager ? ready : null;
  } catch {
    return null;
  }
}

function setActive(on: boolean) {
  kv.setBoolean(ACTIVE_KEY, on);
}

export function isPushActive(): boolean {
  return kv.getBoolean(ACTIVE_KEY);
}

export async function getPushStatus(): Promise<PushStatus> {
  if (!env.vapidPublicKey) return supported() ? 'unconfigured' : 'unsupported';
  const reg = await activeRegistration();
  if (!reg) return 'unsupported';
  if (Notification.permission !== 'granted' || kv.getBoolean(OPT_OUT_KEY)) {
    setActive(false);
    return 'off';
  }
  try {
    const sub = await reg.pushManager.getSubscription();
    setActive(!!sub);
    return sub ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

/** A subscription made with another server key can never receive our pushes. */
function sameServerKey(sub: PushSubscription, key: string): boolean {
  const current = sub.options?.applicationServerKey;
  if (!current) return true; // browsers that do not expose it: assume it is ours
  return bytesToBase64Url(new Uint8Array(current)) === key;
}

async function register(sub: PushSubscription): Promise<boolean> {
  const device = registrationOf(sub.toJSON());
  if (!device || !isSupabaseConfigured) return false;
  const os = getBrowserInfo().os;
  const { error } = await supabase.rpc('register_push_subscription', {
    p_endpoint: device.endpoint,
    p_p256dh: device.p256dh,
    p_auth: device.auth,
    p_origin: window.location.origin,
    p_platform: os,
    p_user_agent: navigator.userAgent.slice(0, 300),
  });
  return !error;
}

export async function enablePush(): Promise<EnablePushResult> {
  const key = env.vapidPublicKey;
  if (!key) return supported() ? 'unconfigured' : 'unsupported';
  const reg = await activeRegistration();
  if (!reg) return 'unsupported';
  if (Notification.permission !== 'granted') return 'denied';
  try {
    let sub = await reg.pushManager.getSubscription();
    if (sub && !sameServerKey(sub, key)) {
      await sub.unsubscribe();
      sub = null;
    }
    // Copied into a fresh ArrayBuffer: the Push API wants an ArrayBuffer-backed key.
    const serverKey = new Uint8Array(base64UrlToBytes(key)).buffer;
    sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });
    if (!(await register(sub))) {
      setActive(false);
      return 'error';
    }
    kv.remove(OPT_OUT_KEY);
    setActive(true);
    return 'on';
  } catch {
    setActive(false);
    // Safari throws NotAllowedError when the permission was taken back in Settings meanwhile.
    return Notification.permission === 'granted' ? 'error' : 'denied';
  }
}

let syncedFor: string | null = null;

export async function syncPush(userId: string | null): Promise<void> {
  if (!userId) {
    syncedFor = null;
    return;
  }
  if (syncedFor === userId) return;
  if (!env.vapidPublicKey || !supported() || Notification.permission !== 'granted' || kv.getBoolean(OPT_OUT_KEY)) return;
  syncedFor = userId;
  const result = await enablePush();
  // Offline or the server said no: try again at the next start, not in a loop.
  if (result !== 'on' && syncedFor === userId) syncedFor = null;
}

export async function disablePush({ remember }: { remember: boolean }): Promise<void> {
  if (remember) kv.setBoolean(OPT_OUT_KEY, true);
  setActive(false);
  syncedFor = null;
  const reg = await activeRegistration();
  if (!reg) return;
  try {
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    if (isSupabaseConfigured) {
      // Best effort: without it the row disappears at the first 410 from the push service.
      await supabase.rpc('unregister_push_subscription', { p_endpoint: sub.endpoint }).then(
        () => {},
        () => {},
      );
    }
    await sub.unsubscribe();
  } catch {
    // nothing left to undo
  }
}

export async function sendTestPush(): Promise<TestPushResult> {
  const reg = await activeRegistration();
  const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
  if (!sub || !isSupabaseConfigured) return 'not_registered';
  const { data, error } = await supabase.functions.invoke<{ sent?: number }>('send-push', {
    body: { test: true, endpoint: sub.endpoint },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 404) return 'not_registered';
    if (status === 503) return 'unconfigured';
    return 'failed';
  }
  return (data?.sent ?? 0) > 0 ? 'sent' : 'failed';
}

export function startPushClient(handlers: PushClientHandlers): () => void {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return () => {};
  const onMessage = (event: MessageEvent<{ type?: unknown; path?: unknown } | null>) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'AF_PUSH') {
      handlers.onPush();
    } else if (data.type === 'AF_NAVIGATE') {
      const path = pushRoute(data.path);
      // Already there (a timer push brings people back to the screen they left): just stay.
      if (path && path !== `${window.location.pathname}${window.location.search}`) handlers.onNavigate(path);
      handlers.onPush();
    } else if (data.type === 'AF_PUSH_RESUBSCRIBE') {
      const user = syncedFor;
      syncedFor = null;
      if (user) void syncPush(user);
    }
  };
  navigator.serviceWorker.addEventListener('message', onMessage);
  return () => navigator.serviceWorker.removeEventListener('message', onMessage);
}

export function setAppBadge(count: number): void {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
  try {
    if (count > 0) void nav.setAppBadge?.(Math.min(999, Math.round(count))).catch(() => {});
    else void nav.clearAppBadge?.().catch(() => {});
  } catch {
    // Badging API missing or not allowed (needs an installed app with notification permission)
  }
}
