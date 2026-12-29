import { clearDraft, draftKey, draftOf, updateDraft, useMeetingStore } from '../store';

const draft = (key: string) => draftOf(useMeetingStore.getState(), key);
const thisWeek = draftKey('user-1', '2026-12-28');

beforeEach(clearDraft);

describe('answers of the open meeting', () => {
  it('are kept until the meeting is saved', () => {
    updateDraft(thisWeek, { step: 3 });
    updateDraft(thisWeek, { finding: { code: 'sleep_kcal', answer: 'yes' }, choice: 'add' });
    expect(draft(thisWeek)).toEqual({ step: 3, choice: 'add', thin: null, finding: { code: 'sleep_kcal', answer: 'yes' } });
    clearDraft();
    expect(draft(thisWeek)).toEqual({ step: 1, choice: null, thin: null, finding: null });
  });

  it('belong to one account and one week', () => {
    updateDraft(thisWeek, { step: 4, choice: 'lighter' });
    expect(draft(draftKey('user-2', '2026-12-28')).choice).toBeNull();
    expect(draft(draftKey('user-1', '2027-01-04')).step).toBe(1);
    // Another meeting starts empty and takes the place of the old one.
    updateDraft(draftKey('user-1', '2027-01-04'), { step: 2 });
    expect(draft(draftKey('user-1', '2027-01-04'))).toEqual({ step: 2, choice: null, thin: null, finding: null });
    expect(draft(thisWeek).choice).toBeNull();
  });
});
