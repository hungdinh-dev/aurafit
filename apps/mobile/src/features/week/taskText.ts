import { coach } from '@aurafit/core';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { useFormat, type Formatter } from '@/features/coach/lib/format';
import type { SFSymbol } from '@/ui';

/** The weekly tasks in words and icons, the same on the Plan tab and in the weekly meeting. */
export const TASK_SYMBOL: Readonly<Record<coach.WeeklyTaskCode, SFSymbol>> = {
  protein_days: 'fork.knife',
  meals_days: 'fork.knife',
  fiber_days: 'leaf.fill',
  lunch_days: 'fork.knife',
  sessions: 'dumbbell',
  any_sessions: 'dumbbell',
  walk_20: 'figure.walk',
  checkin_days: 'sunrise.fill',
  bedtime: 'moon.fill',
  water_days: 'drop.fill',
};

export type TaskText = {
  /** "Đủ đạm", "Ngủ trước 23:15" */
  title: (task: coach.WeeklyTask) => string;
  /** "5 ngày" */
  amount: (task: coach.WeeklyTask) => string;
  /** "1 / 5 ngày"; only "5 ngày" before anything is done. */
  progress: (p: coach.WeeklyTaskProgress) => string;
  /** "Xong 1 trong 5 ngày" */
  progressA11y: (p: coach.WeeklyTaskProgress) => string;
};

/** Pure, for tests: `t` of the `weekly` namespace. */
export function makeTaskText(t: TFunction<'weekly'>, f: Pick<Formatter, 'timeOfDay'>): TaskText {
  const amount = ({ code, target }: coach.WeeklyTask) => t(`units.${coach.WEEKLY_TASK_INFO[code].unit}`, { count: target });
  return {
    title: ({ code, target, atMin }) => {
      if (code === 'any_sessions') return t('tasks.any_sessions', { count: target });
      if (code === 'bedtime') return t('tasks.bedtime', { time: f.timeOfDay(atMin ?? 0) });
      return t(`tasks.${code}`);
    },
    amount,
    progress: ({ task, done }) => (done > 0 ? t('progress', { done, amount: amount(task) }) : amount(task)),
    progressA11y: ({ task, done }) => t('progressA11y', { done, amount: amount(task) }),
  };
}

export function useTaskText(): TaskText {
  const { t } = useTranslation('weekly');
  const f = useFormat();
  return makeTaskText(t, f);
}
