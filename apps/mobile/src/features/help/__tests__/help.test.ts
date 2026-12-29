import { coach, health, time } from '@aurafit/core';

import en from '@/i18n/en/help.json';
import vi from '@/i18n/vi/help.json';

import { FeedbackDraftSchema, FeedbackSendError, classifyFeedbackError, feedbackRef, isFeedbackKind } from '../api';
import { FAQ_IDS, normalizeSearch, searchFaq, type FaqEntry } from '../faq';

const entries = (bundle: typeof vi): FaqEntry[] =>
  FAQ_IDS.map((id) => ({ id, q: bundle.faq[id].q, a: bundle.faq[id].a }));

describe('FAQ search', () => {
  it('ignores case, Vietnamese accents and extra spaces', () => {
    expect(normalizeSearch('  Khiên   ĐỒNG bộ ')).toBe('khien dong bo');
    expect(normalizeSearch('Calo')).toBe('calo');
  });

  it('every FAQ id has a question and an answer in both languages', () => {
    for (const bundle of [vi, en]) {
      for (const e of entries(bundle)) {
        expect(e.q.length).toBeGreaterThan(5);
        expect(e.a.length).toBeGreaterThan(20);
      }
    }
  });

  it('answers about rules carry the numbers of core', () => {
    const { gentle, standard, hardcore } = coach.STRICTNESS_RULES;
    const streak = [
      1, // "adds 1", "1 fragment"
      ...[gentle, standard, hardcore].flatMap((r) => [r.passThreshold, r.excellentThreshold]),
      coach.FRAGMENTS_PER_SHIELD,
      coach.MAX_SHIELDS,
      coach.BACKFILL_DAYS,
    ];
    const targets = [
      10, // "±10 %" of the formulas
      health.MIN_LEARNING_DAYS / 7,
      health.REVIEW_WINDOW_DAYS,
      health.MIN_WEIGH_INS,
      health.MIN_LOGGED_DAYS,
    ];
    const score = [0, 100, Object.keys(coach.PILLAR_MAX).length, ...Object.values(coach.PILLAR_MAX), time.CLOSE_DAY_HOUR, coach.BACKFILL_DAYS];
    const numbersIn = (text: string) => new Set((text.match(/\d+/g) ?? []).map(Number));
    for (const bundle of [vi, en]) {
      expect(numbersIn(bundle.faq.streak.a)).toEqual(new Set(streak));
      expect(numbersIn(bundle.faq.targets.a)).toEqual(new Set(targets));
      expect(numbersIn(bundle.faq.score.a)).toEqual(new Set(score));
    }
  });

  it('finds answers by unaccented words and needs every word', () => {
    const viEntries = entries(vi);
    expect(searchFaq(viEntries, '').map((e) => e.id)).toEqual([...FAQ_IDS]);
    expect(searchFaq(viEntries, 'khien').map((e) => e.id)).toContain('streak');
    expect(searchFaq(viEntries, 'apple health').map((e) => e.id)).toContain('apple_health');
    expect(searchFaq(viEntries, 'calo anh').map((e) => e.id)).toContain('ai_photo');
    expect(searchFaq(viEntries, 'zzzz khong co')).toEqual([]);
    expect(searchFaq(entries(en), 'offline').map((e) => e.id)).toContain('offline');
  });
});

describe('feedback', () => {
  it('validates the draft', () => {
    expect(FeedbackDraftSchema.safeParse({ kind: 'bug', body: '  ', dishName: '' }).success).toBe(false);
    expect(FeedbackDraftSchema.safeParse({ kind: 'bug', body: 'x'.repeat(1001), dishName: '' }).success).toBe(false);
    expect(FeedbackDraftSchema.safeParse({ kind: 'spam', body: 'hi', dishName: '' }).success).toBe(false);
    const ok = FeedbackDraftSchema.safeParse({ kind: 'ai_wrong', body: ' Quá cao ', dishName: ' Phở ' });
    expect(ok.success && ok.data).toEqual({ kind: 'ai_wrong', body: 'Quá cao', dishName: 'Phở' });
  });

  it('recognises kinds from route params', () => {
    expect(isFeedbackKind('bug')).toBe(true);
    expect(isFeedbackKind('BUG')).toBe(false);
    expect(isFeedbackKind(undefined)).toBe(false);
  });

  it('classifies server and network errors', () => {
    // Migration not applied yet: table missing from the schema cache / database.
    expect(classifyFeedbackError({ code: 'PGRST205', message: "Could not find the table 'public.feedback'" })).toBe(
      'unavailable',
    );
    expect(classifyFeedbackError({ code: '42P01', message: 'relation "public.feedback" does not exist' })).toBe(
      'unavailable',
    );
    expect(classifyFeedbackError({ code: '42501', message: 'permission denied for table feedback' })).toBe('unavailable');
    expect(classifyFeedbackError({ code: 'P0001', message: 'feedback_rate_limited' })).toBe('rate_limited');
    expect(classifyFeedbackError(new TypeError('Failed to fetch'))).toBe('network');
    expect(classifyFeedbackError(new FeedbackSendError('not_signed_in'))).toBe('not_signed_in');
    expect(classifyFeedbackError({ code: '23514', message: 'violates check constraint' })).toBe('unknown');
    expect(classifyFeedbackError(null)).toBe('unknown');
  });

  it('derives a short reference from the row id', () => {
    expect(feedbackRef('3f9a1c2e-0000-4000-8000-000000000000')).toBe('FB-3F9A1C');
  });
});
