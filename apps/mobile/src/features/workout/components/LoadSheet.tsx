import { workout } from '@aurafit/core';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePlanExerciseText } from '@/features/workout/components/PlanExerciseList';
import {
  Button,
  DurationWheel,
  RepStrip,
  RulerPicker,
  SegmentedControl,
  Stepper,
  Text,
  formatMinSec,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const MAX_REPS = 50;
const MAX_LOAD = 500;
const MAX_REST_SEC = 600;
const REST_STEP_SEC = 15;

type RepEnd = 'min' | 'max';

/**
 * Mức tạ – board L3b (UI-04): sets stepper, rep range on a rep strip (a segment picks which bound the
 * strip edits; the band shows the range), load on a ruler, rest on a min:sec wheel, order and remove.
 * The board's "Từng hiệp" (per-set load) mode needs a schema change and is not built.
 */
export function LoadSheetBody({
  exercise: e,
  index,
  count,
  lastKg,
  local,
  enName,
  text,
  onChange,
  onMove,
  onRemove,
  onDone,
}: {
  exercise: workout.PlannedExercise;
  index: number;
  count: number;
  lastKg: number | null;
  local: string | null;
  enName: string;
  text: ReturnType<typeof usePlanExerciseText>;
  onChange: (patch: Partial<workout.PlannedExercise>) => void;
  onMove: (delta: number) => void;
  onRemove: () => void;
  onDone: () => void;
}) {
  const { t, f } = text;
  const { colors } = useTheme();
  const [end, setEnd] = useState<RepEnd>('max');
  const ex = workout.getExercise(e.exerciseSlug);
  const loadable = !!ex && ex.equipment !== 'bodyweight' && ex.loadStepKg !== null;
  const step = ex?.loadStepKg ?? 2.5;
  const kg = (v: number) => t('schedule.kg', { value: f.num(v, 1) });
  const name = enName;
  const card = [styles.card, { backgroundColor: colors.background }];
  const separator = <View style={[styles.separator, { backgroundColor: colors.separator }]} />;

  const repValue = end === 'min' ? e.repMin : e.repMax;
  const setRep = (v: number) => {
    if (end === 'min') onChange({ repMin: Math.min(v, e.repMax) });
    else onChange({ repMax: Math.max(v, e.repMin) });
  };

  return (
    <View style={styles.sheet}>
      {local ? (
        <Text variant="subheadline" color="secondary">
          {local}
        </Text>
      ) : null}
      {loadable && lastKg !== null ? (
        <Text variant="footnote" color="secondary">
          {t('schedule.lastTime', { value: kg(lastKg) })}
        </Text>
      ) : null}

      <View style={card}>
        <View style={[styles.row, styles.inset]}>
          <Text variant="body" style={styles.flex}>
            {t('schedule.sets')}
          </Text>
          <Stepper
            value={e.sets}
            onChange={(v) => onChange({ sets: v })}
            min={1}
            max={10}
            format={(v) => String(v)}
            accessibilityLabel={t('schedule.sets')}
            decrementLabel={t('schedule.decrease', { label: t('schedule.sets') })}
            incrementLabel={t('schedule.increase', { label: t('schedule.sets') })}
          />
        </View>
        {separator}

        <View style={[styles.repHead, styles.inset]}>
          <Text variant="body">{t('set.reps')}</Text>
          <SegmentedControl
            options={[
              { value: 'min', label: t('picker.atLeast', { value: e.repMin }) },
              { value: 'max', label: t('picker.atMost', { value: e.repMax }) },
            ]}
            value={end}
            onChange={(v) => setEnd(v as RepEnd)}
            accessibilityLabel={t('picker.repsEnd')}
          />
        </View>
        <RepStrip
          value={repValue}
          onChange={setRep}
          min={1}
          max={MAX_REPS}
          targetMin={e.repMin}
          targetMax={e.repMax}
          accessibilityLabel={end === 'min' ? t('schedule.repMin') : t('schedule.repMax')}
        />
        <Text variant="caption" color="secondary" align="center">
          {t('picker.rangeNote', { min: e.repMin, max: e.repMax })}
        </Text>
        {separator}

        {loadable ? (
          e.targetLoadKg === null ? (
            <View style={[styles.block, styles.inset]}>
              <View style={styles.row}>
                <Text variant="body" style={styles.flex}>
                  {t('schedule.load')}
                </Text>
                <Button
                  title={t('schedule.setLoad')}
                  variant="gray"
                  size="medium"
                  onPress={() => onChange({ targetLoadKg: lastKg ?? step * 8 })}
                />
              </View>
              <Text variant="footnote" color="secondary">
                {t('schedule.loadHint')}
              </Text>
            </View>
          ) : (
            <RulerPicker
              layout="inline"
              value={e.targetLoadKg}
              onChange={(v) => onChange({ targetLoadKg: v })}
              step={step}
              min={0}
              max={MAX_LOAD}
              marks={lastKg !== null ? [{ value: lastKg, kind: 'last', label: t('picker.lastKg', { kg: f.num(lastKg, 1) }) }] : []}
              format={(v) => f.num(v, 2)}
              label={t('schedule.load')}
              unit={t('picker.kgUnit')}
            />
          )
        ) : (
          <View style={[styles.row, styles.inset]}>
            <Text variant="body" style={styles.flex}>
              {t('schedule.load')}
            </Text>
            <Text variant="body" color="secondary">
              {t('schedule.bodyweight')}
            </Text>
          </View>
        )}
      </View>
      {loadable && e.targetLoadKg !== null ? (
        <View style={styles.between}>
          <Text variant="footnote" color="secondary" style={styles.flex}>
            {t('picker.loadPerTick', { step: kg(step) })}
          </Text>
          <Button title={t('schedule.clearLoad')} variant="plain" size="small" onPress={() => onChange({ targetLoadKg: null })} />
        </View>
      ) : null}

      <View style={[card, styles.restCard]}>
        <View style={styles.flex}>
          <Text variant="body">{t('schedule.rest')}</Text>
          <Text variant="footnote" color="secondary">
            {t('picker.restHint', { time: formatMinSec(e.restSec) })}
          </Text>
        </View>
        <DurationWheel
          valueSec={e.restSec}
          onChange={(v) => onChange({ restSec: v })}
          maxSec={MAX_REST_SEC}
          secondStep={REST_STEP_SEC}
          rows={3}
          accessibilityLabel={t('schedule.rest')}
        />
      </View>

      <View style={styles.actions}>
        <Button
          title=""
          symbol="chevron.up"
          variant="gray"
          size="medium"
          disabled={index === 0}
          accessibilityLabel={t('schedule.moveUp', { name })}
          onPress={() => onMove(-1)}
        />
        <Button
          title=""
          symbol="chevron.down"
          variant="gray"
          size="medium"
          disabled={index >= count - 1}
          accessibilityLabel={t('schedule.moveDown', { name })}
          onPress={() => onMove(1)}
        />
        <View style={styles.flex} />
        <Button
          title={t('schedule.removeShort')}
          symbol="trash"
          variant="gray"
          size="medium"
          destructive
          accessibilityLabel={t('schedule.remove', { name })}
          onPress={onRemove}
        />
      </View>
      <Button title={t('schedule.done')} onPress={onDone} />
    </View>
  );
}

const styles = StyleSheet.create({
  // Label above a full-width segment: "Nhiều nhất 12" does not fit beside the label at 375 px.
  repHead: { gap: spacing.sm, paddingTop: spacing.sm },
  sheet: { gap: spacing.md, paddingBottom: spacing.lg },
  card: { borderRadius: radii.inner, paddingVertical: spacing.md, gap: 6 },
  inset: { paddingHorizontal: spacing.lg },
  restCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg, marginVertical: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  flex: { flex: 1 },
  block: { gap: spacing.xs },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, paddingHorizontal: spacing.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
