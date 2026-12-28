/**
 * "Bài tương tự" on the exercise page (WRK-45, board 11c): the closest exercises on other equipment,
 * the ones trained in the last months first, so the Smith machine press is one tap from the barbell one.
 */
import { time, workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { useCompletedSets } from '@/features/progress/useWeekReport';
import { useTimeZone } from '@/features/recovery/useTrainingReport';
import { GroupedList, ListRow } from '@/ui';

import { useCatalogNames } from '../catalog';
import { formatShortDate } from '../format';
import { useWorkoutFormat } from '../useFormat';

const SHOWN = 3;
/** Trained exercises are looked for among this many of the closest ones. */
const CANDIDATES = 12;
const DAYS = 91;

export function SimilarExercises({ slug }: { slug: string }) {
  const { t } = useTranslation('workout');
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const tz = useTimeZone();
  const { sets, isLoading } = useCompletedSets(DAYS);
  const rows = useMemo(() => {
    const last = new Map<string, { date: string; loadKg: number | null }>();
    for (const s of sets) {
      if (!workout.isWorkingSet(s)) continue;
      const date = time.localDate(s.completedAt, tz);
      const load = workout.setLoadKg(s);
      const seen = last.get(s.exerciseSlug);
      if (!seen || date > seen.date) last.set(s.exerciseSlug, { date, loadKg: load });
      else if (date === seen.date && (load ?? 0) > (seen.loadKg ?? 0)) seen.loadKg = load;
    }
    const list = workout.findSimilarExercises(slug, { limit: CANDIDATES }).map((c) => ({ slug: c.slug, last: last.get(c.slug) ?? null }));
    return [...list.filter((c) => c.last), ...list.filter((c) => !c.last)].slice(0, SHOWN);
  }, [sets, slug, tz]);

  if (isLoading || rows.length === 0) return null;
  return (
    <GroupedList header={t('exercise.similar.title')}>
      {rows.map((r) => {
        const ex = workout.getExercise(r.slug)!;
        const day = r.last ? formatShortDate(`${r.last.date}T00:00:00`, fmt.language) : null;
        return (
          <ListRow
            key={r.slug}
            title={names.exerciseEn(r.slug)}
            subtitle={[names.equipment(ex.equipment), day ? t('exercise.similar.last', { date: day }) : null].filter(Boolean).join(' · ')}
            value={r.last ? (r.last.loadKg !== null ? fmt.kg(r.last.loadKg) : undefined) : t('exercise.similar.never')}
            onPress={() => router.push({ pathname: '/exercises/[slug]', params: { slug: r.slug, tab: 'history' } })}
          />
        );
      })}
    </GroupedList>
  );
}
