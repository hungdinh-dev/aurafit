import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { GroupedList, ListRow, MIN_TOUCH, SymbolIcon, useTheme } from '@/ui';

import { km, paceParts, sessionDate } from '../cardioFormat';

/** Sessions of the period, newest first, each with a delete button (manual rows only). */
export function CardioSessionList({
  sessions,
  ctx,
  onDelete,
  deletingId,
}: {
  sessions: readonly health.CardioSession[];
  ctx: health.CardioContext;
  onDelete: (session: health.CardioSession) => void;
  deletingId: string | null;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const f = useFormat();

  return (
    <GroupedList header={t('cardio.sessions.title')}>
      {sessions.map((s, i) => {
        const activity = t(`activity.${s.activity}`);
        const date = sessionDate(s.localDate, f);
        const parts: string[] = [date];
        if (s.startAt) parts.push(f.clock(s.startAt));
        if (s.distanceM) {
          parts.push(t('cardio.sessions.distance', { value: km(f, s.distanceM) }));
          if (health.paceDisplay(s.activity) === 'speed') {
            const v = health.speedKmh(s.durationMin, s.distanceM);
            if (v != null) parts.push(t('cardio.sessions.speed', { value: f.num(v, 1) }));
          } else {
            const p = health.paceMinPerKm(s.durationMin, s.distanceM);
            if (p != null) parts.push(t('cardio.sessions.pace', paceParts(p)));
          }
        }
        if (s.avgHr) parts.push(t('cardio.sessions.avgHr', { value: f.num(s.avgHr) }));
        const k = health.sessionKcal(s, ctx.weightKg);
        if (k) parts.push(t(k.estimated ? 'cardio.sessions.kcalEstimated' : 'cardio.sessions.kcal', { value: f.num(k.kcal) }));
        if (s.rpe) parts.push(t('cardio.sessions.rpe', { value: s.rpe }));
        const subtitle = [parts.join(' · '), s.note].filter(Boolean).join('\n');
        const duration = t('cardio.sessions.duration', { value: f.num(s.durationMin) });
        const canDelete = !!s.id && (s.source ?? 'manual') === 'manual';
        return (
          <ListRow
            key={s.id ?? `${s.localDate}-${i}`}
            icon="bolt.heart.fill"
            iconColor={colors.icon.pink}
            title={activity}
            subtitle={subtitle}
            value={duration}
            accessibilityLabel={`${activity}, ${duration}, ${subtitle.replace('\n', ', ')}`}
            trailing={
              canDelete ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('cardio.sessions.deleteA11y', { activity, date })}
                  accessibilityState={{ disabled: deletingId === s.id, busy: deletingId === s.id }}
                  disabled={deletingId === s.id}
                  onPress={() => onDelete(s)}
                  style={({ pressed }) => [styles.delete, { opacity: deletingId === s.id ? 0.4 : pressed ? 0.6 : 1 }]}>
                  <SymbolIcon name="trash.fill" size={17} color="destructive" />
                </Pressable>
              ) : undefined
            }
          />
        );
      })}
    </GroupedList>
  );
}

const styles = StyleSheet.create({
  delete: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
});
