import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Card, Skeleton, SkeletonCard, SkeletonText, Text, spacing } from '@/ui';

import type { CalorieCardData } from '../hooks';
import { answeredText, offerText } from '../nextText';
import { AnswerChip, RetryNote } from './AnswerParts';

/**
 * The calorie proposal of the week (HLT-03): eat the new amount from tomorrow, or keep the old one.
 * An answer is saved at once, as on the Plan tab, and can be taken back for a day.
 */
export function CalorieCard({ card, today, hideNumbers }: { card: CalorieCardData; today: string; hideNumbers: boolean }) {
  const { t } = useTranslation('weekly');
  // The wrapper stays, so a screen reader hears what changes in it.
  return (
    <View aria-live="polite">
      {card.state === 'waiting' ? (
        <SkeletonCard style={styles.card}>
          <SkeletonText variant="headline" width="70%" />
          <SkeletonText variant="subheadline" lines={2} />
          <Skeleton height={44} radius={22} />
        </SkeletonCard>
      ) : null}
      {card.state === 'offer' || card.state === 'answered' ? (
        <Card role="group" aria-label={t('meeting.calories.group')} style={[styles.card, CARD_PADDING]}>
          {card.state === 'offer' ? (
            <Offer card={card} hideNumbers={hideNumbers} />
          ) : (
            <Answered card={card} today={today} hideNumbers={hideNumbers} />
          )}
          {card.retry ? <RetryNote text={t('meeting.calories.error')} onRetry={card.retry} /> : null}
        </Card>
      ) : null}
    </View>
  );
}

function Offer({ card, hideNumbers }: { card: CalorieCardData; hideNumbers: boolean }) {
  const { t } = useTranslation('weekly');
  const f = useFormat();
  const { offer, why, busy } = card;
  if (!offer) return null;
  const { plan, fromKcal } = offer;
  const text = offerText(t, f, { fromKcal, toKcal: plan.kcal, losing: plan.losing, why }, hideNumbers);
  return (
    <>
      <Question title={text.title} text={text.text} />
      <View style={styles.chips}>
        <AnswerChip grow title={text.accept} label={text.acceptLabel} busy={busy === 'accept'} disabled={busy !== null} onPress={card.accept} />
        <AnswerChip grow title={text.keep} label={text.keepLabel} busy={busy === 'keep'} disabled={busy !== null} onPress={card.keep} />
      </View>
    </>
  );
}

function Answered({ card, today, hideNumbers }: { card: CalorieCardData; today: string; hideNumbers: boolean }) {
  const { t } = useTranslation('weekly');
  const f = useFormat();
  const { answered, busy } = card;
  if (!answered) return null;
  return (
    <>
      <Question {...answeredText(t, f, answered, today, hideNumbers)} />
      <View style={styles.chips}>
        <AnswerChip title={t('meeting.calories.undo')} busy={busy === 'undo'} disabled={busy !== null} onPress={card.undo} />
      </View>
    </>
  );
}

function Question({ title, text }: { title: string; text: string }) {
  return (
    <>
      <Text variant="headline" role="heading" aria-level={2}>
        {title}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.text}>
        {text}
      </Text>
    </>
  );
}

// Not in `styles`: on web the card's own inline padding beats a class.
const CARD_PADDING = { paddingTop: 14 };

const styles = StyleSheet.create({
  card: { marginTop: 14 },
  text: { marginTop: 2 },
  chips: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
});
