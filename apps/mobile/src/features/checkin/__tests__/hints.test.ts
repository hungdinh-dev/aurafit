import { initForm, type SavedToday } from '../form';
import { hintOf, weightNoteOf } from '../hints';

const NIGHT = { bedMin: 23 * 60, wakeMin: 6 * 60 + 30 };
const form = (saved: Partial<SavedToday> = {}) =>
  initForm({ weightKg: 68.9, sleep: NIGHT }, { weightKg: null, sleep: null, feeling: null, ...saved });

it('says what the dim numbers are', () => {
  expect(hintOf(form(), 'yesterday')).toBe('yesterday');
  expect([hintOf(form(), 'daysAgo'), hintOf(form(), 'last')]).toEqual(['last', 'last']);
  expect([hintOf(form(), 'survey'), hintOf(form(), 'suggested')]).toEqual(['suggested', 'suggested']);
});

it('speaks only about the rest once something is saved', () => {
  expect(hintOf(form({ weightKg: 68.7 }), 'yesterday')).toBe('some');
  expect(hintOf(form({ feeling: 4 }), 'yesterday')).toBe('some');
  expect(hintOf(form({ weightKg: 68.7, sleep: NIGHT }), 'yesterday')).toBe('feelingLeft');
  expect(hintOf(form({ weightKg: 68.7, sleep: NIGHT, feeling: 4 }), 'yesterday')).toBe('all');
});

it('a confirmed weight is of this morning, later in the day of today', () => {
  expect(weightNoteOf('yesterday', 'suggested', true)).toBe('yesterday');
  expect([weightNoteOf('yesterday', 'marked', true), weightNoteOf('yesterday', 'marked', false)]).toEqual(['morning', 'today']);
  expect(weightNoteOf('yesterday', 'saved', true)).toBe('saved');
});
