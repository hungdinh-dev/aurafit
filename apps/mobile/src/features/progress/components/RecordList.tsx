import type { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';

import { usePersonalRecords } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, ErrorCard, LoadingCard } from '@/features/workout/components/common';
import { formatShortDate } from '@/features/workout/format';
import { GroupedList, ListRow } from '@/ui';

import { useMetricFormat } from '../strength';

const METRIC: Readonly<Record<workout.PersonalRecordKind, workout.ProgressMetric>> = {
  max_load: 'load',
  est_1rm: 'one_rm',
  max_reps: 'reps',
  max_time: 'time',
};

/** "Kỷ lục" (WRK-07): every value that beat an earlier one, newest first, whatever range the page shows. */
export function RecordList({ onOpen }: { onOpen: (slug: string) => void }) {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const mf = useMetricFormat();
  const { data, isLoading, isError, refetch } = usePersonalRecords();

  if (isLoading) return <LoadingCard rows={4} />;
  if (isError && !data) return <ErrorCard onRetry={() => void refetch()} />;
  if (!data?.length) {
    return <EmptyCard symbol="trophy.fill" body={`${t('report.recordsEmpty')} ${t('report.recordsNote')}`} />;
  }
  return (
    <GroupedList footer={t('report.recordsNote')}>
      {data.map((r) => (
        <ListRow
          key={r.id}
          title={names.exerciseEn(r.slug)}
          subtitle={names.exerciseSub(r.slug, t(`report.recordKind.${r.kind}`), formatShortDate(r.achievedAt, mf.fmt.language))}
          value={mf.value(r.value, METRIC[r.kind])}
          onPress={() => onOpen(r.slug)}
        />
      ))}
    </GroupedList>
  );
}
