import { health, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useHrMax, useLatestWeightKg, useLogCardio } from '@/features/health/cardio';
import { cardioErrorKind, type CardioErrorKind } from '@/features/health/cardioErrors';
import {
  CARDIO_LIMITS,
  defaultStartMin,
  parseNumberInput,
  validateCardioForm,
  type CardioField,
  type CardioFormError,
} from '@/features/health/cardioForm';
import { paceParts, sessionDate } from '@/features/health/cardioFormat';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { Button, Card, Chip, GroupedList, ListRow, Screen, Stepper, Text, TextField, haptics, spacing, useTheme } from '@/ui';

const QUICK_DURATIONS = [15, 20, 30, 45, 60] as const;
const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const START_STEP = 15;
const REPORT_ROUTE = '/health/cardio' as Href;

/** Ghi buổi cardio: activity, date + start, duration (required) and optional details. */
export default function CardioLogScreen() {
  const { t } = useTranslation(['health', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const weight = useLatestWeightKg();
  const { hrMax } = useHrMax();
  const logCardio = useLogCardio();

  const [activity, setActivity] = useState<health.CardioActivity>('run');
  const [dayOffset, setDayOffset] = useState(0);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [duration, setDuration] = useState('');
  const [distance, setDistance] = useState('');
  const [avgHr, setAvgHr] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [kcal, setKcal] = useState('');
  const [rpe, setRpe] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<Partial<Record<CardioField, CardioFormError>>>({});
  const [submitError, setSubmitError] = useState<CardioErrorKind | 'invalid' | null>(null);

  const date = time.addDays(today, dayOffset);
  const durationNum = parseNumberInput(duration);
  const validDuration = durationNum != null && durationNum > 0 && Number.isFinite(durationNum) ? durationNum : null;
  const start = startMin ?? defaultStartMin(localNowMin(), validDuration, dayOffset === 0);

  // Live previews (validation happens on save).
  const distanceKm = parseNumberInput(distance);
  const distanceM = distanceKm != null && distanceKm > 0 && Number.isFinite(distanceKm) ? distanceKm * 1000 : null;
  const speed = validDuration ? health.speedKmh(validDuration, distanceM) : null;
  const pace = validDuration ? health.paceMinPerKm(validDuration, distanceM) : null;
  const met = health.estimateMet(activity, speed);
  const kcalEstimate = validDuration
    ? health.estimateCardioKcal({ met, weightKg: weight.data ?? null, durationMin: validDuration })
    : null;
  const avgHrNum = parseNumberInput(avgHr);
  const zone =
    avgHrNum != null && avgHrNum >= CARDIO_LIMITS.hr.min && avgHrNum <= CARDIO_LIMITS.hr.max
      ? health.hrZoneFor(avgHrNum, hrMax.bpm)
      : null;

  const clearError = (field: CardioField) => {
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
    if (submitError) setSubmitError(null);
  };
  const errorText = (field: CardioField) => {
    const code = errors[field];
    return code ? t(`health:cardioLog.errors.${code}`) : undefined;
  };

  const dayLabel = (offset: number) =>
    offset === 0
      ? t('health:cardioLog.today')
      : offset === -1
        ? t('health:cardioLog.yesterday')
        : sessionDate(time.addDays(today, offset), f);

  const messageFor = (kind: CardioErrorKind | 'invalid') =>
    kind === 'invalid'
      ? t('health:cardioLog.invalid')
      : kind === 'server_outdated'
        ? t('health:cardioLog.serverOutdated')
        : kind === 'not_signed_in'
          ? t('health:cardioLog.notSignedIn')
          : t('health:cardioLog.saveError');

  const fail = (kind: CardioErrorKind | 'invalid') => {
    setSubmitError(kind);
    haptics.error();
    // VoiceOver does not read live regions on iOS: announce the reason explicitly.
    AccessibilityInfo.announceForAccessibility(messageFor(kind));
  };

  const save = () => {
    const result = validateCardioForm(
      { activity, date, startMin: start, duration, distance, avgHr, maxHr, kcal, rpe, note },
      { now: new Date(), today, timeZone: deviceTimeZone() },
    );
    if (!result.ok) {
      setErrors(result.errors);
      fail('invalid');
      return;
    }
    setErrors({});
    setSubmitError(null);
    logCardio.mutate(result.entry, {
      onSuccess: () => {
        haptics.success();
        if (router.canGoBack()) router.back();
        else router.replace(REPORT_ROUTE);
      },
      onError: (e) => fail(cardioErrorKind(e)),
    });
  };

  const submitMessage = submitError ? messageFor(submitError) : null;

  return (
    <>
      <BackHeader />
      <Screen
        title={t('health:cardioLog.title')}
        scrollProps={{ keyboardShouldPersistTaps: 'handled', automaticallyAdjustKeyboardInsets: true, keyboardDismissMode: 'interactive' }}>
        {!user ? (
          <Text variant="footnote" color="secondary">
            {t('health:cardioLog.notSignedIn')}
          </Text>
        ) : null}

        <View style={styles.section}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('health:cardioLog.activity')}
          </Text>
          <View style={styles.chips}>
            {health.CARDIO_ACTIVITIES.map((a) => (
              <Chip key={a} label={t(`health:activity.${a}`)} selected={activity === a} onPress={() => setActivity(a)} />
            ))}
          </View>
        </View>

        <GroupedList header={t('health:cardioLog.when')} footer={errorText('startMin') ?? errorText('date')}>
          <ListRow
            title={t('health:cardioLog.date')}
            trailing={
              <Stepper
                value={dayOffset}
                onChange={(v) => {
                  setDayOffset(v);
                  clearError('date');
                  clearError('startMin');
                }}
                min={-CARDIO_LIMITS.daysBack}
                max={0}
                format={dayLabel}
                accessibilityLabel={t('health:cardioLog.date')}
                decrementLabel={t('health:cardioLog.prevDay')}
                incrementLabel={t('health:cardioLog.nextDay')}
              />
            }
          />
          <ListRow
            title={t('health:cardioLog.start')}
            trailing={
              <Stepper
                value={start}
                onChange={(v) => {
                  setStartMin(((v % 1440) + 1440) % 1440);
                  clearError('startMin');
                }}
                step={START_STEP}
                format={(v) => time.formatTimeOfDay(v)}
                accessibilityLabel={t('health:cardioLog.start')}
                decrementLabel={t('health:log.earlier')}
                incrementLabel={t('health:log.later')}
              />
            }
          />
        </GroupedList>

        <View style={styles.section}>
          <TextField
            label={t('health:cardioLog.duration')}
            placeholder={t('health:cardioLog.durationPlaceholder')}
            value={duration}
            onChangeText={(v) => {
              setDuration(v);
              clearError('duration');
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={4}
            numeric
            error={!!errors.duration}
            message={errorText('duration')}
          />
          <View style={styles.chips}>
            {QUICK_DURATIONS.map((m) => (
              <Chip
                key={m}
                label={t('health:cardioLog.quickDuration', { value: m })}
                selected={durationNum === m}
                onPress={() => {
                  setDuration(String(m));
                  clearError('duration');
                }}
              />
            ))}
          </View>
        </View>

        <Card style={{ gap: spacing.md }}>
          <Text variant="headline" accessibilityRole="header">
            {t('health:cardioLog.details')}
          </Text>
          <TextField
            label={t('health:cardioLog.distance')}
            placeholder={t('health:cardioLog.distancePlaceholder')}
            value={distance}
            onChangeText={(v) => {
              setDistance(v);
              clearError('distance');
            }}
            keyboardType="decimal-pad"
            inputMode="decimal"
            maxLength={6}
            error={!!errors.distance}
            message={
              errorText('distance') ??
              (speed != null && health.paceDisplay(activity) === 'speed'
                ? t('health:cardioLog.speedPreview', { value: f.num(speed, 1) })
                : pace != null
                  ? t('health:cardioLog.pacePreview', paceParts(pace))
                  : undefined)
            }
            style={{ backgroundColor: colors.surfaceNested }}
          />
          <View style={styles.pair}>
            <View style={styles.half}>
              <TextField
                label={t('health:cardioLog.avgHr')}
                placeholder={t('health:cardioLog.hrPlaceholder')}
                value={avgHr}
                onChangeText={(v) => {
                  setAvgHr(v);
                  clearError('avgHr');
                  clearError('maxHr');
                }}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={3}
                error={!!errors.avgHr}
                message={errorText('avgHr')}
                style={{ backgroundColor: colors.surfaceNested }}
              />
            </View>
            <View style={styles.half}>
              <TextField
                label={t('health:cardioLog.maxHr')}
                placeholder={t('health:cardioLog.hrPlaceholder')}
                value={maxHr}
                onChangeText={(v) => {
                  setMaxHr(v);
                  clearError('maxHr');
                }}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={3}
                error={!!errors.maxHr}
                message={errorText('maxHr')}
                style={{ backgroundColor: colors.surfaceNested }}
              />
            </View>
          </View>
          {zone ? (
            <Text variant="footnote" color="secondary">
              {t('health:cardioLog.zonePreview', {
                zone,
                name: t(`health:cardio.zones.name.z${zone}`),
                hrMax: hrMax.bpm,
              })}
            </Text>
          ) : null}
          <TextField
            label={t('health:cardioLog.kcal')}
            placeholder={kcalEstimate != null ? `≈ ${f.num(kcalEstimate)}` : undefined}
            value={kcal}
            onChangeText={(v) => {
              setKcal(v);
              clearError('kcal');
            }}
            keyboardType="number-pad"
            inputMode="numeric"
            maxLength={4}
            error={!!errors.kcal}
            message={
              errorText('kcal') ??
              (kcalEstimate != null && weight.data != null
                ? t('health:cardioLog.kcalEstimate', {
                    value: f.num(kcalEstimate),
                    met: f.num(met, 1),
                    kg: f.num(weight.data, 1),
                  })
                : weight.data == null
                  ? t('health:cardioLog.kcalNoWeight')
                  : undefined)
            }
            style={{ backgroundColor: colors.surfaceNested }}
          />
          <View style={{ gap: spacing.sm }}>
            <Text variant="footnote" color="secondary" accessibilityRole="header">
              {t('health:cardioLog.rpe')}
            </Text>
            <View style={styles.chips}>
              {RPE_VALUES.map((n) => (
                <Chip
                  key={n}
                  label={String(n)}
                  selected={rpe === n}
                  onPress={() => setRpe((cur) => (cur === n ? null : n))}
                  style={styles.rpeChip}
                />
              ))}
            </View>
            <Text variant="caption" color="secondary">
              {t('health:cardioLog.rpeHint')}
            </Text>
          </View>
          <TextField
            label={t('health:cardioLog.note')}
            placeholder={t('health:cardioLog.notePlaceholder')}
            value={note}
            onChangeText={(v) => {
              setNote(v);
              clearError('note');
            }}
            multiline
            maxLength={CARDIO_LIMITS.noteMax}
            error={!!errors.note}
            message={errorText('note')}
            style={[styles.note, { backgroundColor: colors.surfaceNested }]}
          />
        </Card>

        {submitMessage ? (
          <Text variant="footnote" color="destructive" accessibilityLiveRegion="assertive" accessibilityRole="alert">
            {submitMessage}
          </Text>
        ) : null}
        <Button title={t('health:cardioLog.save')} loading={logCardio.isPending} disabled={!user} onPress={save} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  rpeChip: { minWidth: 44, justifyContent: 'center' },
  note: { minHeight: 88, textAlignVertical: 'top' },
});
