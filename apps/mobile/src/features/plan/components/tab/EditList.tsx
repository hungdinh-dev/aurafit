import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useFormat } from '@/features/coach/lib/format';
import { GroupedList, ListRow } from '@/ui';

import type { ReadyPlan } from '../../usePlanTab';
import { Section } from './bits';

/** "Sửa kế hoạch" (board P6): what can be changed about the plan, each row to the page that does it. */
export function EditList({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const f = useFormat();
  const { targetKg, pace, sessionsPerWeek, focus } = data.edit;

  const paceName = pace ? t(`paces.${pace}`) : null;
  const goalValue =
    paceName && targetKg !== null && !data.hideNumbers
      ? t('tab.change.goalValue', { kg: f.num(targetKg, 1), pace: paceName.toLocaleLowerCase(f.locale) })
      : (paceName ?? t(`goals.${data.goal}`));
  const redo = () => router.push('/survey?mode=redo');
  const sessions =
    sessionsPerWeek === undefined
      ? undefined
      : sessionsPerWeek === null
        ? t('tab.change.trainingNone')
        : t('tab.change.trainingValue', { count: sessionsPerWeek });

  return (
    <Section title={t('tab.change.title')}>
      <GroupedList footer={t('tab.change.disclaimer')}>
        <ListRow title={t('tab.change.goal')} value={goalValue} onPress={() => router.push('/plan/details' as Href)} />
        <ListRow title={t('tab.change.training')} value={sessions} onPress={() => router.push('/workout/setup' as Href)} />
        <ListRow title={t('tab.change.focus')} value={focus ? t(`tab.change.focusShort.${focus}`) : undefined} onPress={redo} />
        <ListRow title={t('tab.change.redo')} onPress={redo} />
      </GroupedList>
    </Section>
  );
}
