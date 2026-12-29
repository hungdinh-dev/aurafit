import { coach } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { localNowMin } from '@/features/coach/lib/clock';
import { useWeightFormat } from '@/features/health/components/weightBits';
import { FadeIn, MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

import { sleepMinutes } from '../defaults';
import type { SavedToday } from '../form';
import { buildReply, isLosing, type ReplyLine } from '../reply';
import type { ReplyFacts as Facts } from '../useCheckinData';
import { CoachFace } from './CoachFace';
import { ReplySkeleton } from './CheckinSkeleton';
import { FirstLine } from './FirstLine';
import { ReplyActions } from './ReplyActions';
import { ReplyFacts } from './ReplyFacts';
import { SheetBody } from './SheetBody';

/** One sentence and one tip after saving, with what was saved (boards CI1c, CI1 tired). */
export function CheckinReply({ today, saved, facts, checkedDays, hideNumbers, onWhy, onEdit, onClose }: {
  today: string;
  saved: SavedToday;
  facts: Facts;
  /** Days checked in this week before today, null = not known. */
  checkedDays: number | null;
  hideNumbers: boolean;
  onWhy: () => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('checkin');
  const fmt = useWeightFormat();
  const [nowMin] = useState(() => localNowMin());
  if (facts.isLoading) return <ReplySkeleton />;

  const { title, body, reply, offerShort } = buildReply({
    today,
    nowMin,
    weightKg: saved.weightKg,
    sleepMin: saved.sleep ? sleepMinutes(saved.sleep) : null,
    feeling: saved.feeling,
    weighIns: facts.weighIns,
    surveyDay: facts.surveyDay,
    losing: isLosing(facts.goal, saved.weightKg),
    session: facts.session,
    resting: facts.resting,
    eatsMoreAfterShortNights: facts.eatsMoreAfterShortNights,
    hideNumbers,
  });
  const sentence = ({ key, session = '', kg = 0, count = 0 }: ReplyLine) =>
    t(`reply.line.${key}`, { session, kg: fmt.one(kg), count });

  return (
    <SheetBody
      footer={
        <ReplyActions
          today={today}
          offerShort={offerShort}
          hasSession={facts.session !== null && !facts.resting}
          onEdit={onEdit}
          onClose={onClose}
        />
      }>
      <FadeIn>
        <View style={styles.head}>
          <CoachFace sleepy={reply.sleepGrade === 'short'} />
          <FirstLine heading variant="title" style={styles.title}>
            {t(`reply.title.${title}`)}
          </FirstLine>
        </View>
        <Text variant="body" style={styles.text}>
          {body.map(sentence).join(' ')}
        </Text>
        <ReplyFacts saved={saved} reply={reply} hideNumbers={hideNumbers} />
        <WeekRow days={checkedDays === null ? null : checkedDays + 1} onWhy={onWhy} />
      </FadeIn>
    </SheetBody>
  );
}

const TARGET_DAYS = coach.WEEKLY_TASK_INFO.checkin_days.target;

/** Check-ins of this week, one dot per day of the weekly task, and the way to the rules. */
function WeekRow({ days, onWhy }: { days: number | null; onWhy: () => void }) {
  const { t } = useTranslation('checkin');
  const { colors } = useTheme();
  const done = Math.min(days ?? 0, TARGET_DAYS);
  return (
    <View style={styles.week}>
      {days === null ? null : (
        <FadeIn style={styles.weekDays}>
          <Text variant="footnote" color="secondary">
            {t('week.label')}
          </Text>
          <View role="img" aria-label={t('week.a11y', { done, target: TARGET_DAYS })} style={styles.dots}>
            {Array.from({ length: TARGET_DAYS }, (_, i) => (
              <View key={i} style={[styles.dot, { backgroundColor: i < done ? colors.tint : colors.fill }]} />
            ))}
          </View>
        </FadeIn>
      )}
      <Pressable role="button" onPress={onWhy} style={({ pressed }) => [styles.why, { opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="footnote" weight="600" color="tint">
          {t('why')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, marginTop: spacing.md },
  title: { flex: 1 },
  text: { marginTop: 14, marginBottom: spacing.lg },
  week: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.sm, minHeight: MIN_TOUCH, marginTop: 6, paddingLeft: spacing.xs },
  weekDays: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dots: { flexDirection: 'row', gap: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: 4 },
  why: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.sm, marginLeft: 'auto', marginRight: -spacing.sm },
});
