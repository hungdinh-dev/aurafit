import { ZodError } from '@/lib/zod';

import { parseAdminConfig, type ConfigHistoryEntry } from '../api';
import { returnedWork, trainingReturnSchema } from '../reauth';
import {
  NOTE_MAX,
  askedAt,
  countTrainingChanges,
  describeRollbacks,
  noteRoom,
  parseTrainingGaps,
  tryRows,
  versionNote,
} from '../trainingEditor';

const rules = { remind: true, remindAfterMin: 45, autoEndHours: 3 };

describe('training config', () => {
  it('types a published body; rules the server must not accept become null', () => {
    const live = (body: unknown) =>
      parseAdminConfig('training', { live: { version: 2, body, published_at: '2026-12-30T01:00:00Z' } }).live?.body;
    expect(live(rules)).toEqual(rules);
    expect(live({ ...rules, remindAfterMin: 47 })).toBeNull();
    expect(live({ ...rules, remindAfterMin: 120, autoEndHours: 2 })).toBeNull();
  });

  it('counts the changed settings', () => {
    expect(countTrainingChanges(rules, { ...rules })).toBe(0);
    expect(countTrainingChanges(rules, { remind: false, remindAfterMin: 30, autoEndHours: 3 })).toBe(2);
  });

  it('keeps the unsaved rules across the Google confirmation, unpublishable ones too', () => {
    const data = { purpose: 'rollback' as const, edits: { ...rules, remindAfterMin: 120, autoEndHours: 2 }, note: 'x' };
    const ticket = { path: '/admin/training' as const, userId: 'a', savedAt: 0, confirmed: true, data };
    expect(returnedWork(ticket, '/admin/training', 'a', trainingReturnSchema)).toEqual({ data, confirmed: true });
  });
});

describe('version notes', () => {
  const rule = '45 phút · tự kết thúc 3 giờ';

  it('says the rule, then the admin’s words, within the server’s limit', () => {
    expect(versionNote(rule, '  ')).toBe(rule);
    expect(versionNote(rule, ' thử tháng 1 ')).toBe(`${rule} — thử tháng 1`);
    expect(versionNote(rule, 'a'.repeat(NOTE_MAX))).toHaveLength(NOTE_MAX);
    expect(noteRoom(rule)).toBe(NOTE_MAX - rule.length - 3);
  });

  it('describes a rolled back version by the one it brought back', () => {
    const entry = (version: number, note: string | null, rolledBackFrom: number | null): ConfigHistoryEntry => ({
      version,
      note,
      rolledBackFrom,
      publishedAt: '2026-12-30T01:00:00Z',
      by: 'Admin',
    });
    const out = describeRollbacks(
      [entry(3, null, 2), entry(2, null, 1), entry(1, rule, null), entry(4, null, 99)],
      (v) => `back to v${v}`,
    );
    expect(out.map((h) => h.note)).toEqual([`back to v2 · ${rule}`, `back to v1 · ${rule}`, rule, null]);
    expect(out[3]!.rolledBackFrom).toBe(99);
  });
});

describe('try on real data', () => {
  const gaps = parseTrainingGaps({ sessions: 12, days: 90, asked: [{ minutes: 15, sessions: 8 }, { minutes: 40, sessions: 3 }] });

  it('lists the usual thresholds and the chosen one, in order', () => {
    const rows = tryRows(gaps, 40);
    expect(rows.map((r) => r.minutes)).toEqual([15, 20, 30, 40, 45, 60, 90]);
    expect(rows.find((r) => r.chosen)).toEqual({ minutes: 40, sessions: 3, chosen: true });
    expect(tryRows(gaps, 45)).toHaveLength(6);
    expect(askedAt(gaps, 90)).toBeNull();
  });

  it('refuses an answer of another shape', () => {
    expect(() => parseTrainingGaps({ sessions: 12 })).toThrow(ZodError);
  });
});
