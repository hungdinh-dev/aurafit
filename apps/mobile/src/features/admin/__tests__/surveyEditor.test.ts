import {
  SURVEY_QUESTIONS,
  defaultSurveyConfig,
  resolveSurvey,
  surveyConfigSchema,
  type SurveyConfig,
} from '@/features/appConfig/survey';

import {
  MAX_OPTIONS,
  canEditOptionList,
  cleanSurveyConfig,
  countSurveyChanges,
  editorOptions,
  enabledCount,
  fieldText,
  hasOptions,
  newCustomKey,
  nextOptionKey,
  normalizeSurveyConfig,
  reduceSurvey,
  surveyIssues,
  surveyRows,
  type SurveyEditAction,
} from '../surveyEditor';

const base = () => normalizeSurveyConfig(defaultSurveyConfig());
const apply = (config: SurveyConfig, ...actions: SurveyEditAction[]) => actions.reduce(reduceSurvey, config);
const q = (config: SurveyConfig, key: string) => config.questions.find((x) => x.key === key)!;
const keys = (config: SurveyConfig) => config.questions.map((x) => x.key);

describe('normalizeSurveyConfig', () => {
  it('lists every built-in once, grouped by section, from nothing', () => {
    const n = normalizeSurveyConfig(null);
    expect(n.questions).toHaveLength(SURVEY_QUESTIONS.length);
    expect(keys(n)).toEqual(resolveSurvey(null).map((r) => r.key));
    // `mind` is off by default, locked ones are on.
    expect(q(n, 'mind').enabled).toBe(false);
    expect(q(n, 'goal').enabled).toBe(true);
  });

  it('keeps the override order, drops unknown keys and duplicates, forces locked on', () => {
    const n = normalizeSurveyConfig({
      schema: 1,
      questions: [
        { key: 'obstacle', enabled: true },
        { key: 'focus', enabled: false },
        { key: 'focus', enabled: true },
        { key: 'goal', enabled: false },
        { key: 'unknown_thing', enabled: true },
      ],
    });
    expect(keys(n).slice(0, 4)).toEqual(['obstacle', 'focus', 'goal', 'mind']);
    expect(q(n, 'focus').enabled).toBe(false);
    expect(q(n, 'goal').enabled).toBe(true);
    expect(keys(n)).not.toContain('unknown_thing');
  });
});

describe('cleanSurveyConfig / countSurveyChanges', () => {
  it('the defaults produce a body without text patches, and zero changes', () => {
    const clean = cleanSurveyConfig(base());
    expect(clean.questions.every((x) => !x.title && !x.subtitle && !x.options)).toBe(true);
    expect(surveyConfigSchema.safeParse(clean).success).toBe(true);
    expect(countSurveyChanges(defaultSurveyConfig(), base())).toBe(0);
  });

  it('drops empty texts and texts equal to the default', () => {
    const def = SURVEY_QUESTIONS.find((x) => x.key === 'obstacle')!;
    const c = apply(
      base(),
      { type: 'setText', key: 'obstacle', field: 'title', lang: 'vi', value: def.title.vi },
      { type: 'setText', key: 'obstacle', field: 'subtitle', lang: 'en', value: '   ' }
    );
    expect(q(cleanSurveyConfig(c), 'obstacle')).toEqual({ key: 'obstacle', enabled: true });
    expect(countSurveyChanges(base(), c)).toBe(0);
  });

  it('counts toggles, texts, options and order once each', () => {
    const c = apply(
      base(),
      { type: 'toggle', key: 'focus', enabled: false },
      { type: 'setText', key: 'focus', field: 'title', lang: 'vi', value: 'Mới' },
      { type: 'setText', key: 'focus', field: 'title', lang: 'en', value: 'New' },
      { type: 'removeOption', key: 'obstacle', index: 0 },
      { type: 'move', key: 'goal', dir: -1 }
    );
    // toggle + title (one field, two languages) + options + order in "goal" section
    expect(countSurveyChanges(base(), c)).toBe(4);
    expect(countSurveyChanges(c, c)).toBe(0);
  });

  it('counts an added custom question once, and its section move as one change', () => {
    const added = apply(base(), { type: 'addCustom', key: 'custom_abc123', section: 'life', kind: 'single' });
    expect(countSurveyChanges(base(), added)).toBe(1);
    const moved = reduceSurvey(added, { type: 'setCustom', key: 'custom_abc123', section: 'plan' });
    expect(countSurveyChanges(added, moved)).toBe(1);
  });

  it('keeps the full option list of training / coach when one text changes', () => {
    const c = apply(base(), { type: 'setOptionText', key: 'training', index: 1, field: 'label', lang: 'vi', value: 'Chạy bộ' });
    const opts = q(cleanSurveyConfig(c), 'training').options!;
    expect(opts.map((o) => o.key)).toEqual(['gym', 'cardio', 'sports', 'yoga', 'none']);
    // resolveSurvey reads an unlocked list as the whole list: nothing disappears.
    const resolved = resolveSurvey(cleanSurveyConfig(c)).find((x) => x.key === 'training')!;
    expect(resolved.options).toHaveLength(5);
    expect(resolved.options[1]!.label.vi).toBe('Chạy bộ');
  });

  it('stores only changed option texts of locked questions', () => {
    // Goal options: lose_fat, recomp, maintain, gain_muscle (NUT-17 added recomp).
    const c = apply(base(), { type: 'setOptionText', key: 'goal', index: 3, field: 'hint', lang: 'en', value: 'Lean bulk' });
    expect(q(cleanSurveyConfig(c), 'goal').options).toEqual([{ key: 'gain_muscle', label: {}, hint: { en: 'Lean bulk' } }]);
  });
});

describe('reduceSurvey', () => {
  it('never turns off a locked question', () => {
    const c = base();
    expect(reduceSurvey(c, { type: 'toggle', key: 'size', enabled: false })).toBe(c);
  });

  it('moves only inside a section', () => {
    const c = base();
    const firstBody = c.questions.findIndex((x) => x.key === 'about');
    // `about` is the first question of "body": moving it up would leave the section.
    expect(reduceSurvey(c, { type: 'move', key: 'about', dir: -1 })).toBe(c);
    const down = reduceSurvey(c, { type: 'move', key: 'about', dir: 1 });
    expect(keys(down)[firstBody]).toBe('size');
    expect(keys(down)[firstBody + 1]).toBe('about');
  });

  it('edits option lists only where allowed, within 2…10 options', () => {
    const c = base();
    expect(reduceSurvey(c, { type: 'removeOption', key: 'goal', index: 0 })).toBe(c);
    expect(reduceSurvey(c, { type: 'addOption', key: 'coach' })).toBe(c);
    let x = c;
    for (let i = 0; i < 20; i += 1) x = reduceSurvey(x, { type: 'addOption', key: 'obstacle' });
    expect(editorOptions(q(x, 'obstacle'))).toHaveLength(MAX_OPTIONS);
    let y = c;
    for (let i = 0; i < 20; i += 1) y = reduceSurvey(y, { type: 'removeOption', key: 'goal', index: 0 });
    for (let i = 0; i < 20; i += 1) y = reduceSurvey(y, { type: 'removeOption', key: 'obstacle', index: 0 });
    expect(editorOptions(q(y, 'obstacle'))).toHaveLength(2);
  });

  it('reorders options', () => {
    const c = reduceSurvey(base(), { type: 'moveOption', key: 'obstacle', index: 0, dir: 1 });
    expect(editorOptions(q(c, 'obstacle')).map((o) => o.key).slice(0, 2)).toEqual(['motivation', 'time']);
    expect(reduceSurvey(c, { type: 'moveOption', key: 'obstacle', index: 0, dir: -1 })).toBe(c);
  });

  it('adds a custom question at the end of its section, edits and removes it', () => {
    let c = reduceSurvey(base(), { type: 'addCustom', key: 'custom_q1', section: 'goal', kind: 'multi' });
    const goalKeys = c.questions.filter((x) => (x.custom?.section ?? 'goal') === 'goal').map((x) => x.key);
    const at = keys(c).indexOf('custom_q1');
    expect(keys(c)[at - 1]).toBe('mind'); // last built-in of "goal"
    expect(goalKeys).toContain('custom_q1');
    expect(q(c, 'custom_q1').custom).toEqual({ section: 'goal', kind: 'multi', maxPick: 3 });

    c = apply(
      c,
      { type: 'setText', key: 'custom_q1', field: 'title', lang: 'vi', value: 'Bạn ngủ mấy tiếng?' },
      { type: 'setOptionText', key: 'custom_q1', index: 0, field: 'label', lang: 'vi', value: 'Dưới 6' },
      { type: 'setOptionText', key: 'custom_q1', index: 1, field: 'label', lang: 'vi', value: 'Trên 6' },
      { type: 'setCustom', key: 'custom_q1', kind: 'single' }
    );
    expect(q(c, 'custom_q1').custom).toEqual({ section: 'goal', kind: 'single' });
    const clean = cleanSurveyConfig(c);
    expect(surveyConfigSchema.safeParse(clean).success).toBe(true);
    const resolved = resolveSurvey(clean).find((x) => x.key === 'custom_q1')!;
    expect(resolved.enabled).toBe(true);
    expect(resolved.options.map((o) => o.label.vi)).toEqual(['Dưới 6', 'Trên 6']);

    expect(keys(reduceSurvey(c, { type: 'removeCustom', key: 'custom_q1' }))).not.toContain('custom_q1');
    // Built-ins cannot be removed, keys must be custom_*.
    expect(reduceSurvey(c, { type: 'removeCustom', key: 'focus' })).toBe(c);
    expect(reduceSurvey(c, { type: 'addCustom', key: 'focus2', section: 'goal', kind: 'single' })).toBe(c);
  });

  it('keeps "pick up to" within the number of options', () => {
    const c = apply(
      base(),
      { type: 'addCustom', key: 'custom_m', section: 'plan', kind: 'multi' },
      { type: 'setCustom', key: 'custom_m', maxPick: 9 }
    );
    expect(q(c, 'custom_m').custom?.maxPick).toBe(9);
    expect(q(cleanSurveyConfig(c), 'custom_m').custom).toEqual({ section: 'plan', kind: 'multi', maxPick: 2 });
  });

  it('stops adding questions at 30', () => {
    let c = base();
    for (let i = 0; i < 40; i += 1) {
      c = reduceSurvey(c, { type: 'addCustom', key: `custom_n${i}`, section: 'plan', kind: 'single' });
    }
    expect(c.questions).toHaveLength(30);
  });
});

describe('surveyRows', () => {
  it('numbers the enabled questions in order and marks section edges', () => {
    const c = reduceSurvey(base(), { type: 'toggle', key: 'obstacle', enabled: false });
    const rows = surveyRows(c, 'vi');
    const enabled = rows.filter((r) => r.n != null);
    expect(enabled.map((r) => r.n)).toEqual(enabled.map((_, i) => i + 1));
    expect(rows.find((r) => r.key === 'obstacle')!.n).toBeNull();
    expect(enabledCount(c)).toBe(enabled.length);
    const about = rows.find((r) => r.key === 'about')!;
    expect(about.canMoveUp).toBe(false);
    expect(about.canMoveDown).toBe(true);
    expect(rows.find((r) => r.key === 'goal')!.locked).toBe(true);
  });

  it('shows English titles, falling back to Vietnamese for custom questions', () => {
    const c = apply(
      base(),
      { type: 'addCustom', key: 'custom_x', section: 'plan', kind: 'single' },
      { type: 'setText', key: 'custom_x', field: 'title', lang: 'vi', value: 'Chỉ tiếng Việt' }
    );
    const rows = surveyRows(c, 'en');
    expect(rows.find((r) => r.key === 'focus')!.title).toBe('What do you want to improve?');
    expect(rows.find((r) => r.key === 'custom_x')!.title).toBe('Chỉ tiếng Việt');
    expect(rows.find((r) => r.key === 'custom_x')!.enabled).toBe(true);
    // Its two options are still empty: publishing is blocked until they get a text.
    expect(surveyIssues(c)).toContainEqual({ key: 'custom_x', kind: 'emptyOption' });
    // Removing one leaves fewer than 2: the app would not ask it.
    const one = reduceSurvey(c, { type: 'removeOption', key: 'custom_x', index: 0 });
    expect(one).toBe(c); // minimum 2 options
  });

  it('numbers a custom question only once it has 2 options', () => {
    const c = normalizeSurveyConfig({
      schema: 1,
      questions: [
        { key: 'custom_one', enabled: true, options: [{ key: 'o1', label: { vi: 'A' } }], custom: { section: 'plan', kind: 'single' } },
      ],
    });
    const row = surveyRows(c, 'vi').find((r) => r.key === 'custom_one')!;
    expect(row.n).toBeNull();
    expect(row.enabled).toBe(true);
    expect(surveyIssues(c)).toContainEqual({ key: 'custom_one', kind: 'noTitle' });
    expect(surveyIssues(c)).toContainEqual({ key: 'custom_one', kind: 'fewOptions' });
  });
});

describe('surveyIssues', () => {
  it('flags custom questions without a title or options, and empty new options', () => {
    const c = apply(
      base(),
      { type: 'addCustom', key: 'custom_a', section: 'life', kind: 'single' },
      { type: 'addOption', key: 'obstacle' }
    );
    const issues = surveyIssues(c);
    expect(issues).toEqual(
      expect.arrayContaining([
        { key: 'custom_a', kind: 'noTitle' },
        { key: 'custom_a', kind: 'emptyOption' },
        { key: 'obstacle', kind: 'emptyOption' },
      ])
    );
    expect(surveyIssues(base())).toEqual([]);
  });
});

describe('helpers', () => {
  it('field text: stored text, else built-in text; an emptied field stays empty', () => {
    expect(fieldText(undefined, { vi: 'A', en: 'B' }, 'en')).toBe('B');
    expect(fieldText({ vi: '' }, { vi: 'A', en: 'B' }, 'vi')).toBe('');
    expect(fieldText({ vi: 'C' }, { vi: 'A', en: 'B' }, 'vi')).toBe('C');
  });

  it('which questions have editable option lists', () => {
    const c = base();
    expect(canEditOptionList(q(c, 'focus'))).toBe(true);
    expect(canEditOptionList(q(c, 'goal'))).toBe(false);
    expect(canEditOptionList(q(c, 'training'))).toBe(false);
    expect(hasOptions(q(c, 'size'))).toBe(false);
    expect(hasOptions(q(c, 'about'))).toBe(false);
    expect(hasOptions(q(c, 'coach'))).toBe(true);
  });

  it('generates keys that pass the schema', () => {
    expect(nextOptionKey([{ key: 'o1' }, { key: 'o3' }])).toBe('o2');
    const key = newCustomKey(() => 0.5);
    expect(key).toMatch(/^custom_[a-z0-9]{6}$/);
  });
});
