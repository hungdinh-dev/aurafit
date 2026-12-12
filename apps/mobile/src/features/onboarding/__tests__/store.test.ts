import type { StateStorage } from 'zustand/middleware';

import { SURVEY_DRAFT_KEY, SURVEY_DRAFT_VERSION, createSurveyStore, draftOf, emptyDraft, sanitizeDraft } from '../store';

jest.mock('@/lib/storage', () => ({
  kv: { getString: () => null, setString: () => undefined, remove: () => undefined },
}));

function memory(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: StateStorage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
  };
  return { map, storage };
}

describe('survey draft store', () => {
  it('edits answers; empty choices are removed; done is kept once', () => {
    const store = createSurveyStore(memory().storage);
    const s = store.getState();
    s.setChoice('focus', ['sleep']);
    s.setChoice('goal', 'lose_fat');
    s.setChoice('focus', []);
    s.markDone('goal');
    s.markDone('goal');
    expect(store.getState().choices).toEqual({ goal: 'lose_fat' });
    expect(store.getState().done).toEqual(['goal']);
  });

  it('persists the draft (survives a reload / the Google redirect)', () => {
    const mem = memory();
    const store = createSurveyStore(mem.storage);
    store.getState().update({ sex: 'female', heightCm: 160, pendingSave: true });
    const saved = JSON.parse(mem.map.get(SURVEY_DRAFT_KEY)!);
    expect(saved.version).toBe(SURVEY_DRAFT_VERSION);
    expect(saved.state).toMatchObject({ sex: 'female', heightCm: 160, pendingSave: true });

    const reloaded = createSurveyStore(mem.storage);
    expect(draftOf(reloaded.getState())).toEqual({ ...emptyDraft(), sex: 'female', heightCm: 160, pendingSave: true });
  });

  it('keeps a draft saved before the deadline / experience fields existed', () => {
    const old = { ...emptyDraft(), sex: 'male', choices: { goal: 'lose_fat' } } as Record<string, unknown>;
    delete old.experience;
    delete old.targetDate;
    const mem = memory({ [SURVEY_DRAFT_KEY]: JSON.stringify({ state: old, version: SURVEY_DRAFT_VERSION }) });
    expect(draftOf(createSurveyStore(mem.storage).getState())).toEqual({ ...emptyDraft(), sex: 'male', choices: { goal: 'lose_fat' } });
    expect(sanitizeDraft({ ...old, targetDate: 'soon' })).toEqual(emptyDraft());
  });

  it('starts a fresh draft from broken saved data', () => {
    const mem = memory({ [SURVEY_DRAFT_KEY]: JSON.stringify({ state: { mode: 'weird', choices: 3 }, version: SURVEY_DRAFT_VERSION }) });
    expect(draftOf(createSurveyStore(mem.storage).getState())).toEqual(emptyDraft());
    expect(sanitizeDraft(null)).toEqual(emptyDraft());
  });

  it('redo: a fresh draft for the account with the prefill; reset clears it', () => {
    const store = createSurveyStore(memory().storage);
    store.getState().update({ done: ['focus'], pendingSave: true });
    store.getState().startRedo('user-1', { weightKg: 70, choices: { goal: 'maintain' } });
    expect(draftOf(store.getState())).toEqual({
      ...emptyDraft('redo', 'user-1'),
      weightKg: 70,
      choices: { goal: 'maintain' },
    });
    store.getState().reset();
    expect(draftOf(store.getState())).toEqual(emptyDraft());
  });
});
