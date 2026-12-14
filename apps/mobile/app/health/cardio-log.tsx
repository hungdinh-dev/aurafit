import { health, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { localNowMin, localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { EnergyEstimateCard } from '@/features/energy/components/EnergyEstimateCard';
import { EnergyFootnote } from '@/features/energy/components/EnergyFootnote';
import { SessionImpactCard } from '@/features/energy/components/SessionImpactCard';
import { sessionImpact } from '@/features/energy/impact';
import { useActivityBonusSetting } from '@/features/energy/useActivityBonusSetting';
import { useDayEnergy } from '@/features/energy/useDayEnergy';
import { useEnergyBody } from '@/features/energy/useEnergyBody';
import { useHrMax, useLogCardio } from '@/features/health/cardio';
import { cardioErrorKind, type CardioErrorKind } from '@/features/health/cardioErrors';
import {
  CARDIO_LIMITS,
  defaultStartMin,
  parseNumberInput,
  validateCardioForm,
  type CardioField,
  type CardioFormError,
} from '@/features/health/cardioForm';
import { approxKcal } from '@/features/health/cardioEstimate';
import { paceParts, sessionDate } from '@/features/health/cardioFormat';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Button,
  Card,
  Chip,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  Stepper,
  Text,
  TextField,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

const QUICK_DURATIONS = [15, 20, 30, 45, 60] as const;
const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const START_STEP = 15;
const REPORT_ROUTE = '/health/cardio' as Href;

/**
 * Ghi buổi cardio: activity, date + start, duration (required) and optional details. Live net kcal
 * with range and source (HLT-08 FR-1) and what the session adds to its day (FR-4).
 */
export default function CardioLogScreen() {
  const { t } = useTranslation(['health', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const { hrMax } = useHrMax();
  const { body } = useEnergyBody();
  const bonusSetting = useActivityBonusSetting();
  const logCardio = useLogCardio();

  const [activity, setActivity] = useState<health.CardioActivity>('run');
  const [dayOffset, setDayOffset] = useState(0);
  const [startMin, setStartMin] = useState<number | null>(null);
  const [duration, setDuration] = useState('');
  const [distance, setDistance] = useState('');
  const [incline, setIncline] = useState('');
  const [avgHr, setAvgHr] = useState('');
  const [maxHr, setMaxHr] = useState('');
  const [watchOn, setWatchOn] = useState(false);
  const [kcal, setKcal] = useState('');
  const [kcalKind, setKcalKind] = useState<health.DeviceKcalKind>('active');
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
  const onFoot = activity === 'walk' || activity === 'run';
  const inclineNum = onFoot ? parseNumberInput(incline) : null;
  const inclinePct =
    inclineNum != null && Number.isFinite(inclineNum) && inclineNum > 0 && inclineNum <= CARDIO_LIMITS.inclinePct.max ? inclineNum : null;
  const pace = validDuration ? health.paceMinPerKm(validDuration, distanceM) : null;
  const avgHrNum = parseNumberInput(avgHr);
  const validAvgHr = avgHrNum != null && avgHrNum >= CARDIO_LIMITS.hr.min && avgHrNum <= CARDIO_LIMITS.hr.max ? avgHrNum : null;
  const zone = validAvgHr != null ? health.hrZoneFor(validAvgHr, hrMax.bpm) : null;

  // Net kcal (HLT-08 BR-1 → BR-3): device number → speed → heart rate → MET table, minus resting burn.
  const kcalNum = watchOn ? parseNumberInput(kcal) : null;
  const deviceKcal =
    kcalNum != null && kcalNum >= CARDIO_LIMITS.kcal.min && kcalNum <= CARDIO_LIMITS.kcal.max ? kcalNum : null;
  const estimateDuration = validDuration != null && validDuration <= CARDIO_LIMITS.durationMin.max ? validDuration : null;
  const bmrKcal = body.bmrKcal != null && body.bmrKcal > 0 ? body.bmrKcal : null;
  const energy =
    estimateDuration != null && bmrKcal != null
      ? health.cardioSessionEnergy(
          { activity, durationMin: estimateDuration, distanceM, inclinePct, avgHr: validAvgHr, kcal: deviceKcal, kcalKind },
          { weightKg: body.weightKg, bmrKcal, age: body.age, restHr: body.restHr, hrMax: hrMax.bpm },
        )
      : null;
  const missing = energy ? null : estimateDuration == null ? 'duration' : 'body';

  // What the session adds to its day (FR-4).
  const dayEnergy = useDayEnergy(date);
  const impact =
    energy && estimateDuration != null && dayEnergy.row
      ? sessionImpact({
          row: dayEnergy.row,
          daySessions: dayEnergy.sessions,
          session: { startMin: start, endMin: Math.min(1440, start + estimateDuration), netKcal: energy.netKcal },
          enabled: bonusSetting.enabled,
        })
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
      { activity, date, startMin: start, duration, distance, incline, avgHr, maxHr, kcal: watchOn ? kcal : '', kcalKind, rpe, note },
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
        AccessibilityInfo.announceForAccessibility(
          energy
            ? t('health:cardioEstimate.saved', {
                activity: t(`health:activity.${activity}`).toLocaleLowerCase(f.locale),
                kcal: f.num(approxKcal(energy.netKcal)),
              })
            : t('health:cardioLog.saved'),
        );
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
        <Text variant="subheadline" color="secondary" style={styles.subtitle}>
          {t('health:cardioEstimate.subtitle')}
        </Text>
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
          {onFoot ? (
            <TextField
              label={t('health:cardioLog.incline')}
              placeholder={t('health:cardioLog.inclinePlaceholder')}
              value={incline}
              onChangeText={(v) => {
                setIncline(v);
                clearError('incline');
              }}
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={4}
              error={!!errors.incline}
              message={errorText('incline') ?? (inclinePct != null ? t('health:cardioLog.inclineHint') : undefined)}
              style={{ backgroundColor: colors.surfaceNested }}
            />
          ) : null}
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
          <Text variant="caption" color="secondary">
            {body.restHr != null
              ? t('health:energy.hrHint', { rest: f.num(body.restHr), max: f.num(hrMax.bpm) })
              : t('health:energy.hrHintNoRest', { max: f.num(hrMax.bpm) })}
          </Text>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text variant="body">{t('health:energy.watch.toggle')}</Text>
              <Text variant="caption" color="secondary">
                {t('health:energy.watch.toggleHint')}
              </Text>
            </View>
            <ThemedSwitch
              value={watchOn}
              onValueChange={(v) => {
                setWatchOn(v);
                clearError('kcal');
              }}
              accessibilityLabel={t('health:energy.watch.toggle')}
            />
          </View>
          {watchOn ? (
            <>
              <TextField
                label={t('health:energy.watch.kcal')}
                placeholder={t('health:energy.watch.kcalPlaceholder')}
                value={kcal}
                onChangeText={(v) => {
                  setKcal(v);
                  clearError('kcal');
                }}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={4}
                numeric
                error={!!errors.kcal}
                message={errorText('kcal')}
                style={{ backgroundColor: colors.surfaceNested }}
              />
              <SegmentedControl
                options={[
                  { value: 'active', label: t('health:energy.watch.active') },
                  { value: 'total', label: t('health:energy.watch.total') },
                ]}
                value={kcalKind}
                onChange={setKcalKind}
                accessibilityLabel={t('health:energy.watch.kind')}
              />
              <Text variant="caption" color="secondary">
                {kcalKind === 'total' ? t('health:energy.watch.totalHint') : t('health:energy.watch.activeHint')}
              </Text>
            </>
          ) : null}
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

        <EnergyEstimateCard
          energy={energy}
          missing={missing}
          activity={activity}
          kcalKind={kcalKind}
          distanceM={distanceM}
          avgHr={validAvgHr}
          restHr={body.restHr}
          durationMin={estimateDuration}
          weightKg={body.weightKg}
          bmrKcal={bmrKcal}
        />
        {impact ? (
          <SessionImpactCard impact={impact} enabled={bonusSetting.enabled} dayLabel={sessionDate(date, f)} />
        ) : null}
        <EnergyFootnote showLink={!impact} />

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
  // Sits right under the large title (Screen's 20-pt gap would detach it).
  subtitle: { marginTop: -spacing.md },
  caption: { paddingHorizontal: spacing.lg },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.md },
  half: { flex: 1 },
  rpeChip: { minWidth: 44, justifyContent: 'center' },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  switchText: { flex: 1, gap: spacing.xxs },
  note: { minHeight: 88, textAlignVertical: 'top' },
});
