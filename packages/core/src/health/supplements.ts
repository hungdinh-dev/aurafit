/**
 * Supplements / medicines on a schedule (health tracking v2): `supplements` + `supplement_logs`.
 * The app records what the user decided to take; it never suggests a product or a dose.
 *
 * A supplement has 1–6 daily doses, each anchored to a moment of the day ("after breakfast")
 * with a reminder time, optionally only on some weekdays. A dose of a day is `taken`,
 * `skipped` or still `pending`. Adherence = taken / scheduled doses over a period, counting only
 * days on which the supplement existed. Stock = count set by the user − doses taken since then.
 *
 * Supplements do NOT count toward the daily score: they show on Today as a checklist only.
 */
import { addDays, compareDates, datesBetween, isoWeekday, parseTimeOfDay, type IsoWeekday, type LocalDate } from '../time';

/** Moments a dose can be anchored to, with the default reminder time (HH:MM). */
export const DOSE_ANCHORS = {
  wake_up: '06:30',
  before_breakfast: '06:45',
  after_breakfast: '07:30',
  before_lunch: '11:30',
  after_lunch: '12:30',
  afternoon: '15:00',
  before_dinner: '18:00',
  after_dinner: '19:30',
  bedtime: '22:00',
} as const;

export type DoseAnchor = keyof typeof DOSE_ANCHORS;
export const DOSE_ANCHOR_KEYS = Object.keys(DOSE_ANCHORS) as DoseAnchor[];

export function isDoseAnchor(v: unknown): v is DoseAnchor {
  return typeof v === 'string' && v in DOSE_ANCHORS;
}

export interface SupplementDose {
  /** Unique within the supplement: the anchor (or `<anchor>_2` when repeated). */
  key: string;
  anchor: DoseAnchor;
  /** Reminder time HH:MM (local). */
  time: string;
}

export const SUPPLEMENT_DOSE_UNITS = ['capsule', 'tablet', 'sachet', 'ml', 'drop', 'scoop', 'other'] as const;
export type SupplementDoseUnit = (typeof SUPPLEMENT_DOSE_UNITS)[number];

export interface SupplementIngredient {
  name: string;
  amount: number;
  unit: 'mg' | 'mcg' | 'g' | 'IU';
}

export const INGREDIENT_UNITS: readonly SupplementIngredient['unit'][] = ['mg', 'mcg', 'g', 'IU'];

/** The columns of `supplements` this logic reads. */
export interface SupplementRow {
  id: string;
  name: string;
  dose_amount: number;
  dose_unit: string;
  doses: unknown;
  ingredients?: unknown;
  weekdays: number[] | null;
  stock_count: number | null;
  stock_set_at: string | null;
  created_at: string;
  archived_at: string | null;
}

export interface SupplementLogRow {
  supplement_id: string;
  local_date: LocalDate;
  dose_key: string;
  status: string;
  taken_at: string;
}

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Reads `supplements.doses` (jsonb); invalid entries are dropped, keys de-duplicated, sorted by time. */
export function parseDoses(json: unknown): SupplementDose[] {
  if (!Array.isArray(json)) return [];
  const out: SupplementDose[] = [];
  const keys = new Set<string>();
  for (const raw of json) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const anchor = isDoseAnchor(r.anchor) ? r.anchor : isDoseAnchor(r.key) ? r.key : null;
    if (!anchor) continue;
    const time = typeof r.time === 'string' && TIME_RE.test(r.time) ? r.time : DOSE_ANCHORS[anchor];
    let key = typeof r.key === 'string' && r.key.trim() ? r.key.trim().slice(0, 40) : anchor;
    if (keys.has(key)) {
      let n = 2;
      while (keys.has(`${anchor}_${n}`)) n += 1;
      key = `${anchor}_${n}`;
    }
    keys.add(key);
    out.push({ key, anchor, time });
  }
  return out.sort((a, b) => parseTimeOfDay(a.time) - parseTimeOfDay(b.time)).slice(0, 6);
}

/** Doses for saving: unique keys, sorted, 1–6. */
export function buildDoses(input: readonly { anchor: DoseAnchor; time?: string | null }[]): SupplementDose[] {
  return parseDoses(input.map((d) => ({ anchor: d.anchor, time: d.time ?? undefined })));
}

export function parseIngredients(json: unknown): SupplementIngredient[] {
  if (!Array.isArray(json)) return [];
  const out: SupplementIngredient[] = [];
  for (const raw of json) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as Record<string, unknown>;
    const name = typeof r.name === 'string' ? r.name.trim().slice(0, 40) : '';
    const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount > 0 ? r.amount : null;
    const unit = INGREDIENT_UNITS.includes(r.unit as SupplementIngredient['unit'])
      ? (r.unit as SupplementIngredient['unit'])
      : null;
    if (name && amount != null && unit) out.push({ name, amount, unit });
  }
  return out.slice(0, 12);
}

/** Per-day amount of each ingredient (per dose × doses a day). */
export function dailyIngredients(row: Pick<SupplementRow, 'ingredients' | 'doses'>): SupplementIngredient[] {
  const perDay = parseDoses(row.doses).length;
  return parseIngredients(row.ingredients).map((i) => ({ ...i, amount: Math.round(i.amount * perDay * 100) / 100 }));
}

/** Local date of an ISO timestamp, approximated by its first 10 characters when no zone is given. */
type DateOf = (iso: string) => LocalDate;
const isoDate: DateOf = (iso) => iso.slice(0, 10);

/** Whether the supplement is scheduled on `date` (existing, not archived, right weekday). */
export function isScheduledOn(
  row: Pick<SupplementRow, 'weekdays' | 'created_at' | 'archived_at'>,
  date: LocalDate,
  dateOf: DateOf = isoDate,
): boolean {
  if (compareDates(date, dateOf(row.created_at)) < 0) return false;
  if (row.archived_at && compareDates(date, dateOf(row.archived_at)) >= 0) return false;
  if (row.weekdays && row.weekdays.length > 0 && !row.weekdays.includes(isoWeekday(date))) return false;
  return true;
}

export type DoseStatus = 'taken' | 'skipped' | 'pending';

export interface ChecklistItem {
  supplementId: string;
  name: string;
  dose: SupplementDose;
  status: DoseStatus;
  doseAmount: number;
  doseUnit: string;
}

/** Today's doses of every active supplement, by time, with what was logged. */
export function dayChecklist(
  rows: readonly SupplementRow[],
  logs: readonly SupplementLogRow[],
  date: LocalDate,
  dateOf: DateOf = isoDate,
): ChecklistItem[] {
  const logged = new Map<string, DoseStatus>();
  for (const l of logs) {
    if (l.local_date !== date) continue;
    logged.set(`${l.supplement_id}\u0000${l.dose_key}`, l.status === 'skipped' ? 'skipped' : 'taken');
  }
  const items: ChecklistItem[] = [];
  for (const row of rows) {
    if (!isScheduledOn(row, date, dateOf)) continue;
    for (const dose of parseDoses(row.doses)) {
      items.push({
        supplementId: row.id,
        name: row.name,
        dose,
        status: logged.get(`${row.id}\u0000${dose.key}`) ?? 'pending',
        doseAmount: row.dose_amount,
        doseUnit: row.dose_unit,
      });
    }
  }
  return items.sort((a, b) => parseTimeOfDay(a.dose.time) - parseTimeOfDay(b.dose.time) || a.name.localeCompare(b.name));
}

export function checklistCounts(items: readonly ChecklistItem[]): {
  taken: number;
  skipped: number;
  pending: number;
  total: number;
} {
  const c = { taken: 0, skipped: 0, pending: 0, total: items.length };
  for (const i of items) c[i.status] += 1;
  return c;
}

/**
 * The dose to suggest ticking now: the first pending dose whose time has come (or the next
 * pending one). `nowMinutes` = minutes since local midnight.
 */
export function nextDue(items: readonly ChecklistItem[], nowMinutes: number): ChecklistItem | null {
  const pending = items.filter((i) => i.status === 'pending');
  return pending.find((i) => parseTimeOfDay(i.dose.time) <= nowMinutes) ?? pending[0] ?? null;
}

export interface Adherence {
  scheduled: number;
  taken: number;
  skipped: number;
  /** 0–1, null when nothing was scheduled. */
  rate: number | null;
}

/**
 * Adherence over [from, to] (inclusive). Pass `to` = yesterday to leave today's still-pending
 * doses out, or today to include them.
 */
export function adherence(
  rows: readonly SupplementRow[],
  logs: readonly SupplementLogRow[],
  from: LocalDate,
  to: LocalDate,
  dateOf: DateOf = isoDate,
): Adherence {
  if (compareDates(from, to) > 0) return { scheduled: 0, taken: 0, skipped: 0, rate: null };
  const byKey = new Map<string, string>();
  for (const l of logs) byKey.set(`${l.supplement_id}\u0000${l.local_date}\u0000${l.dose_key}`, l.status);
  let scheduled = 0;
  let taken = 0;
  let skipped = 0;
  for (const date of datesBetween(from, to)) {
    for (const row of rows) {
      if (!isScheduledOn(row, date, dateOf)) continue;
      for (const dose of parseDoses(row.doses)) {
        scheduled += 1;
        const s = byKey.get(`${row.id}\u0000${date}\u0000${dose.key}`);
        if (s === 'taken') taken += 1;
        else if (s === 'skipped') skipped += 1;
      }
    }
  }
  return { scheduled, taken, skipped, rate: scheduled > 0 ? taken / scheduled : null };
}

/** Consecutive days (ending `today`, or yesterday if today is not complete) with every dose taken. */
export function adherenceStreak(
  rows: readonly SupplementRow[],
  logs: readonly SupplementLogRow[],
  today: LocalDate,
  dateOf: DateOf = isoDate,
  maxDays = 365,
): number {
  const full = (date: LocalDate) => {
    const a = adherence(rows, logs, date, date, dateOf);
    return a.scheduled > 0 && a.taken === a.scheduled;
  };
  const noneScheduled = (date: LocalDate) => adherence(rows, logs, date, date, dateOf).scheduled === 0;
  let day = full(today) ? today : addDays(today, -1);
  let streak = 0;
  for (let i = 0; i < maxDays; i += 1) {
    if (noneScheduled(day)) {
      // Days off (weekday schedule) neither break nor extend the streak, but stop before creation.
      if (!rows.some((r) => compareDates(day, dateOf(r.created_at)) >= 0)) break;
      day = addDays(day, -1);
      continue;
    }
    if (!full(day)) break;
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export interface StockStatus {
  /** Units left now (dose units), or null when no count was set. */
  left: number | null;
  /** Days the stock lasts at the scheduled rate, or null. */
  daysLeft: number | null;
  low: boolean;
}

/** Warn when the stock lasts fewer days than this. */
export const LOW_STOCK_DAYS = 7;

export function stockStatus(row: SupplementRow, logs: readonly SupplementLogRow[]): StockStatus {
  if (row.stock_count == null) return { left: null, daysLeft: null, low: false };
  const since = row.stock_set_at ? Date.parse(row.stock_set_at) : Number.NEGATIVE_INFINITY;
  const takenSince = logs.filter(
    (l) => l.supplement_id === row.id && l.status === 'taken' && Date.parse(l.taken_at) > since,
  ).length;
  const left = Math.max(0, Math.round((row.stock_count - takenSince * row.dose_amount) * 10) / 10);
  const perDose = row.dose_amount > 0 ? row.dose_amount : 1;
  const doses = parseDoses(row.doses).length;
  const weekdays = row.weekdays && row.weekdays.length > 0 ? row.weekdays.length : 7;
  const perDay = (doses * perDose * weekdays) / 7;
  const daysLeft = perDay > 0 ? Math.floor(left / perDay) : null;
  return { left, daysLeft, low: daysLeft != null && daysLeft < LOW_STOCK_DAYS };
}

/** ISO weekdays as stored (`null` = every day). */
export function normalizeWeekdays(days: readonly number[] | null | undefined): IsoWeekday[] | null {
  if (!days) return null;
  const set = [...new Set(days.filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7))].sort();
  return set.length === 0 || set.length === 7 ? null : set;
}
