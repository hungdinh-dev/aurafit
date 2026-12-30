/**
 * Pure shaping for the admin pages about people: feedback inbox (ADM-16), accounts (ADM-03),
 * sign-ins (ADM-06) and audit log (ADM-07). No React, no translation: keys or plain text come out.
 */
import { deviceLabel, parseUserAgent } from '@/features/account/userAgent';

import type { FeedbackFilter, FeedbackStatus } from './insights';

export type StatusCounts = Record<FeedbackStatus, number>;

/** Messages behind one status filter; "open" = new + in progress. */
export function feedbackCount(filter: FeedbackFilter, counts: StatusCounts): number {
  if (filter === 'open') return counts.new + counts.in_progress;
  if (filter === 'all') return counts.new + counts.in_progress + counts.done;
  return counts[filter];
}

export type FeedbackDraft = { status: FeedbackStatus; note: string };

/** Differs from what the server holds. The server trims the note and stores empty as null. */
export function isDraftDirty(draft: FeedbackDraft, saved: { status: FeedbackStatus; note: string | null }): boolean {
  return draft.status !== saved.status || draft.note.trim() !== (saved.note ?? '').trim();
}

/** `last_active_on` is a calendar day; noon keeps it on that day in every time zone. */
export const dayAtNoon = (date: string) => `${date}T12:00:00`;

/** Brand names stay as they are; `emailLabel` is already translated. Unknown providers as sent. */
export function providerLabel(provider: string, emailLabel: string): string {
  if (provider === 'google') return 'Google';
  if (provider === 'apple') return 'Apple';
  return provider === 'email' ? emailLabel : provider;
}

/** `auth_events.method`: oauth is Google (the only OAuth provider), otp and magiclink are e-mail. */
export function signInMethodLabel(method: string | null, labels: { email: string; unknown: string }): string {
  if (!method) return labels.unknown;
  if (method === 'oauth') return 'Google';
  return method === 'otp' || method === 'magiclink' ? labels.email : method;
}

/** "iPhone · Safari" from the stored User-Agent. */
export function signInDevice(userAgent: string | null, labels: { app: string; unknown: string }): string {
  return deviceLabel(parseUserAgent(userAgent), labels);
}

/** Every action the migrations write to `admin_audit_log`. */
const AUDIT_ACTIONS = {
  'config.save_draft': 'saveDraft',
  'config.discard_draft': 'discardDraft',
  'config.publish': 'publish',
  'config.rollback': 'rollback',
  'feedback.update': 'feedbackUpdate',
  'users.search': 'userSearch',
} as const;

export type AuditActionKey = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

/** Text key of an action; null = unknown, show the code as sent. */
export function auditActionKey(action: string): AuditActionKey | null {
  return Object.hasOwn(AUDIT_ACTIONS, action) ? AUDIT_ACTIONS[action as keyof typeof AUDIT_ACTIONS] : null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VALUE_MAX = 40;

/** Long ids keep their first 8 characters, long texts their first 40. */
export function shortValue(value: string): string {
  if (UUID.test(value)) return `${value.slice(0, 8)}…`;
  return value.length > VALUE_MAX ? `${value.slice(0, VALUE_MAX)}…` : value;
}

export type AuditTarget = { config: 'survey' | 'theme' | 'training' } | { text: string };

/** What an entry is about. A searched account gets the user code the other pages show. */
export function auditTarget(action: string, target: string | null): AuditTarget | null {
  if (!target) return null;
  if (action.startsWith('config.') && (target === 'survey' || target === 'theme' || target === 'training')) return { config: target };
  if (action === 'users.search' && UUID.test(target)) return { text: `u_${target.slice(-4)}` };
  return { text: shortValue(target) };
}

/** Words for the known parts of `detail`; undefined = show the part as sent. */
export type AuditWords = (key: string, value: string) => string | undefined;

/** `detail` jsonb as one line. Known parts become words, others "key: value"; empty values are left out. */
export function auditDetail(detail: unknown, words: AuditWords = () => undefined): string {
  if (detail === null || detail === undefined) return '';
  if (typeof detail !== 'object') return shortValue(String(detail));
  return Object.entries(detail)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .map(([key, value]) => {
      const text = shortValue(typeof value === 'object' ? JSON.stringify(value) : String(value));
      return words(key, text) ?? `${key}: ${text}`;
    })
    .filter((part) => part !== '')
    .join(' · ');
}
