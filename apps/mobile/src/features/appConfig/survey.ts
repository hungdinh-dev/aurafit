import { z } from 'zod';

/**
 * Entry survey v2 (OnbMap.dc.html, board 88) – the built-in question set and the admin
 * overrides published from AdminSurvey.dc.html (A23) through `get_client_config()`.
 *
 * - The app knows how to ask and use every built-in question (`SURVEY_QUESTIONS`).
 * - Admins can turn questions on/off (not `locked` ones), reorder them inside a section,
 *   edit the texts (vi/en), edit/add/remove options of unlocked choice questions, and add
 *   simple custom choice questions (`custom_*`, answers only stored in survey_responses).
 * - `resolveSurvey()` merges the published override over the defaults. A config that fails
 *   to parse, an unknown built-in key or a missing question never breaks the survey.
 */

export type Lang = 'vi' | 'en';
export type LocalText = { vi: string; en: string };

/** Progress bar parts, in order. */
export const SURVEY_SECTIONS = ['goal', 'body', 'life', 'plan'] as const;
export type SurveySection = (typeof SURVEY_SECTIONS)[number];

export const SECTION_LABELS: Record<SurveySection, LocalText> = {
  goal: { vi: 'Mục tiêu', en: 'Goal' },
  body: { vi: 'Cơ thể', en: 'Body' },
  life: { vi: 'Nhịp sống', en: 'Lifestyle' },
  plan: { vi: 'Kế hoạch', en: 'Plan' },
};

/** When a question is shown. `notMaintain`: goal ≠ maintain. `focusMind`: question 1 includes `mind`. */
export type ShowWhen = 'always' | 'notMaintain' | 'focusMind';

export const BUILT_IN_KEYS = [
  'focus',
  'goal',
  'obstacle',
  'about',
  'size',
  'target',
  'activity',
  'training',
  'pace',
  'coach',
  'mind',
] as const;
export type BuiltInKey = (typeof BUILT_IN_KEYS)[number];

/**
 * How the question is answered. `single` / `multi` are plain choice lists; the others are
 * dedicated screens (numbers, choice + extra input).
 */
export type QuestionKind =
  | 'single'
  | 'multi'
  | 'about' // sex + birth year
  | 'size' // height cm + weight kg
  | 'number' // target weight kg
  | 'training' // multi choice + training days
  | 'coach'; // single choice (strictness) + free days per week

export type SurveyOption = { key: string; label: LocalText; hint: LocalText };

export type SurveyQuestionDef = {
  key: string;
  section: SurveySection;
  kind: QuestionKind;
  showWhen: ShowWhen;
  /** Needed by the calorie formula: always on, options fixed (only texts editable). */
  locked: boolean;
  /** Off unless an admin turns it on (needs new data / features first). */
  offByDefault: boolean;
  /** `multi` and `training`: most options that can be picked (focus: 3). */
  maxPick?: number;
  title: LocalText;
  subtitle: LocalText;
  options: SurveyOption[];
};

const o = (key: string, vi: string, viHint: string, en: string, enHint: string): SurveyOption => ({
  key,
  label: { vi, en },
  hint: { vi: viHint, en: enHint },
});

/** Built-in questions in default order (numbers in OnbMap: 1–10, `mind` is a draft). */
export const SURVEY_QUESTIONS: readonly SurveyQuestionDef[] = [
  {
    key: 'focus',
    section: 'goal',
    kind: 'multi',
    showWhen: 'always',
    locked: false,
    offByDefault: false,
    maxPick: 3,
    title: { vi: 'Bạn muốn cải thiện gì?', en: 'What do you want to improve?' },
    subtitle: { vi: 'Chọn tối đa 3, cái quan trọng nhất trước.', en: 'Pick up to 3, most important first.' },
    options: [
      o('nutrition', 'Ăn uống có kiểm soát', 'Chụp ảnh bữa ăn, đủ calo và đạm', 'Eating with intention', 'Snap your meals, hit calories and protein'),
      o('strength', 'Sức mạnh, tập luyện', 'Giáo án theo tuần, tăng tạ dần', 'Strength & training', 'A weekly plan, progressive overload'),
      o('cardio', 'Tim mạch, sức bền', 'Bước chân, chạy bộ, nhịp tim lúc nghỉ', 'Heart & endurance', 'Steps, running, resting heart rate'),
      o('sleep', 'Ngủ và hồi phục', 'Giờ ngủ, nhóm cơ nào cần nghỉ', 'Sleep & recovery', 'Sleep hours, which muscles need rest'),
      o('mind', 'Tinh thần, bớt căng thẳng', 'Check-in tâm trạng, bài thở ngắn', 'Mind & stress', 'Mood check-ins, short breathing'),
      o('habits', 'Kỷ luật, thói quen', 'Việc mỗi ngày, hẹn giờ tập trung', 'Discipline & habits', 'Daily tasks, focus timer'),
    ],
  },
  {
    key: 'goal',
    section: 'goal',
    kind: 'single',
    showWhen: 'always',
    locked: true,
    offByDefault: false,
    title: { vi: 'Bạn muốn thay đổi gì?', en: 'What do you want to change?' },
    subtitle: {
      vi: 'AuraFit đặt calo, đạm và kỳ vọng về cơ theo mục tiêu này.',
      en: 'Sets your calories, protein and what to expect for muscle.',
    },
    // NUT-18: "recomp" asks for weight-training experience on the same screen (app copy, i18n).
    options: [
      o('lose_fat', 'Giảm mỡ', 'Cân giảm đều, đủ đạm để giữ cơ', 'Lose fat', 'Steady weight loss, enough protein to keep muscle'),
      o(
        'recomp',
        'Giảm mỡ, tăng cơ',
        'Thâm hụt nhẹ, tập tạ đều. Cân giảm chậm, eo nhỏ đi',
        'Lose fat, build muscle',
        'A small deficit and regular lifting. Slower weight loss, a smaller waist',
      ),
      o('maintain', 'Giữ cân', 'Ăn cân bằng, giữ vóc dáng hiện tại', 'Maintain', 'Balanced eating, keep your current shape'),
      o('gain_muscle', 'Tăng cơ', 'Dư calo nhẹ, đi cùng lịch tập tạ', 'Build muscle', 'A small surplus with strength training'),
    ],
  },
  {
    key: 'obstacle',
    section: 'goal',
    kind: 'single',
    showWhen: 'always',
    locked: false,
    offByDefault: false,
    title: { vi: 'Bạn hay vướng ở đâu?', en: 'What usually gets in your way?' },
    subtitle: {
      vi: 'Chọn cái đúng nhất. Dòng nhỏ là cách AuraFit điều chỉnh cho bạn.',
      en: 'Pick the closest one. The small line is how AuraFit adapts.',
    },
    options: [
      o('time', 'Không có thời gian', 'Ưu tiên việc dưới 20 phút, tập tại chỗ', 'No time', 'Tasks under 20 minutes, home workouts first'),
      o('motivation', 'Hăng hái vài ngày rồi bỏ', 'Bắt đầu nhỏ, tăng dần mỗi tuần', 'I start strong, then quit', 'Start small, add a little every week'),
      o('start', 'Không biết bắt đầu từ đâu', 'Mỗi ngày chỉ 1–3 việc rõ ràng', "I don't know where to start", 'Just 1–3 clear tasks a day'),
      o('emotional', 'Ăn theo cảm xúc, tiệc tùng', 'Đặt sẵn ngày tự do, bù vào ngày khác', 'Emotional eating, parties', 'Planned free days, balanced on other days'),
      o('schedule', 'Giờ giấc thất thường', 'Việc không gắn giờ, đổi lịch tập trong 1 chạm', 'An irregular schedule', 'Tasks without fixed times, move workouts in one tap'),
    ],
  },
  {
    key: 'about',
    section: 'body',
    kind: 'about',
    showWhen: 'always',
    locked: true,
    offByDefault: false,
    title: { vi: 'Về bạn', en: 'About you' },
    subtitle: {
      vi: 'Hai con số để tính năng lượng cơ thể đốt lúc nghỉ (BMR).',
      en: 'Used to work out the energy you burn at rest (BMR).',
    },
    options: [
      o('male', 'Nam', '', 'Male', ''),
      o('female', 'Nữ', '', 'Female', ''),
    ],
  },
  {
    key: 'size',
    section: 'body',
    kind: 'size',
    showWhen: 'always',
    locked: true,
    offByDefault: false,
    title: { vi: 'Chiều cao và cân nặng', en: 'Height and weight' },
    subtitle: { vi: 'Cân buổi sáng, trước khi ăn là chuẩn nhất.', en: 'Weigh in the morning before eating.' },
    options: [],
  },
  {
    key: 'target',
    section: 'body',
    kind: 'number',
    showWhen: 'notMaintain',
    locked: false,
    offByDefault: false,
    title: { vi: 'Cân mục tiêu và thời hạn', en: 'Target weight and deadline' },
    subtitle: {
      vi: 'Dùng để tính ngày về đích. Thời hạn không bắt buộc.',
      en: 'Used for your goal date. The deadline is optional.',
    },
    options: [],
  },
  {
    key: 'activity',
    section: 'life',
    kind: 'single',
    showWhen: 'always',
    locked: true,
    offByDefault: false,
    title: { vi: 'Bạn vận động nhiều cỡ nào?', en: 'How active are you?' },
    subtitle: { vi: 'Tính cả công việc và đi lại hằng ngày.', en: 'Include work and commuting.' },
    options: [
      o('sedentary', 'Ít', 'Ngồi nhiều, gần như không tập', 'Low', 'Mostly sitting, almost no exercise'),
      o('light', 'Nhẹ', 'Tập 1–2 buổi/tuần', 'Light', '1–2 workouts a week'),
      o('moderate', 'Vừa', 'Tập 3–5 buổi/tuần', 'Moderate', '3–5 workouts a week'),
      o('active', 'Nhiều', 'Tập 6–7 buổi/tuần hoặc việc nặng', 'High', '6–7 workouts a week or a physical job'),
    ],
  },
  {
    key: 'training',
    section: 'life',
    kind: 'training',
    showWhen: 'always',
    locked: false,
    offByDefault: false,
    title: { vi: 'Tập gì, vào ngày nào?', en: 'What and when do you train?' },
    subtitle: { vi: 'AuraFit xếp giáo án vào đúng những ngày này.', en: 'We schedule your plan on these days.' },
    options: [
      o('gym', 'Tạ, gym', 'Giáo án tạ', 'Weights, gym', 'Strength plan'),
      o('cardio', 'Chạy, đạp xe', 'Buổi cardio', 'Running, cycling', 'Cardio sessions'),
      o('sports', 'Bóng đá, cầu lông…', 'Tính như buổi tập', 'Football, badminton…', 'Counted as a workout'),
      o('yoga', 'Yoga, giãn cơ', 'Buổi nhẹ, hồi phục', 'Yoga, stretching', 'Light recovery sessions'),
      o('none', 'Chưa tập', 'Gợi ý đi bộ và tập tại chỗ', "I don't train yet", 'Walking and home workouts to start'),
    ],
  },
  {
    key: 'pace',
    section: 'plan',
    kind: 'single',
    showWhen: 'notMaintain',
    // NUT-17: the option keys are core paces (% of body weight per week), so they are fixed;
    // the calories depend on this answer.
    locked: true,
    offByDefault: false,
    title: { vi: 'Chọn tốc độ', en: 'Pick a pace' },
    subtitle: {
      vi: 'Tính theo % cân nặng mỗi tuần. Ngày về đích là ước tính, cập nhật theo cân thật.',
      en: 'A share of your weight per week. The goal date is an estimate that follows your real weight.',
    },
    // kg/week, kcal and dates are computed by the app per goal; these hints are the fallbacks.
    options: [
      o('slow', 'Nhẹ', 'Dễ giữ, ít đói', 'Gentle', 'Easy to keep, less hunger'),
      o('medium', 'Vừa', 'Đề xuất', 'Steady', 'Recommended'),
      o('fast', 'Nhanh', 'Cần đủ đạm và tập tạ để giữ cơ', 'Fast', 'Needs enough protein and lifting to keep muscle'),
      o('hard', 'Cấp tốc', 'Tối đa 12 tuần, chỉ khi BMI từ 23', 'Express', 'At most 12 weeks, only from BMI 23'),
      o('auto', 'App quyết', 'Theo BMI, trình độ và mức bạn theo kịp', 'Let the app decide', 'Based on BMI, experience and how you keep up'),
    ],
  },
  {
    key: 'coach',
    section: 'plan',
    kind: 'coach',
    showWhen: 'always',
    locked: false,
    offByDefault: false,
    title: { vi: 'Huấn luyện viên khắt khe tới đâu?', en: 'How strict should your coach be?' },
    subtitle: {
      vi: 'Quyết định calo được lệch bao nhiêu và cách giữ chuỗi ngày.',
      en: 'Sets how far calories may drift and how streaks are kept.',
    },
    options: [
      o('gentle', 'Nhẹ nhàng', 'kcal ±15% · giữ chuỗi từ 60 điểm', 'Gentle', 'kcal ±15% · streak from 60 points'),
      o('standard', 'Tiêu chuẩn', 'kcal ±10% · giữ chuỗi từ 70 điểm', 'Standard', 'kcal ±10% · streak from 70 points'),
      o('hardcore', 'Khắc nghiệt', 'kcal ±5% · giữ chuỗi từ 80 điểm', 'Hardcore', 'kcal ±5% · streak from 80 points'),
    ],
  },
  {
    key: 'mind',
    section: 'goal',
    kind: 'single',
    showWhen: 'focusMind',
    locked: false,
    offByDefault: true,
    title: { vi: 'Gần đây điều gì làm bạn mệt nhất?', en: 'What drains you most lately?' },
    subtitle: { vi: 'Để chọn việc nhỏ đầu tiên cho tinh thần.', en: 'To pick your first small habit.' },
    options: [
      o('work_stress', 'Căng thẳng công việc, học', 'Bài thở 3 phút giữa ngày', 'Work or study stress', 'A 3-minute breathing break'),
      o('overthinking', 'Suy nghĩ nhiều', 'Viết 3 dòng trước khi ngủ', 'Overthinking', 'Write 3 lines before bed'),
      o('poor_sleep', 'Ngủ không sâu', 'Giờ tắt màn hình trước khi ngủ', 'Restless sleep', 'A screens-off time before bed'),
      o('no_me_time', 'Không có thời gian cho bản thân', '15 phút đi bộ ngoài trời', 'No time for myself', 'A 15-minute walk outside'),
    ],
  },
];

export const BUILT_IN_QUESTION: Record<BuiltInKey, SurveyQuestionDef> = Object.fromEntries(
  SURVEY_QUESTIONS.map((q) => [q.key, q]),
) as Record<BuiltInKey, SurveyQuestionDef>;

export function isBuiltInKey(key: string): key is BuiltInKey {
  return (BUILT_IN_KEYS as readonly string[]).includes(key);
}

// -------------------------------------------------------------------------------------------
// Published override (app_config_versions.body for key 'survey')
// -------------------------------------------------------------------------------------------

const text = z.string().trim().max(200);
const localTextPatch = z.object({ vi: text.optional(), en: text.optional() });
const optionSchema = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,40}$/),
  label: localTextPatch,
  hint: localTextPatch.optional(),
});

export const surveyQuestionOverrideSchema = z.object({
  key: z.string().regex(/^(custom_)?[a-z0-9_]{1,40}$/),
  enabled: z.boolean(),
  title: localTextPatch.optional(),
  subtitle: localTextPatch.optional(),
  /** Built-in unlocked choice questions: the full option list. Locked: texts of existing keys only. */
  options: z.array(optionSchema).max(10).optional(),
  /** Custom questions only. */
  custom: z
    .object({ section: z.enum(SURVEY_SECTIONS), kind: z.enum(['single', 'multi']), maxPick: z.number().int().min(1).max(10).optional() })
    .optional(),
});
export type SurveyQuestionOverride = z.infer<typeof surveyQuestionOverrideSchema>;

/** Order of `questions` = order in the app (kept inside each section; sections stay in SURVEY_SECTIONS order). */
export const surveyConfigSchema = z.object({
  schema: z.literal(1),
  questions: z.array(surveyQuestionOverrideSchema).max(30),
});
export type SurveyConfig = z.infer<typeof surveyConfigSchema>;

/** The override that reproduces the built-in survey exactly (what the admin editor starts from). */
export function defaultSurveyConfig(): SurveyConfig {
  return { schema: 1, questions: SURVEY_QUESTIONS.map((q) => ({ key: q.key, enabled: !q.offByDefault })) };
}

/** A question as the app shows it: defaults merged with the published override. */
export type ResolvedQuestion = SurveyQuestionDef & { enabled: boolean; builtIn: boolean };

function mergeText(base: LocalText, patch?: { vi?: string; en?: string }): LocalText {
  return { vi: patch?.vi || base.vi, en: patch?.en || base.en };
}

function mergeOptions(def: SurveyQuestionDef, patch?: SurveyQuestionOverride['options']): SurveyOption[] {
  if (!patch) return def.options;
  const byKey = new Map(def.options.map((x) => [x.key, x]));
  const empty: LocalText = { vi: '', en: '' };
  if (def.locked || def.kind === 'about') {
    // Fixed keys: only texts change.
    return def.options.map((x) => {
      const p = patch.find((y) => y.key === x.key);
      return p ? { key: x.key, label: mergeText(x.label, p.label), hint: mergeText(x.hint, p.hint) } : x;
    });
  }
  const list = patch.map((p) => {
    const base = byKey.get(p.key);
    return { key: p.key, label: mergeText(base?.label ?? empty, p.label), hint: mergeText(base?.hint ?? empty, p.hint) };
  });
  return list.filter((x) => x.label.vi || x.label.en);
}

/**
 * All questions (enabled or not) in display order. Unknown built-in keys are dropped; built-ins
 * missing from the override keep their default position at the end of their section.
 */
export function resolveSurvey(config: SurveyConfig | null | undefined): ResolvedQuestion[] {
  const out: ResolvedQuestion[] = [];
  const seen = new Set<string>();
  for (const p of config?.questions ?? []) {
    if (seen.has(p.key)) continue;
    if (isBuiltInKey(p.key)) {
      const def = BUILT_IN_QUESTION[p.key];
      seen.add(p.key);
      out.push({
        ...def,
        enabled: def.locked ? true : p.enabled,
        builtIn: true,
        title: mergeText(def.title, p.title),
        subtitle: mergeText(def.subtitle, p.subtitle),
        options: mergeOptions(def, p.options),
      });
    } else if (p.key.startsWith('custom_') && p.custom) {
      seen.add(p.key);
      const empty: LocalText = { vi: '', en: '' };
      const options = (p.options ?? [])
        .map((x) => ({ key: x.key, label: mergeText(empty, x.label), hint: mergeText(empty, x.hint) }))
        .filter((x) => x.label.vi || x.label.en);
      const title = mergeText(empty, p.title);
      out.push({
        key: p.key,
        section: p.custom.section,
        kind: p.custom.kind,
        showWhen: 'always',
        locked: false,
        offByDefault: false,
        maxPick: p.custom.kind === 'multi' ? (p.custom.maxPick ?? 3) : undefined,
        title,
        subtitle: mergeText(empty, p.subtitle),
        options,
        // Needs a title and two labelled options, or it is never asked.
        enabled: p.enabled && !!(title.vi || title.en) && options.length >= 2,
        builtIn: false,
      });
    }
  }
  for (const def of SURVEY_QUESTIONS) {
    if (!seen.has(def.key)) out.push({ ...def, enabled: !def.offByDefault, builtIn: true });
  }
  // Sections keep their order; inside a section the override order wins.
  return SURVEY_SECTIONS.flatMap((s) => out.filter((q) => q.section === s));
}

/** Answers that decide which questions are shown. */
export type VisibilityAnswers = { goal?: string | null; focus?: readonly string[] | null };

export function isQuestionVisible(q: ResolvedQuestion, a: VisibilityAnswers): boolean {
  if (!q.enabled) return false;
  if (q.showWhen === 'notMaintain') return a.goal !== 'maintain';
  if (q.showWhen === 'focusMind') return !!a.focus?.includes('mind');
  return true;
}

/** Questions the user will be asked, in order, given the answers so far. */
export function visibleQuestions(all: readonly ResolvedQuestion[], a: VisibilityAnswers): ResolvedQuestion[] {
  return all.filter((q) => isQuestionVisible(q, a));
}

export function pickText(t: LocalText, lang: Lang): string {
  return t[lang] || t.vi || t.en;
}
