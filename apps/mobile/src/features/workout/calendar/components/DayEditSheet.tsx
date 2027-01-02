/**
 * Đổi buổi (WRK-33, screen L1d): a sheet from a later day of the Train tab's week. Pick another split
 * for the day (traded with the day of the week that has it, else the program's own session), rest or cardio; for this date only or every week
 * ("Mọi thứ Tư", weekday programs). Links: move the session to another day (screen 69) and edit the
 * exercises and loads (L2). Logic in `../dayEdit.ts`.
 */
import { time } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import {
  BottomSheet,
  Button,
  GlassButton,
  GroupedList,
  ListRow,
  PressScale,
  SegmentedControl,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

import { useUpdateSessionDays } from '../../api';
import { SPLIT_NAME, displaySessionName, type SplitTag } from '../../split';
import { useSaveDayChange } from '../api';
import {
  canApplyAlways,
  currentPick,
  dayEditDrafts,
  dayEditOptions,
  dayEditWant,
  weekdayChanges,
  type DayEditPick,
  type DayEditScope,
} from '../dayEdit';
import { previewOverrides } from '../model';
import { isPlaced, placeSession, programWeekFor, settleDrafts, weekHistory } from '../placeSession';
import { useDayLabels } from '../useDayLabels';
import { useTrainingCalendar } from '../useTrainingCalendar';

export function DayEditSheet({
  date,
  onClose,
  today,
}: {
  /** Day being edited; null = closed. */
  date: string | null;
  onClose: () => void;
  today: string;
}) {
  const { t, dayLabel } = useDayLabels();
  // Keep the last day rendered while the sheet slides out.
  const [shown, setShown] = useState(date);
  if (date && date !== shown) setShown(date);
  return (
    <BottomSheet
      visible={date !== null}
      onClose={onClose}
      title={t('schedule.edit.title')}
      maxHeight={0.9}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      {shown ? (
        <>
          <Text variant="footnote" color="secondary">
            {dayLabel(shown)}
          </Text>
          <DayEditBody key={shown} date={shown} today={today} onDone={onClose} />
        </>
      ) : null}
    </BottomSheet>
  );
}

function DayEditBody({ date, today, onDone }: { date: string; today: string; onDone: () => void }) {
  const labels = useDayLabels();
  const { t, dayLabel, weekdayEvery } = labels;
  const { colors } = useTheme();
  const save = useSaveDayChange();
  const updateDays = useUpdateSessionDays();
  const weekDates = time.weekDates(date);
  const calendar = useTrainingCalendar(weekDates[0]!, weekDates[6]!, today);
  const program = calendar.program;
  const rotation = program?.scheduleMode === 'rotation';

  const week = weekDates
    .map((d) => calendar.byDate.get(d))
    .filter((d): d is NonNullable<typeof d> => !!d);
  const day = calendar.byDate.get(date) ?? null;
  const tagOf = (id: string): SplitTag | null => calendar.tagBySession.get(id) ?? null;
  const tags = [...new Set(calendar.tagBySession.values())];
  const options = dayEditOptions({ date, today, week, tags, tagOf, rotation, program: programWeekFor(program, date) });
  const current = currentPick(day, tagOf);
  const [pick, setPick] = useState<DayEditPick>(current);
  const [scope, setScope] = useState<DayEditScope>('once');
  const option = options.find((o) => o.pick === pick) ?? null;
  const target = option?.target ?? null;
  // A copy of the program's session (no open day of the week has it), and where the day's own one goes.
  const placed = option?.session ? placeSession({ week, date, session: option.session, displaced: 'later' }) : null;
  // "Mọi Thứ …" trades the program's weekdays: only when both days still follow the program.
  const fixed = !day?.changed && !(target && calendar.byDate.get(target)?.changed);
  const always = fixed && canApplyAlways(program, pick, target);
  const effectiveScope: DayEditScope = always ? scope : 'once';
  const pending = save.isPending || updateDays.isPending;

  const name = (p: DayEditPick) => (p === 'cardio' ? t('schedule.edit.cardio') : p === 'rest' ? t('calendar.tag.rest') : SPLIT_NAME[p]);
  const note = (() => {
    if (pick === current) return current === 'rest' ? t('schedule.edit.noteRestDay') : t('schedule.edit.noteSame');
    if (pick === 'cardio') return t('schedule.edit.noteCardio');
    if (pick === 'rest') return t(isPlaced(day) ? 'schedule.edit.noteRestPlaced' : 'schedule.edit.noteRest', { current: name(current) });
    if (placed && option?.session) {
      const other = placed.displaced ? displaySessionName(placed.displaced.session.name) : null;
      return [
        placed.makesUpFor ? t('makeUp.note', { session: name(pick), day: dayLabel(placed.makesUpFor) }) : null,
        other === null
          ? t('schedule.edit.noteCopy', { split: name(pick) })
          : placed.displaced?.to
            ? t('schedule.edit.noteCopyMove', { split: name(pick), current: other, day: dayLabel(placed.displaced.to) })
            : t('schedule.edit.noteCopyDrop', { split: name(pick), current: other }),
      ]
        .filter(Boolean)
        .join(' ');
    }
    if (!target) return '';
    return current === 'rest'
      ? t('schedule.edit.noteMove', { split: name(pick), day: dayLabel(target) })
      : t('schedule.edit.noteSwap', { split: name(pick), day: dayLabel(target), current: name(current) });
  })();

  const fail = () => {
    haptics.error();
    void dialog.notify({ title: t('schedule.edit.error') });
  };
  const done = () => {
    haptics.success();
    AccessibilityInfo.announceForAccessibility(t('schedule.edit.saved'));
    onDone();
  };
  const onSave = () => {
    if (pick === 'cardio') {
      onDone();
      router.push(`/workout/day-change?date=${date}&reason=sport` as Href);
      return;
    }
    if (effectiveScope === 'always' && program && target) {
      updateDays.mutate(weekdayChanges(program, date, target, today), { onSuccess: done, onError: fail });
      return;
    }
    const simple = placed ? placed.drafts : dayEditDrafts({ date, pick, current, target, placed: isPlaced(day) });
    const want = placed
      ? placed.want
      : pick === 'rest' && isPlaced(day)
        ? new Map([[date, null]])
        : dayEditWant({ date, target, week });
    // An earlier change on one of the two days must not come back instead of what the note says.
    const drafts =
      want.size > 0
        ? settleDrafts({ week, want, drafts: simple, resolve: (d) => calendar.resolveWith(previewOverrides(calendar.overrides, d)) })
        : simple;
    if (drafts.length === 0) return;
    const sessionOn = (d: string) => calendar.byDate.get(d)?.session?.id ?? null;
    save.mutate(
      {
        drafts,
        programId: program?.id ?? null,
        plannedSessionIds: Object.fromEntries(drafts.map((d) => [d.localDate, sessionOn(d.localDate)])),
        clearDates: [...new Set(drafts.map((d) => d.localDate))],
      },
      { onSuccess: done, onError: fail }
    );
  };

  return (
    <View style={styles.body}>
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={t('schedule.edit.choices')}>
        {options.map((o) => {
          const selected = o.pick === pick;
          // "Đã tập Thứ Hai 28/12" / "Lỡ Thứ Sáu 1/1" on a split the week has no open day for.
          const past = o.session ? weekHistory(week, o.session) : null;
          const sub = past ? t(`makeUp.${past.status}`, { day: dayLabel(past.date) }) : t(`schedule.edit.sub.${o.pick}`);
          return (
            <PressScale
              key={o.pick}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected, disabled: o.disabled }}
              accessibilityLabel={`${name(o.pick)}, ${sub}`}
              disabled={o.disabled}
              onPress={() => {
                haptics.selection();
                setPick(o.pick);
              }}
              style={[
                styles.tile,
                {
                  backgroundColor: selected ? colors.tintSoft : colors.surfaceNested,
                  borderColor: selected ? colors.tint : 'transparent',
                  opacity: o.disabled ? 0.4 : 1,
                },
              ]}>
              <Text variant="subheadline" weight="600">
                {name(o.pick)}
              </Text>
              <Text variant="caption" color="secondary" numberOfLines={1}>
                {sub}
              </Text>
            </PressScale>
          );
        })}
      </View>

      {note ? (
        <Text variant="footnote" color="secondary" style={styles.note} accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}
      {rotation ? (
        <Text variant="footnote" color="secondary" style={styles.note}>
          {t('schedule.edit.rotationNote')}
        </Text>
      ) : null}

      {always ? (
        <View style={styles.scope}>
          <Text variant="footnote" color="secondary" style={styles.note}>
            {t('schedule.edit.applyTo')}
          </Text>
          <SegmentedControl
            accessibilityLabel={t('schedule.edit.applyTo')}
            options={[
              { value: 'once', label: t('schedule.edit.once') },
              { value: 'always', label: t('schedule.edit.always', { weekday: weekdayEvery(time.isoWeekday(date)) }) },
            ]}
            value={scope}
            onChange={setScope}
          />
        </View>
      ) : null}

      <GroupedList>
        {/* The move screen works on the program's own sessions: a copied one is changed here or undone. */}
        {day?.session && !isPlaced(day) ? (
          <ListRow
            icon="arrow.triangle.2.circlepath"
            title={t('schedule.edit.moveDay')}
            onPress={() => {
              onDone();
              router.push(`/workout/day-change?date=${date}&reason=busy` as Href);
            }}
          />
        ) : null}
        {day?.session ? (
          <ListRow
            icon="list.bullet.rectangle"
            title={t('schedule.edit.exercises')}
            onPress={() => {
              onDone();
              router.push(`/workout/schedule-day?session=${day.session!.id}` as Href);
            }}
          />
        ) : null}
      </GroupedList>

      <Button
        title={pick === 'cardio' ? t('schedule.edit.next') : t('schedule.edit.save')}
        loading={pending}
        disabled={pick === current || pending}
        onPress={onSave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg, paddingTop: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 56,
    borderRadius: radii.inner,
    borderWidth: 2,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: 2,
    justifyContent: 'center',
  },
  note: { paddingHorizontal: spacing.xs },
  scope: { gap: spacing.xs },
});
