/**
 * Admin survey editor (AdminSurvey.dc.html · A23): pure editing of the published override body
 * (`surveyConfigSchema`, features/appConfig/survey.ts). No React, no I/O – unit tested.
 *
 * The editor works on a *normalized* config: every question (built-in and custom) listed once,
 * in display order, grouped by section. `cleanSurveyConfig()` turns it into the minimal body
 * that is saved / published (empty and unchanged texts dropped).
 */
import {
  BUILT_IN_QUESTION,
  SURVEY_SECTIONS,
  isBuiltInKey,
  resolveSurvey,
  type Lang,
  type LocalText,
  type QuestionKind,
  type ResolvedQuestion,
  type ShowWhen,
  type SurveyConfig,
  type SurveyOption,
  type SurveyQuestionDef,
  type SurveyQuestionOverride,
  type SurveySection,
} from '@/features/appConfig/survey';

/** Schema limits (surveyConfigSchema). */
export const MAX_OPTIONS = 10;
export const MIN_OPTIONS = 2;
export const MAX_QUESTIONS = 30;
export const MAX_TEXT = 200;

type TextPatch = { vi?: string; en?: string };
type OptionPatch = NonNullable<SurveyQuestionOverride['options']>[number];
export type CustomKind = 'single' | 'multi';

const def = (key: string): SurveyQuestionDef | null => (isBuiltInKey(key) ? BUILT_IN_QUESTION[key] : null);

export function sectionOf(q: SurveyQuestionOverride): SurveySection {
  return def(q.key)?.section ?? q.custom?.section ?? 'goal';
}

const sectionIndex = (s: SurveySection) => SURVEY_SECTIONS.indexOf(s);

/** Questions answered with a list of options (the dedicated number screens have none to edit). */
export function hasOptions(q: SurveyQuestionOverride): boolean {
  const d = def(q.key);
  if (!d) return true;
  return d.options.length > 0 && d.kind !== 'about';
}

/**
 * Options can be added, removed and reordered: custom questions and unlocked plain choice
 * questions. Locked ones (calorie formula) and the special screens (training days, coach) only
 * get new texts.
 */
export function canEditOptionList(q: SurveyQuestionOverride): boolean {
  const d = def(q.key);
  if (!d) return true;
  return !d.locked && (d.kind === 'single' || d.kind === 'multi');
}

// ---------------------------------------------------------------------------------------------
// Normalize / clean

/** Every question once, in display order (draft → live → built-in defaults all go through this). */
export function normalizeSurveyConfig(config: SurveyConfig | null | undefined): SurveyConfig {
  const byKey = new Map<string, SurveyQuestionOverride>();
  for (const q of config?.questions ?? []) if (!byKey.has(q.key)) byKey.set(q.key, q);
  const questions = resolveSurvey(config).map((r): SurveyQuestionOverride => {
    const o = byKey.get(r.key);
    const d = def(r.key);
    if (d) {
      const next: SurveyQuestionOverride = { ...(o ?? { key: r.key, enabled: !d.offByDefault }) };
      delete next.custom; // only meaningful for custom questions
      return { ...next, key: r.key, enabled: d.locked ? true : next.enabled };
    }
    return o as SurveyQuestionOverride;
  });
  return { schema: 1, questions };
}

/** Non-empty, trimmed texts that differ from `base`; undefined when nothing is left. */
function cleanText(patch: TextPatch | undefined, base?: LocalText): TextPatch | undefined {
  const out: TextPatch = {};
  for (const lang of ['vi', 'en'] as const) {
    const v = patch?.[lang]?.trim();
    if (v && v !== base?.[lang]) out[lang] = v;
  }
  return out.vi === undefined && out.en === undefined ? undefined : out;
}

function cleanOptions(q: SurveyQuestionOverride): OptionPatch[] | undefined {
  if (!q.options) return undefined;
  const d = def(q.key);
  if (!d) {
    return q.options.map((o) => {
      const hint = cleanText(o.hint);
      return { key: o.key, label: cleanText(o.label) ?? {}, ...(hint ? { hint } : null) };
    });
  }
  if (!hasOptions(q)) return undefined;
  const base = new Map(d.options.map((o) => [o.key, o]));
  const list = q.options.map((o) => {
    const b = base.get(o.key);
    const hint = cleanText(o.hint, b?.hint);
    return { key: o.key, label: cleanText(o.label, b?.label) ?? {}, ...(hint ? { hint } : null) };
  });
  const textsChanged = list.some((o) => o.label.vi !== undefined || o.label.en !== undefined || o.hint);
  if (d.locked || !canEditOptionList(q)) {
    // Locked questions: texts of existing keys only. Training / coach: the app needs every key,
    // and `resolveSurvey` reads an unlocked list as the full list – keep all of them.
    if (d.locked) {
      const changed = list.filter((o) => base.has(o.key) && (o.label.vi !== undefined || o.label.en !== undefined || o.hint));
      return changed.length > 0 ? changed : undefined;
    }
    if (!textsChanged) return undefined;
    return d.options.map((b) => list.find((o) => o.key === b.key) ?? { key: b.key, label: {} });
  }
  const sameKeys = list.length === d.options.length && list.every((o, i) => o.key === d.options[i]?.key);
  return sameKeys && !textsChanged ? undefined : list;
}

/** The minimal body to save / publish (also the form changes are counted on). */
export function cleanSurveyConfig(config: SurveyConfig): SurveyConfig {
  const questions = normalizeSurveyConfig(config).questions.map((q): SurveyQuestionOverride => {
    const d = def(q.key);
    const title = cleanText(q.title, d?.title);
    const subtitle = cleanText(q.subtitle, d?.subtitle);
    const options = cleanOptions(q);
    const out: SurveyQuestionOverride = { key: q.key, enabled: d?.locked ? true : q.enabled };
    if (title) out.title = title;
    if (subtitle) out.subtitle = subtitle;
    if (options) out.options = options;
    if (!d && q.custom) {
      // "Pick up to N" never above the number of options (the editor shows it clamped too).
      const maxPick = Math.max(1, Math.min(q.custom.maxPick ?? 3, q.options?.length || 1));
      out.custom =
        q.custom.kind === 'multi'
          ? { section: q.custom.section, kind: 'multi', maxPick }
          : { section: q.custom.section, kind: 'single' };
    }
    return out;
  });
  return { schema: 1, questions };
}

// ---------------------------------------------------------------------------------------------
// Change counting

const json = (v: unknown) => JSON.stringify(v ?? null);

/**
 * Number of changes between two configs: each added / removed question, each changed field
 * (on/off, title, subtitle, options, section/kind) and each section whose order changed.
 */
export function countSurveyChanges(from: SurveyConfig, to: SurveyConfig): number {
  const a = cleanSurveyConfig(from).questions;
  const b = cleanSurveyConfig(to).questions;
  const A = new Map(a.map((q) => [q.key, q]));
  const B = new Map(b.map((q) => [q.key, q]));
  let n = 0;
  for (const q of a) if (!B.has(q.key)) n += 1;
  for (const q of b) {
    const p = A.get(q.key);
    if (!p) {
      n += 1;
      continue;
    }
    if (p.enabled !== q.enabled) n += 1;
    if (json(p.title) !== json(q.title)) n += 1;
    if (json(p.subtitle) !== json(q.subtitle)) n += 1;
    if (json(p.options) !== json(q.options)) n += 1;
    if (json(p.custom) !== json(q.custom)) n += 1;
  }
  // Order: one change per section whose questions (present in both, same section) moved. A
  // question that moved to another section is already counted under `custom`.
  for (const s of SURVEY_SECTIONS) {
    const inBoth = (q: SurveyQuestionOverride) => {
      const p = A.get(q.key);
      const r = B.get(q.key);
      return !!p && !!r && sectionOf(p) === s && sectionOf(r) === s;
    };
    const oa = a.filter(inBoth).map((q) => q.key);
    const ob = b.filter(inBoth).map((q) => q.key);
    if (oa.join() !== ob.join()) n += 1;
  }
  return n;
}

// ---------------------------------------------------------------------------------------------
// Rows of the list

export type SurveyRow = {
  key: string;
  section: SurveySection;
  /** Position among the questions the user is asked (enabled ones), null when off. */
  n: number | null;
  title: string;
  kind: QuestionKind;
  maxPick?: number;
  showWhen: ShowWhen;
  locked: boolean;
  builtIn: boolean;
  /** The switch: what the admin set (a custom question also needs 2 options to be asked). */
  enabled: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
};

/** Rows grouped by section, numbered like the app's progress bar. */
export function surveyRows(config: SurveyConfig, lang: Lang): SurveyRow[] {
  const normalized = normalizeSurveyConfig(config);
  const resolved = resolveSurvey(normalized);
  const flags = new Map(normalized.questions.map((q) => [q.key, q.enabled]));
  let n = 0;
  return resolved.map((r, i) => {
    if (r.enabled) n += 1;
    const prev = resolved[i - 1];
    const next = resolved[i + 1];
    return {
      key: r.key,
      section: r.section,
      n: r.enabled ? n : null,
      title: r.title[lang] || r.title.vi || r.title.en,
      kind: r.kind,
      maxPick: r.maxPick,
      showWhen: r.showWhen,
      locked: r.locked,
      builtIn: r.builtIn,
      enabled: r.locked ? true : (flags.get(r.key) ?? r.enabled),
      canMoveUp: !!prev && prev.section === r.section,
      canMoveDown: !!next && next.section === r.section,
    };
  });
}

export function enabledCount(config: SurveyConfig): number {
  return resolveSurvey(normalizeSurveyConfig(config)).filter((q) => q.enabled).length;
}

/** The question as the user will see it (merged texts, options without empty ones). */
export function resolvedQuestion(config: SurveyConfig, key: string): ResolvedQuestion | null {
  return resolveSurvey(normalizeSurveyConfig(config)).find((q) => q.key === key) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Editing one question

/** An option row of the editor: the stored patch (what the field shows) and the built-in text. */
export type EditorOption = {
  key: string;
  label: TextPatch;
  hint: TextPatch;
  base: SurveyOption | null;
};

/** Every option of a question for the editor (built-ins materialized from the defaults). */
export function editorOptions(q: SurveyQuestionOverride): EditorOption[] {
  const d = def(q.key);
  if (d && !hasOptions(q)) return [];
  const base = new Map((d?.options ?? []).map((o) => [o.key, o]));
  const list: OptionPatch[] =
    q.options ?? (d ? d.options.map((o) => ({ key: o.key, label: {} })) : []);
  if (d && !canEditOptionList(q)) {
    // Fixed keys: the built-in list, with whatever texts were stored for them.
    return d.options.map((b) => {
      const p = list.find((o) => o.key === b.key);
      return { key: b.key, label: p?.label ?? {}, hint: p?.hint ?? {}, base: b };
    });
  }
  return list.map((o) => ({ key: o.key, label: o.label, hint: o.hint ?? {}, base: base.get(o.key) ?? null }));
}

/** Text shown in a field: the stored text, else the built-in one (an emptied field stays empty). */
export function fieldText(patch: TextPatch | undefined, base: LocalText | undefined, lang: Lang): string {
  return patch?.[lang] ?? base?.[lang] ?? '';
}

export type SurveyEditAction =
  | { type: 'toggle'; key: string; enabled: boolean }
  | { type: 'move'; key: string; dir: -1 | 1 }
  | { type: 'setText'; key: string; field: 'title' | 'subtitle'; lang: Lang; value: string }
  | { type: 'setOptionText'; key: string; index: number; field: 'label' | 'hint'; lang: Lang; value: string }
  | { type: 'moveOption'; key: string; index: number; dir: -1 | 1 }
  | { type: 'removeOption'; key: string; index: number }
  | { type: 'addOption'; key: string }
  | { type: 'addCustom'; key: string; section: SurveySection; kind: CustomKind }
  | { type: 'setCustom'; key: string; section?: SurveySection; kind?: CustomKind; maxPick?: number }
  | { type: 'removeCustom'; key: string };

/** `o1`, `o2`… – the first one not used in the list. */
export function nextOptionKey(options: readonly { key: string }[]): string {
  const used = new Set(options.map((o) => o.key));
  for (let i = 1; ; i += 1) if (!used.has(`o${i}`)) return `o${i}`;
}

/** `custom_` + 6 lowercase letters/digits (schema: `^(custom_)?[a-z0-9_]{1,40}$`). */
export function newCustomKey(random: () => number = Math.random): string {
  let id = '';
  for (let i = 0; i < 6; i += 1) id += '0123456789abcdefghijklmnopqrstuvwxyz'[Math.floor(random() * 36)];
  return `custom_${id}`;
}

function insertAtSectionEnd(list: SurveyQuestionOverride[], q: SurveyQuestionOverride, section: SurveySection) {
  const target = sectionIndex(section);
  let at = 0;
  list.forEach((x, i) => {
    if (sectionIndex(sectionOf(x)) <= target) at = i + 1;
  });
  return [...list.slice(0, at), q, ...list.slice(at)];
}

function updateOptions(
  q: SurveyQuestionOverride,
  change: (list: OptionPatch[]) => OptionPatch[] | null
): SurveyQuestionOverride {
  const current = editorOptions(q).map((o) => ({ key: o.key, label: o.label, hint: o.hint }));
  const next = change(current);
  return next ? { ...q, options: next } : q;
}

const setLang = (patch: TextPatch | undefined, lang: Lang, value: string): TextPatch => ({
  ...patch,
  [lang]: value.slice(0, MAX_TEXT),
});

/** Applies one edit to a normalized config. Edits that are not allowed return it unchanged. */
export function reduceSurvey(config: SurveyConfig, action: SurveyEditAction): SurveyConfig {
  const list = config.questions;
  const index = list.findIndex((q) => q.key === action.key);

  if (action.type === 'addCustom') {
    if (index >= 0 || list.length >= MAX_QUESTIONS || !/^custom_[a-z0-9_]{1,33}$/.test(action.key)) return config;
    const q: SurveyQuestionOverride = {
      key: action.key,
      enabled: true,
      options: [
        { key: 'o1', label: {} },
        { key: 'o2', label: {} },
      ],
      custom: action.kind === 'multi' ? { section: action.section, kind: 'multi', maxPick: 3 } : { section: action.section, kind: 'single' },
    };
    return { ...config, questions: insertAtSectionEnd(list, q, action.section) };
  }

  const q = list[index];
  if (!q) return config;
  const d = def(q.key);
  const replace = (next: SurveyQuestionOverride): SurveyConfig =>
    next === q ? config : { ...config, questions: list.map((x, i) => (i === index ? next : x)) };

  switch (action.type) {
    case 'toggle':
      return d?.locked || q.enabled === action.enabled ? config : replace({ ...q, enabled: action.enabled });
    case 'move': {
      const j = index + action.dir;
      const other = list[j];
      if (!other || sectionOf(other) !== sectionOf(q)) return config;
      const next = [...list];
      next[index] = other;
      next[j] = q;
      return { ...config, questions: next };
    }
    case 'setText':
      return replace({ ...q, [action.field]: setLang(q[action.field], action.lang, action.value) });
    case 'setOptionText':
      return replace(
        updateOptions(q, (opts) => {
          const o = opts[action.index];
          if (!o) return null;
          return opts.map((x, i) =>
            i === action.index ? { ...x, [action.field]: setLang(x[action.field], action.lang, action.value) } : x
          );
        })
      );
    case 'moveOption':
      if (!canEditOptionList(q)) return config;
      return replace(
        updateOptions(q, (opts) => {
          const j = action.index + action.dir;
          if (!opts[action.index] || !opts[j]) return null;
          const next = [...opts];
          [next[action.index], next[j]] = [next[j]!, next[action.index]!];
          return next;
        })
      );
    case 'removeOption':
      if (!canEditOptionList(q)) return config;
      return replace(
        updateOptions(q, (opts) =>
          opts.length <= MIN_OPTIONS || !opts[action.index] ? null : opts.filter((_, i) => i !== action.index)
        )
      );
    case 'addOption':
      if (!canEditOptionList(q)) return config;
      return replace(
        updateOptions(q, (opts) => (opts.length >= MAX_OPTIONS ? null : [...opts, { key: nextOptionKey(opts), label: {} }]))
      );
    case 'setCustom': {
      if (d || !q.custom) return config;
      const kind = action.kind ?? q.custom.kind;
      const section = action.section ?? q.custom.section;
      const maxPick = Math.min(MAX_OPTIONS, Math.max(1, Math.round(action.maxPick ?? q.custom.maxPick ?? 3)));
      const next: SurveyQuestionOverride = {
        ...q,
        custom: kind === 'multi' ? { section, kind, maxPick } : { section, kind },
      };
      if (section === q.custom.section) return replace(next);
      const rest = list.filter((_, i) => i !== index);
      return { ...config, questions: insertAtSectionEnd(rest, next, section) };
    }
    case 'removeCustom':
      return d ? config : { ...config, questions: list.filter((_, i) => i !== index) };
  }
}

// ---------------------------------------------------------------------------------------------
// Checks before publishing

export type SurveyIssue = { key: string; kind: 'noTitle' | 'fewOptions' | 'emptyOption' | 'tooLong' };

/**
 * Problems that block publishing (a draft may be saved with them): custom questions without a
 * Vietnamese title or with fewer than 2 options, new options without a Vietnamese label.
 */
export function surveyIssues(config: SurveyConfig): SurveyIssue[] {
  const out: SurveyIssue[] = [];
  for (const q of normalizeSurveyConfig(config).questions) {
    const d = def(q.key);
    const texts = [q.title?.vi, q.title?.en, q.subtitle?.vi, q.subtitle?.en];
    const opts = editorOptions(q);
    for (const o of opts) texts.push(o.label.vi, o.label.en, o.hint.vi, o.hint.en);
    if (texts.some((t) => (t?.trim().length ?? 0) > MAX_TEXT)) out.push({ key: q.key, kind: 'tooLong' });
    if (!d && !q.title?.vi?.trim()) out.push({ key: q.key, kind: 'noTitle' });
    if (opts.some((o) => !o.base && !o.label.vi?.trim())) out.push({ key: q.key, kind: 'emptyOption' });
    else if (!d && opts.length < MIN_OPTIONS) out.push({ key: q.key, kind: 'fewOptions' });
  }
  return out;
}
