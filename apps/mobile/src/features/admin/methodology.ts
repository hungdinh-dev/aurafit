import { coach, health, notifications, nutrition, time, workout } from '@aurafit/core';

import { pickText, type Lang, type LocalText } from '@/features/appConfig/survey';
import { GAIN_TARGET_MAX_SHARE, HEALTHY_BMI, HEIGHT_RANGE, WEIGHT_RANGE, AGE_RANGE } from '@/features/onboarding/draft';
import { PLAN_WEEKS } from '@/features/onboarding/plan';

/**
 * Content of the admin page "Công thức & nguồn dữ liệu" (app/admin/sources.tsx): every number the
 * app shows, how it is computed, where its data comes from, and the code that implements it.
 * Constants are imported from the code that uses them, so this page cannot drift from the app.
 *
 * Statuses: `sourced` = published research / health body / public database named in the code;
 * `rule` = a product threshold AuraFit chose; `missing` = no source recorded yet (a gap to fix).
 * Only cite what the code or docs already cite – never add a reference here that the code does
 * not use. Inventory: 11/12/2026.
 */

export type MethodStatus = 'sourced' | 'rule' | 'missing';

export type MethodSource = { label: string; url?: string };

export type MethodItem = {
  id: string;
  title: LocalText;
  /** One or two sentences: what it is. */
  summary: LocalText;
  /** Formula lines, language-neutral (units in brackets). */
  formula?: string[];
  /** Inputs, constants, limits, rounding, known differences. */
  details?: LocalText[];
  /** Where users see the number. */
  usedIn: LocalText;
  sources: MethodSource[];
  /** Files (repo-relative) that implement it. */
  code: string[];
  status: MethodStatus;
};

export type MethodGroup = {
  id: string;
  /** Tab label. */
  short: LocalText;
  title: LocalText;
  note?: LocalText;
  items: MethodItem[];
};

const L = (vi: string, en: string): LocalText => ({ vi, en });
const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;

const CORE = 'packages/core/src';
const APP = 'apps/mobile';
const SB = 'supabase';

const AF = nutrition.ACTIVITY_FACTORS;
const PACE = nutrition.PACE_PCT_PER_WEEK;
const KCAL_KG = nutrition.KCAL_PER_KG;
const S = coach.STRICTNESS_RULES;
const PILLARS = coach.PILLAR_MAX;
const RW = workout.READINESS_WEIGHTS;
const MUSCLES = Object.values(workout.MUSCLES);
const RULES = workout.DEFAULT_TRAINING_RULES;
const LIMITS = workout.TRAINING_RULE_LIMITS;
const hoursOf = (h: number) =>
  MUSCLES.filter((m) => m.baseRecoveryHours === h)
    .map((m) => m.code)
    .join(', ');
const RECOVERY_HOURS = [...new Set(MUSCLES.map((m) => m.baseRecoveryHours))].sort((a, b) => b - a);
const FOOD_COUNT = nutrition.FOOD_DB.length;
const EXERCISE_COUNT = workout.EXERCISES.length;
const TEMPLATE_COUNT = workout.PROGRAM_TEMPLATES.length;

// Session energy and big-activity-day bonus (HLT-08). The worked example (research 06 §5: 74 kg,
// BMR 1,680, weights 4 × 60 min a week, TDEE 2,604, plan 1,790) is computed by the core functions.
const ERR = health.SESSION_ERROR_SHARE;
const GYM = health.GYM_MET;
const CM = health.CARDIO_MET;
const BN = health.BODY_NOISE;
const fmtKcal = (n: number, sep: string) =>
  `${n < 0 ? '−' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep)}`;
const kcalVi = (n: number) => fmtKcal(n, '.');
const kcalEn = (n: number) => fmtKcal(n, ',');
const EX_BODY = { weightKg: 74, bmrKcal: 1680 };
const EX_RUN = health.sessionEnergy({ ...EX_BODY, activity: 'run', durationMin: 60, distanceM: 10_000 });
const EX_USUAL = nutrition.plannedUsualKcal(
  [1, 2, 3, 4].map(() => ({ ...EX_BODY, activity: 'gym' as const, durationMin: 60 })),
);
const EX_BONUS = nutrition.activityBonus({ activeKcal: EX_RUN.netKcal, usualKcal: EX_USUAL });
const EX_TDEE = 2604;
const EX_PLAN = 1790;
const EX_DAY = nutrition.dayEnergy({
  tdeeKcal: EX_TDEE,
  planTargetKcal: EX_PLAN,
  bonusKcal: EX_BONUS.bonusKcal,
  intakeKcal: 1950,
  logged: true,
});
const CYCLE_BANDS = health.CYCLING_SPEED_MET.map(([max, met], i, all) => {
  if (i === 0) return `< ${max} → ${met}`;
  const min = all[i - 1]![0];
  return max === Infinity ? `≥ ${min} → ${met}` : `${min}–${max} → ${met}`;
}).join(' · ');

const TASKS = coach.WEEKLY_TASK_INFO;

export const METHOD_GROUPS: MethodGroup[] = [
  // -------------------------------------------------------------------------------------------
  {
    id: 'energy',
    short: L('Năng lượng', 'Energy'),
    title: L('Năng lượng: BMR, TDEE, calo mục tiêu', 'Energy: BMR, TDEE, calorie target'),
    items: [
      {
        id: 'bmr',
        title: L('BMR – năng lượng cơ thể đốt lúc nghỉ', 'BMR – energy burned at rest'),
        summary: L(
          'Tính bằng công thức Mifflin–St Jeor từ giới tính, tuổi, chiều cao và cân nặng trong khảo sát.',
          'Mifflin–St Jeor equation from the sex, age, height and weight given in the survey.',
        ),
        formula: ['BMR = 10·weight[kg] + 6.25·height[cm] − 5·age[y] + s', 's = +5 (male) · −161 (female) · −78 (not given)'],
        details: [
          L(
            'Khảo sát chỉ hỏi năm sinh, nên ngày sinh được lưu là 1/7 của năm đó.',
            'The survey only asks the birth year, so the birth date is stored as 1 July of that year.',
          ),
          L(
            `Giới hạn nhập: tuổi ${AGE_RANGE.min}–${AGE_RANGE.max}, cao ${HEIGHT_RANGE.min}–${HEIGHT_RANGE.max} cm, nặng ${WEIGHT_RANGE.min}–${WEIGHT_RANGE.max} kg (giới hạn của app, không theo nguồn ngoài).`,
            `Input limits: age ${AGE_RANGE.min}–${AGE_RANGE.max}, height ${HEIGHT_RANGE.min}–${HEIGHT_RANGE.max} cm, weight ${WEIGHT_RANGE.min}–${WEIGHT_RANGE.max} kg (app limits, no external source).`,
          ),
          L(
            'Hằng số −78 khi không rõ giới tính là trung điểm của +5 và −161, do AuraFit chọn.',
            'The −78 constant for unknown sex is the midpoint of +5 and −161, chosen by AuraFit.',
          ),
        ],
        usedIn: L(
          'Trang kế hoạch sau khảo sát, công cụ TDEE, mức calo tối thiểu.',
          'Plan page after the survey, TDEE tool, calorie floor.',
        ),
        sources: [
          {
            label: 'Mifflin et al., Am J Clin Nutr 1990;51:241–7',
            url: 'https://pubmed.ncbi.nlm.nih.gov/2305711/',
          },
        ],
        code: [`${CORE}/nutrition/energy.ts`, `${APP}/src/features/onboarding/draft.ts`],
        status: 'sourced',
      },
      {
        id: 'bmr-katch',
        title: L('BMR theo % mỡ (chỉ công cụ TDEE)', 'BMR from body fat (TDEE tool only)'),
        summary: L(
          'Khi người dùng nhập % mỡ trong công cụ TDEE, app dùng Katch–McArdle thay cho Mifflin.',
          'When a body-fat % is entered in the TDEE tool, Katch–McArdle replaces Mifflin.',
        ),
        formula: ['LBM = weight[kg] · (1 − bodyFat% / 100)', 'BMR = 370 + 21.6 · LBM'],
        details: [
          L(
            `Chỉ dùng khi % mỡ trong ${nutrition.BODY_FAT_PCT_RANGE.min}–${nutrition.BODY_FAT_PCT_RANGE.max}% và dưới ngưỡng béo phì (nam ${nutrition.OBESE_BODY_FAT_PCT.male}%, nữ ${nutrition.OBESE_BODY_FAT_PCT.female}%). Ngoài ra dùng Mifflin.`,
            `Only when body fat is ${nutrition.BODY_FAT_PCT_RANGE.min}–${nutrition.BODY_FAT_PCT_RANGE.max}% and below the obese cut-off (men ${nutrition.OBESE_BODY_FAT_PCT.male}%, women ${nutrition.OBESE_BODY_FAT_PCT.female}%). Otherwise Mifflin.`,
          ),
          L(
            `Kết quả hiện kèm khoảng ±${pct(nutrition.ESTIMATE_UNCERTAINTY)}.`,
            `The result is shown with a ±${pct(nutrition.ESTIMATE_UNCERTAINTY)} band.`,
          ),
        ],
        usedIn: L('Công cụ TDEE (Cài đặt → Công cụ).', 'TDEE tool (Settings → Tools).'),
        sources: [
          { label: 'McArdle, Katch & Katch, Exercise Physiology' },
          {
            label: 'Frankenfield et al., J Am Diet Assoc 2005;105:775–89 (sai số ±10%)',
          },
          { label: 'ACE body-fat classification' },
        ],
        code: [`${CORE}/nutrition/calculator.ts`],
        status: 'sourced',
      },
      {
        id: 'tdee',
        title: L('TDEE – năng lượng cả ngày', 'TDEE – total daily energy'),
        summary: L(
          'BMR nhân hệ số vận động chọn trong khảo sát, làm tròn tới 1 kcal.',
          'BMR times the activity factor chosen in the survey, rounded to 1 kcal.',
        ),
        formula: [
          'TDEE = round(BMR × factor)',
          `factor: sedentary ${AF.sedentary} · light ${AF.light} · moderate ${AF.moderate} · active ${AF.active} · very_active ${AF.very_active}`,
        ],
        details: [
          L(
            'Khảo sát có 4 mức: Ít, Nhẹ (1–2 buổi/tuần), Vừa (3–5), Nhiều (6–7 hoặc việc nặng). Mức very_active chỉ chọn được trong Cài đặt.',
            'The survey offers 4 levels: little, light (1–2/week), moderate (3–5), active (6–7 or a physical job). very_active only exists in Settings.',
          ),
          L(
            'Tối Chủ nhật, app so mức này với cân nặng và món đã ghi. Nếu lệch rõ, app đề nghị mức mới và người dùng quyết định (xem mục "TDEE đo từ cân nặng và nhật ký ăn").',
            'On Sunday evening the app checks this against weigh-ins and food logs. When it clearly differs, the app proposes a new value and the user decides (see "TDEE learned from weight and food logs").',
          ),
        ],
        usedIn: L('Trang kế hoạch, công cụ TDEE, mục tiêu calo mỗi ngày.', 'Plan page, TDEE tool, daily calorie target.'),
        sources: [
          {
            label: 'McArdle, Katch & Katch, Exercise Physiology (hệ số như Harris–Benedict cổ điển)',
          },
        ],
        code: [`${CORE}/nutrition/energy.ts`, `${APP}/src/features/appConfig/survey.ts`],
        status: 'sourced',
      },
      {
        id: 'target-kcal',
        title: L('Calo mục tiêu theo tốc độ', 'Calorie target from the pace'),
        summary: L(
          'Tốc độ là % cân nặng mỗi tuần. TDEE trừ (hoặc cộng) phần chênh tương ứng, có giới hạn trần, không thấp hơn mức an toàn.',
          'The pace is a % of body weight per week. TDEE minus (or plus) the matching gap, capped, never below the safety floor.',
        ),
        formula: [
          `kgPerWeek = pct% × weight · delta[kcal/day] = round(kgPerWeek × ${KCAL_KG} / 7)`,
          `loss (lose_fat, recomp): slow ${PACE.lose_fat.slow} · medium ${PACE.lose_fat.medium} · fast ${PACE.lose_fat.fast} · hard ${PACE.lose_fat.hard} %/week`,
          `gain: slow ${PACE.gain_muscle.slow} · medium ${PACE.gain_muscle.medium} · fast ${PACE.gain_muscle.fast} %/week`,
          `deficit ≤ ${pct(nutrition.MAX_DEFICIT_TDEE_SHARE)} TDEE (not for hard) and ≤ ${nutrition.MAX_DEFICIT_KCAL} kcal · surplus ≤ ${pct(nutrition.MAX_SURPLUS_TDEE_SHARE)} TDEE`,
          'kcal = max(round10(TDEE − capped delta), floor)',
        ],
        details: [
          L(
            `${KCAL_KG} kcal cho 1 kg mỡ là con số quy ước phổ biến; code chỉ dẫn tài liệu nội bộ (nutrition.md §1.3), chưa ghi nghiên cứu gốc.`,
            `${KCAL_KG} kcal per kg of fat is a common convention; the code only cites the internal doc (nutrition.md §1.3), no original study.`,
          ),
          L(
            `Bảng %/tuần theo hồ sơ NUT-17 (thay bảng kg/tuần D-013): 0,5–1 %/tuần khi giảm (Helms 2014), giảm 0,7 %/tuần giữ cơ tốt hơn 1,4 % (Garthe 2011). "Cấp tốc" chỉ mở khi BMI ≥ ${nutrition.HARD_PACE_MIN_BMI}, tối đa 12 tuần liền rồi 2 tuần ăn mức giữ cân.`,
            `%/week table from the NUT-17 dossier (replaces the D-013 kg/week table): 0.5–1 %/week when losing (Helms 2014); losing 0.7 %/week kept more muscle than 1.4 % (Garthe 2011). "Express" opens only from BMI ${nutrition.HARD_PACE_MIN_BMI}, at most 12 weeks in a row, then 2 weeks at maintenance.`,
          ),
          L(
            'Mục tiêu đã lưu không tự đổi. Nó chỉ đổi khi người dùng làm lại khảo sát, bấm "Áp dụng kế hoạch này" hoặc áp dụng một đề nghị đổi calo ở trang kế hoạch chi tiết.',
            'A saved target never changes by itself. It changes when the user redoes the survey, taps "Use this plan" or applies a calorie proposal on the detailed plan page.',
          ),
          L(
            'Nếu mức an toàn chặn lại, app tính tốc độ thật: (kcal − TDEE) × 7 / 7700, và dùng tốc độ đó cho ngày đích.',
            'If the floor kicks in, the real rate is (kcal − TDEE) × 7 / 7700, and the goal date uses it.',
          ),
        ],
        usedIn: L(
          'Câu tốc độ, trang kế hoạch, kế hoạch chi tiết, Nhật ký (calo hôm nay), Hôm nay.',
          'Pace question, plan page, detailed plan, Diary (today’s calories), Today.',
        ),
        sources: [
          { label: 'Hall et al., Lancet 2011 (7.700 kcal/kg, thích nghi)', url: 'https://pubmed.ncbi.nlm.nih.gov/21872751/' },
          { label: 'Helms et al., JISSN 2014', url: 'https://pubmed.ncbi.nlm.nih.gov/24864135' },
          { label: 'Garthe et al., IJSNEM 2011', url: 'https://www.pubmed.gov/21896944/' },
        ],
        code: [`${CORE}/nutrition/targets.ts`, `${CORE}/nutrition/plan.ts`, `${CORE}/nutrition/energy.ts`],
        status: 'sourced',
      },
      {
        id: 'floor',
        title: L('Mức calo tối thiểu an toàn', 'Safety calorie floor'),
        summary: L(
          'Mục tiêu không bao giờ thấp hơn BMR, và không dưới 1.200 kcal (nữ) hay 1.500 kcal (nam, hoặc không rõ giới tính).',
          'The target never goes below BMR, nor below 1,200 kcal (women) or 1,500 kcal (men or sex not given).',
        ),
        formula: [
          `floor = ceil10(max(BMR, ${nutrition.MIN_KCAL_BY_SEX.female} female | ${nutrition.MIN_KCAL_BY_SEX.male} male))`,
        ],
        details: [
          L(
            `Công cụ TDEE không cho chọn giảm cân khi dưới ${nutrition.MIN_AGE_FOR_LOSS} tuổi, BMI dưới ${nutrition.MIN_BMI_FOR_LOSS}, hoặc TDEE đã chạm mức tối thiểu.`,
            `The TDEE tool does not offer weight loss under age ${nutrition.MIN_AGE_FOR_LOSS}, below BMI ${nutrition.MIN_BMI_FOR_LOSS}, or when TDEE is already at the floor.`,
          ),
          L(
            `Cảnh báo "nhanh hơn khuyến nghị" khi giảm quá ${pct(nutrition.MAX_ADVISED_LOSS_SHARE_PER_WEEK)} hoặc tăng quá ${pct(nutrition.MAX_ADVISED_GAIN_SHARE_PER_WEEK)} cân nặng mỗi tuần (Helms 2014, Aragon).`,
            `"Faster than advised" warning above ${pct(nutrition.MAX_ADVISED_LOSS_SHARE_PER_WEEK)} loss or ${pct(nutrition.MAX_ADVISED_GAIN_SHARE_PER_WEEK)} gain of body weight per week (Helms 2014, Aragon).`,
          ),
        ],
        usedIn: L(
          'Mọi mục tiêu calo (khảo sát, công cụ TDEE, kế hoạch, đề nghị đổi calo).',
          'Every calorie target (survey, TDEE tool, plan, calorie proposal).',
        ),
        sources: [
          {
            label: 'NHLBI – dẫn trong docs/01-discovery/research/01-dinh-duong-va-may-tinh.md [S23]',
          },
          { label: 'Helms et al., IJSNEM 2014' },
        ],
        code: [`${CORE}/nutrition/energy.ts`, `${CORE}/nutrition/calculator.ts`],
        status: 'sourced',
      },
      {
        id: 'pace-auto',
        title: L('Tốc độ "App quyết"', '"Let the app decide" pace'),
        summary: L(
          'Giảm mỡ: chọn nhanh/vừa/chậm theo % mỡ, hoặc theo BMI nếu không có % mỡ. Tăng cơ: người mới chọn vừa, người đã tập chọn chậm.',
          'Fat loss: fast/medium/slow from body fat, or from BMI when there is none. Muscle gain: beginners medium, trained people slow.',
        ),
        formula: [
          'recomp: advanced → slow · beginner / returning → medium',
          `hard: only for lose_fat / recomp with BMI ≥ ${nutrition.HARD_PACE_MIN_BMI}, else → fast (reason hard_locked)`,
          'bodyFat ≥ 25% (m) / 32% (f) → fast · < 15% / 23% → slow · else medium',
          'no body fat: BMI ≥ 27.5 → fast · BMI < 23 → slow · else medium',
          'adherence < 0.6 → one step slower (in core only: no screen passes it yet)',
        ],
        details: [
          L(
            'Khảo sát không hỏi % mỡ; chỉ hỏi kinh nghiệm tập tạ khi chọn "Giảm mỡ, tăng cơ". Với người dùng mới tốc độ này dựa trên BMI (giảm mỡ), kinh nghiệm (giảm mỡ, tăng cơ) hoặc là "vừa" (tăng cơ).',
            'The survey does not ask body fat; it asks lifting experience only for "Lose fat, build muscle". For new users it is BMI-based (fat loss), experience-based (recomp) or "medium" (muscle gain).',
          ),
          L(
            '⚠ Ngưỡng BMI 23 / 27,5 là thang châu Á, trong khi màn cân nặng mục tiêu hiện thang WHO quốc tế 18,5–24,9.',
            '⚠ The BMI cut-offs 23 / 27.5 are the Asian scale, while the target-weight screen shows the WHO international 18.5–24.9.',
          ),
        ],
        usedIn: L('Câu tốc độ trong khảo sát, trang kế hoạch.', 'Pace question in the survey, plan page.'),
        sources: [
          {
            label: 'WHO expert consultation, BMI for Asian populations, Lancet 2004',
          },
          { label: 'ACE body-fat classification' },
          { label: 'Helms et al., IJSNEM 2014' },
          { label: 'Alan Aragon – hướng dẫn tốc độ tăng cơ' },
        ],
        code: [`${CORE}/nutrition/targets.ts`],
        status: 'sourced',
      },
      {
        id: 'adaptive',
        title: L('TDEE đo từ cân nặng và nhật ký ăn', 'TDEE learned from weight and food logs'),
        summary: L(
          'Sau 20:00 Chủ nhật, máy chủ ước tính mức tiêu hao thật từ các lần cân và món đã ghi. Nếu lệch rõ so với mức đang dùng, app đề nghị mức mới. Mục tiêu calo chỉ đổi khi người dùng bấm "Áp dụng".',
          'After 20:00 on Sunday the server estimates the real expenditure from weigh-ins and food logs. When it clearly differs from the one in use, the app proposes a new value. The calorie target only changes when the user taps "Apply".',
        ),
        formula: [
          `Kalman filter, day by day: tissue[kg] += (eaten − TDEE) / ${KCAL_KG} · scale = tissue + water swing + error`,
          'every weigh-in corrects tissue, TDEE and water, each by how unsure it still is · one that is > 4 sd off (≈ 3 kg) is left out',
          'read twice: as energy, and as "another scale since that day"; only what both readings support is proposed',
          `needs ≥ ${health.MIN_LEARNING_DAYS} days since the first weigh-in; in the last ${health.REVIEW_WINDOW_DAYS} days ≥ ${health.MIN_WEIGH_INS} weigh-ins and ≥ ${health.MIN_LOGGED_DAYS} food days (≥ ${health.MIN_LOGGED_DAYS_TO_LOWER} to lower)`,
          `propose when the gap ≥ ${health.MIN_TDEE_CHANGE_KCAL} kcal and ≥ ${health.EVIDENCE_SD.lower} sd (lower) or ${health.EVIDENCE_SD.raise} sd (raise) · step ≤ ±${health.MAX_TDEE_STEP_KCAL} kcal`,
          'proposal within 1.1–2.5 × BMR · new kcal and macros = the plan formulas above with this TDEE',
        ],
        details: [
          L(
            `Không đề nghị hạ khi người dùng đang ăn dưới ${pct(health.EATING_TO_TARGET_SHARE)} mục tiêu, khi mục tiêu đã ở mức tối thiểu an toàn, hoặc trong 14 ngày sau khi họ chọn "Giữ nguyên".`,
            `Never proposes a cut when the user eats under ${pct(health.EATING_TO_TARGET_SHARE)} of the target, when the target is already at the safety floor, or within 14 days after they chose to keep it.`,
          ),
          L(
            `Ngày không ghi không tính là ăn 0: app đoán ở giữa mức ăn thường ngày và mức tiêu hao. Ngày ghi dưới ${pct(health.COMPLETE_DAY_BMR_SHARE)} BMR coi là ghi thiếu, trừ khi người dùng xác nhận ở Buổi hẹn tuần là hôm đó ăn ít thật; ngày họ chọn "Không tính" thì coi như không biết. ${health.WATER_SHIFT_DAYS} ngày đầu của một mức ăn mới được tin ít hơn, vì cân nặng còn đổi do nước và glycogen.`,
            `A day without a log is not a day of eating nothing: the app guesses halfway between the usual intake and the expenditure. A day under ${pct(health.COMPLETE_DAY_BMR_SHARE)} of the BMR counts as not fully logged, unless the user says at the weekly meeting that it was all they ate; a day they leave out counts as unknown. The first ${health.WATER_SHIFT_DAYS} days of a new eating plan weigh less, because water and glycogen still move the scale.`,
          ),
          L(
            'Một lần cân lệch khoảng 3 kg trở lên so với dự đoán bị bỏ qua, vì thường là gõ nhầm. Cân nặng nhảy lên hoặc xuống rồi ở yên đó có thể là do đổi cân, nên app chỉ đề nghị điều vẫn đúng khi tính cả khả năng này. Hai chiếc cân lệch nhau khoảng 1 kg vẫn có thể làm app hiểu nhầm.',
            'A weigh-in about 3 kg or more off the expected value is left out, because it is usually a typing error. A weight that jumps and stays there may come from another scale, so the app only proposes what still holds if that happened. Two scales about 1 kg apart can still mislead it.',
          ),
          L(
            'Mọi ngưỡng ở trên là quy tắc riêng của AuraFit, chỉnh trên 60 người mô phỏng biết trước mức tiêu hao: kế hoạch đúng thì lệch trung bình dưới 50 kcal sau 8 tuần, kế hoạch sai 300 kcal thì còn lệch dưới 90 kcal sau 12 tuần. Chưa kiểm chứng trên người dùng thật. Giới hạn 1,1–2,5 × BMR nới rộng từ khoảng 1,4–2,4 mà FAO/WHO/UNU nêu.',
            'Every threshold above is our own rule, tuned on 60 simulated people whose expenditure is known: a right plan is off by less than 50 kcal on average after 8 weeks, a plan 300 kcal wrong by less than 90 kcal after 12 weeks. Not yet validated on real users. The 1.1–2.5 × BMR limits widen the 1.4–2.4 range given by FAO/WHO/UNU.',
          ),
          L(
            'Cách cũ (đến 29/12/2026) so xu hướng cân nặng 14 ngày. Xu hướng đi chậm hơn cân nặng thật nên app hạ calo nhầm; đã bỏ.',
            'The old method (until 29/12/2026) compared 14 days of trend weight. The trend runs behind the real weight, so calories were cut by mistake; it is gone.',
          ),
        ],
        usedIn: L('Tab Kế hoạch (thẻ đề nghị đổi calo), Buổi hẹn tuần, thông báo.', 'Plan tab (calorie proposal card), weekly review, notifications.'),
        sources: [
          { label: 'Hall et al., Lancet 2011 (7.700 kcal/kg, thích nghi)', url: 'https://pubmed.ncbi.nlm.nih.gov/21872751/' },
          {
            label: 'FAO/WHO/UNU, Human energy requirements, 2004 (mức vận động giữ lâu được: 1,4–2,4 × BMR)',
            url: 'https://www.fao.org/4/y5686e/y5686e07.htm',
          },
        ],
        code: [
          `${CORE}/health/adaptiveTdee.ts`,
          `${CORE}/health/adaptiveTdee.sim.test.ts`,
          `${SB}/functions/weekly-review/`,
          `${APP}/src/features/plan/tdeeReview.ts`,
        ],
        status: 'rule',
      },
      {
        id: 'session-kcal',
        title: L('Calo buổi tập (ròng)', 'Workout calories (net)'),
        summary: L(
          'Mỗi buổi tập hiện "calo vận động": phần đốt thêm so với ngồi yên, kèm khoảng sai số và nguồn. Phần nghỉ (BMR ÷ 24 × giờ) đã nằm trong TDEE nên được trừ ra.',
          'Each workout shows its "activity calories": the burn on top of sitting still, with an error band and its source. The resting part (BMR ÷ 24 × hours) is already inside TDEE, so it is taken out.',
        ),
        formula: [
          'gross = MET × weight[kg] × hours (or the device kcal)',
          'rest = BMR / 24 × hours · net = max(0, gross − rest)',
          `band = round10(net × (1 ± e)) · e: device ${pct(ERR.device)} · speed ${pct(ERR.speed)} · HR ${pct(ERR.hr)} · table ${pct(ERR.table)}`,
          'source: device → speed → heart rate → MET table · run, walk: speed before HR · cycle, swim, others: HR before speed · weights: table only',
          `run ${health.ACSM_RUN_KMH.min}–${health.ACSM_RUN_KMH.max} km/h: VO₂ = 0.2·v + 3.5 · walk ${health.ACSM_WALK_KMH.min}–${health.ACSM_WALK_KMH.max} km/h: VO₂ = 0.1·v + 3.5 (v in m/min) · MET = VO₂ / ${health.VO2_PER_MET}`,
          `cycling, km/h → MET (≤ ${health.CYCLING_MAX_KMH} km/h): ${CYCLE_BANDS}`,
          `HR: VO₂max = ${health.UTH_VO2MAX_FACTOR} × HRmax / HRrest · VO₂ = 3.5 + (HR − HRrest) / (HRmax − HRrest) × (VO₂max − 3.5) · needs HRrest + ${health.HR_RESERVE_MIN_DELTA_BPM} ≤ HR ≤ HRmax`,
          `table MET: weights light ${GYM.light} (02054) · heavy ${GYM.heavy} (02052) · run ${CM.run} · walk ${CM.walk} · cycle ${CM.cycle} · swim ${CM.swim}`,
        ],
        details: [
          L(
            `Ví dụ: 74 kg, BMR 1.680, chạy 10 km trong 60 phút ⇒ ${String(EX_RUN.met).replace('.', ',')} MET, tổng ${kcalVi(EX_RUN.grossKcal)} − nghỉ ${EX_RUN.restKcal} = ${kcalVi(EX_RUN.netKcal)} kcal (khoảng ${kcalVi(EX_RUN.lowKcal)}–${kcalVi(EX_RUN.highKcal)}).`,
            `Example: 74 kg, BMR 1,680, 10 km run in 60 min ⇒ ${EX_RUN.met} MET, gross ${kcalEn(EX_RUN.grossKcal)} − rest ${EX_RUN.restKcal} = ${kcalEn(EX_RUN.netKcal)} kcal (range ${kcalEn(EX_RUN.lowKcal)}–${kcalEn(EX_RUN.highKcal)}).`,
          ),
          L(
            'Số từ thiết bị: "calo vận động" (Apple Health activeEnergyBurned) không gồm phần nghỉ nên dùng nguyên; "tổng calo" (máy chạy, một số app) thì trừ phần nghỉ. Số nhập tay chưa ghi loại được coi là calo vận động.',
            'Device numbers: "active energy" (Apple Health activeEnergyBurned) excludes resting burn and is used as is; "total" (treadmills, some apps) has the resting part removed. An entered number without a kind counts as active energy.',
          ),
          L(
            'Phần nghỉ theo BMR của chính người dùng, không theo 1 kcal/kg/giờ (1 MET), vì mức đó cao hơn mức nghỉ thật 10–30 %.',
            'Resting burn uses the user’s own BMR, not 1 kcal/kg/h (1 MET), which overstates real rest by 10–30%.',
          ),
          L(
            `MET bảng theo Compendium 2024 cho chạy, đi bộ, đạp xe, bơi, tạ. Chèo, máy elip, nhảy dây, HIIT, leo cầu thang vẫn dùng số Compendium 2011, chưa đối chiếu lại; "khác" ${CM.other} MET do AuraFit chọn.`,
            `Table METs follow the 2024 Compendium for run, walk, cycle, swim and weights. Rowing, elliptical, jump rope, HIIT and stairs still use the 2011 Compendium values, not yet re-checked; "other" ${CM.other} MET is AuraFit’s choice.`,
          ),
          L(
            'Nhịp tối đa: số người dùng nhập, nếu không thì 208 − 0,7 × tuổi. Tập tạ không dùng nhịp tim vì nhịp tăng không tương ứng với lượng oxy dùng.',
            'HRmax: the user’s override, else 208 − 0.7 × age. Weights never use the heart rate: it rises without a matching oxygen cost.',
          ),
          L(
            'Sai số theo từng nguồn là ước lượng của AuraFit (nghiên cứu 06); calo của đồng hồ đeo tay sai 27–93 % (Shcherbina 2017).',
            'The error per source is AuraFit’s estimate (research 06); wrist-worn devices’ calories err 27–93% (Shcherbina 2017).',
          ),
        ],
        usedIn: L(
          'Ghi buổi cardio và buổi tạ, danh sách buổi tập, calo vận động của ngày (phần ăn thêm).',
          'Cardio and weights logging, session list, the day’s activity calories (extra food).',
        ),
        sources: [
          {
            label: 'Herrmann SD, et al. 2024 Adult Compendium of Physical Activities. J Sport Health Sci 2024;13(1):6–12',
            url: 'https://pubmed.ncbi.nlm.nih.gov/38242596/',
          },
          { label: 'Compendium of Physical Activities (Ainsworth 2011) – chèo, elip, nhảy dây, HIIT, cầu thang' },
          {
            label: 'ACSM’s Guidelines for Exercise Testing and Prescription – phương trình đi bộ, chạy',
            url: 'https://www.acsm.org/education-resources/books/guidelines-exercise-testing-prescription',
          },
          {
            label: 'Byrne NM, et al. J Appl Physiol 2005;99(3):1112–9 – 1 MET cao hơn mức nghỉ thật',
            url: 'https://pubmed.ncbi.nlm.nih.gov/15831804/',
          },
          {
            label: 'Swain DP, Leutholtz BC. Med Sci Sports Exerc 1997;29(3):410–4 – %HRR ≈ %VO₂R',
            url: 'https://doi.org/10.1097/00005768-199703000-00018',
          },
          {
            label: 'Uth N, et al. Eur J Appl Physiol 2004;91:111–5 – VO₂max từ HRmax ÷ HRrest',
            url: 'https://doi.org/10.1007/s00421-003-0988-y',
          },
          {
            label: 'Tanaka H, Monahan KD, Seals DR. J Am Coll Cardiol 2001;37(1):153–6 – nhịp tối đa theo tuổi',
            url: 'https://pubmed.ncbi.nlm.nih.gov/11153730/',
          },
          {
            label: 'Apple Developer – HKQuantityTypeIdentifier.activeEnergyBurned',
            url: 'https://developer.apple.com/documentation/healthkit/hkquantitytypeidentifier/activeenergyburned',
          },
          {
            label: 'Shcherbina A, et al. J Pers Med 2017;7(2):3 – sai số calo của đồng hồ',
            url: 'https://pubmed.ncbi.nlm.nih.gov/28538708/',
          },
          {
            label: 'Methods to assess energy expenditure of resistance exercise: a systematic scoping review. Sports Med 2024',
            url: 'https://link.springer.com/article/10.1007/s40279-024-02047-8',
          },
        ],
        code: [`${CORE}/health/cardio.ts`],
        status: 'sourced',
      },
      {
        id: 'activity-bonus',
        title: L('Phần ăn thêm ngày tập nhiều', 'Extra food on big activity days'),
        summary: L(
          'Ngày thường giữ nguyên mục tiêu. Ngày vận động nhiều hơn "ngày bình thường" của chính người dùng, mục tiêu được cộng một nửa phần vượt, 50–500 kcal, dồn hết vào carb.',
          'Ordinary days keep the plan target. On a day with more activity than the user’s own usual day, the target gains half of the extra, 50–500 kcal, all as carbs.',
        ),
        formula: [
          'A(d) = device all-day active kcal + manual sessions not overlapping a device workout · no device: Σ net of the day’s sessions',
          `usual = mean A over the ${nutrition.USUAL_ACTIVITY_WINDOW_DAYS} days before today (≥ ${nutrition.USUAL_ACTIVITY_MIN_DAYS} days with data, same source)`,
          `before that: device (factor − ${nutrition.ACTIVITY_FACTOR_BASE}) × BMR · manual round10(Σ net of the planned week / 7)`,
          `bonus = round10(${pct(nutrition.ACTIVITY_BONUS_SHARE)} × max(0, A − usual)) · < ${nutrition.ACTIVITY_BONUS_MIN_KCAL} → 0 · max ${nutrition.ACTIVITY_BONUS_MAX_KCAL} · off → 0`,
          'target(d) = plan target + bonus · carbs(d) = carbs + round(bonus / 4) · protein, fat unchanged',
        ],
        details: [
          L(
            `Ví dụ: lịch tạ 4 × 60 phút ⇒ bình thường ${EX_USUAL} kcal/ngày; ngày chạy 10 km (${EX_RUN.netKcal} kcal) ⇒ +${EX_BONUS.bonusKcal} kcal, carb +${EX_BONUS.carbsG} g.`,
            `Example: weights 4 × 60 min a week ⇒ usual ${EX_USUAL} kcal/day; a 10 km run day (${EX_RUN.netKcal} kcal) ⇒ +${EX_BONUS.bonusKcal} kcal, carbs +${EX_BONUS.carbsG} g.`,
          ),
          L(
            'Vì sao chỉ 50 %: đồng hồ ước cao (sai 27–93 %, Shcherbina 2017) và cơ thể bù lại khoảng 28 % phần vận động thêm (Careau 2021).',
            'Why only 50%: devices overestimate (27–93% error, Shcherbina 2017) and the body offsets about 28% of extra activity (Careau 2021).',
          ),
          L(
            'Mức tối thiểu 50 kcal và trần 500 kcal là quy tắc của AuraFit (nghiên cứu 06 mục 4). Trừ 1,1 vì hệ số vận động còn gồm khoảng 10 % năng lượng tiêu hoá thức ăn.',
            'The 50 kcal minimum and the 500 kcal cap are AuraFit rules (research 06 §4). 1.1 is taken off because the activity factor also covers about 10% for digesting food.',
          ),
          L(
            'Chỉ so cùng nguồn: đồng hồ với đồng hồ, ghi tay với ghi tay. Khi người dùng tắt tính năng, phần cộng là 0.',
            'Same source only: device with device, manual with manual. When the user turns the feature off, the bonus is 0.',
          ),
        ],
        usedIn: L(
          'Hôm nay (mục tiêu, carb, dòng "Ngày tập nhiều"), thẻ thâm hụt, màn ghi buổi tập.',
          'Today (target, carbs, "Big activity day" line), deficit card, workout log.',
        ),
        sources: [
          {
            label: 'Shcherbina A, et al. J Pers Med 2017;7(2):3 – sai số calo của đồng hồ',
            url: 'https://pubmed.ncbi.nlm.nih.gov/28538708/',
          },
          {
            label: 'Careau V, et al. Curr Biol 2021;31(20):4659–66 – cơ thể bù khoảng 28 %',
            url: 'https://doi.org/10.1016/j.cub.2021.08.016',
          },
        ],
        code: [`${CORE}/nutrition/activityBonus.ts`, `${CORE}/health/cardio.ts`],
        status: 'rule',
      },
      {
        id: 'day-deficit',
        title: L('Thâm hụt calo của một ngày', 'Daily calorie deficit'),
        summary: L(
          'Thâm hụt = calo nạp − (TDEE của ngày + phần ăn thêm). Vận động thường ngày đã nằm trong TDEE nên không cộng lần nữa; ăn đúng mục tiêu của ngày thì thâm hụt đúng kế hoạch.',
          'Deficit = intake − (that day’s TDEE + extra food). Everyday activity is already inside TDEE and is not added again; eating the day’s target keeps the planned deficit.',
        ),
        formula: [
          'E = TDEE(d) + bonus',
          'deficit = intake − E (negative = deficit) · nothing logged → none',
          'plan deficit = plan target − TDEE · vs plan = deficit − plan deficit',
        ],
        details: [
          L(
            `Ví dụ: TDEE ${kcalVi(EX_TDEE)}, kế hoạch ${kcalVi(EX_PLAN)}, ngày chạy +${EX_BONUS.bonusKcal}, nạp 1.950 ⇒ tiêu hao ${kcalVi(EX_DAY.expenditureKcal)}, thâm hụt ${kcalVi(EX_DAY.deficitKcal ?? 0)}, kế hoạch ${kcalVi(EX_DAY.planDeficitKcal)}, chênh ${kcalVi(EX_DAY.vsPlanKcal ?? 0)}.`,
            `Example: TDEE ${kcalEn(EX_TDEE)}, plan ${kcalEn(EX_PLAN)}, run day +${EX_BONUS.bonusKcal}, ate 1,950 ⇒ expenditure ${kcalEn(EX_DAY.expenditureKcal)}, deficit ${kcalEn(EX_DAY.deficitKcal ?? 0)}, plan ${kcalEn(EX_DAY.planDeficitKcal)}, difference ${kcalEn(EX_DAY.vsPlanKcal ?? 0)}.`,
          ),
        ],
        usedIn: L('Thẻ thâm hụt ở Hôm nay, Thống kê.', 'Deficit card on Today, Stats.'),
        sources: [],
        code: [`${CORE}/nutrition/activityBonus.ts`],
        status: 'rule',
      },
      {
        id: 'budget',
        title: L('Ngân sách tuần và ngày tự do', 'Weekly budget and free days'),
        summary: L(
          'Ăn vượt tạo "nợ" trả dần ở các ngày còn lại; ngày tự do được báo trước sẽ làm chậm ngày đích bao nhiêu.',
          'Overeating creates a "debt" repaid over the remaining days; free days come with an estimate of how much they delay the goal.',
        ),
        formula: [
          'weekly budget = 7 × daily target',
          'repay ≤ 10% of target per day, never below the floor · under-eating earns no credit',
          'free-day extra = mean of last 4 free-day excesses (none: 50% of target) · delay[days] = extra / |deficit|',
        ],
        details: [
          L(
            'Số ngày tự do mặc định theo mức khắt khe: 2 / 1 / 0 mỗi tuần (tối đa 3).',
            'Default free days per strictness: 2 / 1 / 0 per week (max 3).',
          ),
        ],
        usedIn: L('Nhật ký → Ngày tự do.', 'Diary → Free day.'),
        sources: [],
        code: [`${CORE}/nutrition/weeklyBudget.ts`, `${CORE}/nutrition/freeDay.ts`],
        status: 'rule',
      },
    ],
  },

  // -------------------------------------------------------------------------------------------
  {
    id: 'body',
    short: L('Cơ thể', 'Body'),
    title: L('Cơ thể và cân nặng', 'Body and weight'),
    items: [
      {
        id: 'bmi',
        title: L('BMI', 'BMI'),
        summary: L(
          `Cân nặng chia bình phương chiều cao. Màn cân nặng mục tiêu tô vùng "khoẻ mạnh" ${HEALTHY_BMI.min}–${HEALTHY_BMI.max} theo thang WHO quốc tế.`,
          `Weight over height squared. The target-weight screen shades the "healthy" band ${HEALTHY_BMI.min}–${HEALTHY_BMI.max} (WHO international scale).`,
        ),
        formula: ['BMI = weight[kg] / (height[m])²'],
        details: [
          L(
            'App không gắn nhãn thiếu cân / thừa cân / béo phì, chỉ hiện vùng khoẻ mạnh.',
            'The app does not label underweight / overweight / obese, it only shows the healthy band.',
          ),
          L(
            '⚠ Tài liệu nghiên cứu đề xuất thang châu Á 18,5–22,9 và ghi rõ thang đang dùng trên giao diện; chưa làm.',
            '⚠ The research doc recommends the Asian band 18.5–22.9 and naming the scale in the UI; not done yet.',
          ),
        ],
        usedIn: L('Câu cân nặng mục tiêu trong khảo sát, công cụ TDEE.', 'Target-weight question in the survey, TDEE tool.'),
        sources: [{ label: 'WHO – phân loại BMI quốc tế (18,5–24,9)' }],
        code: [`${CORE}/nutrition/targets.ts`, `${APP}/src/features/onboarding/draft.ts`],
        status: 'sourced',
      },
      {
        id: 'target-weight',
        title: L('Giới hạn cân nặng mục tiêu', 'Target-weight limits'),
        summary: L(
          `Giảm cân: mục tiêu không dưới mức BMI ${HEALTHY_BMI.min}. Tăng cân: tối đa +${Math.round((GAIN_TARGET_MAX_SHARE - 1) * 100)}% cân nặng hiện tại.`,
          `Losing: the target cannot go below BMI ${HEALTHY_BMI.min}. Gaining: at most +${Math.round((GAIN_TARGET_MAX_SHARE - 1) * 100)}% of the current weight.`,
        ),
        formula: [
          `minTarget = ceil0.5(${HEALTHY_BMI.min} × height[m]²)`,
          `maxTarget (gain) = round0.5(weight × ${GAIN_TARGET_MAX_SHARE})`,
          'default: −5 kg (lose, not below the minimum) · +3 kg (gain)',
        ],
        details: [
          L(
            'Mức +25%, gợi ý −5 kg và +3 kg là lựa chọn của AuraFit, chưa có nguồn.',
            'The +25% cap and the −5 kg / +3 kg defaults are AuraFit’s choice, no source.',
          ),
        ],
        usedIn: L('Câu cân nặng mục tiêu (câu 6), công cụ TDEE.', 'Target-weight question (6), TDEE tool.'),
        sources: [{ label: 'WHO – ngưỡng thiếu cân BMI 18,5' }],
        code: [`${APP}/src/features/onboarding/draft.ts`, `${APP}/src/features/tools/tdee.ts`],
        status: 'rule',
      },
      {
        id: 'goal-date',
        title: L('Ngày đạt mục tiêu', 'Goal date'),
        summary: L(
          'Số kg còn lại chia tốc độ mỗi tuần. Dùng tốc độ thật từ xu hướng cân nặng khi đã có, nếu chưa thì dùng tốc độ kế hoạch.',
          'Remaining kg over the weekly rate. Uses the real trend rate once available, otherwise the planned rate.',
        ),
        formula: [
          'days = ceil(remaining[kg] / rate[kg/week] × 7 + delayDays)',
          `plan ETA = start + remaining / effective rate · range ×${nutrition.ETA_RANGE.early} … ×${nutrition.ETA_RANGE.late}`,
          `deadline (optional): need %/week · loss ≤ ${nutrition.DEADLINE_ZONES_PCT.loss.easy} easy · ≤ ${nutrition.DEADLINE_ZONES_PCT.loss.ok} ok · ≤ ${nutrition.DEADLINE_ZONES_PCT.loss.hard} hard · above = over`,
        ],
        details: [
          L(
            'Coi là đã đạt khi còn ≤ 0,1 kg; coi là "chững" khi tốc độ < 0,05 kg/tuần hoặc ngày đích xa hơn 3 năm (lựa chọn của code).',
            'Counts as reached within 0.1 kg; "stalled" when the rate is < 0.05 kg/week or the date is more than 3 years away (code’s choice).',
          ),
          L(
            'Khoảng ×0,9 … ×1,25 quanh ngày đích và các ngưỡng thời hạn là lựa chọn của hồ sơ NUT-17. "Cấp tốc" dài hơn 12 tuần: 12 tuần cấp tốc, 2 tuần nghỉ ăn kiêng, rồi tiếp tục ở mức Vừa.',
            'The ×0.9 … ×1.25 range and the deadline zones are NUT-17 dossier choices. "Express" longer than 12 weeks: 12 weeks express, a 2-week diet break, then Steady.',
          ),
        ],
        usedIn: L(
          'Câu cân mục tiêu và thời hạn, câu tốc độ, trang kế hoạch, kế hoạch chi tiết, Tiến độ.',
          'Target and deadline question, pace question, plan page, detailed plan, Progress.',
        ),
        sources: [],
        code: [`${CORE}/nutrition/eta.ts`, `${CORE}/nutrition/plan.ts`, `${APP}/app/survey/plan.tsx`, `${APP}/app/plan/details.tsx`],
        status: 'rule',
      },
      {
        id: 'trend',
        title: L('Cân nặng xu hướng', 'Trend weight'),
        summary: L(
          'Trung bình trượt hàm mũ để cân nặng hằng ngày bớt nhiễu (nước, muối, giờ cân).',
          'Exponential moving average that smooths daily noise (water, salt, time of weighing).',
        ),
        formula: [
          `trend = trend_prev + (1 − ${1 - health.TREND_SMOOTHING}ⁿ) × (weight − trend_prev), n = days since the last weigh-in (n = 1: ${health.TREND_SMOOTHING})`,
          'rate = least-squares slope over 28 days (≥ 4 weigh-ins over ≥ 14 days)',
        ],
        details: [
          L(
            'Giá trị mỗi ngày là trung bình các lần cân trong ngày, máy chủ và app dùng chung một công thức. Ngày không cân thì xu hướng giữ nguyên.',
            'A day’s value is the mean of its weigh-ins; the server and the app share one formula. On a day without a weigh-in the trend stays.',
          ),
          L(
            'Lần cân sau tính cho mọi ngày đã trôi qua. Đây là quy tắc riêng của AuraFit: nếu chỉ tính một ngày, người cân 3 lần mỗi tuần sẽ thấy xu hướng chậm khoảng 3 tuần.',
            'The next weigh-in counts for every day that went by. This is our own rule: counted as one day, the trend of someone who weighs in 3 times a week would run about 3 weeks behind.',
          ),
        ],
        usedIn: L('Sức khoẻ → Cân nặng, Hôm nay, Tập, Thống kê.', 'Health → Weight, Today, Train, Stats.'),
        sources: [
          {
            label: 'John Walker, The Hacker’s Diet (trung bình trượt α = 0,1)',
          },
        ],
        code: [`${CORE}/health/weightTrend.ts`, `${SB}/functions/close-day/`],
        status: 'sourced',
      },
      {
        id: 'body-noise',
        title: L('Cơ thể: khi nào ghi “Rõ”', 'Body: when a change is “Clear”'),
        summary: L(
          'Đo hai lần liền nhau số của máy vẫn lệch. Thay đổi giữa hai phiếu cùng máy chỉ được ghi “Rõ” khi đạt các mức dưới đây. Mức là quy ước AuraFit, đặt theo nghiên cứu đo lặp lại.',
          'Two scans in a row still differ. A change between two reports of one device is called “Clear” only from the limits below. The limits are AuraFit’s own rule, set from repeat-measurement studies.',
        ),
        formula: [
          `fat ≥ ${BN.fatKg} kg · body fat ≥ ${BN.fatPct} points · fat-free ≥ ${BN.leanKg} kg`,
          `skeletal muscle ≥ ${BN.muscleKg} kg · visceral ≥ ${BN.visceralLevel} levels · waist ≥ ${BN.waistCm} cm`,
        ],
        details: [
          L(
            'Công bố trên InBody 230 / 720 / 770: mỡ 1,49–2,39 kg, tỷ lệ mỡ 2,12–2,73 điểm, khối nạc 1,60–2,32 kg. Mức cho cơ xương dựa trên một nghiên cứu nhỏ (14 người) nên cơ sở yếu. Chưa có nghiên cứu lặp lại riêng cho InBody 270 hay VISBODY.',
            'Published for InBody 230 / 720 / 770: fat 1.49–2.39 kg, body fat 2.12–2.73 points, fat-free mass 1.60–2.32 kg. The skeletal muscle limit rests on one small study (14 people), so its basis is weak. No repeat study was found for InBody 270 or VISBODY.',
          ),
          L('Phiếu của hai hãng khác nhau không bao giờ được trừ cho nhau.', 'Reports of two brands are never subtracted from each other.'),
        ],
        usedIn: L('Tiến độ → Cơ thể, So sánh.', 'Progress → Body, Compare.'),
        sources: [
          { label: 'McLester 2018, InBody 230 / 720 / 770, n = 67', url: 'https://pubmed.ncbi.nlm.nih.gov/30472111/' },
          { label: 'Frontiers in Nutrition 2024 (cơ xương, n = 14)', url: 'https://www.frontiersin.org/articles/10.3389/fnut.2024.1491931/full' },
        ],
        code: [`${CORE}/health/bodyComposition.ts`],
        status: 'rule',
      },
      {
        id: 'body-state',
        title: L('Cơ thể: kết luận và độ chắc', 'Body: conclusion and confidence'),
        summary: L(
          'Kết luận (ví dụ “Giảm mỡ, giữ được cơ”) đọc từ thay đổi mỡ và cơ xương so với các mức “Rõ”. “Khá chắc” khi có thêm tín hiệu khác cùng hướng: cân nặng, vòng eo hoặc sức mạnh.',
          'The conclusion (e.g. “Losing fat, keeping muscle”) comes from the fat and skeletal muscle change against the “Clear” limits. It is “Likely” when another signal agrees: weight, waist or strength.',
        ),
        formula: [
          `weight moves ≥ ${health.WEIGHT_MOVING_PCT_PER_WEEK}% / week · strength moves ≥ ${health.STRENGTH_CHANGE_PCT}% (1RM)`,
          `fat + fat-free = weight ± ${health.SHEET_TOLERANCE.kg} kg · next report after ${health.REMEASURE_DAYS} days`,
        ],
        details: [
          L(
            `Cân nặng là trung bình các lần cân trong 7 ngày quanh ngày đo, cần ít nhất 2 lần. Cân nặng của phiếu chỉ tự ghi vào xu hướng khi ${health.WEIGHT_LINK_DAYS} ngày quanh đó chưa có lần cân nào. Cơ xương lệch từ ${health.ODD_MUSCLE_KG} kg so với phiếu trước thì app hỏi lại.`,
            `Weight is the mean of the weigh-ins within 7 days of a report, at least 2 of them. A report’s weight joins the trend by default only when there is no weigh-in within ${health.WEIGHT_LINK_DAYS} days. A skeletal muscle number ${health.ODD_MUSCLE_KG} kg or more away from the last report is questioned.`,
          ),
        ],
        usedIn: L('Tiến độ → Cơ thể, Thêm phiếu, So sánh.', 'Progress → Body, Add a report, Compare.'),
        sources: [],
        code: [`${CORE}/health/bodyComposition.ts`, `${APP}/src/features/body/view.ts`],
        status: 'rule',
      },
    ],
  },

  // -------------------------------------------------------------------------------------------
  {
    id: 'nutrients',
    short: L('Dinh dưỡng', 'Nutrients'),
    title: L('Đạm, béo, tinh bột, nước', 'Protein, fat, carbs, water'),
    items: [
      {
        id: 'protein',
        title: L('Đạm', 'Protein'),
        summary: L(
          'Gam đạm theo kg cân nặng tham chiếu, cao nhất khi giảm mỡ.',
          'Grams per kg of reference weight, highest when losing fat.',
        ),
        formula: [
          `protein[g] = g/kg × refWeight · lose ${nutrition.PROTEIN_G_PER_KG.lose_fat} · recomp ${nutrition.PROTEIN_G_PER_KG.recomp} · maintain ${nutrition.PROTEIN_G_PER_KG.maintain} · gain ${nutrition.PROTEIN_G_PER_KG.gain_muscle}`,
          'refWeight = min(weight, weight at BMI 25)',
        ],
        details: [
          L(
            `Khi calo quá thấp, đạm có thể giảm xuống ${nutrition.PROTEIN_MIN_G_PER_KG} g/kg sau khi béo đã về mức tối thiểu.`,
            `When calories are too low, protein may drop to ${nutrition.PROTEIN_MIN_G_PER_KG} g/kg after fat is at its minimum.`,
          ),
          L('Điểm ngày tính "đủ đạm" khi đạt ≥ 90% mục tiêu.', 'The daily score counts protein as met at ≥ 90% of target.'),
        ],
        usedIn: L('Trang kế hoạch, Nhật ký, Hôm nay, điểm ngày.', 'Plan page, Diary, Today, daily score.'),
        sources: [
          { label: 'Morton et al., Br J Sports Med 2018' },
          { label: 'Helms et al., IJSNEM 2014' },
          {
            label: 'ISSN position stand, Jäger et al. 2017 (cân nặng tham chiếu)',
          },
        ],
        code: [`${CORE}/nutrition/targets.ts`],
        status: 'sourced',
      },
      {
        id: 'fat-carbs',
        title: L('Chất béo và tinh bột', 'Fat and carbohydrate'),
        summary: L(
          'Béo lấy mức lớn hơn giữa 0,6 g/kg và 25% calo; tinh bột là phần calo còn lại.',
          'Fat is the larger of 0.6 g/kg and 25% of calories; carbs fill the rest.',
        ),
        formula: [
          `fat[g] = max(${nutrition.FAT_MIN_G_PER_KG} × refWeight, ${pct(nutrition.FAT_DEFAULT_SHARE)} × kcal / 9)`,
          'carbs[g] = max(0, (kcal − 4·protein − 9·fat) / 4)',
        ],
        details: [L('0,6 g/kg béo tối thiểu theo tài liệu nội bộ.', 'The 0.6 g/kg fat minimum comes from the internal doc.')],
        usedIn: L('Trang kế hoạch, Nhật ký.', 'Plan page, Diary.'),
        sources: [
          {
            label: 'IOM, Dietary Reference Intakes for Energy and Macronutrients, 2005 (AMDR béo 20–35%)',
          },
        ],
        code: [`${CORE}/nutrition/targets.ts`],
        status: 'sourced',
      },
      {
        id: 'limits',
        title: L('Đường, chất xơ, natri', 'Sugar, fibre, sodium'),
        summary: L(
          'Giới hạn đường bổ sung và natri, mục tiêu chất xơ theo calo.',
          'Limits for added sugar and sodium, fibre target per calories.',
        ),
        formula: [
          `sugar[g] ≤ floor(${pct(nutrition.SUGAR_MAX_SHARE)} × kcal / 4)`,
          `fibre[g] = round(kcal / 1000 × ${nutrition.FIBER_G_PER_1000_KCAL})`,
          `sodium ≤ ${nutrition.SODIUM_MAX_MG} mg`,
        ],
        usedIn: L('Nhật ký (chi tiết dinh dưỡng), điểm ngày (đường).', 'Diary (nutrient details), daily score (sugar).'),
        sources: [
          {
            label: 'WHO Guideline: Sugars intake for adults and children, 2015',
          },
          {
            label: 'IOM DRI 2005 / Dietary Guidelines for Americans (14 g/1.000 kcal)',
          },
          {
            label: 'WHO Guideline: Sodium intake for adults and children, 2012',
          },
        ],
        code: [`${CORE}/nutrition/targets.ts`],
        status: 'sourced',
      },
      {
        id: 'water',
        title: L('Nước', 'Water'),
        summary: L(
          `${health.WATER_ML_PER_KG} ml mỗi kg, thêm ${health.TRAINING_DAY_EXTRA_ML} ml ngày tập, giữ trong ${health.WATER_TARGET_MIN_ML}–${health.WATER_TARGET_MAX_ML} ml.`,
          `${health.WATER_ML_PER_KG} ml per kg, plus ${health.TRAINING_DAY_EXTRA_ML} ml on training days, kept within ${health.WATER_TARGET_MIN_ML}–${health.WATER_TARGET_MAX_ML} ml.`,
        ),
        formula: [
          `water[ml] = clamp(round50(${health.WATER_ML_PER_KG} × weight), ${health.WATER_TARGET_MIN_ML}, ${health.WATER_TARGET_MAX_ML}) + ${health.TRAINING_DAY_EXTRA_ML} (training day)`,
        ],
        details: [
          L(
            '35 ml/kg và +500 ml chỉ theo tài liệu nội bộ (lifestyle.md §4); khoảng 1,5–4 L dựa trên EFSA 2010.',
            '35 ml/kg and +500 ml come only from the internal doc (lifestyle.md §4); the 1.5–4 L range rests on EFSA 2010.',
          ),
          L(
            'Máy chủ và app dùng chung công thức này với lần cân gần nhất. Chưa có cân nặng thì chưa có mục tiêu nước và nước không tính vào điểm ngày. Trang kế hoạch không cộng phần ngày tập.',
            'The server and the app share this formula and use the latest weigh-in. Without a weight there is no water target and water is left out of the daily score. The plan page leaves out the training-day extra.',
          ),
        ],
        usedIn: L('Hôm nay (nước), trang kế hoạch, điểm ngày.', 'Today (water), plan page, daily score.'),
        sources: [
          {
            label: 'EFSA, Scientific Opinion on Dietary Reference Values for water, 2010 (chỉ khoảng 1,5–4 L)',
          },
        ],
        code: [`${CORE}/health/water.ts`, `${SB}/functions/close-day/`],
        status: 'missing',
      },
    ],
  },

  // -------------------------------------------------------------------------------------------
  {
    id: 'foods',
    short: L('Món ăn', 'Foods'),
    title: L('Món ăn và dữ liệu dinh dưỡng', 'Foods and nutrition data'),
    note: L('Mọi số calo của món ăn đều là ước tính.', 'Every food calorie number is an estimate.'),
    items: [
      {
        id: 'food-db',
        title: L(`Danh sách món có sẵn (${FOOD_COUNT} món)`, `Built-in food list (${FOOD_COUNT} foods)`),
        summary: L(
          `${FOOD_COUNT} món Việt, đồ uống và đồ ăn tập gym, mỗi món một khẩu phần, nằm trong code (không phải bảng dữ liệu), dùng được khi không có mạng.`,
          `${FOOD_COUNT} Vietnamese dishes, drinks and gym staples, one serving each, stored in the code (not a database table), usable offline.`,
        ),
        details: [
          L(
            'Nguồn chỉ ghi chung cho cả file: số liệu "khớp với" Bảng thành phần thực phẩm Việt Nam và USDA FoodData Central; món hỗn hợp theo khẩu phần thường gặp, sai số ±20–30%.',
            'The source is stated once for the whole file: values are "consistent with" the Vietnamese food composition table and USDA FoodData Central; mixed dishes use typical portions, ±20–30%.',
          ),
          L(
            '⚠ Không món nào ghi nguồn riêng (món nào lấy từ bảng nào, mã nào). Cần thêm cột nguồn cho từng món.',
            '⚠ No food records its own source (which table, which entry). A per-food source field is needed.',
          ),
          L(
            'Kiểm tra tự động: kcal mỗi món lệch không quá max(15%, 20 kcal) so với 4·P + 4·C + 9·F (+ 7·cồn).',
            'Automatic check: each food’s kcal is within max(15%, 20 kcal) of 4·P + 4·C + 9·F (+ 7·alcohol).',
          ),
        ],
        usedIn: L('Thêm món → Tìm món, Ăn gì bây giờ.', 'Add food → Search, What to eat now.'),
        sources: [
          {
            label: 'Viện Dinh dưỡng – Bảng thành phần thực phẩm Việt Nam (ghi chung, không theo từng món)',
          },
          {
            label: 'USDA FoodData Central (ghi chung, không theo từng món)',
            url: 'https://fdc.nal.usda.gov/',
          },
        ],
        code: [`${CORE}/nutrition/foodDb.ts`],
        status: 'missing',
      },
      {
        id: 'ai-meal',
        title: L('AI ước tính từ ảnh hoặc chữ', 'AI estimate from a photo or text'),
        summary: L(
          'Ảnh hoặc mô tả bữa ăn được gửi tới Google Gemini qua máy chủ; AI trả về từng món, khẩu phần, dinh dưỡng và độ tin cậy. Người dùng xem và sửa trước khi lưu.',
          'The photo or meal description goes to Google Gemini through the server; the AI returns each item, portion, nutrients and confidence. Users review and edit before saving.',
        ),
        details: [
          L(
            'Mô hình mặc định gemini-flash-latest (biến AI_MODEL_FAST); "Phân tích lại" dùng AI_MODEL_STRONG nếu có. Nhiệt độ 0,2, trả JSON theo schema.',
            'Default model gemini-flash-latest (AI_MODEL_FAST); "Re-analyse" uses AI_MODEL_STRONG when set. Temperature 0.2, JSON schema output.',
          ),
          L(
            'Kết quả được kiểm tra: mỗi món 0–5.000 kcal, tối đa 15 món, tối đa 3 câu hỏi làm rõ. Độ tin cậy < 0,6 thì app báo "chưa chắc".',
            'Results are validated: 0–5,000 kcal per item, at most 15 items, at most 3 clarifying questions. Confidence < 0.6 is shown as uncertain.',
          ),
          L(
            '⚠ Prompt (meal-v2) có các khoảng tham chiếu như "phở bò tô vừa ≈ 450–550 kcal" nhưng chưa ghi nguồn.',
            '⚠ The prompt (meal-v2) contains reference ranges such as "medium beef phở ≈ 450–550 kcal" with no source.',
          ),
          L(
            'Giới hạn: 15 ảnh và 50 lần nhập chữ mỗi ngày. Mỗi lần gọi được ghi vào ai_requests (mô hình, token, chi phí).',
            'Limits: 15 photos and 50 text analyses per day. Each call is logged in ai_requests (model, tokens, cost).',
          ),
        ],
        usedIn: L('Chụp bữa ăn, Gõ món.', 'Snap a meal, Type a dish.'),
        sources: [{ label: 'Google Gemini (ước tính của AI, không phải số đo)' }],
        code: [
          `${SB}/functions/analyze-meal/`,
          `${SB}/functions/analyze-text/`,
          `${SB}/functions/_shared/prompts/meal-analysis.ts`,
        ],
        status: 'rule',
      },
      {
        id: 'barcode',
        title: L('Mã vạch', 'Barcode'),
        summary: L(
          'App tra mã trong bảng barcode_products (giá trị trên 100 g). Bảng có cột nguồn (openfoodfacts / user) nhưng chưa có gì ghi vào.',
          'The app looks the code up in barcode_products (values per 100 g). The table has a source column (openfoodfacts / user) but nothing writes to it yet.',
        ),
        details: [
          L(
            '⚠ Chưa có tra cứu Open Food Facts hay API nào khác, nên hiện quét mã hầu như không ra kết quả.',
            '⚠ No Open Food Facts or other lookup exists yet, so scanning finds almost nothing today.',
          ),
        ],
        usedIn: L('Thêm món → Mã vạch.', 'Add food → Barcode.'),
        sources: [
          {
            label: 'Open Food Facts (dự kiến, chưa làm)',
            url: 'https://world.openfoodfacts.org/',
          },
        ],
        code: [`${APP}/app/food/barcode.tsx`, `${SB}/migrations/20261113000300_nutrition_init.sql`],
        status: 'missing',
      },
      {
        id: 'user-foods',
        title: L('Món người dùng tự thêm', 'Foods users add themselves'),
        summary: L(
          'Số liệu do chính người dùng nhập. Để trống calo thì app tính từ đạm, tinh bột, béo.',
          'Numbers typed by the user. If calories are left blank the app computes them from protein, carbs and fat.',
        ),
        formula: ['kcal = 4·protein + 4·carbs + 9·fat', 'warn when typed kcal differs by > 25% and > 30 kcal'],
        usedIn: L('Thêm nhanh, Món của tôi.', 'Quick add, My foods.'),
        sources: [{ label: 'Người dùng nhập (hệ số 4-4-9 kcal/g)' }],
        code: [`${CORE}/nutrition/manualFood.ts`],
        status: 'rule',
      },
      {
        id: 'food-photos',
        title: L('Ảnh món ăn', 'Food photos'),
        summary: L(
          'Hai loại: ảnh thật từ Wikimedia Commons (chỉ ảnh CC0 hoặc phạm vi công cộng) và ảnh minh hoạ do AI tạo (mô hình mở Z-Image-Turbo). Một ảnh dùng chung cho mọi biến thể của cùng một món.',
          'Two kinds: real photos from Wikimedia Commons (CC0 or public domain only) and AI-generated illustrations (open model Z-Image-Turbo). One picture serves every variant of a dish.',
        ),
        details: [
          L(
            'Ảnh chỉ để minh hoạ, không phải đúng khẩu phần đang ghi số; ảnh AI không chụp món thật. Món chưa có ảnh phù hợp giữ biểu tượng.',
            'Pictures are illustrations, not the exact portion the numbers describe; AI pictures do not show a real dish. Foods with no suitable picture keep their icon.',
          ),
          L(
            'Thứ tự ưu tiên: ảnh admin đặt cho món, rồi ảnh có sẵn này. Nguồn từng ảnh nằm trong food-photos.json: tác giả, giấy phép, trang gốc của ảnh thật; mô hình và mô tả của ảnh AI.',
            'Order: the picture an admin set for the food, then this one. The source of each is in food-photos.json: author, licence and original page of a photo; model and prompt of an AI picture.',
          ),
        ],
        usedIn: L('Thêm món, Chi tiết món, Nhật ký ăn.', 'Add food, Food detail, Food diary.'),
        sources: [
          { label: 'Wikimedia Commons (CC0 / public domain)', url: 'https://commons.wikimedia.org/' },
          { label: 'Z-Image-Turbo (Apache 2.0, AI)', url: 'https://huggingface.co/Tongyi-MAI/Z-Image-Turbo' },
        ],
        code: [
          `${APP}/scripts/food-photos.json`,
          `${APP}/scripts/build-food-photos.mjs`,
          `${APP}/src/features/nutrition/foodImages.ts`,
        ],
        status: 'sourced',
      },
    ],
  },

  // -------------------------------------------------------------------------------------------
  {
    id: 'plans',
    short: L('Kế hoạch & tập', 'Plans & training'),
    title: L('Kế hoạch và tập luyện', 'Plans and training'),
    note: L(
      'Phần lớn trích dẫn [1]–[20] trong code tập luyện chưa được đối chiếu DOI (docs/02-features/feature-backlog.md).',
      'Most workout citations [1]–[20] have not been checked against their DOI yet (docs/02-features/feature-backlog.md).',
    ),
    items: [
      {
        id: 'survey-plan',
        title: L(`Kế hoạch ${PLAN_WEEKS} tuần sau khảo sát`, `${PLAN_WEEKS}-week plan after the survey`),
        summary: L(
          'Mục tiêu mỗi ngày lấy từ các công thức ở trên. Gợi ý tuần 1 chọn theo câu "hay vướng ở đâu"; các giai đoạn tuần 1–2, 3–6, 7–12 là chữ cố định.',
          'Daily targets come from the formulas above. Week-1 suggestions depend on the "what gets in your way" answer; the phases weeks 1–2, 3–6, 7–12 are fixed text.',
        ),
        details: [
          L(
            'Tuần 1 luôn gợi ý "ghi bữa tối"; thêm 2 việc theo trở ngại (không có thời gian → tập tại nhà + đi bộ; hăng hái rồi bỏ → buổi tập nhẹ + ghi ăn 5/7 ngày…).',
            'Week 1 always suggests "log your dinner", plus 2 tasks from the obstacle (no time → home workouts + daily walk; quits after a few days → light workouts + log 5 of 7 days…).',
          ),
          L(
            `Tab Kế hoạch đếm tuần từ ngày đặt mục tiêu: đặt từ thứ Hai đến thứ Năm thì tuần đó là tuần 1, đặt từ thứ Sáu thì tuần 1 bắt đầu thứ Hai sau. Sửa con số mà giữ nguyên mục tiêu thì không đếm lại. Hết ${coach.PLAN_ROUND_WEEKS} tuần thì sang vòng 2.`,
            `The Plan tab counts the weeks from the day the goal was set: set on Monday to Thursday, that week is week 1; from Friday on, week 1 starts the next Monday. Changing the numbers of the same goal does not start again. After ${coach.PLAN_ROUND_WEEKS} weeks round 2 begins.`,
          ),
          L(
            'Buổi tập lấy đúng các ngày chọn ở câu 8; chưa tập thì 2 buổi tại nhà.',
            'Workouts use the days picked in question 8; people who do not train yet get 2 home sessions.',
          ),
          L('Đây là quy tắc sản phẩm của AuraFit, chưa có nguồn.', 'These are AuraFit product rules, no source.'),
        ],
        usedIn: L('Trang kế hoạch sau khảo sát.', 'Plan page after the survey.'),
        sources: [],
        code: [`${APP}/src/features/onboarding/plan.ts`, `${APP}/app/survey/plan.tsx`, `${CORE}/coach/planWeek.ts`],
        status: 'rule',
      },
      {
        id: 'weekly-tasks',
        title: L('Ba việc mỗi tuần', 'Three tasks a week'),
        summary: L(
          'Mỗi tuần một việc về ăn, một việc về vận động, một việc về cơ thể. App tự đếm từ những gì đã ghi, không cần đánh dấu tay.',
          'Each week one task for food, one for moving and one for the body. The app counts them from what was logged, nothing to tick.',
        ),
        formula: [
          `food: protein ${TASKS.protein_days.target} days · 3 main meals logged ${TASKS.meals_days.target} days · fiber ${TASKS.fiber_days.target} days`,
          `move: sessions as planned · any ${TASKS.any_sessions.target} workouts · a 20-minute walk × ${TASKS.walk_20.target}`,
          `body: morning check-in ${TASKS.checkin_days.target} days · bedtime ${TASKS.bedtime.target} nights · water ${TASKS.water_days.target} days`,
          'bedtime to aim for = median of the last 21 days − 15 min (at most − 30), between 21:30 and 23:30; unknown → 23:15',
          'lighter week: every target − 1 (check-in − 2), never below 1',
        ],
        details: [
          L(
            'Việc nào đứng trước theo ưu tiên số 1 trong khảo sát. Đủ đạm dùng cùng luật với điểm ngày; đủ chất xơ là 14 g cho mỗi 1.000 kcal mục tiêu.',
            'The first priority of the survey decides which task comes first. Enough protein follows the rule of the daily score; enough fiber is 14 g per 1,000 kcal of the target.',
          ),
          L(
            'Chọn việc nào và mấy ngày là quy tắc riêng của AuraFit. Không cộng, không trừ điểm và XP.',
            'Which tasks there are and how many days is our own rule. They neither add nor cost points or XP.',
          ),
        ],
        usedIn: L('Tab Kế hoạch, Buổi hẹn tuần.', 'Plan tab, weekly review.'),
        sources: [{ label: 'IOM, Dietary Reference Intakes 2005 (chất xơ 14 g/1.000 kcal)' }],
        code: [`${CORE}/coach/weeklyTasks.ts`, `${APP}/src/features/week/hooks.ts`],
        status: 'rule',
      },
      {
        id: 'plan-pace',
        title: L('Nhịp cân so với kế hoạch', 'Pace against the plan'),
        summary: L(
          'Một câu trong tab Kế hoạch: cân đang đúng nhịp, chậm hơn, nhanh hơn hay đi ngang so với đường kế hoạch.',
          'One sentence on the Plan tab: whether the weight is on pace, behind, ahead or flat against the plan line.',
        ),
        formula: [
          'weight = trend line of the weigh-ins, never a single morning',
          'gap to the plan line < 0.2 kg → on pace · from 0.3 kg → behind or ahead',
          'too fast = over 1 % of body weight a week AND over 1.2 × the planned pace',
          'too few weigh-ins, or the first one less than 7 days ago → no verdict',
        ],
        details: [
          L(
            'Các ngưỡng 0,2 kg, 0,3 kg và 1,2 lần là quy tắc riêng của AuraFit để câu chữ không đổi qua lại theo nước trong người từng ngày.',
            'The 0.2 kg, 0.3 kg and 1.2 × limits are our own rules, so the sentence does not flip with the water weight of a single day.',
          ),
          L(
            'Khi app đang đề nghị đổi mức calo, câu này không khuyên chờ thêm, để hai chỗ không nói ngược nhau.',
            'While the app proposes a new calorie target, the sentence does not advise waiting, so the two never contradict each other.',
          ),
        ],
        usedIn: L('Tab Kế hoạch, thẻ "Đang ở đâu".', 'Plan tab, card "Where you are".'),
        sources: [],
        code: [`${APP}/src/features/plan/pace.ts`, `${APP}/src/features/health/weightTrendView.ts`],
        status: 'rule',
      },
      {
        id: 'weekly-meeting',
        title: L('Buổi hẹn tuần', 'Weekly review'),
        summary: L(
          'Mở từ 17:00 Chủ nhật đến hết thứ Tư: hỏi lại ngày ghi thiếu, so tuần này với tuần trước và tuần đầu, chọn việc cho tuần tới.',
          'Open from Sunday 17:00 to the end of Wednesday: asks about days that look half logged, compares the week with the one before and the first one, and sets the tasks for next week.',
        ),
        formula: [
          `asks about a day with nothing logged or < ${pct(health.COMPLETE_DAY_BMR_SHARE)} of the BMR (BMR unknown: < 40% of the target, else < 800 kcal)`,
          `compares only with ≥ ${coach.WEEK_ENOUGH.loggedDays} logged days; otherwise one small task`,
          'same = trend weight ± 0.1 kg (keeping weight: ± 0.5 kg) · sleep ± 10 min · sleep average needs ≥ 3 nights',
        ],
        details: [
          L(
            'Mức tạ lấy bài tăng nhiều nhất so với lần tập trước đó. Cân nặng là xu hướng, không phải số trên cân. Mọi ngưỡng là quy tắc riêng của AuraFit.',
            'The load is the exercise that went up most since the time before. Weight is the trend, not the number on the scale. Every limit is our own rule.',
          ),
          L(
            'Trả lời "Không tính" hay "Đúng là ăn ít" chỉ đổi phép tính calo và trung bình, không đổi điểm ngày, XP hay chuỗi.',
            'Answering "leave it out" or "I really ate little" only changes the calorie estimate and averages, never the daily score, XP or the streak.',
          ),
        ],
        usedIn: L('Kế hoạch → Buổi hẹn tuần.', 'Plan → Weekly review.'),
        sources: [],
        code: [`${CORE}/coach/weekReview.ts`, `${APP}/src/features/week/useMeetingData.ts`],
        status: 'rule',
      },
      {
        id: 'weekly-finding',
        title: L('Một điều đáng chú ý', 'One thing worth noticing'),
        summary: L(
          'Tìm trong 8 tuần gần nhất xem có thói quen nào đi cùng nhau: ngủ ít và ăn nhiều hơn, cuối tuần và ăn nhiều hơn, ngày tập và đạm, ngày tập và giấc ngủ. Đi cùng nhau không có nghĩa là cái này gây ra cái kia.',
          'Looks in the last 8 weeks for habits that go together: short nights and eating more, weekends and eating more, training days and protein, training days and sleep. Going together does not mean that one causes the other.',
        ),
        formula: [
          'short night < 6 h 30 · each group ≥ 5 days · difference ≥ 150 kcal, 15 g protein or 20 min of sleep',
          'Welch t ≥ 1.7 (2.05 when it may go either way) → medium · ≥ 2.6 with ≥ 8 days per group → good · the strongest one is shown',
        ],
        details: [
          L(
            'Đo trên 1.000 người mô phỏng không có thói quen nào: mỗi buổi hẹn khoảng 1 trong 5 người vẫn thấy một điều, và sau 12 tuần thì hơn một nửa từng thấy. Vì vậy app hỏi "Bạn thấy có đúng không?" thay vì khẳng định, và nói rõ mức "vừa" có thể chỉ là trùng hợp.',
            'Measured on 1,000 simulated people without any pattern: in one review about 1 in 5 is still shown one, and over 12 weeks more than half. That is why the app asks "Does that sound right?" instead of stating it, and says that a medium one may be chance.',
          ),
          L(
            'Điều người dùng trả lời "Không hẳn" không hiện lại. Điều đã hiện thì 4 tuần sau mới có thể hiện lại.',
            'What the user says no to never comes back. What was shown can come back after 4 weeks at the earliest.',
          ),
        ],
        usedIn: L('Buổi hẹn tuần, bước 3; câu nhắc sau check-in sáng.', 'Weekly review, step 3; a line after the morning check-in.'),
        sources: [],
        code: [`${CORE}/coach/weekReview.ts`, `${CORE}/coach/weekReview.sim.test.ts`, `${APP}/src/features/week/meeting.ts`],
        status: 'rule',
      },
      {
        id: 'short-session',
        title: L('Bản 20 phút của buổi tập', '20-minute version of a session'),
        summary: L(
          'Giữ bài chính của buổi hôm nay, bớt hiệp và bớt nghỉ, bỏ bài phụ. Làm bản ngắn vẫn tính là xong buổi.',
          'Keeps the main lifts of the session, with fewer sets, shorter rests and no accessory work. The short version counts as the session done.',
        ),
        formula: [
          'compound lifts first · 2–4 exercises · ≤ 2 working sets each',
          'rest ≤ 90 s (compound) / 60 s (isolation) · 3 min warm-up with the first lift · 40 s per set · 45 s to change',
          `fits into ${workout.SHORT_SESSION_MIN} min`,
        ],
        details: [
          L(
            'Tập bài nhiều khớp trước và khởi động bằng chính bài đó theo Iversen 2021. Số bài, số hiệp và số giây là quy tắc riêng của AuraFit. Mức tạ và số rep giữ như kế hoạch.',
            'Compound lifts first and warming up with that lift follow Iversen 2021. The number of exercises, sets and seconds is our own rule. Load and reps stay as planned.',
          ),
        ],
        usedIn: L('Tập → thẻ hôm nay, check-in sáng.', 'Train → today’s card, morning check-in.'),
        sources: [{ label: 'Iversen et al., Sports Med 2021 – No Time to Lift?', url: 'https://pubmed.ncbi.nlm.nih.gov/34125411/' }],
        code: [`${CORE}/workout/shortSession.ts`],
        status: 'rule',
      },
      {
        id: 'templates',
        title: L(`Giáo án (${TEMPLATE_COUNT} mẫu)`, `Workout programs (${TEMPLATE_COUNT} templates)`),
        summary: L(
          'Do AuraFit viết (không chép từ nguồn khác). App chọn mẫu theo số ngày tập và dụng cụ, tuần giảm tải mỗi 5–6 tuần.',
          'Written by AuraFit (not copied). The app picks one from training days and equipment, with a deload every 5–6 weeks.',
        ),
        formula: [
          'bodyweight only → calisthenics · home → home dumbbell/band',
          '≤ 3 days → full body · 4 days → upper/lower · ≥ 5 days → push/pull/legs',
          'deload week: sets halved (rounded up), RIR + 2 (max 4)',
        ],
        details: [
          L(
            '⚠ Bản sao thứ hai nằm trong supabase/seed/data/program-templates.mjs, có thể lệch với code.',
            '⚠ A second copy lives in supabase/seed/data/program-templates.mjs and can drift from the code.',
          ),
        ],
        usedIn: L('Tập → Giáo án.', 'Train → Programs.'),
        sources: [
          { label: 'Bell et al. 2023 – giảm tải [10]' },
          { label: 'Schoenfeld 2016 – tần suất [12]' },
          { label: 'Danh sách [1]–[20]: docs/02-features/feature-backlog.md' },
        ],
        code: [`${CORE}/workout/templates.ts`, `${CORE}/workout/generator.ts`],
        status: 'rule',
      },
      {
        id: 'personal-program',
        title: L('Giáo án của bạn (Thiết lập lịch tập)', 'Your program (schedule setup)'),
        summary: L(
          'Quy tắc của AuraFit, không lấy từ nghiên cứu: thứ tự buổi gợi ý theo số ngày tập, chia tuần giảm tải, cách chép một buổi đã tập thành buổi của giáo án, số bài mỗi nhóm cơ của từng loại buổi và thứ tự bài gợi ý. Người dùng đổi được buổi của từng ngày.',
          'AuraFit rules, not from research: the suggested order of sessions per number of days, the deload weeks, how a past workout becomes a planned session, the exercises per muscle of each session type and the order of suggested exercises. Users can change the session of any day.',
        ),
        formula: [
          ...Object.entries(workout.PERSONAL_LAYOUTS).map(([n, week]) => `${n}/week: ${week.join(', ')}`),
          `${workout.PERSONAL_WEEKS} weeks, deload every ${workout.PERSONAL_DELOAD_EVERY}th week`,
          'past workout → sets done, most used load (heavier on a tie)',
          ...Object.entries(workout.SESSION_SLOTS).map(([split, slots]) => `${split}: ${slots.map((s) => `${s.count} ${s.muscles.join('/')}`).join(', ')}`),
        ],
        usedIn: L('Thiết lập lịch tập, Lịch tập.', 'Schedule setup, Training schedule.'),
        sources: [{ label: 'Quy tắc AuraFit' }],
        code: [`${CORE}/workout/personal.ts`, `${CORE}/workout/sessionSuggest.ts`, `${APP}/src/features/workout/setup/model.ts`],
        status: 'rule',
      },
      {
        id: 'exercises',
        title: L(`Thư viện bài tập (${EXERCISE_COUNT} bài)`, `Exercise library (${EXERCISE_COUNT} exercises)`),
        summary: L(
          `${EXERCISE_COUNT} bài do AuraFit soạn: 90 bài gốc (10 bài mỗi nhóm cơ, tham khảo ý tưởng SmartWorkout và openGym, không chép dữ liệu) và 56 bài thêm 12/2026 cho đủ dụng cụ (tạ ấm, máy Smith, dây kháng lực, máy, cáp). Tên bài, cơ chính và dụng cụ là kiến thức phổ thông, không chép nội dung từ trang nào.`,
          `${EXERCISE_COUNT} exercises compiled by AuraFit: the original 90 (10 per muscle group, ideas from SmartWorkout and openGym, no data copied) plus 56 added in 12/2026 to cover every equipment type (kettlebell, Smith machine, band, machine, cable). Names, primary muscles and equipment are common knowledge; no site's content was copied.`,
        ),
        details: [
          L(
            '⚠ Bài tập không ghi tác giả hay nguồn. Ảnh/video bài tập bắt buộc có cột nguồn và giấy phép nhưng chưa có mục nào.',
            '⚠ Exercises record no author or source. Exercise media must carry source and licence columns, but none exist yet.',
          ),
        ],
        usedIn: L('Tập → Bài tập.', 'Train → Exercises.'),
        sources: [],
        code: [`${CORE}/workout/catalog/exercises.ts`, 'docs/04-database/seed/exercises_v1.csv'],
        status: 'missing',
      },
      {
        id: 'strength',
        title: L('1RM, mức tạ gợi ý, nghỉ giữa hiệp', '1RM, suggested load, rest'),
        summary: L(
          'Trong buổi tập: ước tính 1RM bằng Epley từ số lần + RIR, gợi ý mức tạ để đạt giữa khoảng lần, mục tiêu RIR 2 ± 1.',
          'During a session: Epley 1RM from reps + RIR, suggested load for the middle of the rep range, target RIR 2 ± 1.',
        ),
        formula: [
          '1RM = weight × (1 + reps / 30) (Epley, sets ≤ 10 reps)',
          `rest: compound ${workout.DEFAULT_REST_SEC.compound} s · isolation ${workout.DEFAULT_REST_SEC.isolation} s · heavy (≤ 6 reps) 180 s`,
          'push-up load = 0.64 × body weight',
        ],
        details: [
          L(
            'Luật tăng tạ giữa các buổi (double / linear progression) đã có trong code nhưng app chưa dùng.',
            'Between-session progression (double / linear) exists in the code but the app does not use it yet.',
          ),
        ],
        usedIn: L('Màn tập luyện, báo cáo sức mạnh.', 'Workout screen, strength report.'),
        sources: [
          { label: 'LeSuer et al. 1997 [18] (công thức 1RM)' },
          { label: 'Helms et al. 2016 [5]; Zourdos et al. 2016 [4] (RIR)' },
          {
            label: 'Schoenfeld et al. 2016; Grgic et al. 2018 [15][16] (nghỉ giữa hiệp)',
          },
          { label: 'Ebben et al., J Strength Cond Res 2011 (chống đẩy)' },
        ],
        code: [`${CORE}/workout/oneRm.ts`, `${CORE}/workout/autoregulation.ts`, `${CORE}/workout/restDefaults.ts`],
        status: 'sourced',
      },
      {
        id: 'volume',
        title: L('Khối lượng tập mỗi tuần', 'Weekly training volume'),
        summary: L(
          'Đếm số hiệp hiệu quả mỗi nhóm cơ (không tính khởi động, RIR ≤ 4). Mục tiêu 10–20 hiệp/tuần, quá 25 là quá tải.',
          'Counts effective sets per muscle (no warm-ups, RIR ≤ 4). Target 10–20 sets/week, above 25 is overreaching.',
        ),
        usedIn: L('Tiến độ → Khối lượng, bản đồ cơ.', 'Progress → Volume, muscle map.'),
        sources: [
          { label: 'Schoenfeld 2017; Pelland 2026 [1][2] (liều – đáp ứng)' },
          { label: 'Refalo 2023; Robinson 2024 [6][7] (hiệp hiệu quả)' },
        ],
        code: [`${CORE}/workout/volume.ts`],
        status: 'sourced',
      },
      {
        id: 'week-report',
        title: L('Báo cáo tuần', 'Weekly report'),
        summary: L(
          'Xếp nhóm cơ theo số hiệp: chưa tập, dưới 10, 10–20, trên 20. Bài chính tính 1 hiệp, cơ phụ tính ½. Tối đa 3 gợi ý cho tuần tới.',
          'Sorts muscles by sets: not trained, under 10, 10–20, over 20. Main exercises count 1 set, assisting ones ½. Three hints for next week at most.',
        ),
        details: [
          L(
            'Mức 10–20 hiệp có nguồn. Cách xếp nhóm, nhãn "Giáo án ít" và các gợi ý là quy tắc của app.',
            'The 10–20 range is sourced. The groups, the "Small plan" label and the hints are our own rules.',
          ),
          L(
            'Mức tạ: hiệp nặng nhất trong tuần trừ hiệp nặng nhất của lần tập gần nhất trước tuần đó; bài không tạ so số rep hoặc giây. Bài mới là bài chưa từng ghi trong app. Đây là quy tắc của app.',
            'Loads: the heaviest set of the week minus the heaviest set of the last time before that week; without weight, reps or seconds are compared. New means never logged in the app. These are our own rules.',
          ),
          L(
            'Buổi đã huỷ không tính. Giáo án đổi giữa tuần: mỗi buổi so với giáo án lúc tập.',
            'Cancelled workouts do not count. When the program changes mid-week, each workout is measured against the plan it was trained with.',
          ),
        ],
        usedIn: L('Tiến độ → Báo cáo tuần.', 'Progress → Weekly report.'),
        sources: [{ label: 'Schoenfeld 2017; Pelland 2026 [1][2] (liều – đáp ứng)' }],
        code: [`${CORE}/workout/weekReport.ts`, `${CORE}/workout/weekLoads.ts`],
        status: 'rule',
      },
      {
        id: 'muscle-strength',
        title: L('% sức mạnh của một nhóm cơ', 'Strength % of a muscle'),
        summary: L(
          'Mỗi bài có tạ chỉ so với lần đầu của chính nó (1RM ước tính, hiệp ≤ 10 rep), rồi lấy trung bình các bài. Bài mới vào ở mức hiện tại nên đổi bài không làm số nhảy.',
          'Each loaded exercise is compared only with its own first time (estimated 1RM, sets of 10 reps or fewer), then averaged. A new exercise joins at the current level, so switching does not make the number jump.',
        ),
        details: [
          L(
            'Cần ít nhất 2 buổi cùng một bài. Bài không tạ không trộn vào %. Đây là quy tắc của app, không phải chuẩn khoa học.',
            'Needs at least 2 workouts of the same exercise. Unloaded exercises stay out of the %. This is our own rule, not a scientific standard.',
          ),
        ],
        usedIn: L('Sự phát triển nhóm cơ, Báo cáo sức mạnh.', 'Muscle progress, Strength report.'),
        sources: [],
        code: [`${CORE}/workout/muscleIndex.ts`],
        status: 'rule',
      },
      {
        id: 'session-length',
        title: L('Độ dài buổi tập và giờ kết thúc', 'Session length and end time'),
        summary: L(
          'Ước tính số phút của một buổi từ số hiệp và giờ nghỉ đã đặt. Lịch và bảng đặt giờ dùng nó để vẽ khối buổi và ghi "Kết thúc khoảng …".',
          'Estimates a session’s minutes from its sets and the rest times set. The calendar and the start-time sheet use it to size the session block and show "Ends around …".',
        ),
        formula: [
          `minutes = ${workout.WARMUP_MIN} + Σ (sets × ${workout.SET_WORK_SEC}s + (sets − 1) × rest[s]) / 60`,
          'end = start + minutes',
        ],
        details: [
          L('Bài "phụ" (isExtra) không được tính. Làm tròn tới phút.', 'Extra exercises (isExtra) are not counted. Rounded to the minute.'),
        ],
        usedIn: L('Lịch, bảng Đặt giờ tập, Sửa buổi.', 'Calendar, start-time sheet, day editor.'),
        sources: [],
        code: [`${CORE}/workout/generator.ts`],
        status: 'rule',
      },
      {
        id: 'session-end',
        title: L('Buổi tập tự kết thúc', 'A workout that ends by itself'),
        summary: L(
          `Quên bấm kết thúc thì máy chủ tự kết thúc buổi, nếu đã ${RULES.autoEndHours} giờ không có hiệp mới. Giờ kết thúc là giờ của hiệp cuối. Buổi chưa có hiệp nào thì bị huỷ.`,
          `A workout left open is ended by the server once ${RULES.autoEndHours} hours passed without a new set. Its end time is the time of the last set. One without any set is cancelled.`,
        ),
        formula: [`now − last set ≥ ${RULES.autoEndHours} h → completed, end = last set · no set → cancelled`],
        details: [
          L(
            `${RULES.autoEndHours} giờ là mặc định; quản trị viên đổi được từ ${LIMITS.autoEndHours.min} tới ${LIMITS.autoEndHours.max} giờ ở trang Quy tắc tập luyện.`,
            `${RULES.autoEndHours} hours is the default; an admin can set ${LIMITS.autoEndHours.min} to ${LIMITS.autoEndHours.max} hours on the Workout rules page.`,
          ),
          L(
            'Máy chủ làm việc này trước khi chốt điểm ngày lúc 3 giờ sáng, nên buổi quên kết thúc vẫn được tính. Đây là quy tắc riêng của AuraFit.',
            'The server does this before it closes the day at 3 am, so a workout nobody ended still counts. This is our own rule.',
          ),
        ],
        usedIn: L('Tập, lịch sử buổi tập, điểm ngày.', 'Train, workout history, daily score.'),
        sources: [],
        code: [`${CORE}/workout/sessionEnd.ts`, `${CORE}/workout/trainingRules.ts`, `${SB}/functions/close-day/`],
        status: 'rule',
      },
      {
        id: 'end-question',
        title: L('Hỏi và nhắc khi quên kết thúc', 'Asking and reminding when “finish” is forgotten'),
        summary: L(
          `Sau ${RULES.remindAfterMin} phút không có set mới, app gửi một thông báo nhắc; khi bấm Kết thúc thì hỏi bạn tập xong lúc nào và gợi ý sẵn một giờ. Gợi ý là ước tính, bạn đổi được.`,
          `After ${RULES.remindAfterMin} minutes without a new set the app sends one reminder; on “finish” it asks when you were done and suggests a time. The suggestion is an estimate and can be changed.`,
        ),
        formula: [
          `end ≈ last set before the silence + late-ticked sets × average minutes per set, rounded up to ${workout.END_ROUND_MIN} min`,
        ],
        details: [
          L(
            '"Set tick muộn" là các set được đánh dấu sau khoảng trống và cách nhau dưới 1 phút: chúng được tick gộp, không phải tập từng set.',
            '“Late-ticked” sets are those marked after the silence, less than 1 minute apart: ticked in one go, not trained one by one.',
          ),
          L(
            'Nếu sau khoảng trống bạn vẫn tập bình thường thì giờ bấm Kết thúc được giữ làm gợi ý. Giờ gợi ý không bao giờ muộn hơn giờ bấm.',
            'When training went on normally after the silence, the time “finish” was pressed stays the suggestion. It is never later than that time.',
          ),
          L(
            `Mốc ${RULES.remindAfterMin} phút là mặc định; quản trị viên tắt được hoặc đổi từ ${LIMITS.remindAfterMin.min} tới ${LIMITS.remindAfterMin.max} phút. Thông báo không gửi trong giờ yên lặng. Đây là quy tắc riêng của AuraFit, không lấy từ nghiên cứu.`,
            `${RULES.remindAfterMin} minutes is the default; an admin can switch it off or set ${LIMITS.remindAfterMin.min} to ${LIMITS.remindAfterMin.max} minutes. No notification in quiet hours. This is our own rule, not from a published source.`,
          ),
        ],
        usedIn: L('Màn tổng kết buổi tập, thông báo đẩy.', 'Workout summary, push notifications.'),
        sources: [],
        code: [`${CORE}/workout/endQuestion.ts`, `${CORE}/workout/trainingRules.ts`],
        status: 'rule',
      },
      {
        id: 'workout-reminder',
        title: L('Nhắc giờ tập', 'Workout reminder'),
        summary: L(
          'Khi một buổi có giờ bắt đầu và bật nhắc, AuraFit gửi một lời nhắc trong khoảng từ (giờ bắt đầu − thời gian nhắc) tới giờ bắt đầu, mỗi ngày tối đa một lần.',
          'When a session has a start time and the reminder is on, AuraFit sends one reminder between (start − lead) and the start, at most once a day.',
        ),
        formula: ['start − lead ≤ now < start'],
        details: [
          L(
            'Không gửi trong giờ yên lặng, chế độ nghỉ, khi đã tắt chủ đề "Tập luyện" hoặc khi đã đủ số nhắc trong ngày. Máy chủ kiểm tra mỗi 15 phút nên nhắc có thể trễ tới 15 phút.',
            'Not sent in quiet hours, rest mode, with the "Workout" topic muted, or past the daily cap. The server checks every 15 minutes, so a reminder can be up to 15 minutes late.',
          ),
        ],
        usedIn: L('Thông báo, bảng Đặt giờ tập.', 'Notifications, start-time sheet.'),
        sources: [],
        code: [`${CORE}/notifications/reminders.ts`, 'supabase/functions/send-reminders/index.ts'],
        status: 'rule',
      },
      {
        id: 'public-holidays',
        title: L('Ngày nghỉ lễ', 'Public holidays'),
        summary: L(
          `Lịch nghỉ lễ Việt Nam năm ${time.HOLIDAYS.at(-1)!.from.slice(0, 4)}, nhập tay mỗi năm từ thông báo chính thức. Tối hôm trước kỳ nghỉ có buổi tập, AuraFit nhắc một lần; lịch tập và điểm ngày không tự đổi.`,
          `Vietnamese public holidays of ${time.HOLIDAYS.at(-1)!.from.slice(0, 4)}, typed in once a year from the official notice. In the evening before a holiday with planned sessions AuraFit reminds once; the schedule and the daily score do not change by themselves.`,
        ),
        formula: [`now ≥ ${time.formatTimeOfDay(notifications.HOLIDAY_REMIND_MIN)}, the day before`],
        details: [
          L(
            'Giờ nhắc là quy tắc của app. Giỗ Tổ và kỳ nghỉ 30/4 – 3/5 lấy theo báo chí, chưa đối chiếu văn bản gốc. Ngày nghỉ của từng công ty có thể khác.',
            'The reminder time is our own rule. Hùng Kings’ Festival and 30 April – 3 May come from the press, not yet checked against the official text. Days off can differ between employers.',
          ),
        ],
        usedIn: L('Hôm nay, lịch tập, thông báo.', 'Today, training calendar, notifications.'),
        sources: [
          {
            label: 'Thông báo 11483/TB-BNV, 9/10/2026 (Tết, Quốc khánh 2027)',
            url: 'https://luutru.moha.gov.vn/tin-tong-hop/lich-nghi-tet-nguyen-dan-dinh-mui-va-le-quoc-khanh-nam-2027.htm',
          },
          {
            label: 'Nghị quyết 28/2026/QH16 (Ngày Văn hóa Việt Nam 24/11)',
            url: 'https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-28-2026-qh16-ve-phat-trien-van-hoa-viet-nam-119260508142130402.htm',
          },
          {
            label: 'CafeF: lịch nghỉ lễ 2027 (Giỗ Tổ, 30/4 – 3/5)',
            url: 'https://cafef.vn/lich-nghi-le-tet-2027-chinh-thuc-chi-tiet-13-ngay-nghi-huong-nguyen-luong-nhieu-ky-nghi-keo-dai-4-ngay-188261228111145475.chn',
          },
        ],
        code: [`${CORE}/time/holidays.ts`, `${CORE}/notifications/reminders.ts`, 'supabase/functions/send-reminders/index.ts'],
        status: 'sourced',
      },
      {
        id: 'usual-start',
        title: L('Giờ hay tập', 'Usual training time'),
        summary: L(
          'Buổi chưa đặt giờ được vẽ trên Lịch ở giờ bạn hay tập, với viền nét đứt.',
          'A session without a start time is drawn on the calendar at the time you usually train, with a dashed edge.',
        ),
        formula: [`median start of the last ${workout.USUAL_START_WORKOUTS} workouts, rounded to 5 min`],
        usedIn: L('Lịch (buổi tập và ghi chú theo giờ).', 'Calendar (training and notes by the hour).'),
        sources: [],
        code: [`${CORE}/workout/usualStart.ts`],
        status: 'rule',
      },
      {
        id: 'swap-today',
        title: L('Đổi buổi hôm nay', 'Swap today’s session'),
        summary: L(
          'Đổi chỗ hai buổi trong tuần, hoặc tập một buổi bất kỳ của giáo án thay hôm nay và bỏ buổi theo lịch trong tuần đó. Thẻ hồi phục dùng ước tính hồi phục cơ của AuraFit.',
          'Trade two sessions of the week, or do any session of the program today and drop the planned one for that week. The recovery tag uses AuraFit’s muscle recovery estimate.',
        ),
        details: [
          L(
            'Chỉ đổi tuần hiện tại; lịch cố định và các tuần sau giữ nguyên. "Bỏ … tuần này" làm buổi được chọn xuất hiện 2 lần trong tuần.',
            'Only the current week changes; the fixed schedule and later weeks stay. "Drop … this week" makes the chosen session appear twice that week.',
          ),
        ],
        usedIn: L('Tập → Đổi buổi hôm nay.', 'Train → Swap today’s session.'),
        sources: [],
        code: [`${CORE}/workout/calendar.ts`, 'apps/mobile/src/features/workout/calendar/swapToday.ts'],
        status: 'rule',
      },
    ],
  },

  // -------------------------------------------------------------------------------------------
  {
    id: 'coach',
    short: L('Điểm & HLV', 'Score & coach'),
    title: L('Điểm ngày, huấn luyện viên, phục hồi', 'Daily score, coach, recovery'),
    note: L(
      'Các ngưỡng ở đây là giá trị khởi đầu, ghi trong code là "chỉnh lại sau 2 tuần beta".',
      'Thresholds here are starting values, marked in the code as "tune after 2 weeks of beta".',
    ),
    items: [
      {
        id: 'score',
        title: L('Điểm ngày (0–100)', 'Daily score (0–100)'),
        summary: L(
          'Cộng điểm 6 trụ, chỉ chấm phần có ghi: "chưa ghi" không phải là 0. Máy chủ chốt điểm lúc 03:00 hôm sau; trong ngày app hiện điểm tạm.',
          'Sum of 6 pillars, judging only what was logged: "not logged" is not 0. The server closes the day at 03:00 the next morning; during the day the app shows a provisional score.',
        ),
        formula: [
          `nutrition ${PILLARS.nutrition} · sleep ${PILLARS.sleep} · training ${PILLARS.training} · water ${PILLARS.water} · tasks ${PILLARS.tasks} · weight ${PILLARS.weight}`,
          `nutrition = logged ${coach.NUTRITION_PTS.logged} + kcal in range ${coach.NUTRITION_PTS.kcal} + protein ≥ 90% ${coach.NUTRITION_PTS.protein} + sugar ≤ limit ${coach.NUTRITION_PTS.sugar}`,
          `sleep = ${coach.SLEEP_PTS.duration} × min(1, slept / target) + ${coach.SLEEP_PTS.wake} if wake within ±${coach.WAKE_TOLERANCE_MIN} min`,
          'training = 15 × done / scheduled · water = 10 × min(1, ml / target) · tasks = 10 × done / scheduled',
          'pillar without data (sleep, water, a due weigh-in, no task today) → left out: the others × 100 / (100 − its points)',
          'coverage[%] = points of the pillars with data / points that count that day',
          `excellent day (⭐): ≥ ${S.standard.excellentThreshold} points and ${coach.EXCELLENT_NEEDS.join(' + ')} logged, else at most a pass`,
        ],
        details: [
          L(
            `Ngày không ghi món nào là "Chưa đủ dữ liệu": không có điểm, không đạt cũng không trượt, không vào trung bình. Chuỗi ngày chờ ${coach.BACKFILL_DAYS} ngày để ghi bù, quá hạn thì ngày đó tính là lỡ.`,
            `A day without any food is "Not enough data": no score, neither passed nor failed, not in averages. The streak waits ${coach.BACKFILL_DAYS} days for a late log, after that the day counts as missed.`,
          ),
          L(
            `Mỗi đêm máy chủ chấm lại ${coach.BACKFILL_DAYS} ngày gần nhất từ dữ liệu gốc, nên ghi bù vẫn được tính. XP, khiên, huy hiệu đã nhận không bị lấy lại.`,
            `Every night the server scores the last ${coach.BACKFILL_DAYS} days again from the raw data, so late logs still count. XP, shields and badges already given are never taken back.`,
          ),
          L(
            `"Ghi đủ ngày" là ít nhất ${coach.MIN_MEALS_FOR_FULL_DAY} bữa có món. Giờ dậy so với trung bình ${coach.USUAL_WAKE_NIGHTS} đêm trước. Mục tiêu ngủ là mức thấp nhất của khoảng khuyên theo tuổi (người lớn 7 giờ). Máy chủ và app dùng chung các công thức này.`,
            `"Logged the full day" means at least ${coach.MIN_MEALS_FOR_FULL_DAY} meals with food. Wake-up is compared with the mean of the last ${coach.USUAL_WAKE_NIGHTS} nights. The sleep target is the low end of the range advised for the age (adults 7 h). The server and the app share these formulas.`,
          ),
          L(
            `Đây là quy tắc riêng của AuraFit. Hạn chế đã biết: đêm ngủ kém mà không ghi thì không bị trừ điểm. Vì vậy ngày xuất sắc (từ ${S.standard.excellentThreshold} điểm) chỉ có khi đã ghi cả giấc ngủ và nước; nếu không, riêng hai bữa ăn cũng đủ 100 điểm.`,
            `This is our own rule. Known limit: a bad night that is not logged costs no points. So an excellent day (from ${S.standard.excellentThreshold} points) needs both sleep and water logged; otherwise two meals alone would reach 100.`,
          ),
        ],
        usedIn: L('Hôm nay, Chi tiết điểm, Tiến độ, chuỗi ngày.', 'Today, score breakdown, Progress, streak.'),
        sources: [{ label: 'docs/02-features/gamification.md §3 (tài liệu nội bộ)' }],
        code: [`${CORE}/coach/dailyScore.ts`, `${SB}/functions/close-day/`],
        status: 'rule',
      },
      {
        id: 'strictness',
        title: L('Mức khắt khe của huấn luyện viên', 'Coach strictness'),
        summary: L(
          'Người dùng chọn trong khảo sát (câu 10). Quyết định calo được lệch bao nhiêu và giữ chuỗi từ bao nhiêu điểm.',
          'Chosen in the survey (question 10). Sets the calorie tolerance and the score that keeps the streak.',
        ),
        formula: [
          `kcal ±: gentle ${pct(S.gentle.kcalTolerance)} · standard ${pct(S.standard.kcalTolerance)} · hardcore ${pct(S.hardcore.kcalTolerance)}`,
          `streak from: ${S.gentle.passThreshold} · ${S.standard.passThreshold} · ${S.hardcore.passThreshold} points · excellent day ${S.standard.excellentThreshold} (with ${coach.EXCELLENT_NEEDS.join(' + ')} logged)`,
          `free days/week: ${S.gentle.defaultFreeDaysPerWeek} · ${S.standard.defaultFreeDaysPerWeek} · ${S.hardcore.defaultFreeDaysPerWeek} · extra free day −${S.gentle.excessFreeDayPenalty} / −${S.standard.excessFreeDayPenalty} / −${S.hardcore.excessFreeDayPenalty}`,
          `Aura half-life: ${S.gentle.auraHalfLifeDays} · ${S.standard.auraHalfLifeDays} · ${S.hardcore.auraHalfLifeDays} days`,
        ],
        details: [
          L(
            'Chuỗi, khiên, XP, cấp độ, trọng số Aura và các nhiệm vụ (8.000 bước, 30 g đạm bữa sáng, 500 ml trước 10:00, ngủ trước 23:30) đều là giả định ghi trong code.',
            'Streaks, shields, XP, levels, Aura weights and quests (8,000 steps, 30 g protein at breakfast, 500 ml before 10:00, in bed by 23:30) are all assumptions in the code.',
          ),
        ],
        usedIn: L('Câu huấn luyện viên, điểm ngày, Aura, nhiệm vụ.', 'Coach question, daily score, Aura, quests.'),
        sources: [{ label: 'docs/02-features/gamification.md §1a (tài liệu nội bộ)' }],
        code: [`${CORE}/coach/rules.ts`, `${CORE}/coach/stats.ts`, `${CORE}/coach/quests.ts`],
        status: 'rule',
      },
      {
        id: 'readiness',
        title: L('Độ sẵn sàng tập', 'Training readiness'),
        summary: L(
          `Điểm 0–100 từ giấc ngủ, ăn uống hôm qua, khối lượng tập và mức phục hồi cơ. Dưới ${workout.READINESS_LOW} gợi ý buổi nhẹ, từ ${workout.READINESS_HIGH} gợi ý thử kỷ lục.`,
          `A 0–100 score from sleep, yesterday’s eating, training load and muscle recovery. Below ${workout.READINESS_LOW} suggests a lighter session, ${workout.READINESS_HIGH}+ a PR attempt.`,
        ),
        formula: [
          `score only with ≥ ${workout.READINESS_MIN_FACTORS} known factors · a missing factor gives its weight to the known ones`,
          `weights: sleep ${RW.sleep_duration} · sleep quality ${RW.sleep_quality} · kcal ${RW.kcal_yesterday} · protein ${RW.protein_yesterday} · load ${RW.training_load} · resting HR ${RW.resting_hr} · recovery ${RW.muscle_recovery}`,
        ],
        details: [
          L(
            `Dưới ${workout.READINESS_MIN_FACTORS} yếu tố thì ghi "Chưa đủ dữ liệu": một yếu tố nói lên quá ít (cơ đã nghỉ cho ai cũng 100 điểm ở ngày đầu). Đây là quy tắc riêng của AuraFit.`,
            `With fewer than ${workout.READINESS_MIN_FACTORS} factors it says "Not enough data": one factor says too little (rested muscles gave everybody 100 on day one). This is our own rule.`,
          ),
          L(
            '⚠ Nhịp tim lúc nghỉ chưa có mức nền nên yếu tố này hiện chưa được tính.',
            '⚠ Resting heart rate has no baseline yet, so that factor is never counted today.',
          ),
        ],
        usedIn: L('Tập → Độ sẵn sàng.', 'Train → Readiness.'),
        sources: [],
        code: [`${CORE}/workout/readiness.ts`, `${APP}/src/features/coach/useTodayReadiness.ts`],
        status: 'rule',
      },
      {
        id: 'recovery',
        title: L('Bản đồ phục hồi cơ', 'Muscle recovery map'),
        summary: L(
          'Mỗi hiệp cộng độ mỏi cho cơ chính (×1) và cơ phụ (×0,5), giảm dần theo hàm mũ. Từ 80% coi là đã sẵn sàng.',
          'Each set adds fatigue to the primary (×1) and secondary (×0.5) muscles, decaying exponentially. 80%+ counts as ready.',
        ),
        formula: [
          `fatigue per set = ${workout.FATIGUE_PER_SET} × stimulus × intensity (max ${workout.MAX_FATIGUE})`,
          'decay τ = H / ln 5',
          ...RECOVERY_HOURS.map((h) => `H = ${h} h: ${hoursOf(h)}`),
        ],
        details: [
          L(
            'Tài liệu ghi rõ đây là "ước tính để định hướng, không phải đo sinh lý". Số giờ phục hồi chưa có nguồn.',
            'The doc says it is "a rough guide, not a physiological measurement". The recovery hours have no source.',
          ),
          L(
            'Ngực trên / giữa / dưới: hệ số theo độ dốc ghế (dốc lên 1 / 0,6 / 0,2 · ngang 0,5 / 1 / 0,5 · dốc xuống 0,2 / 0,6 / 1). Con số là quy tắc của app; nguồn chỉ cho hướng: ghế dốc khoảng 30° nhấn ngực trên nhiều nhất.',
            'Upper / mid / lower chest: coefficients follow the bench angle (incline 1 / 0.6 / 0.2 · flat 0.5 / 1 / 0.5 · decline 0.2 / 0.6 / 1). The numbers are our own rule; the source only gives the direction: about 30° of incline loads the upper chest most.',
          ),
        ],
        usedIn: L('Phục hồi (bản đồ cơ), độ sẵn sàng.', 'Recovery (muscle map), readiness.'),
        sources: [
          { label: 'Rodríguez-Ridao et al., IJERPH 2020 (EMG, bench angle)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7579505' },
        ],
        code: [`${CORE}/workout/recovery.ts`, `${CORE}/workout/catalog/muscles.ts`, `${CORE}/workout/chest.ts`],
        status: 'missing',
      },
      {
        id: 'sleep',
        title: L('Giấc ngủ', 'Sleep'),
        summary: L(
          'Số giờ ngủ khuyến nghị theo tuổi; giờ thức được tính đúng giờ nếu lệch không quá 30 phút.',
          'Recommended hours by age; wake-up counts as on time within 30 minutes.',
        ),
        formula: ['6–13 y: 9–11 h · 14–17 y: 8–10 h · 18–64 y: 7–9 h · 65+ y: 7–8 h'],
        usedIn: L('Sức khoẻ → Giấc ngủ, điểm ngày.', 'Health → Sleep, daily score.'),
        sources: [
          {
            label: 'National Sleep Foundation – Hirshkowitz et al., Sleep Health 2015',
          },
        ],
        code: [`${CORE}/health/sleep.ts`],
        status: 'sourced',
      },
      {
        id: 'morning-checkin',
        title: L('Câu trả lời sau check-in sáng', 'The reply to the morning check-in'),
        summary: L(
          'Sau khi lưu cân nặng, giờ ngủ và cảm giác, app nói một câu và gợi ý một việc. Xét từ trên xuống, gặp dòng đúng đầu tiên thì dùng.',
          'After weight, sleep and how you feel are saved, the app says one thing and suggests one. The first line that fits is used.',
        ),
        formula: [
          `1 sleep < ${health.SHORT_SLEEP_MIN / 60} h and feeling ≤ ${health.TIRED_FEELING}/5 → go light · 2 sleep < ${health.SHORT_SLEEP_MIN / 60} h → no new loads`,
          `3 weight ≥ +${health.WEIGHT_JUMP_KG} kg within 3 days → mostly water · 4 feeling ≤ ${health.TIRED_FEELING}/5 → 20-minute version`,
          `5 no weigh-in in ${health.RECENT_WEIGH_IN_DAYS} days → a new start · 6 sleep ≥ ${health.ENOUGH_SLEEP_MIN / 60} h → enough sleep · 7 the rest`,
        ],
        details: [
          L(
            '7 giờ là mức thấp nhất nên ngủ của người lớn (National Sleep Foundation 2015). Mức 6 giờ, mức cảm giác và 0,7 kg là quy tắc riêng của AuraFit: 0,7 kg mỡ cần dư khoảng 5.400 kcal, nên tăng nhanh như vậy chủ yếu là nước và thức ăn. Không phải chẩn đoán.',
            '7 h is the lower end of the recommended sleep for adults (National Sleep Foundation 2015). The 6 h, the feeling limit and 0.7 kg are our own rule: 0.7 kg of fat takes about 5,400 kcal too much, so a jump like that is mostly water and food. Not a diagnosis.',
          ),
          L(
            'Số điền sẵn không được lưu nếu người dùng chưa sửa hoặc đánh dấu; nếu lưu, app sẽ tưởng cân đứng yên và tính sai mức calo.',
            'A prefilled number is never saved unless the user changed or ticked it; otherwise the weight would look flat and the calories would be wrong.',
          ),
        ],
        usedIn: L('Check-in sáng.', 'Morning check-in.'),
        sources: [{ label: 'National Sleep Foundation – Hirshkowitz et al., Sleep Health 2015' }],
        code: [`${CORE}/health/checkin.ts`],
        status: 'rule',
      },
      {
        id: 'cardio',
        title: L('Nhịp tim, vùng tim, cardio', 'Heart rate, zones, cardio'),
        summary: L(
          'Nhịp tim tối đa theo tuổi, 5 vùng tim, cường độ theo MET, mục tiêu 150 phút vận động vừa mỗi tuần. Calo buổi tập: xem "Calo buổi tập (ròng)" ở tab Năng lượng.',
          'Max heart rate from age, 5 heart-rate zones, intensity from METs, 150 moderate minutes a week. Workout calories: see "Workout calories (net)" in the Energy tab.',
        ),
        formula: [
          'HRmax = 208 − 0.7 × age (override 100–230 bpm)',
          `zones (% HRmax): ${Object.values(health.HR_ZONE_FLOOR)
            .map((z) => Math.round(z * 100))
            .join(' · ')}`,
          `vigorous: ≥ ${health.VIGOROUS_MET} MET, zone ≥ 4 or RPE ≥ ${health.VIGOROUS_RPE} · MET from speed (ACSM, cycling bands) or the table`,
          `weekly goal ${health.WHO_WEEKLY_TARGET_MIN} min moderate-equivalent (vigorous counts double)`,
        ],
        details: [
          L(
            'Bước chân: chưa có mục tiêu trong điểm ngày; nhiệm vụ mẫu 8.000 bước chưa có nguồn. Apple Health chưa làm nên bước chân hầu như chưa có dữ liệu.',
            'Steps: no target in the daily score; the 8,000-step task has no source. Apple Health is not built, so step data is mostly empty.',
          ),
        ],
        usedIn: L('Sức khoẻ → Cardio.', 'Health → Cardio.'),
        sources: [
          { label: 'Tanaka, Monahan & Seals 2001 (HRmax)' },
          {
            label: 'Compendium of Physical Activities (Herrmann 2024; Ainsworth 2011); ACSM metabolic equations (MET)',
          },
          {
            label: 'WHO Guidelines on physical activity and sedentary behaviour, 2020',
          },
        ],
        code: [`${CORE}/health/cardio.ts`],
        status: 'sourced',
      },
    ],
  },
  // -------------------------------------------------------------------------------------------
  {
    id: 'heart',
    short: L('Tim mạch & theo dõi thêm', 'Heart & extra tracking'),
    title: L(
      'Tim mạch & theo dõi thêm: chất béo bão hoà, cholesterol, caffeine, rượu bia, xét nghiệm, huyết áp, vòng eo, thực phẩm chức năng, tâm trạng',
      'Heart & extra tracking: saturated fat, cholesterol, caffeine, alcohol, labs, blood pressure, waist, supplements, mood',
    ),
    note: L(
      'Giá trị không biết được để trống (null), không tính là 0: bữa ghi trước bản này và ghi nhanh không có số.',
      'Unknown values stay empty (null), never 0: meals logged before this version and quick adds have no numbers.',
    ),
    items: [
      {
        id: 'sat-fat',
        title: L('Chất béo bão hoà', 'Saturated fat'),
        summary: L(
          'Giới hạn trong ngày tính từ calo mục tiêu: dưới 10% năng lượng.',
          'Daily limit from the calorie target: below 10% of energy.',
        ),
        formula: [`limit[g] = kcal_target × ${nutrition.SAT_FAT_ENERGY_SHARE} / ${nutrition.KCAL_PER_G_FAT}`],
        details: [
          L(
            'Không có mục tiêu calo thì dùng tổng calo đã ăn trong ngày. Từ 80% giới hạn báo "Gần", trên giới hạn báo "Vượt".',
            'Without a calorie target the calories eaten that day are used. From 80% of the limit it reads "Close", above it "Over".',
          ),
        ],
        usedIn: L('Nhật ký → Tim mạch & chất béo, chi tiết bữa.', 'Diary → Heart & fats, meal detail.'),
        sources: [
          { label: 'WHO – Saturated fatty acid and trans-fatty acid intake for adults and children: WHO guideline, 2023' },
        ],
        code: [`${CORE}/nutrition/extras.ts`, `${APP}/app/food/heart.tsx`],
        status: 'sourced',
      },
      {
        id: 'cholesterol',
        title: L('Cholesterol trong thức ăn', 'Dietary cholesterol'),
        summary: L(
          'Không có giới hạn mặc định; người dùng tự đặt giới hạn riêng (ví dụ theo bác sĩ).',
          'No default limit; users can set their own (e.g. from their doctor).',
        ),
        formula: [
          `personal limit ${nutrition.CHOLESTEROL_LIMIT_RANGE.min}–${nutrition.CHOLESTEROL_LIMIT_RANGE.max} mg/day (profiles.cholesterol_limit_mg)`,
        ],
        details: [
          L(
            'Hướng dẫn Dinh dưỡng Hoa Kỳ 2015–2020 đã bỏ mức trần 300 mg/ngày cho mọi người, nên app không tự đặt mức nào.',
            'The Dietary Guidelines for Americans 2015–2020 dropped the 300 mg/day cap for everyone, so the app sets none.',
          ),
          L(
            'Màn xét nghiệm hiện trung bình mỡ bão hoà và cholesterol của 30 ngày trước lần xét nghiệm mỡ máu gần nhất (chỉ để đối chiếu, không phải quan hệ nhân quả).',
            'The lab screen shows the average saturated fat and cholesterol of the 30 days before the latest lipid test (for comparison, not cause and effect).',
          ),
        ],
        usedIn: L('Nhật ký → Tim mạch & chất béo; Sức khoẻ → Xét nghiệm.', 'Diary → Heart & fats; Health → Lab tests.'),
        sources: [{ label: 'U.S. HHS & USDA – Dietary Guidelines for Americans 2015–2020' }],
        code: [`${CORE}/nutrition/extras.ts`, `${APP}/src/features/health/tracking.ts`],
        status: 'sourced',
      },
      {
        id: 'caffeine',
        title: L('Caffeine', 'Caffeine'),
        summary: L('Tối đa 400 mg/ngày cho người lớn khoẻ mạnh.', 'Up to 400 mg/day for healthy adults.'),
        formula: [`limit ${nutrition.CAFFEINE_DAILY_LIMIT_MG} mg/day`],
        details: [
          L(
            'Bảng 7 ngày tách phần caffeine uống sau 14:00 và đặt cạnh giấc ngủ đêm đó. Mốc 14:00 là quy ước của AuraFit, chưa có nguồn.',
            "The 7-day table splits off caffeine drunk after 2 pm and shows it next to that night's sleep. The 2 pm cut-off is an AuraFit convention with no source.",
          ),
        ],
        usedIn: L('Nhật ký → Tim mạch & chất béo.', 'Diary → Heart & fats.'),
        sources: [{ label: 'EFSA – Scientific Opinion on the safety of caffeine, EFSA Journal 2015' }],
        code: [`${CORE}/nutrition/extras.ts`, `${APP}/app/food/heart.tsx`],
        status: 'sourced',
      },
      {
        id: 'alcohol',
        title: L('Rượu bia – đơn vị chuẩn', 'Alcohol – standard drinks'),
        summary: L('Một đơn vị chuẩn = 10 g cồn nguyên chất.', 'One standard drink = 10 g of pure alcohol.'),
        formula: [
          `drinks = alcohol[g] / ${nutrition.STANDARD_DRINK_G}`,
          'alcohol[g] = volume[ml] × ABV × 0.789 g/ml (ethanol density)',
        ],
        details: [
          L(
            'Chỉ hiển thị số đơn vị, không đặt giới hạn hay chấm điểm.',
            'Only the number of drinks is shown; no limit or score.',
          ),
        ],
        usedIn: L('Nhật ký → Tim mạch & chất béo.', 'Diary → Heart & fats.'),
        sources: [{ label: 'WHO – AUDIT: The Alcohol Use Disorders Identification Test, 2nd ed., 2001' }],
        code: [`${CORE}/nutrition/extras.ts`],
        status: 'sourced',
      },
      {
        id: 'food-extras',
        title: L('Mỡ bão hoà, cholesterol, caffeine của món có sẵn', 'Saturated fat, cholesterol, caffeine of built-in foods'),
        summary: L(
          `Mỗi món trong ${FOOD_COUNT} món có sẵn được ước tính theo công thức điển hình: số gam từng nguyên liệu × giá trị/100 g của nguyên liệu đó.`,
          `Each of the ${FOOD_COUNT} built-in foods is estimated from a typical recipe: grams of each ingredient × that ingredient's value per 100 g.`,
        ),
        formula: [`value = Σ grams_i × per100_i / 100 (${Object.keys(nutrition.INGREDIENT_REFS).length} ingredients)`],
        details: [
          L(
            '⚠ Số gam nguyên liệu trong từng công thức là ước tính của AuraFit (±30%). Ít chắc nhất: cà phê phin (tính như espresso), matcha, trứng vịt lộn (tính như trứng vịt), cá basa (tính như cá rô phi), sườn/cơm tấm (tính như thịt heo xay), lượng bột kem trong trà sữa.',
            '⚠ Ingredient grams per recipe are AuraFit estimates (±30%). Least certain: phin coffee (modelled as espresso), matcha, balut (as duck egg), basa (as tilapia), pork ribs / cơm tấm (as ground pork), creamer in milk tea.',
          ),
          L(
            'Sầu riêng chưa có dữ liệu nên để trống. Món phân tích bằng AI: Gemini ước tính (prompt meal-v2). Mã vạch: số trên Open Food Facts nếu có. Món tự tạo: để trống.',
            'Durian has no data and stays empty. AI-analysed meals: Gemini estimates (prompt meal-v2). Barcodes: Open Food Facts values when present. Custom foods: empty.',
          ),
        ],
        usedIn: L(
          'Mọi bữa ghi từ món có sẵn, gần đây, đã lưu, AI và mã vạch.',
          'Every meal logged from built-in, recent, saved, AI and barcode foods.',
        ),
        sources: [
          {
            label: 'USDA FoodData Central – SR Legacy (giá trị từng nguyên liệu)',
            url: 'https://fdc.nal.usda.gov/',
          },
          { label: 'Google Gemini (ước tính của AI, không phải số đo)' },
        ],
        code: [
          `${CORE}/nutrition/foodExtras.ts`,
          `${CORE}/nutrition/builtinExtras.ts`,
          `${SB}/functions/_shared/prompts/meal-analysis.ts`,
        ],
        status: 'sourced',
      },
      {
        id: 'labs',
        title: L('Xét nghiệm máu: đơn vị và nhóm tham khảo', 'Blood tests: units and reference categories'),
        summary: L(
          'Lưu một đơn vị chuẩn cho mỗi chỉ số; khoảng tham chiếu in trên phiếu luôn được ưu tiên. Nhóm chung chỉ để định hướng, không phải chẩn đoán.',
          'One canonical unit per test is stored; the range printed on the lab sheet always wins. The general categories are orientation, not a diagnosis.',
        ),
        formula: [
          'cholesterol (total, LDL, HDL): mmol/L = mg/dL ÷ 38.67',
          'triglycerides: mmol/L = mg/dL ÷ 88.57',
          'glucose: mmol/L = mg/dL ÷ 18.016',
          'uric acid: µmol/L = mg/dL × 59.48',
          'non-HDL = total − HDL',
        ],
        details: [
          L(
            'Mỡ máu (mg/dL): Total <200 / 200–239 / ≥240; LDL <100 / 100–129 / 130–159 / 160–189 / ≥190; HDL <40 thấp, ≥60 tốt; Triglycerides <150 / 150–199 / 200–499 / ≥500.',
            'Lipids (mg/dL): total <200 / 200–239 / ≥240; LDL <100 / 100–129 / 130–159 / 160–189 / ≥190; HDL <40 low, ≥60 protective; triglycerides <150 / 150–199 / 200–499 / ≥500.',
          ),
          L(
            'Đường huyết đói 100–125 mg/dL và HbA1c 5,7–6,4% là vùng tiền đái tháo đường; từ 126 mg/dL hoặc 6,5% cần bác sĩ xác nhận. Acid uric chỉ so với khoảng trên phiếu.',
            'Fasting glucose 100–125 mg/dL and HbA1c 5.7–6.4% are the prediabetes range; from 126 mg/dL or 6.5% a doctor must confirm. Uric acid is compared with the sheet range only.',
          ),
        ],
        usedIn: L('Sức khoẻ → Chỉ số → Xét nghiệm.', 'Health → Measures → Lab tests.'),
        sources: [
          { label: 'NCEP ATP III – Third Report of the NCEP Expert Panel, NHLBI 2002 (Table II.1-2)' },
          { label: 'American Diabetes Association – Standards of Care in Diabetes: 2. Diagnosis and Classification' },
        ],
        code: [`${CORE}/health/labs.ts`, `${APP}/app/health/measures.tsx`],
        status: 'sourced',
      },
      {
        id: 'blood-pressure',
        title: L('Huyết áp', 'Blood pressure'),
        summary: L(
          'Phân độ theo ESC/ESH 2018 (đo tại phòng khám); lấy độ cao hơn giữa tâm thu và tâm trương.',
          'Graded by ESC/ESH 2018 (office readings); the higher of the systolic and diastolic grades applies.',
        ),
        formula: [
          'optimal <120/<80 · normal 120–129/80–84 · high normal 130–139/85–89',
          'grade 1 140–159/90–99 · grade 2 160–179/100–109 · grade 3 ≥180/≥110 (mmHg)',
          '7-day average = mean of readings in the last 7 days',
        ],
        usedIn: L('Sức khoẻ → Chỉ số → Huyết áp.', 'Health → Measures → Blood pressure.'),
        sources: [{ label: '2018 ESC/ESH Guidelines for the management of arterial hypertension (Table 3)' }],
        code: [`${CORE}/health/measures.ts`],
        status: 'sourced',
      },
      {
        id: 'waist',
        title: L('Vòng eo', 'Waist'),
        summary: L(
          'So với ngưỡng cho người châu Á: nam 90 cm, nữ 80 cm.',
          'Compared with the Asian cut-offs: men 90 cm, women 80 cm.',
        ),
        formula: [
          `cut-off: male ${health.WAIST_CUTOFF_CM.male} cm · female ${health.WAIST_CUTOFF_CM.female} cm`,
          'waist-to-height = waist[cm] / height[cm] (shown, no threshold)',
        ],
        usedIn: L('Sức khoẻ → Chỉ số → Vòng eo.', 'Health → Measures → Waist.'),
        sources: [{ label: 'IDF – Worldwide Definition of the Metabolic Syndrome, 2006 (ethnic-specific cut-offs)' }],
        code: [`${CORE}/health/measures.ts`],
        status: 'sourced',
      },
      {
        id: 'supplements',
        title: L('Thực phẩm chức năng: lịch, mức đều đặn, số còn lại', 'Supplements: schedule, adherence, stock'),
        summary: L(
          'App chỉ ghi lịch người dùng tự chọn, không gợi ý sản phẩm hay liều. Không tính vào điểm ngày.',
          'The app only records the schedule the user chose; it suggests no product or dose. Not part of the daily score.',
        ),
        formula: [
          'adherence = taken / scheduled doses (only days the item existed)',
          'stock left = count entered − doses taken since; days left = stock / doses per day',
          `low stock: ≤ ${health.LOW_STOCK_DAYS} days`,
        ],
        details: [
          L(
            'Nhắc giờ uống: chỉ trên app iPhone/Android. Bản web chưa nhắc được (chờ Web Push).',
            'Dose reminders: iPhone/Android app only. The web cannot remind yet (waiting for Web Push).',
          ),
        ],
        usedIn: L('Sức khoẻ → Thực phẩm chức năng; Hôm nay.', 'Health → Supplements; Today.'),
        sources: [],
        code: [`${CORE}/health/supplements.ts`, `${APP}/app/health/supplements.tsx`, `${APP}/src/features/health/reminders.ts`],
        status: 'rule',
      },
      {
        id: 'mood',
        title: L('Tâm trạng & bài thở', 'Mood & breathing'),
        summary: L(
          'Tự chấm tâm trạng 1–5 và căng thẳng 1–5; ngày có nhiều lần thì lấy trung bình. Bài thở chậm: hít 4 giây, thở ra 6 giây, 6 vòng.',
          'Self-rated mood 1–5 and stress 1–5; several check-ins a day are averaged. Slow breathing: in 4 s, out 6 s, 6 rounds.',
        ),
        formula: [`breathing = ${health.BREATHING.rounds} × (${health.BREATHING.inhaleSec} s + ${health.BREATHING.exhaleSec} s)`],
        details: [
          L(
            'Thang 1–5 và nhịp thở là lựa chọn của AuraFit, chưa ghi nguồn. Bài thở là hỗ trợ thư giãn, không phải điều trị.',
            'The 1–5 scales and the breathing pace are AuraFit choices with no source recorded. The exercise is a relaxation aid, not a treatment.',
          ),
        ],
        usedIn: L('Sức khoẻ → Tâm trạng & bài thở.', 'Health → Mood & breathing.'),
        sources: [],
        code: [`${CORE}/health/mood.ts`, `${APP}/app/health/mood.tsx`],
        status: 'missing',
      },
    ],
  },
];

export function methodCounts(groups: MethodGroup[] = METHOD_GROUPS): Record<MethodStatus | 'total', number> {
  const items = groups.flatMap((g) => g.items);
  return {
    total: items.length,
    sourced: items.filter((i) => i.status === 'sourced').length,
    rule: items.filter((i) => i.status === 'rule').length,
    missing: items.filter((i) => i.status === 'missing').length,
  };
}

// --- Card grid layout (components/methodology.tsx) -------------------------------------------

/** Columns for the width the grid gets: 3 on a wide admin, 2 on a small laptop, 1 on a phone. */
export function gridColumns(width: number): number {
  if (width >= 1000) return 3;
  if (width >= 620) return 2;
  return 1;
}

/** Rough height of a card in text lines, to balance the columns. */
function cardWeight(item: MethodItem, lang: Lang, cols: number): number {
  const perLine = cols === 3 ? 42 : 60;
  const lines = (text: string) => Math.ceil(text.length / perLine);
  return (
    4 +
    lines(pickText(item.title, lang)) +
    lines(pickText(item.summary, lang)) +
    (item.formula ?? []).reduce((n, l) => n + lines(l), 0) +
    (item.details ?? []).reduce((n, d) => n + lines(pickText(d, lang)), 0) +
    lines(pickText(item.usedIn, lang)) +
    Math.max(1, item.sources.length) +
    item.code.length
  );
}

/** Masonry: each card, in order, goes to the column that is shortest so far. */
export function splitColumns(items: MethodItem[], cols: number, lang: Lang): MethodItem[][] {
  const columns: MethodItem[][] = Array.from({ length: cols }, () => []);
  const heights = new Array<number>(cols).fill(0);
  for (const item of items) {
    let target = 0;
    heights.forEach((h, i) => {
      if (h < (heights[target] ?? 0)) target = i;
    });
    columns[target]?.push(item);
    heights[target] = (heights[target] ?? 0) + cardWeight(item, lang, cols);
  }
  return columns;
}
