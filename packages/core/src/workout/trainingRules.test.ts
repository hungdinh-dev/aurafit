import { DEFAULT_TRAINING_RULES, endsBeforeAnswer, isValidTrainingRules, parseTrainingRules } from './trainingRules';

const rules = (patch: object) => ({ ...DEFAULT_TRAINING_RULES, ...patch });

describe('training rules (ADM-22)', () => {
  it('accepts the built-in rules', () => {
    expect(isValidTrainingRules(DEFAULT_TRAINING_RULES)).toBe(true);
  });

  it.each([{ remindAfterMin: 10 }, { remindAfterMin: 125 }, { remindAfterMin: 47 }, { autoEndHours: 1 }, { autoEndHours: 13 }, { autoEndHours: 2.5 }])(
    'refuses %p',
    (patch) => expect(isValidTrainingRules(rules(patch))).toBe(false)
  );

  it('gives the user half an hour to answer before the server ends the session', () => {
    expect(endsBeforeAnswer(rules({ remindAfterMin: 90, autoEndHours: 2 }))).toBe(false);
    expect(endsBeforeAnswer(rules({ remindAfterMin: 95, autoEndHours: 2 }))).toBe(true);
    expect(endsBeforeAnswer(rules({ remind: false, remindAfterMin: 120, autoEndHours: 2 }))).toBe(false);
  });

  it('reads a published body and nothing else', () => {
    expect(parseTrainingRules({ v: 1, remind: true, remindAfterMin: 30, autoEndHours: 4 })).toEqual({ remind: true, remindAfterMin: 30, autoEndHours: 4 });
    for (const bad of [null, 'x', [], {}, { ...DEFAULT_TRAINING_RULES, remindAfterMin: '45' }]) expect(parseTrainingRules(bad)).toBeNull();
  });
});
