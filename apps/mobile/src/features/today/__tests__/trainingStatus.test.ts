import { isTrainingLeft, trainingStatus, type TrainingDayInput } from '../trainingStatus';

const day = (patch: Partial<TrainingDayInput> = {}): TrainingDayInput => ({
  isToday: true,
  planned: null,
  completed: 0,
  doneName: null,
  sport: null,
  activeKcal: 0,
  trainingDay: false,
  ...patch,
});
const push = { name: 'Push', exercises: [1, 2] };

describe('trainingStatus', () => {
  it('names the scheduled session before it is trained, also when some cardio was logged', () => {
    expect(trainingStatus(day({ planned: push }))).toEqual({ kind: 'planned', name: 'Push', exercises: 2 });
    expect(trainingStatus(day({ planned: push, activeKcal: 120 }))).toEqual({ kind: 'planned', name: 'Push', exercises: 2 });
  });

  it('says done after training, with the session that was really trained', () => {
    expect(trainingStatus(day({ planned: push, completed: 1, activeKcal: 160 }))).toEqual({ kind: 'done', name: 'Push' });
    expect(trainingStatus(day({ planned: push, completed: 1, doneName: 'Pull' }))).toEqual({ kind: 'done', name: 'Pull' });
    expect(trainingStatus(day({ completed: 1 }))).toEqual({ kind: 'done', name: null });
  });

  it('says a past session was missed instead of calling the day a rest day', () => {
    expect(trainingStatus(day({ isToday: false, planned: push }))).toEqual({ kind: 'missed', name: 'Push' });
  });

  it('is a rest day only without a session, movement or sport', () => {
    expect(trainingStatus(day())).toEqual({ kind: 'rest' });
    expect(trainingStatus(day({ activeKcal: 210 }))).toEqual({ kind: 'active', kcal: 210 });
    expect(trainingStatus(day({ sport: 'badminton' }))).toEqual({ kind: 'sport', sport: 'badminton' });
  });

  it('never calls a weights day of the survey a rest day', () => {
    expect(trainingStatus(day({ trainingDay: true }))).toEqual({ kind: 'trainingDay', missed: false });
    expect(trainingStatus(day({ trainingDay: true, isToday: false }))).toEqual({ kind: 'trainingDay', missed: true });
    // A session, movement or a sport says more than "weights day".
    expect(trainingStatus(day({ trainingDay: true, planned: push })).kind).toBe('planned');
    expect(trainingStatus(day({ trainingDay: true, activeKcal: 210 })).kind).toBe('active');
    expect(trainingStatus(day({ trainingDay: true, sport: 'badminton' })).kind).toBe('sport');
  });

  it('knows whether training is still open', () => {
    expect(isTrainingLeft({ kind: 'planned', name: 'Push', exercises: 2 })).toBe(true);
    expect(isTrainingLeft({ kind: 'sport', sport: 'badminton' })).toBe(true);
    expect(isTrainingLeft({ kind: 'trainingDay', missed: false })).toBe(true);
    expect(isTrainingLeft({ kind: 'done', name: 'Push' })).toBe(false);
    expect(isTrainingLeft({ kind: 'rest' })).toBe(false);
  });
});
