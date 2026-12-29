import { router, type Href } from 'expo-router';

import type { TrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { GroupedList, ListRow } from '@/ui';

import { programTags } from '../blocks';
import type { CalendarLabels } from '../useCalendarLabels';

/** The way to the training schedule: which session on which day is changed there, not here. */
export function TrainingRow({ training, labels }: { training: Pick<TrainingCalendar, 'program' | 'tagBySession'>; labels: CalendarLabels }) {
  const { t, tagName } = labels;
  const { program, tagBySession } = training;
  return (
    <GroupedList>
      {program ? (
        <ListRow
          icon="dumbbell"
          title={t('training.title', { names: programTags(program.sessions, tagBySession).map(tagName).join(', ') })}
          subtitle={t('training.sub', { count: program.daysPerWeek })}
          onPress={() => router.push('/workout/schedule' as Href)}
        />
      ) : (
        <ListRow
          icon="dumbbell"
          title={t('training.emptyTitle')}
          subtitle={t('training.emptySub')}
          onPress={() => router.push('/workout/setup' as Href)}
        />
      )}
    </GroupedList>
  );
}
