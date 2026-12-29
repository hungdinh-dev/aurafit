import { isTrainingDay, parseSurveyTraining } from './trainingDay';

describe('parseSurveyTraining', () => {
  it('keeps known weekdays once', () => {
    expect(parseSurveyTraining({ training: { kinds: ['cardio', 3], days: [2, 4, 4, 9, '5'] } })).toEqual({ kinds: ['cardio'], days: [2, 4] });
    expect(parseSurveyTraining({ training: {} })).toEqual({ kinds: [], days: [] });
  });
  it('is null without a training answer', () => {
    for (const answers of [null, undefined, 'x', [], {}, { training: null }, { training: [1] }]) {
      expect(parseSurveyTraining(answers)).toBeNull();
    }
  });
});

describe('isTrainingDay', () => {
  // 2026-12-14 is a Monday (ISO 1), 2026-12-17 a Thursday (ISO 4).
  const survey = { kinds: ['gym', 'cardio'], days: [1, 2, 3, 5, 6] };
  const none = { trained: false, program: null };
  it('without a program, follows the survey training days when gym was picked', () => {
    expect(isTrainingDay({ day: '2026-12-14', ...none, survey })).toBe(true);
    expect(isTrainingDay({ day: '2026-12-17', ...none, survey })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-14', ...none, survey: { kinds: ['cardio'], days: [1] } })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-14', ...none, survey: null })).toBe(false);
  });
  it('with a program, the calendar decides whatever the survey says', () => {
    expect(isTrainingDay({ day: '2026-12-14', trained: false, program: { planned: false }, survey })).toBe(false);
    expect(isTrainingDay({ day: '2026-12-17', trained: false, program: { planned: true }, survey })).toBe(true);
  });
  it('a finished weights session makes it a training day', () => {
    expect(isTrainingDay({ day: '2026-12-17', trained: true, program: null, survey })).toBe(true);
    expect(isTrainingDay({ day: '2026-12-17', trained: true, program: { planned: false }, survey })).toBe(true);
  });
});
