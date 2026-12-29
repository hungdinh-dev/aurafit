import { useRouter, type Href } from 'expo-router';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { ScrollViewInstance } from 'react-native';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { useFormat } from '@/features/coach/lib/format';
import { Screen, spacing } from '@/ui';

import { usePlanTab, type PlanTab } from '../../usePlanTab';
import { TextButton } from './bits';
import { CalorieSection } from './CalorieSection';
import { EatCard } from './EatCard';
import { EditList } from './EditList';
import { FirstWeek } from './FirstWeek';
import { PlanError, PlanNone, PlanSkeleton } from './PlanStates';
import { Stages } from './Stages';
import { WeekTasks } from './WeekTasks';
import { WhereCard } from './WhereCard';

/** Keeps the line above the title while the goal is not known, so the title does not move. */
const EMPTY_LINE = '\u00A0';

/** Kế hoạch (PRG-07, board P6): where am I, what do I do this week, what do I eat. */
export function PlanTabScreen() {
  const { t } = useTranslation(['plan', 'common']);
  const router = useRouter();
  const data = usePlanTab();
  // On web a ScrollView takes its ref only when it mounts, so there is one screen for all states.
  const scroller = useRef<ScrollViewInstance>(null);
  const eyebrow = useEyebrow(data);

  const isFirstWeek = data.state === 'ready' && data.week.firstWeek;
  const onEdit = () => (isFirstWeek ? router.push('/plan/details' as Href) : scroller.current?.scrollToEnd({ animated: true }));

  return (
    <Screen
      title={t('common:tabs.plan')}
      eyebrow={eyebrow}
      gap={spacing.lg}
      bottomInset={CAPTURE_BUTTON_CLEARANCE}
      scrollProps={{ ref: scroller }}
      headerRight={data.state === 'ready' ? <TextButton title={t('tab.edit')} label={t('tab.change.title')} isAtEdge onPress={onEdit} /> : null}>
      {data.state === 'loading' ? <PlanSkeleton /> : null}
      {data.state === 'error' ? <PlanError onRetry={data.retry} /> : null}
      {data.state === 'none' ? <PlanNone hasDraft={data.hasDraft} /> : null}
      {data.state === 'ready' ? (
        <>
          <WhereCard data={data} />
          <CalorieSection data={data} />
          {data.firstSteps ? <FirstWeek first={data.firstSteps} meeting={data.meeting} today={data.today} /> : null}
          {data.tasks ? <WeekTasks key={data.tasks.weekStart} tasks={data.tasks} meeting={data.meeting} /> : null}
          <Stages week={data.week} isLosing={data.goal === 'lose_fat' || data.goal === 'recomp'} />
          <EatCard data={data} />
          {isFirstWeek ? null : <EditList data={data} />}
        </>
      ) : null}
    </Screen>
  );
}

/** "Giảm mỡ, từ 70 xuống 66 kg" */
function useEyebrow(data: PlanTab): string {
  const { t } = useTranslation('plan');
  const f = useFormat();
  if (data.state === 'none') return t(data.hasDraft ? 'tab.none.draftEyebrow' : 'tab.none.eyebrow');
  if (data.state !== 'ready') return EMPTY_LINE;
  const goal = t(`goals.${data.goal}`);
  const line = data.title;
  switch (line.key) {
    case 'name':
      return goal;
    case 'keep':
      return t('tab.goal.keep', { goal, kg: f.num(line.kg, 1) });
    default:
      return t(`tab.goal.${line.key}`, { goal, from: f.num(line.fromKg, 1), to: f.num(line.toKg, 1) });
  }
}
