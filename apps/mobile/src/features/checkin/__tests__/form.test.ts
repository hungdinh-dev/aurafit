import { asFeeling, entryOf, formReducer, initForm, moveSleep, partsWith, savedOf, statusOf, type CheckinForm, type FormAction, type SavedToday } from '../form';

const NIGHT = { bedMin: 23 * 60 + 20, wakeMin: 6 * 60 + 30 };
const NOTHING: SavedToday = { weightKg: null, sleep: null, feeling: null };
const ALL: SavedToday = { weightKg: 68.7, sleep: { ...NIGHT, asleepMin: 401 }, feeling: 4 };

const open = (saved: SavedToday = NOTHING) => initForm({ weightKg: 68.9, sleep: NIGHT }, saved);
const after = (form: CheckinForm, ...actions: FormAction[]) => actions.reduce(formReducer, form);

describe('a prefilled number', () => {
  it('is not saved while nobody touched it', () => {
    expect(statusOf(open())).toEqual({ weight: 'suggested', sleep: 'suggested', feeling: 'suggested' });
    expect(entryOf(open())).toEqual({});
  });

  it('is saved once it is ticked, and not any more once the tick is gone', () => {
    const ticked = after(open(), { type: 'tick', part: 'weight' });
    expect(entryOf(ticked)).toEqual({ weightKg: 68.9 });
    expect(entryOf(after(ticked, { type: 'tick', part: 'weight' }))).toEqual({});
  });

  it('is saved once it is changed, also when it is changed back', () => {
    const changed = after(open(), { type: 'weightBy', kg: -0.1 }, { type: 'weightBy', kg: 0.1 });
    expect(entryOf(changed)).toEqual({ weightKg: 68.9 });
    expect(entryOf(after(open(), { type: 'sleepBy', end: 'bed', min: 10 }))).toEqual({ sleep: { bedMin: 23 * 60 + 30, wakeMin: 6 * 60 + 30 } });
  });
});

describe('changing', () => {
  it('moves the weight by exact tenths, within the limits of the weight form', () => {
    const steps = Array.from({ length: 30 }, (): FormAction => ({ type: 'weightBy', kg: -0.1 }));
    expect(after(open(), ...steps).weight.value).toBe(65.9);
    expect(after(open(), { type: 'weightBy', kg: -90 }).weight.value).toBe(25);
    expect(after(open(), { type: 'weightBy', kg: 900 }).weight.value).toBe(350);
  });

  it('moves the times across midnight, and never to something that is no night', () => {
    expect(moveSleep({ bedMin: 23 * 60 + 55, wakeMin: 360 }, 'bed', 10)).toEqual({ bedMin: 5, wakeMin: 360 });
    expect(moveSleep({ bedMin: 0, wakeMin: 360 }, 'bed', -10)).toEqual({ bedMin: 23 * 60 + 50, wakeMin: 360 });
    expect(moveSleep({ bedMin: 5 * 60 + 30, wakeMin: 6 * 60 + 30 }, 'bed', 10)).toBeNull();
    expect(moveSleep({ bedMin: 22 * 60, wakeMin: 14 * 60 }, 'wake', 10)).toBeNull();
    const short = initForm({ weightKg: 60, sleep: { bedMin: 0, wakeMin: 60 } }, NOTHING);
    expect(after(short, { type: 'sleepBy', end: 'wake', min: -10 })).toBe(short);
  });

  it('takes an answer back when the same face is tapped again', () => {
    const answered = after(open(), { type: 'feel', value: 2 });
    expect(entryOf(answered)).toEqual({ feeling: 2 });
    expect(entryOf(after(answered, { type: 'feel', value: 2 }))).toEqual({});
    expect(entryOf(after(answered, { type: 'feel', value: 5 }))).toEqual({ feeling: 5 });
  });
});

describe('what is saved already', () => {
  it('is shown as saved and not sent again', () => {
    expect(statusOf(open(ALL))).toEqual({ weight: 'saved', sleep: 'saved', feeling: 'saved' });
    expect(entryOf(open(ALL))).toEqual({});
  });

  it('is sent again only when it changed', () => {
    const changed = after(open(ALL), { type: 'weightBy', kg: 0.2 }, { type: 'feel', value: 1 });
    expect(entryOf(changed)).toEqual({ weightKg: 68.9, feeling: 1 });
    expect(partsWith(changed, 'saved')).toEqual(['sleep']);
  });

  it('cannot be unticked: the tick takes the change back', () => {
    expect(after(open(ALL), { type: 'tick', part: 'weight' })).toEqual(open(ALL));
    expect(after(open(ALL), { type: 'weightBy', kg: 0.2 }, { type: 'tick', part: 'weight' })).toEqual(open(ALL));
    expect(after(open(ALL), { type: 'feel', value: 2 }, { type: 'feel', value: 2 })).toEqual(open(ALL));
  });

  it('counts as saved again when the times are moved back', () => {
    const back = after(open(ALL), { type: 'sleepBy', end: 'wake', min: 10 }, { type: 'sleepBy', end: 'wake', min: -10 });
    expect(back).toEqual(open(ALL));
  });
});

describe('after saving', () => {
  const marked = after(open(), { type: 'tick', part: 'weight' }, { type: 'tick', part: 'sleep' }, { type: 'feel', value: 3 });
  const entry = entryOf(marked);

  it('everything saved is what the reply speaks about', () => {
    const done = after(marked, { type: 'saved', entry, parts: ['weight', 'sleep', 'feeling'] });
    expect(savedOf(done)).toEqual({ weightKg: 68.9, sleep: NIGHT, feeling: 3 });
    expect(partsWith(done, 'marked')).toEqual([]);
  });

  it('a part that failed keeps its number and is still to be saved', () => {
    const partly = after(marked, { type: 'saved', entry, parts: ['weight'] });
    expect(savedOf(partly)).toEqual({ weightKg: 68.9, sleep: null, feeling: null });
    expect(entryOf(partly)).toEqual({ sleep: NIGHT, feeling: 3 });
  });
});

it('shows a stored feeling only when it is one of the faces', () => {
  expect([asFeeling(1), asFeeling(5), asFeeling(0), asFeeling(3.5), asFeeling(null)]).toEqual([1, 5, null, null, null]);
});
