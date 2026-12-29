import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useTaskText } from '@/features/week/taskText';

import type { CalorieCardData, ReviewedWeek } from '../hooks';
import type { NextWeekChoice, NextWeekChoices } from '../model';
import { choiceText, tallyText } from '../nextText';
import { when } from '../text';
import { ChoiceCard } from './AnswerParts';
import { CalorieCard } from './CalorieCard';
import { StepTitle } from './StepTitle';

const ORDER: readonly NextWeekChoice[] = ['keep', 'add', 'lighter'];

/** Step 4 "Tuần tới đổi gì?": keep the tasks, add one or make them lighter, and the calories. */
export function NextWeekStep({ data, choices, choice, calories, hideNumbers, onPick }: {
  data: ReviewedWeek;
  choices: NextWeekChoices;
  choice: NextWeekChoice | null;
  calories: CalorieCardData;
  hideNumbers: boolean;
  onPick: (choice: NextWeekChoice) => void;
}) {
  const { t } = useTranslation('weekly');
  const task = useTaskText();
  const { late, tally, today } = data;
  return (
    <>
      <StepTitle title={t('meeting.nextWeek.title', when(late))} text={tallyText(t, tally, late)} />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('meeting.nextWeek.group', when(late))} style={styles.choices}>
        {ORDER.map((code) => {
          const text = choiceText(t, task, choices, code, late);
          return text ? (
            <ChoiceCard
              key={code}
              title={text.title}
              text={text.text}
              tag={choices.suggested === code ? t('meeting.nextWeek.suggested') : undefined}
              checked={choice === code}
              onPress={() => onPick(code)}
            />
          ) : null;
        })}
      </View>
      <CalorieCard card={calories} today={today} hideNumbers={hideNumbers} />
    </>
  );
}

const styles = StyleSheet.create({
  choices: { gap: 10, marginTop: 16 },
});
