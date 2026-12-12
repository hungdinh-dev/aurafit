import {
  checkTargetWeight,
  deadlineChoiceOf,
  deadlineForChoice,
  deadlineIssue,
  deadlineNeed,
  defaultTargetKg,
  defaultsFor,
  effectiveExperience,
  effectiveFreeDays,
  effectivePace,
  effectiveStrictness,
  effectiveTargetDate,
  effectiveTargetKg,
  emptyDraft,
  hardAvailable,
  firstUnanswered,
  isAnswered,
  isSurveyComplete,
  isValueValid,
  minHealthyWeightKg,
  neighbours,
  resumeHref,
  sectionProgress,
  surveyPlan,
  surveyPlanInput,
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

describe('recomp + experience (NUT-18)', () => {
  const recomp = (patch = {}) => completeDraft({ choices: { ...completeDraft().choices, goal: 'recomp' }, ...patch });

  it('the goal answer needs the weight-training experience', () => {
    expect(isValueValid(question('goal'), recomp(), TODAY)).toBe(false);
    expect(isValueValid(question('goal'), recomp({ experience: 'intermediate' }), TODAY)).toBe(true);
    expect(isValueValid(question('goal'), completeDraft({ experience: null }), TODAY)).toBe(true);
  });

  it('experience only counts with recomp; recomp targets a lower weight like fat loss', () => {
    expect(effectiveExperience(recomp({ experience: 'advanced' }))).toBe('advanced');
    expect(effectiveExperience(completeDraft({ experience: 'advanced' }))).toBeNull();
    expect(checkTargetWeight({ goal: 'recomp', weightKg: 62, heightCm: 160, targetKg: 63 }).issue).toBe('not_lower');
  });

  it('"App quyết" follows the experience (BR-6) and protein is 2.2 g/kg', () => {
    const auto = (experience: 'beginner' | 'advanced') =>
      surveyTargets(ALL, recomp({ experience, choices: { ...recomp().choices, pace: 'auto' } }), TODAY).result!.explanation;
    expect(auto('beginner').resolvedPace).toBe('medium');
    expect(auto('advanced').resolvedPace).toBe('slow');
    expect(auto('advanced').proteinGPerKg).toBe(2.2);
  });
});

describe('deadline (NUT-17 FR-3)', () => {
  it('chips map to dates and back', () => {
    expect(deadlineForChoice('none', TODAY)).toBeNull();
    expect(deadlineForChoice('2', TODAY)).toBe('2027-02-11');
    expect(deadlineChoiceOf({ targetDate: '2027-02-11' }, TODAY)).toBe('2');
    expect(deadlineChoiceOf({ targetDate: null }, TODAY)).toBe('none');
    const custom = deadlineForChoice('custom', TODAY)!;
    expect(custom).toBe('2027-03-26'); // 15 weeks
    expect(deadlineChoiceOf({ targetDate: custom }, TODAY)).toBe('custom');
  });

  it('a deadline is 2 weeks to 2 years away, otherwise the target answer is invalid', () => {
    expect(deadlineIssue('2026-12-20', TODAY)).toBe('too_soon');
    expect(deadlineIssue('2029-01-01', TODAY)).toBe('too_far');
    expect(deadlineIssue('2027-02-11', TODAY)).toBeNull();
    expect(isValueValid(question('target'), completeDraft({ targetDate: '2026-12-01' }), TODAY)).toBe(false);
    expect(isValueValid(question('target'), completeDraft({ targetDate: '2027-02-11' }), TODAY)).toBe(true);
  });

  it('shows the rate it needs and is saved only with a valid target', () => {
    // 62 → 56 kg in 62 days: 0.68 kg/week = 1.09 %/week, faster than the 1 % limit
    const need = deadlineNeed(completeDraft({ targetDate: '2027-02-11' }), TODAY)!;
    expect(need.kgPerWeek).toBeCloseTo(0.677, 3);
    expect(need.status).toBe('over');
    expect(deadlineNeed(completeDraft({ targetDate: '2027-06-11' }), TODAY)!.status).toBe('easy');
    const d = completeDraft({ targetDate: '2027-06-11' });
    expect(effectiveTargetDate(visibleFor(ALL, d), d, TODAY)).toBe('2027-06-11');
    const skipped = completeDraft({ targetDate: '2027-06-11', targetSkipped: true });
    expect(effectiveTargetDate(visibleFor(ALL, skipped), skipped, TODAY)).toBeNull();
  });
});

describe('pace (Q9, NUT-17)', () => {
  it('"Cấp tốc" needs fat loss and BMI ≥ 23; otherwise the answer is invalid and saves as fast', () => {
    const hard = completeDraft({ choices: { ...completeDraft().choices, pace: 'hard' } }); // BMI 24.2
    expect(hardAvailable(hard)).toBe(true);
    expect(isValueValid(question('pace'), hard, TODAY)).toBe(true);
    const lean = { ...hard, weightKg: 56, targetWeightKg: 52 }; // BMI 21.9
    expect(hardAvailable(lean)).toBe(false);
    expect(isValueValid(question('pace'), lean, TODAY)).toBe(false);
    expect(effectivePace(visibleFor(ALL, lean), lean)).toBe('fast');
    const gain = { ...hard, choices: { ...hard.choices, goal: 'gain_muscle' }, targetWeightKg: 65 };
    expect(hardAvailable(gain)).toBe(false);
  });

  it('the plan uses the target, the deadline and the chosen pace', () => {
    const d = completeDraft({ targetDate: '2027-02-11' });
    const input = surveyPlanInput(ALL, d, TODAY)!;
    expect(input).toMatchObject({ goal: 'lose_fat', pace: 'medium', startDate: TODAY, targetWeightKg: 56, targetDate: '2027-02-11' });
    const plan = surveyPlan(ALL, d, TODAY)!;
    expect(plan.kcal).toBe(surveyTargets(ALL, d, TODAY).result!.targets.kcal);
    expect(plan.eta! > TODAY).toBe(true);
    expect(plan.deadline).toMatchObject({ status: 'over', meets: false });
    // 0.5 % of 62 kg = 0.31 kg/week planned (was a flat 0.5 kg before NUT-17)
    expect(plan.result.explanation.plannedKgPerWeek).toBeCloseTo(-0.31, 3);
    const hard = surveyPlan(ALL, d, TODAY, 'hard')!;
    expect(hard.kcal).toBeLessThan(plan.kcal);
    expect(surveyPlan(ALL, { ...d, heightCm: null }, TODAY)).toBeNull();
  });
});
