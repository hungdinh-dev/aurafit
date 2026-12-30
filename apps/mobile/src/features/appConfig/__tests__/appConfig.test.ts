import { colors } from '@/ui/theme';

import { parseClientConfig } from '../api';
import {
  SURVEY_QUESTIONS,
  defaultSurveyConfig,
  resolveSurvey,
  surveyConfigSchema,
  visibleQuestions,
  type SurveyConfig,
} from '../survey';
import { THEME_PRESETS, accentTokens, contrastChecks, defaultThemeConfig, themePasses, type ThemeConfig } from '../theme';

const keys = (qs: { key: string }[]) => qs.map((q) => q.key);

describe('resolveSurvey', () => {
  it('without a published config gives the built-in order (sections kept) with the draft question off', () => {
    const all = resolveSurvey(null);
    expect(keys(all)).toEqual(['focus', 'goal', 'obstacle', 'mind', 'about', 'size', 'target', 'activity', 'training', 'pace', 'coach']);
    expect(all.find((q) => q.key === 'mind')?.enabled).toBe(false);
    expect(all.filter((q) => q.enabled)).toHaveLength(10);
  });

  it('the default config reproduces the built-in survey', () => {
    expect(resolveSurvey(defaultSurveyConfig())).toEqual(resolveSurvey(null));
    expect(surveyConfigSchema.safeParse(defaultSurveyConfig()).success).toBe(true);
  });

  it('applies order inside a section, toggles and text patches; locked questions stay on', () => {
    const config: SurveyConfig = {
      schema: 1,
      questions: [
        { key: 'obstacle', enabled: true, title: { vi: 'Điều gì hay cản bạn?' } },
        { key: 'focus', enabled: false },
        { key: 'goal', enabled: false },
        { key: 'about', enabled: true },
      ],
    };
    const all = resolveSurvey(config);
    expect(keys(all).slice(0, 4)).toEqual(['obstacle', 'focus', 'goal', 'mind']);
    expect(all[0]!.title).toEqual({ vi: 'Điều gì hay cản bạn?', en: 'What usually gets in your way?' });
    expect(all.find((q) => q.key === 'focus')?.enabled).toBe(false);
    expect(all.find((q) => q.key === 'goal')?.enabled).toBe(true);
  });

  it('locked options only change text; unlocked lists are replaced', () => {
    const config: SurveyConfig = {
      schema: 1,
      questions: [
        { key: 'goal', enabled: true, options: [{ key: 'maintain', label: { vi: 'Giữ dáng' } }, { key: 'extra', label: { vi: 'Thêm' } }] },
        { key: 'obstacle', enabled: true, options: [{ key: 'time', label: {} }, { key: 'kids', label: { vi: 'Con nhỏ', en: 'Small kids' } }] },
      ],
    };
    const all = resolveSurvey(config);
    const goal = all.find((q) => q.key === 'goal')!;
    expect(keys(goal.options)).toEqual(['lose_fat', 'recomp', 'maintain', 'gain_muscle']);
    expect(goal.options[2]!.label.vi).toBe('Giữ dáng');
    const obstacle = all.find((q) => q.key === 'obstacle')!;
    expect(keys(obstacle.options)).toEqual(['time', 'kids']);
    expect(obstacle.options[0]!.label.vi).toBe('Không có thời gian');
  });

  it('custom questions need two options; unknown built-in keys are dropped', () => {
    const config: SurveyConfig = {
      schema: 1,
      questions: [
        {
          key: 'custom_ab12',
          enabled: true,
          title: { vi: 'Bạn biết AuraFit từ đâu?' },
          custom: { section: 'plan', kind: 'single' },
          options: [{ key: 'friend', label: { vi: 'Bạn bè' } }, { key: 'ads', label: { vi: 'Quảng cáo' } }],
        },
        { key: 'custom_solo', enabled: true, custom: { section: 'goal', kind: 'multi' }, options: [{ key: 'a', label: { vi: 'A' } }] },
        {
          key: 'custom_blank',
          enabled: true,
          title: { vi: 'Câu trống' },
          custom: { section: 'goal', kind: 'single' },
          options: [{ key: 'a', label: { vi: 'A' } }, { key: 'b', label: {} }],
        },
        { key: 'unknown_builtin', enabled: true },
      ],
    };
    const all = resolveSurvey(config);
    // Built-ins missing from the override follow the listed questions of their section.
    expect(keys(all.filter((q) => q.section === 'plan'))).toEqual(['custom_ab12', 'pace', 'coach']);
    expect(all.find((q) => q.key === 'custom_ab12')?.enabled).toBe(true);
    expect(all.find((q) => q.key === 'custom_solo')?.enabled).toBe(false);
    expect(all.find((q) => q.key === 'custom_blank')?.enabled).toBe(false);
    expect(all.find((q) => q.key === 'custom_blank')?.options).toHaveLength(1);
    expect(all.some((q) => q.key === 'unknown_builtin')).toBe(false);
  });

  it('maintain hides target and pace; the mind question needs focus "mind" and to be on', () => {
    const on: SurveyConfig = { schema: 1, questions: [{ key: 'mind', enabled: true }] };
    const all = resolveSurvey(on);
    expect(keys(visibleQuestions(all, { goal: 'maintain', focus: ['nutrition'] }))).not.toEqual(
      expect.arrayContaining(['target', 'pace', 'mind']),
    );
    expect(keys(visibleQuestions(all, { goal: 'lose_fat', focus: ['mind'] }))).toEqual(
      expect.arrayContaining(['target', 'pace', 'mind']),
    );
  });

  it('every built-in choice question has unique option keys', () => {
    for (const q of SURVEY_QUESTIONS) {
      expect(new Set(keys(q.options)).size).toBe(q.options.length);
    }
  });
});

describe('theme config', () => {
  const preset = (key: string): ThemeConfig => {
    const p = THEME_PRESETS.find((x) => x.key === key)!;
    return { schema: 1, preset: p.key, dark: { tint: p.dark }, light: { tint: p.light } };
  };

  it('the default config keeps the built-in tokens', () => {
    expect(accentTokens(defaultThemeConfig(), 'light')).toEqual({
      tint: colors.light.tint,
      onTint: colors.light.onTint,
      tintText: colors.light.tintText,
      tintSoft: colors.light.tintSoft,
    });
    expect(themePasses(defaultThemeConfig())).toBe(true);
  });

  it('every preset passes, a pale light accent does not', () => {
    expect(THEME_PRESETS.filter((p) => !themePasses(preset(p.key))).map((p) => p.key)).toEqual([]);
    const pale: ThemeConfig = { schema: 1, preset: 'custom', dark: { tint: '#D4E157' }, light: { tint: '#9EA700' } };
    expect(contrastChecks(pale).find((c) => c.id === 'lightText')?.pass).toBe(false);
    expect(themePasses(pale)).toBe(false);
  });

  it('button text: the app tokens on a preset, black or white on a hand-picked pair', () => {
    expect(accentTokens(preset('orange'), 'dark').onTint).toBe(colors.dark.onTint);
    expect(accentTokens(preset('violet'), 'light').onTint).toBe('#FFFFFF');
    const custom: ThemeConfig = { schema: 1, preset: 'custom', dark: { tint: '#FFFF00' }, light: { tint: '#9EA700' } };
    expect(accentTokens(custom, 'dark').onTint).toBe('#000000');
  });
});

describe('parseClientConfig', () => {
  it('drops entries that fail validation instead of throwing', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const parsed = parseClientConfig({
      survey: { version: 3, body: { schema: 2, questions: [] } },
      theme: { version: 1, body: { schema: 1, preset: 'blue', dark: { tint: '#5AB0FF' }, light: { tint: '#0062CC' } } },
    });
    expect(parsed.survey).toBeNull();
    expect(parsed.theme?.version).toBe(1);
    const training = (body: object) => parseClientConfig({ training: { version: 2, body } }).training;
    expect(training({ v: 1, remind: true, remindAfterMin: 30, autoEndHours: 3 })?.body).toEqual({ remind: true, remindAfterMin: 30, autoEndHours: 3 });
    expect(training({ remind: true, remindAfterMin: 120, autoEndHours: 2 })).toBeNull();
    expect(parseClientConfig(null)).toEqual({ survey: null, theme: null, training: null });
    warn.mockRestore();
  });
});
