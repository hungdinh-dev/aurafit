import { workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { useExerciseHistory, usePersonalBests } from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { EmptyCard, PushedHeader } from '@/features/workout/components/common';
import { stepSize } from '@/features/workout/components/LoadStepper';
import { formatClock } from '@/features/workout/format';
import { lastTimeSet, rulerLoads } from '@/features/workout/loadRuler';
import { REST_MAX_SEC, REST_MIN_SEC, REST_STEP_SEC } from '@/features/workout/restTimer';
import { loadSpecOf, swapExercise } from '@/features/workout/sessionLogic';
import { useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useSetActions } from '@/features/workout/useWorkoutActions';
import { useGoBack } from '@/lib/useGoBack';
import {
  Button,
  Card,
  Chip,
  DurationWheel,
  GlassButton,
  RepStrip,
  RulerPicker,
  Screen,
  Text,
  spacing,
  type RulerMark,
} from '@/ui';

const RIR_OPTIONS = [0, 1, 2, 3, 4] as const;
const MAX_REPS = 100;

/**
 * Ghi set – board 31b (UI-04): load ruler with last time / best markers, rep strip with the target
 * band, RIR 0–4+ (WRK-14), rest wheel, machine busy (WRK-17).
 */
export default function WorkoutSetScreen() {
  const params = useLocalSearchParams<{ exercise: string; set: string }>();
  const exIndex = Number(params.exercise ?? 0);
  const setIndex = Number(params.set ?? 0);
  const { t } = useTranslation(['workout', 'common']);
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const active = useWorkoutStore((s) => s.active);
  // Reloaded here: back means the running session, which only the store knows.
  const sessionPage = active ? (`/workout/${encodeURIComponent(active.id)}` as Href) : undefined;
  const goBack = useGoBack(sessionPage);
  const updateExercise = useWorkoutStore((s) => s.updateExercise);
  const ex = active?.exercises[exIndex];
  const draft = ex?.sets[setIndex];
  const actions = useSetActions();
  const history = useExerciseHistory(ex?.slug);
  const bests = usePersonalBests(ex?.slug);

  const [loadKg, setLoadKg] = useState<number | null>(draft?.loadKg ?? null);
  const [reps, setReps] = useState(draft?.reps ?? ex?.repMax ?? 8);
  const [rir, setRir] = useState<number | null>(draft?.rir ?? null);
  const [restSec, setRestSec] = useState(ex?.restSec ?? 90);
  const [slugSeen, setSlugSeen] = useState(ex?.slug);

  // Reset the load when the exercise is swapped (machine busy ↔ main).
  if (ex && ex.slug !== slugSeen) {
    setSlugSeen(ex.slug);
    setLoadKg(ex.sets[setIndex]?.loadKg ?? null);
  }

  if (!active || !ex || !draft) {
    return (
      <Screen title={t('workout:set.title')}>
        <PushedHeader parent={sessionPage} />
        <EmptyCard symbol="figure.strengthtraining.traditional" body={t('workout:session.notFound')} />
      </Screen>
    );
  }

  const info = workout.requireExercise(ex.slug);
  const local = names.exerciseLocal(ex.slug);
  const spec = loadSpecOf(ex.slug, active.inventory);
  const isBackup = ex.slug !== ex.mainSlug;
  const backup = isBackup
    ? ex.mainSlug
    : (ex.backupSlug ??
      workout.pickBackup(ex.slug, {
        availableEquipment: undefined,
        excludeSlugs: active.exercises.map((e) => e.slug),
      }));
  const step = loadKg !== null ? stepSize(loadKg, spec) : null;
  const effectiveLoad = loadKg !== null ? loadKg + (draft.addedLoadKg ?? 0) : draft.addedLoadKg;
  const isLast = ex.sets.every((s, i) => i === setIndex || s.done);
  const preview = workout.autoregulate({
    set: { loadKg: effectiveLoad ?? null, reps, rir },
    repMin: ex.repMin,
    repMax: ex.repMax,
    targetRir: ex.targetRir,
    loadSpec: spec,
    isLastSet: isLast,
  });
  const feedbackKey =
    preview.action === 'hold'
      ? 'hold'
      : preview.suggestedLoadKg === null
        ? preview.action === 'increase'
          ? 'increaseNoLoad'
          : 'decreaseNoLoad'
        : `${preview.action}${preview.scope === 'next_session' ? 'Session' : ''}`;
  const feedback = t(`workout:set.feedback.${feedbackKey}` as 'workout:set.feedback.hold', {
    kg: fmt.kg(preview.suggestedLoadKg),
  });
  const defaultRest = workout.defaultRest(info.mechanic, { repMax: ex.repMax }).restSec;

  // Ruler markers: last time (same set number of the previous session) and the personal best load.
  const lastSet = lastTimeSet(history.data?.entries, active.id, setIndex);
  const bestKg = bests.data?.max_load ?? null;
  const marks: RulerMark[] = [];
  if (lastSet) {
    marks.push({
      value: lastSet.loadKg,
      kind: 'last',
      label:
        lastSet.reps != null
          ? t('workout:picker.last', { kg: fmt.num(lastSet.loadKg), reps: lastSet.reps })
          : t('workout:picker.lastKg', { kg: fmt.num(lastSet.loadKg) }),
    });
  }
  if (bestKg !== null && bestKg > 0) {
    marks.push({ value: bestKg, kind: 'best', label: t('workout:picker.best', { kg: fmt.num(bestKg) }) });
  }
  const loads = rulerLoads(spec, loadKg, bestKg);
  const hasRuler = loadKg !== null && spec.kind !== 'bodyweight' && loads.length > 0;

  const toggleBusy = () => {
    if (!backup) return;
    updateExercise(exIndex, (e) => swapExercise(e, backup, active.inventory));
  };

  const done = () => {
    actions.complete(exIndex, setIndex, { loadKg, reps, rir }, restSec);
    goBack();
  };

  const cta =
    loadKg !== null
      ? t('workout:picker.doneCta', { kg: fmt.num(loadKg), reps, rest: formatClock(restSec) })
      : t('workout:picker.doneCtaNoLoad', { reps, rest: formatClock(restSec) });

  return (
    <Screen
      title={names.exerciseEn(ex.slug)}
      eyebrow={t('workout:set.position', {
        exercise: exIndex + 1,
        exercises: active.exercises.length,
        set: setIndex + 1,
        sets: ex.sets.length,
      })}>
      <PushedHeader
        parent={sessionPage}
        headerRight={
          backup
            ? () => (
                <GlassButton
                  symbol={isBackup ? 'arrow.uturn.backward' : 'exclamationmark.circle'}
                  label={isBackup ? t('workout:set.busyBack') : t('workout:set.busy')}
                  accessibilityLabel={isBackup ? t('workout:set.busyBack') : t('workout:set.busy')}
                  onPress={toggleBusy}
                />
              )
            : undefined
        }
      />
      <Text variant="subheadline" color="secondary">
        {local ? `${local}\n` : ''}
        {t('workout:set.target', {
          equipment: names.equipment(info.equipment),
          min: ex.repMin,
          max: ex.repMax,
          rir: ex.targetRir ?? workout.DEFAULT_TARGET_RIR,
        })}
      </Text>
      {isBackup ? (
        <Card level="nested" padding={12}>
          <Text variant="footnote" color="tint">
            {t('workout:set.backupNote', {
              sets: ex.sets.length,
              min: ex.repMin,
              max: ex.repMax,
              rir: ex.targetRir ?? workout.DEFAULT_TARGET_RIR,
            })}
          </Text>
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        {hasRuler ? (
          <Card padding={0} style={{ paddingTop: spacing.lg, paddingBottom: spacing.md }}>
            <RulerPicker
              value={loadKg}
              onChange={setLoadKg}
              values={loads}
              step={step ?? 1}
              min={loads[0] ?? 0}
              max={loads[loads.length - 1] ?? 0}
              marks={marks}
              format={(v) => fmt.num(v)}
              label={t('workout:set.load')}
              unit={t('workout:picker.kgUnit')}
              hint={step ? t('workout:picker.stepHint', { step: fmt.kg(step) }) : undefined}
            />
          </Card>
        ) : (
          <Card style={{ gap: spacing.sm }}>
            <Text variant="footnote" color="secondary">
              {t('workout:set.load')}
            </Text>
            <Text variant="metricLarge" align="center">
              {t('workout:set.noLoad')}
            </Text>
          </Card>
        )}

        <Card padding={0} style={{ paddingTop: spacing.lg, paddingBottom: spacing.md, gap: 6 }}>
          <View className="flex-row items-baseline justify-between" style={{ paddingHorizontal: spacing.lg, gap: spacing.sm }}>
            <Text variant="footnote" color="secondary">
              {t('workout:set.reps')}
            </Text>
            <Text variant="caption" color="tint" style={{ flexShrink: 1, textAlign: 'right' }}>
              {t('workout:picker.repTarget', { min: ex.repMin, max: ex.repMax })}
            </Text>
          </View>
          <RepStrip
            value={reps}
            onChange={setReps}
            min={0}
            max={MAX_REPS}
            targetMin={ex.repMin}
            targetMax={ex.repMax}
            last={lastSet?.reps ?? null}
            accessibilityLabel={t('workout:set.reps')}
          />
        </Card>

        <Pressable
          accessibilityRole="button"
          onPress={() =>
            router.push({ pathname: '/workout/special-load', params: { exercise: String(exIndex), set: String(setIndex) } })
          }
          style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: spacing.xs }}>
          <Text variant="subheadline" color="tint">
            {t('workout:set.special')} ›
          </Text>
        </Pressable>
      </View>

      <View style={{ gap: spacing.sm }}>
        <Text variant="footnote" color="secondary">
          {t('workout:set.rirQuestion')}
        </Text>
        <View className="flex-row" style={{ gap: spacing.sm }}>
          {RIR_OPTIONS.map((value) => (
            <Chip
              key={value}
              label={value === 4 ? '4+' : String(value)}
              selected={rir === value}
              onPress={() => setRir(rir === value ? null : value)}
              style={{ flex: 1, justifyContent: 'center', minHeight: 44 }}
            />
          ))}
        </View>
        {rir !== null ? (
          <Text variant="footnote" color="secondary">
            {t(`workout:set.rirDesc.${rir}` as 'workout:set.rirDesc.0')}
          </Text>
        ) : null}
        <Card level="nested" padding={12}>
          <Text variant="footnote" color={preview.action === 'hold' ? 'tint' : 'warning'}>
            {feedback}
          </Text>
        </Card>
      </View>

      <Card padding={12} style={{ paddingHorizontal: spacing.lg }}>
        <View className="flex-row items-center" style={{ gap: spacing.md }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="headline">{t('workout:set.rest')}</Text>
            <Text variant="footnote" color="secondary">
              {t('workout:set.restDefault', {
                kind: t(`workout:set.kind.${info.mechanic}`),
                time: formatClock(defaultRest),
              })}
            </Text>
          </View>
          <DurationWheel
            valueSec={restSec}
            onChange={setRestSec}
            minSec={REST_MIN_SEC}
            maxSec={REST_MAX_SEC}
            secondStep={REST_STEP_SEC}
            rows={3}
            accessibilityLabel={t('workout:set.rest')}
          />
        </View>
      </Card>

      <Button title={cta} symbol="checkmark" onPress={done} />
    </Screen>
  );
}
