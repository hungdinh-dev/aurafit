// Web Push delivery (NTF-03). Encryption and VAPID are in packages/core/src/webpush (tested there);
// this file loads the keys, sends one message to a user's devices and keeps `push_subscriptions`
// tidy: 404 / 410 delete the device, repeated rejections too.
//
// Secrets (supabase/README.md §5b): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
// ("mailto:…" or an https URL). Optional PUSH_ALLOWED_ORIGINS: comma-separated app origins a
// notification may open ("https://app.example", "*.example.pages.dev"); unset = any stored origin.
import type { Tables } from '@aurafit/db';
import { notifications } from '@aurafit/core';
import {
  buildPushRequest,
  importVapidKeys,
  pushOutcome,
  type PushOutcome,
  type PushUrgency,
  type VapidKeys,
} from '../../../packages/core/src/webpush/index.ts';
import { envOptional } from './env.ts';
import type { Db } from './supabase.ts';

export type PushSubscriptionRow = Tables<'push_subscriptions'>;

let vapidPromise: Promise<VapidKeys | null> | null = null;

/** The VAPID keys from the function secrets, or null when push is not configured (or misconfigured). */
export function loadVapid(): Promise<VapidKeys | null> {
  vapidPromise ??= (async () => {
    const publicKey = envOptional('VAPID_PUBLIC_KEY');
    const privateKey = envOptional('VAPID_PRIVATE_KEY');
    const subject = envOptional('VAPID_SUBJECT');
    if (!publicKey || !privateKey || !subject) return null;
    try {
      return await importVapidKeys(publicKey, privateKey, subject);
    } catch (err) {
      console.error('VAPID secrets are invalid', err instanceof Error ? err.message : String(err));
      return null;
    }
  })();
  return vapidPromise;
}

/** `.in()` filters travel in the URL: keep them short. */
export function chunk<T>(items: readonly T[], size = 150): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Devices of the given users, grouped by user. */
export async function loadSubscriptions(admin: Db, userIds: readonly string[]): Promise<Map<string, PushSubscriptionRow[]>> {
  const byUser = new Map<string, PushSubscriptionRow[]>();
  for (const ids of chunk([...new Set(userIds)])) {
    const { data, error } = await admin.from('push_subscriptions').select('*').in('user_id', ids);
    if (error) throw error;
    for (const row of data ?? []) {
      const list = byUser.get(row.user_id) ?? [];
      list.push(row);
      byUser.set(row.user_id, list);
    }
  }
  return byUser;
}

function originAllowed(origin: string): boolean {
  const raw = envOptional('PUSH_ALLOWED_ORIGINS');
  if (!raw) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  return raw
    .split(',')
    .map((entry) => entry.trim().replace(/^https:\/\//, '').replace(/\/+$/, ''))
    .filter((entry) => entry !== '')
    .some((entry) => (entry.startsWith('*.') ? host.endsWith(entry.slice(1)) : host === entry));
}

export interface PushMessage {
  text: notifications.PushText;
  /** In-app route opened by a tap. */
  link: string;
  locale: notifications.PushLocale;
  tag?: string;
  /** Unread inbox notifications → number on the app icon. */
  badge?: number | null;
  /** Seconds the push service keeps the message for an offline device. */
  ttlSec: number;
  urgency?: PushUrgency;
  /** A newer message with the same topic replaces an undelivered older one. */
  topic?: string;
}

export interface SendResult {
  sent: number;
  gone: number;
  retry: number;
  rejected: number;
}

const SEND_TIMEOUT_MS = 10_000;
/** A device whose sends keep being rejected (not 404 / 410) is dropped after this many in a row. */
const MAX_FAILURES = 5;

async function sendOne(vapid: VapidKeys, sub: PushSubscriptionRow, message: PushMessage): Promise<PushOutcome> {
  if (!originAllowed(sub.origin)) return 'rejected';
  const payload = JSON.stringify(
    notifications.declarativePush({
      text: message.text,
      origin: sub.origin,
      link: message.link,
      locale: message.locale,
      tag: message.tag,
      badge: message.badge,
    }),
  );
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const request = await buildPushRequest(sub, payload, vapid, { ttlSec: message.ttlSec, urgency: message.urgency, topic: message.topic });
    const response = await fetch(request.url, {
      method: request.method,
      headers: request.headers,
      // A plain byte array; newer TypeScript libs type fetch bodies as ArrayBuffer-backed views only.
      body: request.body as BodyInit,
      signal: controller.signal,
      redirect: 'error',
    });
    const outcome = pushOutcome(response.status);
    if (outcome === 'rejected') {
      const detail = (await response.text().catch(() => '')).slice(0, 200);
      console.error('push rejected', new URL(sub.endpoint).host, response.status, detail);
    } else {
      await response.body?.cancel().catch(() => {});
    }
    return outcome;
  } catch (err) {
    // A request we could not even build (bad keys, unknown host) will never work; the rest is the network.
    const message_ = err instanceof Error ? err.message : String(err);
    if (message_.startsWith('webpush:')) {
      console.error('push not sendable', message_);
      return 'rejected';
    }
    return 'retry';
  } finally {
    clearTimeout(timer);
  }
}

/** Sends one message to every device and records what happened to each. Never throws. */
export async function sendToDevices(admin: Db, vapid: VapidKeys, subs: readonly PushSubscriptionRow[], message: PushMessage): Promise<SendResult> {
  const result: SendResult = { sent: 0, gone: 0, retry: 0, rejected: 0 };
  await Promise.all(
    subs.map(async (sub) => {
      const outcome = await sendOne(vapid, sub, message);
      result[outcome] += 1;
      try {
        if (outcome === 'sent') {
          await admin.from('push_subscriptions').update({ last_sent_at: new Date().toISOString(), failure_count: 0 }).eq('id', sub.id);
        } else if (outcome === 'gone' || (outcome === 'rejected' && sub.failure_count + 1 >= MAX_FAILURES)) {
          await admin.from('push_subscriptions').delete().eq('id', sub.id);
        } else if (outcome === 'rejected') {
          await admin.from('push_subscriptions').update({ failure_count: sub.failure_count + 1 }).eq('id', sub.id);
        }
      } catch (err) {
        console.error('push bookkeeping failed', sub.id, err instanceof Error ? err.message : String(err));
      }
    }),
  );
  return result;
}

/** Runs `work` after the response was sent (Supabase Edge Runtime), or awaits it elsewhere. */
export async function inBackground(work: Promise<unknown>): Promise<void> {
  const runtime = (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime;
  const safe = work.catch((err) => console.error('background work failed', err instanceof Error ? err.message : String(err)));
  if (runtime?.waitUntil) runtime.waitUntil(safe);
  else await safe;
}
