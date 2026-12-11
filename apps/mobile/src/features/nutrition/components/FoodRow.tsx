import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View, type DimensionValue } from 'react-native';

import { MIN_TOUCH, Skeleton, SkeletonText, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { RowActionButton } from './RowActionButton';
import { useFocusRing } from './focusRing';

export type FoodRowProps = {
  title: string;
  /** Leading picture (`FoodThumb`). */
  thumb?: React.ReactNode;
  /** e.g. "Dùng 12 lần · hay ăn bữa sáng". */
  subtitle?: string;
  /** e.g. "1 phần · 180 kcal". */
  meta: string;
  /** Small trailing tag such as "chưa lưu". */
  tag?: string;
  /** Adds one portion to the meal. */
  onAdd: () => void;
  addLabel: string;
  /** "…" – portions, edit, remove. */
  onMore?: () => void;
  moreLabel?: string;
  busy?: boolean;
  disabled?: boolean;
};

/**
 * A My-foods / recent row (screen 63): the row adds one portion ("+" shows it), the separate "…"
 * button opens the other actions – visible on every platform, no swipe needed.
 */
export function FoodRow({ title, thumb, subtitle, meta, tag, onAdd, addLabel, onMore, moreLabel, busy, disabled }: FoodRowProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  const off = disabled || busy;

  return (
    <View style={[styles.row, onMore ? styles.withMore : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[addLabel, subtitle, meta].filter(Boolean).join(', ')}
        accessibilityState={{ disabled: !!off, busy: !!busy }}
        disabled={off}
        onPress={onAdd}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [
          styles.main,
          {
            backgroundColor: pressed
              ? colors.surfaceNested
              : hovered && Platform.OS === 'web' && !off
                ? colors.fill
                : 'transparent',
          },
          ring.style,
        ]}>
        {thumb}
        <View style={styles.texts}>
          <Text variant="body" numberOfLines={2}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="footnote" color="secondary" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
          <View style={styles.metaLine}>
            <Text variant="footnote" color="secondary">
              {meta}
            </Text>
            {tag ? (
              <View style={[styles.tag, { borderColor: colors.separatorStrong }]}>
                <Text variant="caption" color="secondary">
                  {tag}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <View style={[styles.add, { backgroundColor: colors.tintSoft, opacity: disabled ? 0.4 : 1 }]}>
          {busy ? (
            <ActivityIndicator size="small" color={colors.tintText} />
          ) : (
            <SymbolIcon name="plus" size={16} weight="semibold" color={colors.tintText} />
          )}
        </View>
      </Pressable>
      {onMore && moreLabel ? (
        <RowActionButton symbol="ellipsis" accessibilityLabel={moreLabel} onPress={onMore} disabled={busy} />
      ) : null}
    </View>
  );
}

// Varied title widths so the placeholder rows don't line up.
const TITLE_WIDTHS: DimensionValue[] = ['58%', '44%', '66%', '50%', '38%'];

/**
 * Loading stand-in for a `FoodRow` (same height: title, subtitle and meta lines + the add button).
 * Use inside a `GroupedList` wrapped in a `SkeletonGroup`.
 */
export function FoodRowSkeleton({ index = 0 }: { index?: number }) {
  return (
    <View style={styles.row}>
      <View style={styles.main}>
        <View style={styles.texts}>
          <SkeletonText width={TITLE_WIDTHS[index % TITLE_WIDTHS.length]} />
          <SkeletonText variant="footnote" width="46%" />
          <SkeletonText variant="footnote" width="30%" />
        </View>
        <Skeleton width={32} height={32} radius={radii.pill} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  withMore: { paddingRight: spacing.xs },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH + 16,
  },
  texts: { flex: 1, gap: 2 },
  metaLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  tag: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  add: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
