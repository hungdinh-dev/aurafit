/**
 * Lưu thứ tự mới? (WRK-34, screen L2c): the sheet behind "Lưu" in the session editor. Lists the new
 * order (moved rows with "trước: N"), lets the user pick which sessions get it – all of this slot
 * from this week on (default), from next week, or only this one – with the session count of each
 * and date tags of the affected sessions. Sessions already trained keep their logged order.
 * Scope maths in `../schedule.ts` (`scopeTargets`, `scopeCounts`, `previousIndexes`).
 */
import { workout } from '@aurafit/core';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { BottomSheet, Button, GlassButton, Text, haptics, radii, spacing, useTheme } from '@/ui';

import type { ActiveProgram, PlanSession } from '../api';
import { useCatalogNames } from '../catalog';
import { useDayLabels } from '../calendar/useDayLabels';
import {
  SAVE_SCOPES,
  movedCount,
  previousIndexes,
  rowKeys,
  scopeCounts,
  scopeTargets,
  sessionDate,
  type SaveScope,
  type ScheduleSlot,
} from '../schedule';
import { ExerciseThumb } from './ExerciseMedia';

const THUMB = 30;

export function OrderSaveSheet({
  visible,
  onClose,
  program,
  slot,
  today,
  openedId,
  name,
  baseSlugs,
  exercises,
  saving,
  error,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  program: ActiveProgram;
  slot: ScheduleSlot;
  today: string;
  /** Session the editor was opened for ("Chỉ buổi này"). */
  openedId: string | null;
  /** "Push" – the session's split or name. */
  name: string;
  /** Slugs in the saved order (before the edit). */
  baseSlugs: readonly string[];
  exercises: readonly workout.PlannedExercise[];
  saving: boolean;
  error: boolean;
  onSave: (sessions: PlanSession[]) => void;
}) {
  const { t, f, dayLabel } = useDayLabels();
  const { colors } = useTheme();
  const names = useCatalogNames();
  const [scope, setScope] = useState<SaveScope>('all');

  const before = rowKeys(baseSlugs);
  const after = rowKeys(exercises.map((e) => e.exerciseSlug));
  const prev = previousIndexes(before, after);
  const moved = movedCount(before, after);
  const counts = scopeCounts(program, slot, today, openedId);
  const all = scopeTargets(program, slot, today, 'all', openedId);
  const chosen = scopeTargets(program, slot, today, scope, openedId);
  const chosenIds = new Set(chosen.map((s) => s.id));

  const dateOf = (s: PlanSession) => sessionDate(program, s);
  const tagOf = (s: PlanSession) => {
    const d = dateOf(s);
    return d ? f.dayMonth(d) : t('schedule.saveSheet.weekOne', { n: s.weekNo });
  };
  const rangeOf = (list: readonly PlanSession[]) => {
    const first = list[0];
    const last = list[list.length - 1];
    if (!first || !last) return t('schedule.saveSheet.none');
    const a = dateOf(first);
    const b = dateOf(last);
    if (a && b) return first === last ? dayLabel(a) : `${dayLabel(a)} → ${f.dayMonth(b)}`;
    return first === last
      ? t('schedule.saveSheet.weekOne', { n: first.weekNo })
      : t('schedule.saveSheet.weekRange', { from: first.weekNo, to: last.weekNo });
  };
  const onceSession = scopeTargets(program, slot, today, 'once', openedId)[0];
  const onceLabel =
    onceSession && dateOf(onceSession) === today ? t('schedule.saveSheet.onceToday') : t('schedule.saveSheet.once');
  const optionLabel: Record<SaveScope, string> = {
    all: t('schedule.saveSheet.all', { name }),
    next: t('schedule.saveSheet.next'),
    once: onceLabel,
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={moved > 0 ? t('schedule.saveSheet.title') : t('schedule.saveSheet.titleChanges')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('scheduleTime.sheet.close')} onPress={onClose} />}>
      <View style={styles.body}>
        <Text variant="footnote" color="secondary">
          {moved > 0 ? t('schedule.saveSheet.moved', { name, count: moved }) : t('schedule.saveSheet.sameOrder', { name })}
        </Text>

        <View style={[styles.list, { backgroundColor: colors.surfaceNested }]} accessibilityLabel={t('schedule.saveSheet.list')}>
          {exercises.map((e, i) => {
            const p = prev[i];
            const isMoved = p !== null && p !== undefined && p !== i;
            return (
              <View key={after[i]} style={styles.listRow}>
                <Text variant="footnote" color="tertiary" style={[styles.index, styles.num]}>
                  {String(i + 1)}
                </Text>
                <View style={[styles.thumb, { backgroundColor: colors.surface }]}>
                  <ExerciseThumb slug={e.exerciseSlug} size={THUMB - 4} />
                </View>
                <Text variant="subheadline" weight={isMoved ? '600' : '400'} numberOfLines={1} style={styles.flex}>
                  {names.exerciseEn(e.exerciseSlug)}
                </Text>
                {isMoved ? (
                  <Text variant="caption" color={colors.tintText} style={styles.num}>
                    {t('schedule.saveSheet.was', { n: p + 1 })}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>

        <Text variant="footnote" color="secondary" style={styles.label}>
          {t('schedule.saveSheet.applyTo')}
        </Text>
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={t('schedule.saveSheet.applyTo')}
          style={[styles.options, { backgroundColor: colors.surfaceNested }]}>
          {SAVE_SCOPES.map((s, i) => {
            const on = s === scope;
            const count = counts[s];
            return (
              <Pressable
                key={s}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: count === 0 }}
                disabled={count === 0}
                onPress={() => {
                  haptics.selection();
                  setScope(s);
                }}
                style={({ pressed }) => [
                  styles.option,
                  i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
                  { opacity: count === 0 ? 0.4 : pressed ? 0.6 : 1 },
                ]}>
                <View style={[styles.radio, { borderColor: on ? colors.tint : colors.separatorStrong }]}>
                  {on ? <View style={[styles.radioDot, { backgroundColor: colors.tint }]} /> : null}
                </View>
                <View style={styles.flex}>
                  <Text variant="body">{optionLabel[s]}</Text>
                  <Text variant="footnote" color="secondary" style={styles.num}>
                    {rangeOf(scopeTargets(program, slot, today, s, openedId))}
                  </Text>
                </View>
                <Text variant="headline" color={on ? colors.tintText : 'secondary'} style={styles.num}>
                  {t('schedule.saveSheet.count', { count })}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {all.length > 0 ? (
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={t('schedule.saveSheet.dates', { count: chosen.length, total: all.length, name })}
            style={styles.dates}>
            {all.map((s) => {
              const on = chosenIds.has(s.id);
              return (
                <View key={s.id} style={[styles.date, { backgroundColor: on ? colors.tintSoft : colors.fill }]}>
                  <Text variant="caption" weight="600" color={on ? colors.tintText : 'tertiary'} style={styles.num}>
                    {tagOf(s)}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
        <Text variant="footnote" color="secondary" style={styles.label}>
          {t('schedule.saveSheet.doneNote')}
        </Text>

        {error ? (
          <Text variant="footnote" color="destructive">
            {t('schedule.saveError')}
          </Text>
        ) : null}
        <Button
          title={t('schedule.saveSheet.cta', { count: chosen.length, name })}
          loading={saving}
          disabled={chosen.length === 0 || saving}
          onPress={() => onSave(chosen)}
        />
        <Button title={t('schedule.saveSheet.keepEditing')} variant="gray" disabled={saving} onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm },
  flex: { flex: 1, minWidth: 0 },
  num: { fontVariant: ['tabular-nums'] },
  label: { marginTop: spacing.xs, paddingHorizontal: spacing.xs },
  list: { borderRadius: radii.inner + 4, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, minHeight: 44 },
  index: { width: 16 },
  thumb: { width: THUMB + 4, height: THUMB + 4, borderRadius: 9, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  options: { borderRadius: radii.inner + 4, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xs },
  date: { width: '23%', height: 28, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
});
