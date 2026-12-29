import { coach } from '@aurafit/core';
import { useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDayLabels } from '@/features/workout/calendar/useDayLabels';
import { Card, Text, spacing, useTheme } from '@/ui';

import type { ReadyPlan, WhereNote } from '../../usePlanTab';
import { STAGES, weekBars } from '../../weekBars';
import { LoadFailed, MoreLink } from './bits';
import { PathChart } from './PathChart';

/** "Đang ở đâu" (board P6): the week, the 12 weeks as bars, one sentence about the pace and the way to the target. */
export function WhereCard({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const { dayLabel } = useDayLabels();
  const { today, week, where } = data;
  const count = { round: week.round, week: week.week, weeks: coach.PLAN_ROUND_WEEKS };
  return (
    <Card role="region" aria-label={t('tab.where.a11y')}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {t(week.round > 1 ? 'tab.where.roundWeek' : 'tab.where.week', count)}
        </Text>
        <Text variant="subheadline" color="secondary">
          {dayLabel(today)}
        </Text>
      </View>
      <WeekBars week={week} today={today} />
      {where.note.kind === 'failed' ? (
        <View style={styles.sentence}>
          <LoadFailed text={t('tab.where.failed')} isRetrying={where.isRetrying} onRetry={where.retry} />
        </View>
      ) : (
        <Sentence note={where.note} />
      )}
      {where.chart ? <PathChart {...where.chart} today={today} hideNumbers={data.hideNumbers} /> : null}
      {where.note.kind === 'first' ? null : (
        <View style={styles.more}>
          <MoreLink title={t('tab.where.weight')} onPress={() => router.push('/progress/weight')} />
        </View>
      )}
    </Card>
  );
}

function Sentence({ note }: { note: Exclude<WhereNote, { kind: 'failed' }> }) {
  const { t } = useTranslation('plan');
  if (note.kind === 'first') {
    return (
      <Text variant="subheadline" style={styles.sentence}>
        {t('tab.where.first')}
      </Text>
    );
  }
  const [title, text] =
    note.kind === 'resting' ? [t('tab.where.resting.title'), t('tab.where.resting.text')] : [t(`tab.pace.${note.pace.key}.title`), paceText(note, t)];
  return (
    <Text variant="subheadline" style={styles.sentence}>
      <Text variant="subheadline" weight="600">
        {title}
      </Text>{' '}
      {text}
    </Text>
  );
}

function paceText({ pace: { key, count }, hasAdvice }: Extract<WhereNote, { kind: 'pace' }>, t: TFunction<'plan'>): string {
  if (!hasAdvice) return '';
  return key === 'few' && count === undefined ? t('tab.pace.few.some') : t(`tab.pace.${key}.text`, { count });
}

/** Twelve bars in three groups, the name of the current stage under its own. */
function WeekBars({ week, today }: { week: coach.PlanWeek; today: string }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const groups = weekBars(week, today);
  const weeksFrom = (stage: number) => groups.slice(stage).reduce((sum, g) => sum + g.fill.length, 0);
  const name = t(`tab.stages.names.${week.stage}`);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('tab.where.segmentsA11y', { week: week.week, weeks: coach.PLAN_ROUND_WEEKS, stage: name })}
      style={styles.bars}>
      <View style={styles.groups}>
        {groups.map(({ stage, fill }) => (
          <View key={stage} style={[styles.group, { flex: fill.length }]}>
            {fill.map((part, i) => (
              <View key={i} style={[styles.bar, { backgroundColor: colors.surfaceNested }]}>
                <View style={[styles.fill, { width: `${part * 100}%`, backgroundColor: colors.tint }]} />
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={styles.groups}>
        {STAGES.filter((s) => s < week.stage).map((s) => (
          <View key={s} style={{ flex: groups[s - 1]!.fill.length }} />
        ))}
        <Text variant="caption" weight="600" style={{ flex: weeksFrom(week.stage - 1) }}>
          {t('tab.where.stage', { n: week.stage, name })}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // At 320 px "Vòng 2, tuần 10 trên 12" needs the whole line.
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', columnGap: spacing.sm },
  bars: { marginTop: 14, gap: 6 },
  groups: { flexDirection: 'row', gap: spacing.sm },
  group: { flexDirection: 'row', gap: 3 },
  bar: { flex: 1, height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%' },
  sentence: { marginTop: spacing.lg },
  more: { marginTop: 2, marginBottom: -10 },
});
