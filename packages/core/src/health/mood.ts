/**
 * Mood check-ins (health tracking v2): `health_samples` type `mood`, value = mood 1–5,
 * metadata = { stress 1–5, note }. Several check-ins a day are allowed; the day uses the mean.
 *
 * The breathing exercise next to the check-in is a fixed slow pace (inhale 4 s, exhale 6 s,
 * 6 breaths a minute). It is a relaxation aid, not a treatment; the app gives no medical advice.
 */

export const MOOD_SCORES = [1, 2, 3, 4, 5] as const;
export type MoodScore = (typeof MOOD_SCORES)[number];

export function isMoodScore(v: unknown): v is MoodScore {
  return typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 5;
}

export interface MoodMetadata {
  stress: MoodScore | null;
  note: string | null;
}

export function parseMoodMetadata(metadata: unknown): MoodMetadata {
  const m = metadata && typeof metadata === 'object' ? (metadata as Record<string, unknown>) : {};
  return {
    stress: isMoodScore(m.stress) ? m.stress : null,
    note: typeof m.note === 'string' && m.note.trim() ? m.note.trim().slice(0, 300) : null,
  };
}

export function moodMetadata(input: { stress?: number | null; note?: string | null }): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (isMoodScore(input.stress)) out.stress = input.stress;
  const note = input.note?.trim();
  if (note) out.note = note.slice(0, 300);
  return out;
}

export interface MoodEntry {
  local_date: string;
  mood: number;
  stress: number | null;
}

export interface MoodDay {
  local_date: string;
  mood: number;
  stress: number | null;
  count: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** One row per day (mean of that day's check-ins), oldest first. */
export function moodByDay(entries: readonly MoodEntry[]): MoodDay[] {
  const map = new Map<string, { mood: number[]; stress: number[] }>();
  for (const e of entries) {
    if (!isMoodScore(e.mood)) continue;
    const d = map.get(e.local_date) ?? { mood: [], stress: [] };
    d.mood.push(e.mood);
    if (e.stress != null && isMoodScore(e.stress)) d.stress.push(e.stress);
    map.set(e.local_date, d);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([local_date, d]) => ({
      local_date,
      mood: round1(d.mood.reduce((s, v) => s + v, 0) / d.mood.length),
      stress: d.stress.length > 0 ? round1(d.stress.reduce((s, v) => s + v, 0) / d.stress.length) : null,
      count: d.mood.length,
    }));
}

/** Mean mood / stress over days (each day weighs the same). */
export function moodAverage(days: readonly MoodDay[]): { mood: number; stress: number | null; days: number } | null {
  if (days.length === 0) return null;
  const withStress = days.filter((d) => d.stress != null);
  return {
    mood: round1(days.reduce((s, d) => s + d.mood, 0) / days.length),
    stress: withStress.length > 0 ? round1(withStress.reduce((s, d) => s + d.stress!, 0) / withStress.length) : null,
    days: days.length,
  };
}

/** Slow breathing pattern used by the in-app exercise. */
export const BREATHING = { inhaleSec: 4, exhaleSec: 6, rounds: 6 } as const;

/** Total length of one exercise in seconds. */
export function breathingDurationSec(pattern: { inhaleSec: number; exhaleSec: number; rounds: number } = BREATHING): number {
  return (pattern.inhaleSec + pattern.exhaleSec) * pattern.rounds;
}

/** Phase at `elapsedSec` into the exercise; `done` past the end. */
export function breathingPhase(
  elapsedSec: number,
  pattern: { inhaleSec: number; exhaleSec: number; rounds: number } = BREATHING,
): { phase: 'inhale' | 'exhale' | 'done'; round: number; remainingSec: number } {
  const cycle = pattern.inhaleSec + pattern.exhaleSec;
  if (elapsedSec >= cycle * pattern.rounds || elapsedSec < 0) return { phase: 'done', round: pattern.rounds, remainingSec: 0 };
  const round = Math.floor(elapsedSec / cycle) + 1;
  const t = elapsedSec - (round - 1) * cycle;
  if (t < pattern.inhaleSec) return { phase: 'inhale', round, remainingSec: Math.ceil(pattern.inhaleSec - t) };
  return { phase: 'exhale', round, remainingSec: Math.ceil(cycle - t) };
}
