import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Skeleton, SkeletonGroup, SkeletonText, radii, spacing, useTheme } from '@/ui';

import { SheetBody } from './SheetBody';

const Circle = ({ size }: { size: number }) => <Skeleton width={size} height={size} radius={radii.pill} />;

/** The form while the last numbers load: same cards, same heights. */
export function FormSkeleton() {
  const { colors } = useTheme();
  const card = (height: number, circles: readonly number[], tick = true) => (
    <View style={[styles.card, { height, backgroundColor: colors.surfaceNested }]}>
      <View style={styles.row}>
        <SkeletonText variant="headline" width={tick ? 110 : 200} />
        {tick ? <Circle size={28} /> : null}
      </View>
      <View style={styles.row}>
        {circles.map((size, i) => (
          <Circle key={i} size={size} />
        ))}
      </View>
    </View>
  );
  return (
    <SkeletonGroup style={styles.group}>
      <SheetBody footer={<Skeleton height={56} radius={radii.pill} />}>
        <SkeletonText variant="footnote" lines={2} style={styles.hint} />
        <View style={styles.cards}>
          {card(116, [52, 52])}
          {card(130, [44, 44, 44, 44])}
          {card(116, [30, 30, 30, 30, 30], false)}
        </View>
      </SheetBody>
    </SkeletonGroup>
  );
}

/** The reply while the day is looked up. */
export function ReplySkeleton() {
  const { colors } = useTheme();
  const line = (width: number): ReactNode => (
    <View style={[styles.row, styles.fact]}>
      <SkeletonText width={width} />
    </View>
  );
  return (
    <SkeletonGroup style={styles.group}>
      <SheetBody footer={<Skeleton height={56} radius={radii.pill} />}>
        <View style={styles.head}>
          <Circle size={48} />
          <SkeletonText variant="title" width={220} />
        </View>
        <SkeletonText lines={2} style={styles.text} />
        <View style={[styles.facts, { backgroundColor: colors.surfaceNested }]}>
          {line(90)}
          {line(120)}
          {line(70)}
        </View>
      </SheetBody>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  group: { flexShrink: 1, gap: spacing.lg },
  hint: { marginBottom: spacing.md },
  cards: { gap: 10 },
  card: { borderRadius: 22, paddingVertical: 14, paddingHorizontal: spacing.lg, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, minHeight: 56, marginTop: spacing.md },
  text: { marginTop: 14, marginBottom: spacing.lg },
  facts: { borderRadius: 22 },
  fact: { height: 52, paddingHorizontal: spacing.lg },
});
