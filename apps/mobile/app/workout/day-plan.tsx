import { time, workout } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { useCanSync, todayLocal } from '@/features/workout/api';
import { useSaveDayChange } from '@/features/workout/calendar/api';
import { RadioOption } from '@/features/workout/calendar/components/ChoiceParts';
import { DayCell } from '@/features/workout/calendar/components/DayCell';
import {
  draftFromParams,
  optionsFor,
  overridesFor,
  planMuscles,
  previewOverrides,
  recommendedOption,
  type PlanOption,
} from '@/features/workout/calendar/model';
import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { useTrainingCalendar } from '@/features/workout/calendar/useTrainingCalendar';
import { PushedHeader } from '@/features/workout/components/common';
import { Button, Card, Chip, Screen, Text, haptics, radii, spacing, useTheme } from '@/ui';

const PREVIEW_DAYS = 7;

/**
 * Cách xử lý buổi tập (WRK-24, screen 70): for a sport, which muscles it loads and what to do with
 * the planned session (core `suggestHandling`, recommended option marked "Đề xuất"); for busy /
 * tired / swap, the matching options. A 7-day preview shows the plan after the change.
 */
export default function DayPlanScreen() {
  const params = useLocalSearchParams();
  const today = todayLocal();
  const draft = useMemo(() => draftFromParams(params, today), [params, today]);
  const labels = useDayLabels();
  const { t, f, names, sportName, intensity, dayLabel, palette } = labels;
  const { colors } = useTheme();
  const canSync = useCanSync();
  const save = useSaveDayChange();
  const [error, setError] = useState<string | null>(null);

  const previewFrom = time.maxDate(today, time.addDays(draft.date, -1));
  const calendar = useTrainingCalendar(
    time.minDate(previewFrom, draft.date),
    time.addDays(draft.date, 21),
    today
  );
  const rotation = calendar.program?.scheduleMode === 'rotation';

  // The plan without this change: overrides on the changed dates are replaced by it.
  const changedDates =
    draft.reason === 'busy' ? Array.from({ length: draft.busyDays }, (_, i) => time.addDays(draft.date, i)) : [draft.date];
  const keptOverrides = calendar.overrides.filter((o) => !changedDates.includes(o.localDate));
  const baseDays = calendar.resolveWith(keptOverrides);
  const baseBy = new Map(baseDays.map((d) => [d.date, d] as const));
  const day = baseBy.get(draft.date) ?? null;
  const session = day?.session ? (calendar.sessionById.get(day.session.id) ?? null) : null;
  const nextDay = baseBy.get(time.addDays(draft.date, 1)) ?? null;
  const nextSession = nextDay?.session ? (calendar.sessionById.get(nextDay.session.id) ?? null) : null;

  const suggestion =
    draft.reason === 'sport'
      ? workout.suggestHandling({
          sport: draft.sport,
          minutes: draft.minutes,
          intensity: draft.intensity,
          sessionMuscles: planMuscles(session),
          nextDayMuscles: planMuscles(nextSession),
        })
      : null;
  const options = optionsFor(draft, { hasSession: !!session, rotation });
  const recommended = recommendedOption(draft, options, suggestion);
  const [picked, setPicked] = useState<PlanOption | null>(null);
  const option = picked && options.includes(picked) ? picked : recommended;
  const freeDays = workout.freeDaysAfter(baseDays, draft.date, PREVIEW_DAYS);
  const [moveTo, setMoveTo] = useState<string | null>(null);
  const moveDate = moveTo && freeDays.includes(moveTo) ? moveTo : (freeDays[0] ?? null);

  const drafts = overridesFor(draft, option, option === 'move' ? moveDate : null);
  const weekday = time.isoWeekday(draft.date);
  const newRule: workout.RecurringActivity | null =
    draft.reason === 'sport' && draft.repeat
      ? {
          id: 'draft-rule',
          weekday,
          sport: draft.sport,
          minutes: draft.minutes,
          intensity: draft.intensity,
          action: option === 'move' ? 'keep' : option,
          startsOn: draft.date,
          endsOn: null,
        }
      : null;
  const previewDays = calendar.resolveWith(
    previewOverrides(keptOverrides, drafts),
    newRule ? [...calendar.recurring, newRule] : calendar.recurring
  );
  const preview = previewDays.filter((d) => d.date >= previewFrom).slice(0, PREVIEW_DAYS);

  // Where "shift" puts the session (for its description).
  const shiftTo = session
    ? (calendar
        .resolveWith(previewOverrides(keptOverrides, overridesFor(draft, 'shift', null)))
        .find((d) => d.date > draft.date && d.session?.id === session.id && !changedDates.includes(d.date))?.date ?? null)
    : null;

  const sport = sportName(draft.sport);
  const name = session?.name ?? '';
  const optionText = (o: PlanOption): { title: string; description: string } => {
    switch (o) {
      case 'replace':
        return draft.reason === 'sport'
          ? { title: t('dayPlan.option.replaceSport', { sport }), description: t('dayPlan.option.replaceSportDesc', { name, sport }) }
          : { title: t('dayPlan.option.replace'), description: t('dayPlan.option.replaceDesc', { name }) };
      case 'shift':
        return {
          title: t('dayPlan.option.shift'),
          description: shiftTo
            ? t('dayPlan.option.shiftDesc', { name, to: dayLabel(shiftTo) })
            : t('dayPlan.option.shiftDescNext', { name }),
        };
      case 'lighter':
        return {
          title: t('dayPlan.option.lighter'),
          description: t(draft.reason === 'sport' ? 'dayPlan.option.lighterSportDesc' : 'dayPlan.option.lighterDesc'),
        };
      case 'keep':
        return { title: t('dayPlan.option.keep'), description: t('dayPlan.option.keepDesc', { sport }) };
      case 'move':
        return { title: t('dayPlan.option.move'), description: t('dayPlan.option.moveDesc') };
    }
  };

  // Header card.
  let headTitle: string;
  let headSub: string;
  if (draft.reason === 'sport') {
    headTitle = t('dayPlan.sportLine', { sport, minutes: f.num(draft.minutes), intensity: intensity(draft.intensity) });
    headSub = session
      ? t('dayPlan.sameDay', { day: dayLabel(draft.date), name })
      : t('dayPlan.noSessionDay', { day: dayLabel(draft.date) });
  } else if (draft.reason === 'busy') {
    headTitle = t('dayPlan.busyLine', { count: draft.busyDays });
    headSub =
      draft.busyDays === 1
        ? dayLabel(draft.date)
        : `${dayLabel(draft.date)} – ${dayLabel(time.addDays(draft.date, draft.busyDays - 1))}`;
  } else if (draft.reason === 'sick') {
    headTitle = t(`dayChange.sick.${draft.sick}`);
    headSub = dayLabel(draft.date);
  } else {
    const swapName =
      draft.swap === 'rest'
        ? t('calendar.tag.rest')
        : draft.swap === 'mobility'
          ? t('calendar.sport.mobility')
          : (baseBy.get(draft.swap)?.session?.name ?? '');
    headTitle = session ? t('dayPlan.swapLine', { to: swapName, name }) : swapName;
    headSub = dayLabel(draft.date);
  }

  let explain = '';
  let muscles: string[] = [];
  if (suggestion) {
    muscles = (suggestion.sharedMuscles.length ? suggestion.sharedMuscles : workout.sportMuscles(draft.sport, true)).map((m) =>
      names.muscle(m)
    );
    explain = !session
      ? t('dayPlan.explain.noSession', { sport })
      : suggestion.overlap === null
        ? t('dayPlan.explain.unknown')
        : suggestion.overlap < workout.OVERLAP_THRESHOLD
          ? t('dayPlan.explain.different', { sport, name })
          : t(`dayPlan.explain.${suggestion.level}`, { sport, name });
    if (suggestion.nextDayConflict && nextSession) explain += ` ${t('dayPlan.explain.nextDay', { name: nextSession.name })}`;
  }

  const title = session ? t('dayPlan.title', { name }) : t('dayChange.title', { day: dayLabel(draft.date) });

  const onSave = () => {
    setError(null);
    if (!canSync) {
      setError(t('dayPlan.notSignedIn'));
      return;
    }
    const plannedSessionIds = Object.fromEntries(
      drafts.map((d) => [d.localDate, baseBy.get(d.localDate)?.session?.id ?? null] as const)
    );
    save.mutate(
      {
        drafts,
        programId: calendar.program?.id ?? null,
        plannedSessionIds,
        clearDates: changedDates,
        recurring: newRule
          ? {
              weekday: newRule.weekday,
              sport: newRule.sport,
              minutes: newRule.minutes,
              intensity: newRule.intensity,
              action: newRule.action,
              startsOn: newRule.startsOn,
            }
          : null,
      },
      {
        onSuccess: () => {
          haptics.success();
          AccessibilityInfo.announceForAccessibility(t('dayPlan.saved'));
          if (router.canDismiss()) router.dismiss(2);
          else router.replace('/workout/schedule?view=month' as Href);
        },
        onError: () => {
          haptics.error();
          setError(t('dayPlan.saveError'));
          AccessibilityInfo.announceForAccessibility(t('dayPlan.saveError'));
        },
      }
    );
  };

  return (
    <>
      <PushedHeader />
      <Screen title={title}>
        <Card style={styles.head}>
          <Text variant="headline">{headTitle}</Text>
          <Text variant="footnote" color="secondary">
            {headSub}
          </Text>
          {muscles.length > 0 ? (
            <View style={styles.badges} accessibilityLabel={`${t('dayPlan.musclesLabel')}: ${muscles.join(', ')}`}>
              {muscles.map((m) => (
                <View key={m} style={[styles.badge, { backgroundColor: palette.sport.soft }]}>
                  <Text variant="caption" weight="600" style={{ color: palette.sport.solid }}>
                    {m}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {explain ? <Text variant="subheadline">{explain}</Text> : null}
          {draft.reason === 'sport' ? (
            <Button
              title={t('dayPlan.recoveryLink')}
              variant="plain"
              size="small"
              onPress={() => router.push('/recovery/map' as Href)}
              style={styles.link}
            />
          ) : null}
        </Card>

        {options.length > 1 ? (
          <View style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
              {t('dayPlan.optionsLabel')}
            </Text>
            <View style={styles.options} accessibilityRole="radiogroup">
              {options.map((o) => {
                const text = optionText(o);
                return (
                  <RadioOption
                    key={o}
                    title={text.title}
                    description={text.description}
                    checked={option === o}
                    badge={o === recommended && draft.reason === 'sport' ? t('dayPlan.recommended') : null}
                    onPress={() => setPicked(o)}
                  />
                );
              })}
            </View>
            {option === 'move' ? (
              freeDays.length > 0 ? (
                <View style={styles.chips} accessibilityLabel={t('dayPlan.moveTo')}>
                  {freeDays.map((d) => (
                    <Chip key={d} label={dayLabel(d)} selected={moveDate === d} onPress={() => setMoveTo(d)} />
                  ))}
                </View>
              ) : (
                <Text variant="footnote" color="secondary" style={styles.caption}>
                  {t('dayPlan.noFreeDay')}
                </Text>
              )
            ) : null}
          </View>
        ) : null}

        <Card style={styles.previewCard}>
          <Text variant="subheadline" weight="600">
            {t('dayPlan.previewTitle')}
          </Text>
          <View style={styles.previewRow}>
            {preview.map((d) => (
              <DayCell
                key={d.date}
                weekday={t(`weekdayShort.${time.isoWeekday(d.date)}` as 'weekdayShort.1')}
                dayNumber={String(Number(d.date.slice(8)))}
                visual={labels.visual(d, { restTag: true, tags: calendar.tagBySession })}
                selected={false}
                isToday={d.date === today}
                marked={false}
                height={62}
                ring={d.changed ? colors.warning : null}
                accessibilityLabel={labels.a11y(d, today) + (d.changed ? `, ${t('calendar.a11y.changed')}` : '')}
              />
            ))}
          </View>
          <Text variant="caption" color="secondary">
            {t('dayPlan.previewNote')}
          </Text>
        </Card>
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {t('dayPlan.undoHint')}
        </Text>

        {error ? (
          <Text variant="footnote" color="destructive" accessibilityRole="alert" accessibilityLiveRegion="assertive">
            {error}
          </Text>
        ) : null}
        <Button title={t('dayPlan.save')} loading={save.isPending} onPress={onSave} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  head: { gap: spacing.sm + 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { height: 24, paddingHorizontal: 9, borderRadius: radii.pill, justifyContent: 'center' },
  link: { alignSelf: 'flex-start' },
  section: { gap: spacing.sm },
  caption: { paddingHorizontal: spacing.lg },
  options: { gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingHorizontal: spacing.xs },
  previewCard: { gap: spacing.sm + 2 },
  previewRow: { flexDirection: 'row', gap: 4 },
});
