import type { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { TASK_SYMBOL } from '@/features/week/taskText';
import { Card, Text, spacing } from '@/ui';

import type { ReviewedWeek } from '../hooks';
import { thinTaskText, thinText, when } from '../text';
import { ChoiceCard } from './AnswerParts';
import { StepTitle } from './StepTitle';
import { WeekDots } from './WeekDots';

/** Too few days of food for any conclusion: what is missing, and one small task for next week. */
export function ThinStep({ data, tasks, picked, sessions, onPick }: {
  data: ReviewedWeek;
  /** To pick one from. */
  tasks: readonly coach.WeeklyTask[];
  picked: coach.WeeklyTaskCode | null;
  /** Names of next week's planned sessions. */
  sessions: readonly string[];
  onPick: (code: coach.WeeklyTaskCode) => void;
}) {
  const { t } = useTranslation('weekly');
  const late = when(data.late);
  return (
    <>
      <StepTitle title={t('meeting.days.title', late)} text={t(data.isFirstWeek ? 'meeting.thin.started' : 'meeting.thin.busy')} />
      <WeekDots weekStart={data.weekStart} days={data.days} asks={false} />
      <Card style={styles.card}>
        <Text variant="headline" role="heading" aria-level={2}>
          {t('meeting.thin.title', late)}
        </Text>
        <Text variant="subheadline" color="secondary" style={styles.text}>
          {thinText(t, data)}
        </Text>
      </Card>
      <Text variant="headline" role="heading" aria-level={2} style={styles.pick}>
        {t('meeting.thin.pick', late)}
      </Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('meeting.thin.group', late)} style={styles.choices}>
        {tasks.map((task) => {
          const { title, why } = thinTaskText(t, task, sessions);
          return (
            <ChoiceCard
              key={task.code}
              symbol={TASK_SYMBOL[task.code]}
              title={title}
              text={why}
              checked={picked === task.code}
              onPress={() => onPick(task.code)}
            />
          );
        })}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md },
  text: { marginTop: spacing.xs },
  pick: { marginTop: 22, marginBottom: 10, marginHorizontal: spacing.xs },
  choices: { gap: 10 },
});
