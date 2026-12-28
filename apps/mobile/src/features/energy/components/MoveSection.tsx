/**
 * Movement on the Train tab (WRK-42, board T1h): a slim bar with the kcal done against the day's
 * target and the steps. A tap opens the full card and the plan with its walk steppers in place
 * (`MoveCard` + `MoveTargetCard`); "Thu gọn" closes them.
 */
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { FadeIn, ProgressBar, Skeleton, SkeletonText, SymbolIcon, Text, haptics, spacing } from '@/ui';

import type { useMoveTarget } from '../useMoveTarget';
import { MoveCard } from './MoveCard';
import { MoveTargetCard } from './MoveTargetCard';

export function MoveSection({
  move,
  isToday,
  dateLabel,
  open,
  onToggle,
  onLogCardio,
  canLog,
}: {
  move: ReturnType<typeof useMoveTarget>;
  isToday: boolean;
  /** Another day picked in the week strip: "Thứ 3, 15/12". */
  dateLabel: string | null;
  open: boolean;
  onToggle: () => void;
  onLogCardio: () => void;
  /** Signed in: the "+" of the card may log cardio. */
  canLog: boolean;
}) {
  const { t } = useTranslation('today');
  const f = useFormat();
  const { target } = move;

  if (open) {
    return (
      <FadeIn style={styles.cards}>
        <MoveCard
          target={target}
          trainingDay={move.trainingDay}
          steps={move.steps}
          gymKcal={move.gymKcal}
          cardioKcal={move.cardioKcal}
          walk={move.walk}
          isToday={isToday}
          dateLabel={dateLabel}
          loading={move.isLoading}
          expanded
          onDetails={onToggle}
          onLogCardio={canLog && isToday ? onLogCardio : undefined}
        />
        <MoveTargetCard
          target={target}
          trainingDay={move.trainingDay}
          steps={move.steps}
          walk={move.walk}
          onWalkChange={move.setWalk}
          isToday={isToday}
          loading={move.isLoading}
          onLogCardio={onLogCardio}
        />
      </FadeIn>
    );
  }

  const done = f.num(target?.doneKcal ?? 0);
  const facts = target
    ? [
        t('moveBar.sum', { done, target: f.num(target.targetKcal) }),
        move.steps === null ? null : t('moveBar.steps', { steps: f.num(move.steps) }),
      ]
        .filter(Boolean)
        .join(' · ')
    : null;
  const title = dateLabel ? `${t('moveCard.title')} · ${dateLabel}` : t('moveCard.title');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, facts].filter(Boolean).join(', ')}
      accessibilityHint={t('moveBar.open')}
      accessibilityState={{ expanded: false }}
      onPress={() => {
        haptics.selection();
        onToggle();
      }}
      style={({ pressed }) => [styles.bar, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={styles.head}>
        <Text variant="headline" numberOfLines={1} style={styles.title}>
          {title}
        </Text>
        {move.isLoading ? (
          <SkeletonText variant="footnote" width={130} />
        ) : facts ? (
          <Text variant="footnote" color="secondary" numberOfLines={1} style={styles.num}>
            {facts}
          </Text>
        ) : null}
        <SymbolIcon name="chevron.down" size={12} color="tertiary" weight="semibold" />
      </View>
      {move.isLoading ? (
        <Skeleton height={6} radius={3} />
      ) : target ? (
        <ProgressBar progress={target.progress} height={6} />
      ) : (
        <Text variant="footnote" color="secondary">
          {t('move.noBody')}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cards: { gap: spacing.md },
  bar: { gap: spacing.sm, minHeight: 44, justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  num: { fontVariant: ['tabular-nums'] },
});
