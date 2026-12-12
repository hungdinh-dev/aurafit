import { redoPrefill, type RedoSource } from '../prefill';

const source: RedoSource = {
  profile: { sex: 'male', birth_date: '1990-05-02', height_cm: 176, activity_level: 'very_active' },
  weightKg: 70.04,
  goal: { goal_type: 'lose_fat', pace: 'fast', target_weight_kg: 66 },
  coach: { strictness: 'hardcore', free_days_per_week: 0 },
  lastAnswers: {
    focus: ['sleep', 'strength'],
    obstacle: 'time',
    training: { kinds: ['gym', 'cardio'], days: [1, 9, 3] },
    custom_kids: 'yes',
    size: { height_cm: 150, weight_kg: 90 },
    goal: 'gain_muscle',
  },
};

describe('redoPrefill', () => {
  it('pre-fills from the account and the last answers (account data wins)', () => {
    expect(redoPrefill(source)).toEqual({
      sex: 'male',
      birthYear: 1990,
      heightCm: 176,
      weightKg: 70,
      targetWeightKg: 66,
      trainingDays: [1, 3],
      freeDaysPerWeek: 0,
      choices: {
        focus: ['sleep', 'strength'],
        obstacle: 'time',
        training: ['gym', 'cardio'],
        custom_kids: 'yes',
        activity: 'active',
        goal: 'lose_fat',
        pace: 'fast',
        coach: 'hardcore',
      },
    });
  });

  it('recomp: experience from the profile, the saved deadline and "Cấp tốc"', () => {
    const out = redoPrefill({
      ...source,
      profile: { ...source.profile!, experience_level: 'advanced' },
      goal: { goal_type: 'recomp', pace: 'hard', target_weight_kg: 66, target_date: '2027-03-01' },
    });
    expect(out).toMatchObject({ experience: 'advanced', targetDate: '2027-03-01', choices: { goal: 'recomp', pace: 'hard' } });
  });

  it('maintaining has no pace answer', () => {
    const out = redoPrefill({ ...source, goal: { goal_type: 'maintain', pace: 'fast', target_weight_kg: null } });
    expect(out.choices).not.toHaveProperty('pace');
    expect(out.targetWeightKg).toBeUndefined();
  });

  it('survives missing or broken data', () => {
    expect(redoPrefill({ profile: null, weightKg: null, goal: null, coach: null, lastAnswers: 'oops' })).toEqual({ choices: {} });
    const out = redoPrefill({
      profile: { sex: 'other', birth_date: null, height_cm: null, activity_level: 'unknown' },
      weightKg: Number.NaN,
      goal: { goal_type: 'bulk', pace: 'x', target_weight_kg: null },
      coach: { strictness: 'medium', free_days_per_week: 9 },
      lastAnswers: { training: 'gym', focus: [1, 2] },
    });
    expect(out).toEqual({ choices: {} });
  });
});
