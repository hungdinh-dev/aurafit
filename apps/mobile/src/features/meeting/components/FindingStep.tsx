import type { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Card, GrowIn, LineIcon, Text, spacing, useTheme, type SFSymbol, type ThemeColors } from '@/ui';

import { answerNote, findingText, type FindingBar } from '../resultText';
import { AnswerChip } from './AnswerParts';
import { StepTitle } from './StepTitle';

const LOOK: Readonly<Record<coach.WeekFindingCode, { symbol: SFSymbol; color: keyof ThemeColors['data'] }>> = {
  sleep_kcal: { symbol: 'moon.fill', color: 'sleep' },
  training_sleep: { symbol: 'moon.fill', color: 'sleep' },
  weekend_kcal: { symbol: 'calendar', color: 'carb' },
  training_protein: { symbol: 'dumbbell', color: 'protein' },
};

/**
 * Step 3 "Một điều đáng chú ý": one pattern in the user's own days, how sure it is and what it is
 * based on, and the question whether it rings true. Never worded as a cause.
 */
export function FindingStep({ finding, answer, hideNumbers, onAnswer }: {
  finding: coach.WeekFinding | null;
  answer: 'yes' | 'no' | null;
  hideNumbers: boolean;
  onAnswer: (answer: 'yes' | 'no' | null) => void;
}) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  const f = useFormat();
  if (!finding) {
    return (
      <>
        <StepTitle title={t('meeting.finding.title')} />
        <Card padding={20} style={styles.card}>
          <Text variant="title" role="heading" aria-level={2}>
            {t('meeting.finding.none')}
          </Text>
          <Text variant="body" color="secondary" style={styles.amount}>
            {t('meeting.finding.noneText')}
          </Text>
        </Card>
      </>
    );
  }

  const { symbol, color } = LOOK[finding.code];
  const { title, amount, bars, barsLabel, sure } = findingText(t, f, finding, hideNumbers);
  const pick = (value: 'yes' | 'no') => onAnswer(answer === value ? null : value);
  return (
    <>
      <StepTitle title={t('meeting.finding.title')} />
      <Card padding={20} style={styles.card}>
        <LineIcon name={symbol} size={30} color={colors.data[color]} />
        <Text variant="title" role="heading" aria-level={2} style={styles.title}>
          {title}
        </Text>
        {amount ? (
          <Text variant="body" color="secondary" style={styles.amount}>
            {amount}
          </Text>
        ) : null}
        <View
          accessible={barsLabel !== null}
          accessibilityRole={barsLabel ? 'image' : undefined}
          accessibilityLabel={barsLabel ?? undefined}
          style={styles.bars}>
          <Bar bar={bars[0]} color={colors.data[color]} />
          <Bar bar={bars[1]} color={colors.fill} delay={80} />
        </View>
        <Text variant="footnote" color="secondary" style={[styles.sure, { borderTopColor: colors.separator }]}>
          {sure}
        </Text>
      </Card>
      <Text variant="headline" role="heading" aria-level={2} style={styles.ask}>
        {t('meeting.finding.ask')}
      </Text>
      <View style={styles.answers}>
        <AnswerChip grow large title={t('meeting.finding.yes')} pressed={answer === 'yes'} onPress={() => pick('yes')} />
        <AnswerChip grow large title={t('meeting.finding.no')} pressed={answer === 'no'} onPress={() => pick('no')} />
      </View>
      <View aria-live="polite" style={styles.note}>
        <Text variant="footnote" color="secondary">
          {answerNote(t, finding.code, answer)}
        </Text>
      </View>
    </>
  );
}

function Bar({ bar, color, delay }: { bar: FindingBar; color: string; delay?: number }) {
  return (
    <View>
      <View style={styles.barText}>
        <Text variant="subheadline" style={styles.barLabel}>
          {bar.label}
        </Text>
        {bar.value ? (
          <Text variant="subheadline" weight="600">
            {bar.value}
          </Text>
        ) : null}
      </View>
      <GrowIn from="left" delay={delay} style={[styles.bar, { width: `${Math.round(bar.share * 100)}%`, backgroundColor: color }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 20 },
  title: { marginTop: spacing.md },
  amount: { marginTop: 10 },
  bars: { gap: 10, marginTop: 18 },
  barText: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  barLabel: { flex: 1, minWidth: 0 },
  bar: { height: 10, borderRadius: 5, marginTop: 5 },
  sure: { marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  ask: { marginTop: 22, marginHorizontal: spacing.xs },
  answers: { flexDirection: 'row', gap: spacing.sm, marginTop: 10 },
  note: { marginTop: 10, marginHorizontal: spacing.xs },
});
