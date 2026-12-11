import {
  checkTargetWeight,
  defaultTargetKg,
  defaultsFor,
  effectiveFreeDays,
  effectivePace,
  effectiveStrictness,
  effectiveTargetKg,
  emptyDraft,
  firstUnanswered,
  isAnswered,
  isSurveyComplete,
  isValueValid,
  minHealthyWeightKg,
  neighbours,
  paceInfo,
  resumeHref,
  sectionProgress,
  surveyTargets,
  trainingValid,
  visibleFor,
} from '../draft';
import { ALL, TODAY, completeDraft, question } from './survey.fixtures';

const keys = (qs: { key: string }[]) => qs.map((q) => q.key);
const maintain = () => completeDraft({ choices: { ...completeDraft().choices, goal: 'maintain' } });

describe('visibility', () => {
  it('asks every built-in question except the draft one (mind is off by default)', () => {
    const d = completeDraft({ choices: { ...completeDraft().choices, focus: ['mind'] } });
    expect(keys(visibleFor(ALL, d))).toEqual(['focus', 'goal', 'obstacle', 'about', 'size', 'target', 'activity', 'training', 'pace', 'coach']);
  });

  it('maintain hides target and pace', () => {
    expect(keys(visibleFor(ALL, maintain()))).toEqual(['focus', 'goal', 'obstacle', 'about', 'size', 'activity', 'training', 'coach']);
  });

  it('neighbours follow the visible order', () => {
    expect(neighbours(ALL, maintain(), 'size')).toEqual({ prev: 'about', next: 'activity', index: 4, total: 8 });
    expect(neighbours(ALL, completeDraft(), 'focus').prev).toBeNull();
    expect(neighbours(ALL, completeDraft(), 'coach').next).toBeNull();
  });
});

describe('progress by section', () => {
  it('counts only visible questions and marks the current section', () => {
    expect(sectionProgress(visibleFor(ALL, maintain()), 'activity')).toEqual([
      { section: 'goal', count: 3, filled: 3, current: false },
      { section: 'body', count: 2, filled: 2, current: false },
      { section: 'life', count: 2, filled: 1, current: true },
      { section: 'plan', count: 1, filled: 0, current: false },
    ]);
  });
});

describe('answered / resume', () => {
  it('a fresh draft starts at the first question', () => {
    expect(resumeHref(ALL, emptyDraft(), TODAY)).toBe('/survey/focus');
    expect(isSurveyComplete(ALL, emptyDraft(), TODAY)).toBe(false);
  });

  it('a finished draft goes to the save screen', () => {
    const d = completeDraft();
    expect(firstUnanswered(ALL, d, TODAY)).toBeNull();
    expect(isSurveyComplete(ALL, d, TODAY)).toBe(true);
    expect(resumeHref(ALL, d, TODAY)).toBe('/survey/save');
  });

  it('needs "Continue" and a valid value', () => {
    const notDone = completeDraft({ done: ['focus', 'goal'] });
    expect(resumeHref(ALL, notDone, TODAY)).toBe('/survey/obstacle');
    const badTarget = completeDraft({ targetWeightKg: 40 });
    expect(isAnswered(question('target'), badTarget, TODAY)).toBe(false);
    expect(resumeHref(ALL, badTarget, TODAY)).toBe('/survey/target');
  });

  it('a skipped target counts as answered', () => {
    const d = completeDraft({ targetSkipped: true, targetWeightKg: null });
    expect(isAnswered(question('target'), d, TODAY)).toBe(true);
    expect(effectiveTargetKg(visibleFor(ALL, d), d, TODAY)).toBeNull();
  });

  it('validates each kind', () => {
    const d = completeDraft();
    expect(isValueValid(question('focus'), { ...d, choices: { ...d.choices, focus: ['nutrition', 'sleep', 'mind', 'habits'] } }, TODAY)).toBe(false);
    expect(isValueValid(question('goal'), { ...d, choices: { ...d.choices, goal: 'bulk' } }, TODAY)).toBe(false);
    expect(isValueValid(question('about'), { ...d, sex: null }, TODAY)).toBe(false);
    expect(isValueValid(question('about'), { ...d, birthYear: 2020 }, TODAY)).toBe(false);
    expect(isValueValid(question('size'), { ...d, heightCm: 90 }, TODAY)).toBe(false);
    expect(isValueValid(question('size'), { ...d, weightKg: 400 }, TODAY)).toBe(false);
    expect(isValueValid(question('size'), d, TODAY)).toBe(true);
  });

  it('training: "none" alone, or kinds plus days', () => {
    const q = question('training');
    expect(trainingValid(q, ['none'], [])).toBe(true);
    expect(trainingValid(q, ['none', 'gym'], [1])).toBe(false);
    expect(trainingValid(q, ['gym'], [])).toBe(false);
    expect(trainingValid(q, ['gym', 'yoga'], [2, 6])).toBe(true);
    expect(trainingValid(q, ['gym'], [8])).toBe(false);
  });
});

describe('target weight (Q6)', () => {
  it('never below BMI 18.5', () => {
    expect(minHealthyWeightKg(160)).toBe(47.5);
    expect(checkTargetWeight({ goal: 'lose_fat', weightKg: 62, heightCm: 160, targetKg: 45 }).issue).toBe('below_healthy');
  });

  it('losing: below the current weight', () => {
    const ok = checkTargetWeight({ goal: 'lose_fat', weightKg: 62, heightCm: 160, targetKg: 56 });
    expect(ok).toMatchObject({ ok: true, issue: null, minKg: 47.5, maxKg: 61.5, diffKg: -6, diffPct: 9.7, bmiNow: 24.2, bmiTarget: 21.9 });
    expect(checkTargetWeight({ goal: 'lose_fat', weightKg: 62, heightCm: 160, targetKg: 62 }).issue).toBe('not_lower');
    expect(checkTargetWeight({ goal: 'lose_fat', weightKg: 62, heightCm: 160, targetKg: 20 }).issue).toBe('out_of_range');
  });

  it('gaining: above the current weight, at most +25 %', () => {
    expect(checkTargetWeight({ goal: 'gain_muscle', weightKg: 62, heightCm: 170, targetKg: 65 }).ok).toBe(true);
    expect(checkTargetWeight({ goal: 'gain_muscle', weightKg: 62, heightCm: 170, targetKg: 61 }).issue).toBe('not_higher');
    const far = checkTargetWeight({ goal: 'gain_muscle', weightKg: 62, heightCm: 170, targetKg: 80 });
    expect(far.issue).toBe('too_far');
    expect(far.maxKg).toBe(77.5);
  });

  it('suggests −5 kg (not below BMI 18.5) or +3 kg', () => {
    expect(defaultTargetKg('lose_fat', 62, 160)).toBe(57);
    expect(defaultTargetKg('lose_fat', 50, 160)).toBe(47.5);
    expect(defaultTargetKg('gain_muscle', 62, 170)).toBe(65);
  });
});

describe('defaults shown before answering', () => {
  it('fills only what is missing', () => {
    const d = emptyDraft();
    expect(defaultsFor(question('about'), d, TODAY)).toEqual({ birthYear: 1999 });
    expect(defaultsFor(question('size'), { ...d, sex: 'female' }, TODAY)).toEqual({ heightCm: 158, weightKg: 52 });
    expect(defaultsFor(question('pace'), d, TODAY)).toEqual({ choices: { pace: 'medium' } });
    expect(defaultsFor(question('coach'), d, TODAY)).toEqual({ choices: { coach: 'standard' }, freeDaysPerWeek: 1 });
    expect(defaultsFor(question('goal'), d, TODAY)).toBeNull();
    expect(defaultsFor(question('pace'), completeDraft(), TODAY)).toBeNull();
  });

  it('suggests a target only for lose / gain with a known body', () => {
    expect(defaultsFor(question('target'), completeDraft({ targetWeightKg: null }), TODAY)).toEqual({ targetWeightKg: 57 });
    expect(defaultsFor(question('target'), { ...maintain(), targetWeightKg: null }, TODAY)).toBeNull();
  });
});

describe('effective values', () => {
  it('pace is medium when maintaining or when the pace question is off', () => {
    const fast = completeDraft({ choices: { ...completeDraft().choices, pace: 'fast' } });
    expect(effectivePace(visibleFor(ALL, fast), fast)).toBe('fast');
    expect(effectivePace(visibleFor(ALL, fast).filter((q) => q.key !== 'pace'), fast)).toBe('medium');
    const m = completeDraft({ choices: { ...maintain().choices, pace: 'fast' } });
    expect(effectivePace(visibleFor(ALL, m), m)).toBe('medium');
  });

  it('coach falls back to standard; free days are clamped to 0–3', () => {
    const d = completeDraft({ freeDaysPerWeek: 5 });
    const visible = visibleFor(ALL, d);
    expect(effectiveStrictness(visible, d)).toBe('gentle');
    expect(effectiveFreeDays(visible, d)).toBe(3);
    const noCoach = visible.filter((q) => q.key !== 'coach');
    expect(effectiveStrictness(noCoach, d)).toBe('standard');
    expect(effectiveFreeDays(noCoach, d)).toBe(1);
  });

  it('targets come from core with the chosen pace', () => {
    const d = completeDraft();
    const { result } = surveyTargets(ALL, d, TODAY);
    expect(result?.targets.kcal).toBeGreaterThan(1000);
    const slow = surveyTargets(ALL, d, TODAY, 'slow').result;
    expect(slow!.targets.kcal).toBeGreaterThan(result!.targets.kcal);
    expect(surveyTargets(ALL, { ...d, heightCm: null }, TODAY).result).toBeNull();
  });
});

describe('pace hints (Q9)', () => {
  it('gives kg/week and a goal date from core', () => {
    const info = paceInfo({ goal: 'lose_fat', pace: 'medium', sex: 'female', weightKg: 62, heightCm: 160, targetKg: 56, today: TODAY });
    expect(Math.abs(info.kgPerWeek)).toBeCloseTo(0.5);
    expect(info.date).not.toBeNull();
    expect(info.date! > TODAY).toBe(true);
    expect(info.autoReason).toBeNull();
  });

  it('auto explains its choice; no target → no date', () => {
    const info = paceInfo({ goal: 'lose_fat', pace: 'auto', sex: 'female', weightKg: 62, heightCm: 160, targetKg: null, today: TODAY });
    expect(info.resolved).not.toBeNull();
    expect(info.autoReason).not.toBeNull();
    expect(info.date).toBeNull();
  });
});
