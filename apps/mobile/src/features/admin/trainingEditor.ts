/**
 * Pure logic of /admin/training (ADM-22): what changed, the version note (the history has no body,
 * so the note says the rule) and the "try on real data" rows.
 */
import type { TrainingRules } from '@/features/appConfig/training';
import { z } from '@/lib/zod';

import type { ConfigHistoryEntry } from './api';

/** `admin_publish_config` keeps at most this much of a note. */
export const NOTE_MAX = 200;
const NOTE_JOIN = ' — ';

/** Thresholds always listed in the table, besides the chosen one (board AdminTrainingRules). */
export const TRY_MINUTES = [15, 20, 30, 45, 60, 90] as const;

export function countTrainingChanges(a: TrainingRules, b: TrainingRules): number {
  return (['remind', 'remindAfterMin', 'autoEndHours'] as const).filter((k) => a[k] !== b[k]).length;
}

/** Characters left for the admin's own note after the rule sentence. */
export const noteRoom = (rule: string) => Math.max(0, NOTE_MAX - rule.length - NOTE_JOIN.length);

export function versionNote(rule: string, note: string): string {
  const own = note.trim().slice(0, noteRoom(rule));
  return own ? `${rule}${NOTE_JOIN}${own}` : rule;
}

/** A rolled back version has no note of its own: repeat the one it brought back, when still listed. */
export function describeRollbacks(history: ConfigHistoryEntry[], label: (version: number) => string): ConfigHistoryEntry[] {
  const noteOf = (version: number): string | null => {
    const entry = history.find((h) => h.version === version);
    if (!entry) return null;
    return entry.rolledBackFrom != null ? noteOf(entry.rolledBackFrom) : entry.note;
  };
  return history.map((h) => {
    if (h.rolledBackFrom == null) return h;
    const source = noteOf(h.rolledBackFrom);
    return source ? { ...h, rolledBackFrom: null, note: `${label(h.rolledBackFrom)} · ${source}` } : h;
  });
}

/** `admin_training_gaps()`: counts only, no names. */
const gapsSchema = z.object({
  sessions: z.number().int().min(0),
  days: z.number().int().positive(),
  asked: z.array(z.object({ minutes: z.number().int(), sessions: z.number().int().min(0) })),
});
export type TrainingGaps = z.infer<typeof gapsSchema>;

export const parseTrainingGaps = (raw: unknown): TrainingGaps => gapsSchema.parse(raw);

/** How many of the counted sessions a threshold would have asked; `null` when the server did not say. */
export const askedAt = (gaps: TrainingGaps, minutes: number): number | null =>
  gaps.asked.find((a) => a.minutes === minutes)?.sessions ?? null;

export function tryRows(gaps: TrainingGaps, chosen: number): { minutes: number; sessions: number | null; chosen: boolean }[] {
  return [...new Set<number>([...TRY_MINUTES, chosen])]
    .sort((a, b) => a - b)
    .map((minutes) => ({ minutes, sessions: askedAt(gaps, minutes), chosen: minutes === chosen }));
}
