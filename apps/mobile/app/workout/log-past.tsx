import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import {
  todayLocal,
  useActiveProgram,
  useCanSync,
  useGymProfile,
  useLogPastWorkout,
  useTrainingSets,
  useWorkoutSessions,
  type PastSetInput,
} from '@/features/workout/api';
import { useCatalogNames } from '@/features/workout/catalog';
import { PreviewNote, PushedHeader } from '@/features/workout/components/common';
import {
  ClosedDayNote,
  DateChips,
  LoggedLaterCard,
  OverlapNote,
  dayLabel,
} from '@/features/workout/components/PastLogParts';
import { formatNumber } from '@/features/workout/format';
import { MUSCLE_GROUPS, filterExercises } from '@/features/workout/library';
import {
  PAST_LOG_DEFAULT_DURATION,
  PAST_LOG_MAX_DURATION,
  PAST_LOG_MIN_DURATION,
  PAST_LOG_START_STEP,
  copySources,
  defaultLogDate,
  defaultStartMin,
  endClock,
  isBeforeCutoff,
  oldestLogDate,
  parseDecimal,
  sessionWindow,
  validatePastLog,
  type CopiedExercise,
  type PastLogError,
} from '@/features/workout/pastLog';
import { pickTodaySession } from '@/features/workout/plan';
import { NOTE_MAX_LENGTH, useWorkoutStore } from '@/features/workout/store';
import { useWorkoutFormat } from '@/features/workout/useFormat';
import { useLanguage, type Language } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import {
  BottomSheet,
  Button,
  Card,
  Chip,
  GlassButton,
  GroupedList,
  ListRow,
  MIN_TOUCH,
  Screen,
  SegmentedControl,
  Stepper,
  SymbolIcon,
  Text,
  TextField,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

const QUICK_DURATIONS = [30, 45, 60, 75, 90] as const;
const RPE_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;
const DURATION_STEP = 5;
const PICKER_LIMIT = 40;
const RECENT_DAYS = 35;

type SessionType = 'gym' | 'cardio';
type FillKey = `session:${string}` | 'plan' | 'empty';

interface FormSet {
  kg: string;
  reps: string;
  done: boolean;
}

interface FormExercise {
  key: string;
  slug: string;
  sets: FormSet[];
  /** "60 × 10 · 62,5 × 8" from the copied session, or null. */
  previous: string | null;
}

let rowSeq = 0;
const rowKey = (slug: string) => `${slug}-${(rowSeq++).toString(36)}`;

const setsText = (sets: CopiedExercise['sets'], language: Language) =>
  sets.map((s) => (s.loadKg && s.loadKg > 0 ? `${formatNumber(s.loadKg, language)} × ${s.reps}` : String(s.reps))).join(' · ');

function rowsFromCopied(exercises: readonly CopiedExercise[], language: Language): FormExercise[] {
  return exercises.map((e) => ({
    key: rowKey(e.slug),
    slug: e.slug,
    previous: setsText(e.sets, language),
    // Copied sets stay grey (not done) until the user confirms them.
    sets: e.sets.map((s) => ({ kg: s.loadKg && s.loadKg > 0 ? formatNumber(s.loadKg, language) : '', reps: String(s.reps), done: false })),
  }));
}

function rowsFromPlan(planned: readonly workout.PlannedExercise[]): FormExercise[] {
  return planned.map((p) => ({
    key: rowKey(p.exerciseSlug),
    slug: p.exerciseSlug,
    previous: null,
    sets: Array.from({ length: Math.max(1, p.sets) }, () => ({ kg: '', reps: '', done: false })),
  }));
}

/**
 * Ghi buổi đã tập (WRK-26 · PastWorkoutForm / PastWorkoutQuick mockups): a finished session logged
 * after the fact – day (today / yesterday / last 30 days), start, duration with the end time, sets
 * copied from an earlier session or the plan and confirmed one by one. `?mode=quick` keeps only
 * day, duration, RPE and muscle groups (sets later). `?date=YYYY-MM-DD` preselects the day (midnight
 * prompt). Cardio goes to the cardio log screen. Saved sessions carry the "Ghi bù" label.
 */
export default function LogPastWorkoutScreen() {
  const params = useLocalSearchParams<{ mode?: string; date?: string }>();
  const quick = params.mode === 'quick';
  const { t } = useTranslation(['workout', 'common']);
  const { colors } = useTheme();
  const [language] = useLanguage();
  const names = useCatalogNames();
  const fmt = useWorkoutFormat();
  const canSync = useCanSync();
  const zone = deviceTimeZone();
  const [openedAt] = useState(() => new Date());
  const today = todayLocal(openedAt);
  const nowMin = time.localMinutesOfDay(openedAt, zone);
  const night = isBeforeCutoff(openedAt, zone);

  const paramDate =
    params.date && time.isValidLocalDate(params.date) && params.date <= today && params.date >= oldestLogDate(today) ? params.date : null;
  const [date, setDate] = useState<time.LocalDate>(paramDate ?? defaultLogDate(openedAt, zone));
  const [duration, setDuration] = useState(PAST_LOG_DEFAULT_DURATION);
  const [startPick, setStartPick] = useState<number | null>(null);
  const [type, setType] = useState<SessionType>('gym');
  const [fillPick, setFillPick] = useState<FillKey | null>(null);
  const [rowsEdit, setRowsEdit] = useState<FormExercise[] | null>(null);
  const [note, setNote] = useState('');
  const [rpe, setRpe] = useState<(typeof RPE_VALUES)[number] | null>(null);
  const [muscles, setMuscles] = useState<workout.MuscleGroupCode[]>([]);
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<PastLogError | 'save' | null>(null);

  const kind = useWorkoutStore((s) => s.profileKind);
  const gym = useGymProfile(kind);
  const program = useActiveProgram();
  const sessions = useWorkoutSessions(time.addDays(today, -RECENT_DAYS));
  const training = useTrainingSets(RECENT_DAYS);
  const save = useLogPastWorkout();

  const startMin = startPick ?? defaultStartMin(date, today, nowMin, duration);
  const slot = sessionWindow(date, startMin, duration, zone);
  const end = endClock(startMin, duration);

  // ---- "Điền nhanh từ": the plan's session for that day, recent sessions (same session first)
  const planned = useMemo(() => {
    if (!program.data) return null;
    const pick = pickTodaySession(program.data, date, sessions.data ?? []);
    return pick.session ?? pick.next;
  }, [program.data, date, sessions.data]);
  const sources = useMemo(
    () => copySources([...(sessions.data ?? [])].reverse(), training.sets, planned?.id ?? null),
    [sessions.data, training.sets, planned]
  );
  const plannedName = (id: string | null) => (id ? (program.data?.sessions.find((s) => s.id === id)?.name ?? null) : null);
  const fill: FillKey = fillPick ?? (sources[0] ? `session:${sources[0].id}` : planned ? 'plan' : 'empty');
  const rowsFor = (key: FillKey): FormExercise[] => {
    if (key === 'plan') return planned ? rowsFromPlan(planned.exercises) : [];
    if (key === 'empty') return [];
    const src = sources.find((s) => `session:${s.id}` === key);
    return src ? rowsFromCopied(src.exercises, language) : [];
  };
  const rows = rowsEdit ?? rowsFor(fill);
  const editRows = (fn: (list: FormExercise[]) => FormExercise[]) => setRowsEdit(fn(rows));
  const sourceSession = fill.startsWith('session:') ? sources.find((s) => `session:${s.id}` === fill) : undefined;

  const pickFill = (key: FillKey) => {
    haptics.selection();
    setFillPick(key);
    setRowsEdit(rowsFor(key));
  };

  // ---- sets
  const patchSet = (ri: number, si: number, patch: Partial<FormSet>) =>
    editRows((l) => l.map((r, i) => (i === ri ? { ...r, sets: r.sets.map((s, j) => (j === si ? { ...s, ...patch } : s)) } : r)));
  const removeSet = (ri: number, si: number) =>
    editRows((l) => l.flatMap((r, i) => (i !== ri ? [r] : r.sets.length > 1 ? [{ ...r, sets: r.sets.filter((_, j) => j !== si) }] : [])));
  const addSet = (ri: number) =>
    editRows((l) =>
      l.map((r, i) => {
        if (i !== ri) return r;
        const last = r.sets[r.sets.length - 1];
        return { ...r, sets: [...r.sets, { kg: last?.kg ?? '', reps: last?.reps ?? '', done: false }] };
      })
    );
  const confirmAll = (ri: number, done: boolean) =>
    editRows((l) => l.map((r, i) => (i === ri ? { ...r, sets: r.sets.map((s) => ({ ...s, done })) } : r)));
  const addExercise = (slug: string) => {
    haptics.success();
    editRows((l) => [...l, { key: rowKey(slug), slug, previous: null, sets: [{ kg: '', reps: '', done: false }] }]);
    setPicking(false);
    setQuery('');
  };

  const doneSets: PastSetInput[] = rows.flatMap((r) =>
    r.sets.flatMap((s) => {
      const reps = Math.round(parseDecimal(s.reps) ?? 0);
      if (!s.done || reps <= 0) return [];
      const kg = parseDecimal(s.kg);
      return [{ slug: r.slug, loadKg: kg && kg > 0 ? kg : null, reps }];
    })
  );
  const totalSets = rows.reduce((n, r) => n + r.sets.length, 0);
  const volume = doneSets.reduce((v, s) => v + (s.loadKg ?? 0) * s.reps, 0);

  const pickerList = useMemo(
    () => filterExercises({ group: 'all', equipment: 'all', query, favorites: [] }, (slug) => `${names.exerciseEn(slug)} ${names.exercise(slug)}`).slice(0, PICKER_LIMIT),
    [query, names]
  );

  // ---- save
  const submit = async () => {
    const invalid = validatePastLog({ date, startMin, durationMin: duration }, new Date(), zone);
    if (invalid) {
      haptics.error();
      setError(invalid);
      return;
    }
    setError(null);
    const muscleNote = quick && muscles.length ? t('pastLog.quick.musclesNote', { list: muscles.map((m) => names.group(m)).join(' · ') }) : '';
    const fullNote = [muscleNote, note.trim()].filter(Boolean).join('\n').slice(0, NOTE_MAX_LENGTH);
    try {
      const id = await save.mutateAsync({
        localDate: date,
        window: slot,
        plannedSessionId: quick ? null : fill === 'plan' ? (planned?.id ?? null) : (sourceSession?.plannedSessionId ?? null),
        equipmentProfileId: gym.profile.id,
        sessionRpe: quick ? rpe : null,
        note: fullNote || null,
        sets: quick ? [] : doneSets,
      });
      haptics.success();
      router.replace({ pathname: '/workout/summary/[sessionId]', params: { sessionId: id } });
    } catch {
      haptics.error();
      setError('save');
    }
  };

  const fillNote =
    rows.length === 0
      ? t('pastLog.fill.noteEmpty')
      : fill === 'plan'
        ? t('pastLog.fill.notePlan', { exercises: rows.length })
        : fill === 'empty'
          ? null
          : t('pastLog.fill.noteCopied', { exercises: rows.length, sets: totalSets, done: doneSets.length, total: totalSets });
  const errorText = error === 'save' ? t('pastLog.saveError') : error ? t(`pastLog.errors.${error}`) : null;
  const dateHint = night
    ? t('pastLog.date.hintNight', { time: time.formatTimeOfDay(nowMin), cutoff: time.formatTimeOfDay(time.CLOSE_DAY_HOUR * 60) })
    : t('pastLog.date.hint');
  const endText = end.nextDay
    ? t('pastLog.endNextDay', { time: time.formatTimeOfDay(end.min), day: dayLabel(time.addDays(date, 1), language) })
    : `${time.formatTimeOfDay(end.min)} · ${dayLabel(date, language)}`;

  const dateBlock = (
    <View style={styles.block}>
      <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
        {t('pastLog.date.label')}
      </Text>
      <DateChips
        value={date}
        today={today}
        onChange={(d) => {
          setDate(d);
          setError(null);
        }}
      />
      <Text variant="footnote" color="secondary" style={styles.caption}>
        {dateHint}
      </Text>
    </View>
  );

  const durationStepper = (
    <Stepper
      value={duration}
      onChange={(v) => {
        setDuration(v);
        setError(null);
      }}
      min={PAST_LOG_MIN_DURATION}
      max={PAST_LOG_MAX_DURATION}
      step={DURATION_STEP}
      format={(v) => t('pastLog.minutes', { value: v })}
      accessibilityLabel={t('pastLog.duration')}
      decrementLabel={t('pastLog.durationLess')}
      incrementLabel={t('pastLog.durationMore')}
    />
  );

  const saveBlock = (
    <View style={styles.block}>
      <ClosedDayNote dates={[date]} />
      {errorText ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite" style={styles.caption}>
          {errorText}
        </Text>
      ) : null}
      <Button
        title={quick ? t('pastLog.saveQuick') : t('pastLog.save')}
        symbol="checkmark"
        loading={save.isPending}
        disabled={!canSync}
        onPress={() => void submit()}
      />
    </View>
  );

  // ---------------------------------------------------------------------------------------------
  // Ghi nhanh
  if (quick) {
    return (
      <Screen title={t('pastLog.quickTitle')} eyebrow={t('pastLog.quickIntro')}>
        <PushedHeader />
        {!canSync ? <PreviewNote text={t('pastLog.preview')} /> : null}
        <LoggedLaterCard />
        {dateBlock}

        <View style={styles.block}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('pastLog.duration')}
          </Text>
          <Card style={styles.centered}>{durationStepper}</Card>
          <View accessibilityLabel={t('pastLog.durationPresets')} style={styles.chips}>
            {QUICK_DURATIONS.map((m) => (
              <Chip key={m} label={String(m)} selected={duration === m} onPress={() => setDuration(m)} />
            ))}
          </View>
        </View>

        <View style={styles.block}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('pastLog.quick.rpe')}
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={t('pastLog.quick.rpe')} style={styles.rpeGrid}>
            {RPE_VALUES.map((n) => {
              const on = rpe === n;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  aria-checked={on}
                  accessibilityLabel={t('summary.rpe.a11y', { value: n, desc: t(`summary.rpe.desc.${n}`) })}
                  onPress={() => {
                    haptics.selection();
                    setRpe(on ? null : n);
                  }}
                  style={({ pressed }) => [styles.rpe, { backgroundColor: on ? colors.tint : colors.fill, opacity: pressed ? 0.7 : 1 }]}>
                  <Text variant="headline" color={on ? 'onTint' : 'label'}>
                    {n}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="subheadline" color="secondary" style={styles.caption} accessibilityLiveRegion="polite">
            {rpe ? t('summary.rpe.value', { value: rpe, desc: t(`summary.rpe.desc.${rpe}`) }) : t('pastLog.quick.rpeNone')}
          </Text>
        </View>

        <View style={styles.block}>
          <View style={[styles.rowBetween, styles.caption]}>
            <Text variant="footnote" color="secondary" accessibilityRole="header">
              {t('pastLog.quick.muscles')}
            </Text>
            {muscles.length ? (
              <Text variant="footnote" color="secondary">
                {t('pastLog.quick.musclesCount', { count: muscles.length })}
              </Text>
            ) : null}
          </View>
          <View style={styles.chips}>
            {MUSCLE_GROUPS.map((g) => {
              const on = muscles.includes(g);
              return (
                <Chip
                  key={g}
                  label={names.group(g)}
                  selected={on}
                  onPress={() => setMuscles(on ? muscles.filter((m) => m !== g) : [...muscles, g])}
                />
              );
            })}
          </View>
        </View>

        <View style={[styles.notice, { backgroundColor: colors.surface }]}>
          <SymbolIcon name="checklist" size={18} color="secondary" />
          <View style={styles.flex}>
            <Text variant="subheadline" weight="600">
              {t('pastLog.quick.later')}
            </Text>
            <Text variant="footnote" color="secondary">
              {t('pastLog.quick.laterBody')}
            </Text>
          </View>
        </View>

        {saveBlock}
        <Button
          title={t('pastLog.quick.full')}
          variant="plain"
          size="medium"
          block
          onPress={() => router.setParams({ mode: 'full' })}
        />
      </Screen>
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Đầy đủ
  return (
    <>
      <Screen title={t('pastLog.title')}>
        <PushedHeader />
        {!canSync ? <PreviewNote text={t('pastLog.preview')} /> : null}
        <LoggedLaterCard />
        {dateBlock}

        <GroupedList>
          <ListRow
            title={t('pastLog.start')}
            trailing={
              <Stepper
                value={startMin}
                onChange={(v) => {
                  setStartPick(((v % time.MINUTES_PER_DAY) + time.MINUTES_PER_DAY) % time.MINUTES_PER_DAY);
                  setError(null);
                }}
                step={PAST_LOG_START_STEP}
                format={(v) => time.formatTimeOfDay(v)}
                accessibilityLabel={t('pastLog.start')}
                decrementLabel={t('pastLog.earlier')}
                incrementLabel={t('pastLog.later')}
              />
            }
          />
          <ListRow title={t('pastLog.duration')} trailing={durationStepper} />
          <ListRow title={t('pastLog.end')} value={endText} />
        </GroupedList>

        {canSync ? (
          <OverlapNote date={date} slot={slot} onStartAt={(m) => setStartPick(m)} />
        ) : null}

        <View style={styles.block}>
          <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
            {t('pastLog.type.label')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('pastLog.type.label')}
            options={[
              { value: 'gym', label: t('pastLog.type.gym') },
              { value: 'cardio', label: t('pastLog.type.cardio') },
            ]}
            value={type}
            onChange={(v) => setType(v as SessionType)}
          />
        </View>

        {type === 'cardio' ? (
          <Card style={styles.block}>
            <Text variant="subheadline" color="secondary">
              {t('pastLog.type.cardioBody')}
            </Text>
            <Button
              title={t('pastLog.type.cardioOpen')}
              symbol="heart.fill"
              variant="tinted"
              size="medium"
              block
              onPress={() => router.push('/health/cardio-log' as Href)}
            />
          </Card>
        ) : (
          <>
            <GroupedList header={t('pastLog.fill.label')}>
              {sources.map((s) => (
                <ListRow
                  key={s.id}
                  icon="clock.arrow.circlepath"
                  title={plannedName(s.plannedSessionId) ?? t('session.quickTitle')}
                  subtitle={t('pastLog.fill.recentSub', {
                    date: dayLabel(s.localDate, language),
                    exercises: s.exercises.length,
                    sets: s.setCount,
                  })}
                  trailing={fill === `session:${s.id}` ? <SymbolIcon name="checkmark" size={16} color="tint" /> : undefined}
                  onPress={() => pickFill(`session:${s.id}`)}
                />
              ))}
              {planned ? (
                <ListRow
                  icon="checklist"
                  title={t('pastLog.fill.plan', { name: planned.name })}
                  subtitle={t('pastLog.fill.planSub', { exercises: planned.exercises.length })}
                  trailing={fill === 'plan' ? <SymbolIcon name="checkmark" size={16} color="tint" /> : undefined}
                  onPress={() => pickFill('plan')}
                />
              ) : null}
              <ListRow
                icon="plus"
                title={t('pastLog.fill.empty')}
                subtitle={t('pastLog.fill.emptySub')}
                trailing={fill === 'empty' ? <SymbolIcon name="checkmark" size={16} color="tint" /> : undefined}
                onPress={() => pickFill('empty')}
              />
            </GroupedList>

            {fillNote ? (
              <Text variant="footnote" color="secondary" style={styles.caption} accessibilityLiveRegion="polite">
                {fillNote}
              </Text>
            ) : null}

            {rows.map((r, ri) => (
              <ExerciseCard
                key={r.key}
                row={r}
                name={names.exerciseEn(r.slug)}
                local={names.exerciseLocal(r.slug)}
                onPatch={(si, patch) => patchSet(ri, si, patch)}
                onRemoveSet={(si) => removeSet(ri, si)}
                onAddSet={() => addSet(ri)}
                onConfirmAll={(done) => confirmAll(ri, done)}
                onRemove={() => editRows((l) => l.filter((_, i) => i !== ri))}
              />
            ))}

            <Button
              title={t('pastLog.exercise.addExercise')}
              symbol="plus"
              variant="gray"
              size="medium"
              block
              onPress={() => setPicking(true)}
            />

            <TextField
              label={t('pastLog.note.label')}
              placeholder={t('pastLog.note.placeholder')}
              value={note}
              onChangeText={setNote}
              multiline
              maxLength={NOTE_MAX_LENGTH}
              style={styles.note}
            />

            {doneSets.length > 0 ? (
              <Text variant="footnote" color="secondary" style={styles.caption}>
                {t('pastLog.totals', { sets: doneSets.length, volume: fmt.kg(Math.round(volume)) })}
              </Text>
            ) : null}

            {saveBlock}
          </>
        )}
      </Screen>

      <BottomSheet
        visible={picking}
        onClose={() => setPicking(false)}
        title={t('pastLog.picker.title')}
        maxHeight={0.86}
        headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={() => setPicking(false)} />}>
        <View style={styles.block}>
          <TextField
            value={query}
            onChangeText={setQuery}
            placeholder={t('pastLog.picker.search')}
            accessibilityLabel={t('pastLog.picker.search')}
            autoCorrect={false}
            returnKeyType="search"
          />
          {pickerList.length === 0 ? (
            <Text variant="footnote" color="secondary" align="center">
              {t('pastLog.picker.empty')}
            </Text>
          ) : (
            <GroupedList>
              {pickerList.map((e) => (
                <ListRow key={e.slug} title={names.exerciseEn(e.slug)} subtitle={names.exerciseSub(e.slug, names.group(e.groupCode))} onPress={() => addExercise(e.slug)} />
              ))}
            </GroupedList>
          )}
        </View>
      </BottomSheet>
    </>
  );
}

/** One exercise of the form: copied line, sets (kg × reps, done, remove), add set, confirm all. */
function ExerciseCard({
  row,
  name,
  local,
  onPatch,
  onRemoveSet,
  onAddSet,
  onConfirmAll,
  onRemove,
}: {
  row: FormExercise;
  /** English name (main), local name below it. */
  name: string;
  local: string | null;
  onPatch: (setIndex: number, patch: Partial<FormSet>) => void;
  onRemoveSet: (setIndex: number) => void;
  onAddSet: () => void;
  onConfirmAll: (done: boolean) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const allDone = row.sets.every((s) => s.done);
  return (
    <Card style={styles.exercise}>
      <View style={styles.rowBetween}>
        <View style={[styles.flex, { gap: 2 }]}>
          <Text variant="headline" numberOfLines={2}>
            {name}
          </Text>
          {local ? (
            <Text variant="footnote" color="secondary" numberOfLines={2}>
              {local}
            </Text>
          ) : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={allDone ? t('pastLog.exercise.unconfirmA11y', { name }) : t('pastLog.exercise.confirmAllA11y', { name })}
          onPress={() => {
            haptics.selection();
            onConfirmAll(!allDone);
          }}
          style={({ pressed }) => [
            styles.confirm,
            { backgroundColor: allDone ? colors.tintSoft : colors.fill, opacity: pressed ? 0.7 : 1 },
          ]}>
          <Text variant="footnote" weight="600" color={allDone ? 'tint' : 'label'}>
            {allDone ? t('pastLog.exercise.confirmed') : t('pastLog.exercise.confirmAll')}
          </Text>
        </Pressable>
        <GlassButton symbol="trash" size={36} accessibilityLabel={t('pastLog.exercise.removeExercise', { name })} onPress={onRemove} />
      </View>
      {row.previous ? (
        <Text variant="footnote" color="secondary">
          {t('pastLog.exercise.previous', { sets: row.previous })}
        </Text>
      ) : null}

      <View style={styles.setHead} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="caption" color="secondary" style={styles.setNo}>
          {t('pastLog.exercise.set')}
        </Text>
        <Text variant="caption" color="secondary" style={styles.inputCol}>
          {t('pastLog.exercise.kg')}
        </Text>
        <Text variant="caption" color="secondary" style={styles.times}>
          ×
        </Text>
        <Text variant="caption" color="secondary" style={styles.inputCol}>
          {t('pastLog.exercise.reps')}
        </Text>
        <Text variant="caption" color="secondary" style={styles.doneCol}>
          {t('pastLog.exercise.done')}
        </Text>
        <View style={styles.removeCol} />
      </View>

      {row.sets.map((s, si) => {
        const n = si + 1;
        const fg = s.done ? colors.label : colors.secondaryLabel;
        const input = [styles.input, { backgroundColor: colors.fill, color: fg }];
        return (
          <View key={si} style={styles.setRow}>
            <Text variant="subheadline" color={s.done ? 'label' : 'secondary'} style={styles.setNo}>
              {n}
            </Text>
            <TextInput
              value={s.kg}
              onChangeText={(v) => onPatch(si, { kg: v, done: true })}
              placeholder={t('pastLog.exercise.kg')}
              placeholderTextColor={colors.tertiaryLabel}
              keyboardType="decimal-pad"
              inputMode="decimal"
              maxLength={6}
              accessibilityLabel={t('pastLog.exercise.kgA11y', { name, n })}
              style={[input, styles.inputCol]}
            />
            <Text variant="subheadline" color="secondary" style={styles.times}>
              ×
            </Text>
            <TextInput
              value={s.reps}
              onChangeText={(v) => onPatch(si, { reps: v, done: true })}
              placeholder={t('pastLog.exercise.reps')}
              placeholderTextColor={colors.tertiaryLabel}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={3}
              accessibilityLabel={t('pastLog.exercise.repsA11y', { name, n })}
              style={[input, styles.inputCol]}
            />
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: s.done }}
              aria-checked={s.done}
              accessibilityLabel={t('pastLog.exercise.doneA11y', { name, n })}
              onPress={() => {
                haptics.selection();
                onPatch(si, { done: !s.done });
              }}
              style={styles.doneCol}>
              <View
                style={[
                  styles.check,
                  s.done ? { backgroundColor: colors.tint, borderColor: colors.tint } : { borderColor: colors.separatorStrong },
                ]}>
                {s.done ? <SymbolIcon name="checkmark" size={14} color="onTint" /> : null}
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('pastLog.exercise.removeSet', { name, n })}
              onPress={() => onRemoveSet(si)}
              style={styles.removeCol}>
              <SymbolIcon name="xmark" size={13} color="tertiary" />
            </Pressable>
          </View>
        );
      })}

      <Button title={t('pastLog.exercise.addSet')} symbol="plus" variant="plain" size="small" onPress={onAddSet} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  block: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  centered: { alignItems: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 18 },
  rpeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  rpe: { flexGrow: 1, flexBasis: '18%', height: 48, borderRadius: radii.field, alignItems: 'center', justifyContent: 'center' },
  note: { minHeight: 64, textAlignVertical: 'top' },
  exercise: { gap: spacing.sm },
  confirm: { minHeight: 34, paddingHorizontal: 12, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  setHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: MIN_TOUCH },
  setNo: { width: 28, textAlign: 'center' },
  inputCol: { flex: 1, minWidth: 0, textAlign: 'center' },
  times: { width: 14, textAlign: 'center' },
  input: { height: 40, borderRadius: 10, fontSize: 17, fontVariant: ['tabular-nums'], paddingHorizontal: 6 },
  doneCol: { width: MIN_TOUCH, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  removeCol: { width: 32, minHeight: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
