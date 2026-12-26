/**
 * Thiết lập lịch, step 1 (WRK-40): the five basic sessions and the added ones, with their number of
 * exercises, time, muscles still missing and how many have no fixed load. A row opens the session
 * editor; "Thêm loại buổi" adds Full Body or a body part; "Điền tạ" fills the empty loads from the
 * last workouts.
 */
import { workout } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, PressScale, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { useSplitColor } from '../../calendar/components/ScheduleWeekParts';
import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME } from '../../split';
import type { SetupSession } from '../model';
import { useSetupStore } from '../store';
import { LAST_LOAD_DAYS, gapMuscles, useSuggestions } from '../useSuggestions';
import { AddSessionSheet } from './AddSessionSheet';

export function SessionsStep({ sessions, equipment }: { sessions: readonly SetupSession[]; equipment: readonly workout.EquipmentCode[] }) {
  const { t, names } = useDayLabels();
  const { colors } = useTheme();
  const colorOf = useSplitColor();
  const { last, suggest } = useSuggestions(equipment);
  const { setSession, addExtra } = useSetupStore.getState();
  const [adding, setAdding] = useState(false);
  const shown = sessions.map((s) => s.split);
  const extras = shown.filter((s) => (workout.EXTRA_SPLITS as readonly string[]).includes(s));
  const canAdd = extras.length < workout.EXTRA_SPLITS.length;
  const openSession = (split: workout.PersonalSplit) => router.push(`/workout/setup-session?split=${split}` as Href);

  const fillable = sessions
    .map((s) => ({ split: s.split, exercises: workout.fillLoads(s.exercises, last), before: workout.missingLoads(s.exercises) }))
    .map((s) => ({ ...s, filled: s.before - workout.missingLoads(s.exercises) }))
    .filter((s) => s.filled > 0);
  const fillCount = fillable.reduce((n, s) => n + s.filled, 0);
  const fill = () => {
    haptics.success();
    for (const s of fillable) setSession(s.split, s.exercises);
  };

  return (
    <>
      <Text variant="subheadline" color="secondary" style={styles.pad}>
        {t('setup.sessions.intro')}
      </Text>
      <Card padding={0} style={styles.list}>
        {sessions.map((s, i) => {
          const name = SPLIT_NAME[s.split];
          const count = s.exercises.length;
          const missing = workout.missingLoads(s.exercises);
          const meta = count > 0 ? t('setup.sessions.meta', { count, minutes: workout.estimateSessionMinutes(s.exercises) }) : t('setup.sessions.empty');
          const loads = count === 0 ? null : missing > 0 ? t('setup.sessions.loadsMissing', { count: missing }) : t('setup.sessions.loadsDone');
          const gaps = count === 0 ? [] : gapMuscles(suggest(s)).map((m) => names.muscle(m));
          const missingMuscles = gaps.length > 0 ? t('setup.sessions.gaps', { muscles: gaps.join(', ') }) : null;
          const origin = t(`setup.sessions.origin.${s.origin}`);
          return (
            <PressScale
              key={s.split}
              accessibilityRole="button"
              accessibilityLabel={[name, meta, loads, missingMuscles, origin].filter(Boolean).join(', ')}
              accessibilityHint={t('setup.sessions.openHint')}
              onPress={() => openSession(s.split)}
              style={[styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
              <View style={[styles.bar, { backgroundColor: colorOf(s.split) }]} />
              <View style={styles.texts}>
                <View style={styles.head}>
                  <Text variant="headline" style={styles.flex}>
                    {name}
                  </Text>
                  <Text variant="caption" color="secondary">
                    {origin}
                  </Text>
                </View>
                <Text variant="footnote" color="secondary" numberOfLines={1}>
                  {t(`schedule.edit.sub.${s.split}`)}
                </Text>
                <View style={styles.meta}>
                  <Text variant="footnote" style={styles.num}>
                    {meta}
                  </Text>
                  {loads ? (
                    <View style={styles.load}>
                      <SymbolIcon name={missing > 0 ? 'dumbbell' : 'checkmark.circle.fill'} size={13} color={missing > 0 ? 'warning' : 'tint'} />
                      <Text variant="footnote" color={missing > 0 ? 'warning' : 'tint'} style={styles.num}>
                        {loads}
                      </Text>
                    </View>
                  ) : null}
                </View>
                {missingMuscles ? (
                  <Text variant="footnote" color="secondary">
                    {missingMuscles}
                  </Text>
                ) : null}
              </View>
              <SymbolIcon name="chevron.right" size={13} color={colors.tertiaryLabel} />
            </PressScale>
          );
        })}
        {canAdd ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={`${t('setup.add.title')}, ${t('setup.add.sub')}`}
            onPress={() => setAdding(true)}
            style={[styles.row, styles.add, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}>
            <SymbolIcon name="plus" size={20} color="tint" weight="semibold" />
            <View style={styles.texts}>
              <Text variant="headline" color="tint">
                {t('setup.add.title')}
              </Text>
              <Text variant="footnote" color="secondary">
                {t('setup.add.sub')}
              </Text>
            </View>
          </PressScale>
        ) : null}
      </Card>
      {fillCount > 0 ? (
        <View style={styles.fill}>
          <Button title={t('setup.sessions.fill')} symbol="clock" variant="tinted" size="medium" block onPress={fill} />
          <Text variant="footnote" color="secondary" align="center">
            {t('setup.sessions.fillNote', { count: fillCount, days: LAST_LOAD_DAYS })}
          </Text>
        </View>
      ) : null}
      <AddSessionSheet
        visible={adding}
        shown={shown}
        onPick={(split) => {
          setAdding(false);
          haptics.success();
          addExtra(split, extras);
          openSession(split);
        }}
        onClose={() => setAdding(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: spacing.xs },
  list: { overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 84, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  add: { minHeight: 68 },
  bar: { width: 4, alignSelf: 'stretch', borderRadius: radii.pill },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  meta: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: 2, marginTop: 2 },
  load: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
  num: { fontVariant: ['tabular-nums'] },
  fill: { gap: spacing.sm },
});
