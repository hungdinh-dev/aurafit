import { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { useMetricFormat } from '@/features/progress/strength';
import { useCatalogNames } from '@/features/workout/catalog';
import { Card, LineIcon, Text, spacing, useTheme, type SFSymbol } from '@/ui';

import type { ReviewedWeek } from '../hooks';
import { againstText, compareRowText, noteText } from '../resultText';
import { inWords, when } from '../text';
import { StepTitle } from './StepTitle';

const SYMBOL: Readonly<Record<coach.CompareCode, SFSymbol>> = {
  lift: 'dumbbell',
  weight: 'scalemass',
  protein_days: 'fork.knife',
  sleep: 'bed.double.fill',
  workouts: 'calendar',
};
/** Week the plan asks for the waist again (our own rule, as on the Plan tab). */
const WAIST_WEEK = 6;

/** Step 2 "Khá hơn ở đâu?": this week next to the one before and the first one, and what it means. */
export function CompareStep({ data, hideNumbers }: { data: ReviewedWeek; hideNumbers: boolean }) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  const f = useFormat();
  const metric = useMetricFormat();
  const { exerciseEn } = useCatalogNames();
  const { goalType, planWeek, late } = data;

  // The body weight is hidden with its sentence; lifts and days are not about the body.
  const rows = hideNumbers ? data.rows.filter((r) => r.code !== 'weight') : data.rows;
  const note = noteText(t, rows, hideNumbers ? coach.comparisonNote(rows, goalType) : data.note, { goal: goalType, late });
  return (
    <>
      <StepTitle title={t('meeting.compare.title')} text={rows.length > 0 ? againstText(t, rows, late) : undefined} />
      {rows.length > 0 ? (
        <Card
          padding={0}
          role="list"
          aria-label={t('meeting.compare.group', { ...when(late), count: rows.length, number: inWords(t, rows.length) })}
          style={styles.group}>
          {rows.map((row, i) => {
            const text = compareRowText(t, f, { value: metric.value, name: exerciseEn }, row, late);
            return (
              <View key={row.code} accessible role="listitem" accessibilityLabel={text.label} style={styles.row}>
                {i > 0 ? <View style={[styles.line, { backgroundColor: colors.separator }]} /> : null}
                <LineIcon name={SYMBOL[row.code]} />
                <View style={styles.texts}>
                  <View style={styles.top}>
                    <Text variant="body" weight="600" style={styles.name}>
                      {text.name}
                    </Text>
                    <Text variant="headline" color={row.tone === 'better' ? 'tint' : 'label'} align="right">
                      {text.now}
                    </Text>
                  </View>
                  {text.line ? (
                    <Text variant="footnote" color="secondary">
                      {text.line}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          })}
        </Card>
      ) : null}
      <View style={styles.note}>
        <LineIcon
          name={note.good ? 'chart.line.uptrend.xyaxis' : 'clock'}
          size={22}
          strokeWidth={2}
          color={note.good ? 'tint' : 'secondary'}
        />
        <Text variant="body" style={styles.texts}>
          {note.text}
        </Text>
      </View>
      {planWeek && planWeek.week < WAIST_WEEK ? (
        <Text variant="footnote" color="secondary" style={styles.waist}>
          {t('meeting.compare.waist', { week: WAIST_WEEK })}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: 18 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: 13, paddingHorizontal: spacing.lg },
  // Starts under the text: 16 + 24 + 12.
  line: { position: 'absolute', top: 0, left: 52, right: 0, height: StyleSheet.hairlineWidth },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  name: { flex: 1, minWidth: 0 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, marginTop: 18, marginHorizontal: spacing.xs },
  waist: { marginTop: spacing.md, marginHorizontal: spacing.xs },
});
