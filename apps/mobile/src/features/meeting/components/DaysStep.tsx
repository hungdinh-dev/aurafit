import type { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useSetIntakeMark } from '@/features/week/api';
import { Card, Text, spacing } from '@/ui';

import type { ReviewedWeek } from '../hooks';
import { askedDays, daysForOneAnswer, daysLeft, markOf } from '../model';
import { bodyLine, dayName, dayQuestion, daysLine, when } from '../text';
import { AnswerChip, RetryNote } from './AnswerParts';
import { StepTitle } from './StepTitle';
import { WeekDots } from './WeekDots';

/**
 * Step 1 "Dữ liệu tuần này đủ chưa?": the week at a glance and one question per day that looks
 * unfinished. An answer is saved at once and can be changed as long as the meeting is open.
 */
export function DaysStep({ data, meals, hideNumbers, onFill, onSaving }: {
  data: ReviewedWeek;
  /** Date → meals with food. */
  meals: ReadonlyMap<string, number>;
  hideNumbers: boolean;
  /** Opens the diary on that day. */
  onFill: (date: string) => void;
  /** An answer on its way to the server; resolves to false when it was not saved. */
  onSaving: (saved: Promise<boolean>) => void;
}) {
  const { t } = useTranslation('weekly');
  const { days, loggedDays, weekStart } = data;
  const all = useSetIntakeMark();
  const open = daysForOneAnswer(days);
  const skipAll = () => onSaving(all.mutateAsync({ dates: open, mark: 'skip' }).then(() => true, () => false));
  return (
    <>
      <StepTitle title={t('meeting.days.title', when(data.late))} text={daysLine(t, { full: loggedDays, left: daysLeft(days) })} live />
      <WeekDots weekStart={weekStart} days={days} asks />
      {open.length > 0 ? (
        <View style={styles.all}>
          <AnswerChip title={t('meeting.days.skipAll', { count: open.length })} onPress={skipAll} />
          {all.isError ? <RetryNote text={t('meeting.days.answerError')} onRetry={skipAll} /> : null}
        </View>
      ) : null}
      {askedDays(days).map((day) => (
        <DayCard
          key={day.date}
          day={day}
          meals={meals.get(day.date) ?? 0}
          hasUsual={days.some((d) => d.date !== day.date && d.state === 'logged')}
          hideNumbers={hideNumbers}
          onFill={() => onFill(day.date)}
          onSaving={onSaving}
        />
      ))}
      <Text variant="footnote" color="secondary" style={styles.note}>
        {bodyLine(t, data)}
      </Text>
    </>
  );
}

/** "Thứ Năm 31/12 mới ghi một bữa": log what is missing, leave the day out, or it was really that little. */
function DayCard({ day, meals, hasUsual, hideNumbers, onFill, onSaving }: {
  day: coach.WeekDay;
  meals: number;
  /** A normally logged day is there to compare with. */
  hasUsual: boolean;
  hideNumbers: boolean;
  onFill: () => void;
  onSaving: (saved: Promise<boolean>) => void;
}) {
  const { t } = useTranslation('weekly');
  const f = useFormat();
  const mark = useSetIntakeMark();
  const answer = markOf(day);
  const { title, text } = dayQuestion(t, f, { date: day.date, kcal: day.kcal, meals, hasUsual, hideNumbers });
  const name = dayName(t, f, day.date);
  const label = (chip: string) => t('meeting.days.answerFor', { answer: chip, day: name });

  const save = (next: coach.IntakeMark | null) => {
    // One at a time: a second one could overtake the first on the way.
    if (mark.isPending && !mark.isPaused) return;
    onSaving(mark.mutateAsync({ dates: [day.date], mark: next }).then(() => true, () => false));
  };
  const toggle = (value: coach.IntakeMark) => save(answer === value ? null : value);
  const fill = () => {
    // Food logged now counts, so the day is no longer left out.
    if (answer) save(null);
    onFill();
  };

  const failed = mark.isError ? mark.variables : null;
  return (
    <Card style={[styles.card, CARD_PADDING]}>
      <Text variant="headline" role="heading" aria-level={2}>
        {title}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.text}>
        {text}
      </Text>
      <View style={styles.chips}>
        <AnswerChip title={t('meeting.days.fill')} label={label(t('meeting.days.fill'))} onPress={fill} />
        <AnswerChip title={t('meeting.days.skip')} label={label(t('meeting.days.skip'))} pressed={answer === 'skip'} onPress={() => toggle('skip')} />
        {day.kcal ? (
          <AnswerChip
            title={t('meeting.days.complete')}
            label={label(t('meeting.days.complete'))}
            pressed={answer === 'complete'}
            onPress={() => toggle('complete')}
          />
        ) : null}
      </View>
      {failed ? <RetryNote text={t('meeting.days.answerError')} onRetry={() => save(failed.mark)} /> : null}
    </Card>
  );
}

// Not in `styles`: on web the card's own inline padding beats a class.
const CARD_PADDING = { paddingTop: 14 };

const styles = StyleSheet.create({
  all: { alignItems: 'flex-start', marginTop: spacing.md },
  card: { marginTop: spacing.md },
  text: { marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 10 },
  note: { marginTop: 14, marginHorizontal: spacing.xs },
});
