import { emptyDraft } from '../draft';
import { DEFAULT_CHARACTER, DEFAULT_VOICE, buildFinishPayload, type FinishInput } from '../finish';
import { ALL, TODAY, completeDraft } from './survey.fixtures';

const input = (patch: Partial<FinishInput> = {}): FinishInput => ({
  draft: completeDraft(),
  questions: ALL,
  surveyVersion: 3,
  mode: 'onboarding',
  today: TODAY,
  nowIso: '2026-12-11T08:00:00.000Z',
  language: 'vi',
  timeZone: 'Asia/Ho_Chi_Minh',
  ...patch,
});

function payload(patch: Partial<FinishInput> = {}) {
  const res = buildFinishPayload(input(patch));
  if (!res.ok) throw new Error(res.error);
  return res.payload;
}

describe('buildFinishPayload', () => {
  it('first onboarding writes the profile, goal, weight, targets, coach and the answers', () => {
    const p = payload();
    expect(p.profile).toEqual({
      sex: 'female',
      birth_date: '1995-07-01',
      height_cm: 160,
      activity_level: 'light',
      locale: 'vi',
      timezone: 'Asia/Ho_Chi_Minh',
      character: DEFAULT_CHARACTER.code,
      character_name: DEFAULT_CHARACTER.name,
    });
    expect(p.goal).toEqual({ goal_type: 'lose_fat', pace: 'medium', target_weight_kg: 56, effective_from: TODAY });
    expect(p.weight).toEqual({ value: 62, local_date: TODAY, start_at: '2026-12-11T08:00:00.000Z' });
    expect(p.targets.kcal).toBeGreaterThan(1000);
    expect(p.targets.explanation).toMatchObject({ origin: 'survey', mode: 'onboarding' });
    expect(p.coach).toEqual({ strictness: 'gentle', free_days_per_week: 2, voice: DEFAULT_VOICE });
    expect(p.response).toEqual({
      mode: 'onboarding',
      survey_version: 3,
      answers: {
        focus: ['nutrition', 'sleep'],
        goal: 'lose_fat',
        obstacle: 'time',
        about: { sex: 'female', birth_year: 1995 },
        size: { height_cm: 160, weight_kg: 62 },
        target: { target_weight_kg: 56 },
        activity: 'light',
        training: { kinds: ['gym'], days: [1, 3, 5] },
        pace: 'medium',
        coach: { strictness: 'gentle', free_days_per_week: 2 },
      },
    });
  });

  it('redo keeps the character and the coach voice', () => {
    const p = payload({ mode: 'redo' });
    expect(p.profile.character).toBeUndefined();
    expect(p.profile.character_name).toBeUndefined();
    expect(p.coach.voice).toBeUndefined();
    expect(p.response.mode).toBe('redo');
    expect(p.targets.explanation.mode).toBe('redo');
  });

  it('maintain: pace medium, no target, no target / pace answers', () => {
    const base = completeDraft();
    const p = payload({ draft: completeDraft({ choices: { ...base.choices, goal: 'maintain', pace: 'fast' } }) });
    expect(p.goal).toMatchObject({ goal_type: 'maintain', pace: 'medium', target_weight_kg: null });
    expect(p.response.answers).not.toHaveProperty('target');
    expect(p.response.answers).not.toHaveProperty('pace');
  });

  it('a skipped target is saved as no target', () => {
    const p = payload({ draft: completeDraft({ targetSkipped: true }) });
    expect(p.goal.target_weight_kg).toBeNull();
    expect(p.response.answers.target).toEqual({ skipped: true });
  });

  it('keeps the chosen pace', () => {
    const base = completeDraft();
    expect(payload({ draft: completeDraft({ choices: { ...base.choices, pace: 'fast' } }) }).goal.pace).toBe('fast');
  });

  it('recomp saves the experience and a deadline (NUT-17/18)', () => {
    const base = completeDraft();
    const p = payload({
      draft: completeDraft({ choices: { ...base.choices, goal: 'recomp', pace: 'hard' }, experience: 'intermediate', targetDate: '2027-04-11' }),
    });
    expect(p.profile.experience_level).toBe('intermediate');
    expect(p.goal).toEqual({ goal_type: 'recomp', pace: 'hard', target_weight_kg: 56, effective_from: TODAY, target_date: '2027-04-11' });
    expect(p.targets.explanation).toMatchObject({ goal: 'recomp', proteinGPerKg: 2.2, resolvedPace: 'hard' });
    expect(p.response.answers).toMatchObject({
      goal: 'recomp',
      experience: 'intermediate',
      target: { target_weight_kg: 56, target_date: '2027-04-11' },
    });
  });

  it('no deadline, no target_date key (saving never depends on the new column)', () => {
    expect(payload().goal).not.toHaveProperty('target_date');
    expect(payload().profile).not.toHaveProperty('experience_level');
  });

  it('refuses an unfinished survey', () => {
    expect(buildFinishPayload(input({ draft: emptyDraft() }))).toEqual({ ok: false, error: 'incomplete' });
    expect(buildFinishPayload(input({ draft: completeDraft({ done: ['focus'] }) }))).toEqual({ ok: false, error: 'incomplete' });
  });
});
