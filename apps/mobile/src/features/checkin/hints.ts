/** Which small text goes with the numbers shown. Pure – tested in `__tests__/hints.test.ts`. */
import type { WeightNote } from './defaults';
import type { CheckinForm, PartStatus } from './form';

export type Hint = 'yesterday' | 'last' | 'suggested' | 'some' | 'feelingLeft' | 'all';

/**
 * The line under the title says what the dim numbers are: yesterday's, the last ones, or a guess. With
 * something saved already it only speaks about the rest.
 */
export function hintOf({ weight, sleep, feeling }: CheckinForm, note: WeightNote): Hint {
  if (weight.saved !== null && sleep.saved !== null) return feeling.saved === null ? 'feelingLeft' : 'all';
  if (weight.saved !== null || sleep.saved !== null || feeling.saved !== null) return 'some';
  if (note === 'yesterday') return 'yesterday';
  return note === 'survey' || note === 'suggested' ? 'suggested' : 'last';
}

/** Where the weight shown comes from; a confirmed one is of this morning. */
export function weightNoteOf(note: WeightNote, status: PartStatus, morning: boolean): WeightNote | 'morning' | 'today' | 'saved' {
  if (status === 'saved') return 'saved';
  if (status === 'marked') return morning ? 'morning' : 'today';
  return note;
}
