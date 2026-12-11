import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { RowActionButton } from './RowActionButton';
import { useFocusRing } from './focusRing';

/** Web: a visible delete button – long-press cannot be discovered with a mouse or keyboard. */
const DELETE_BUTTON = Platform.OS === 'web';

export type MealRowProps = {
  title: string;
  /** Leading picture (`FoodThumb`: the meal photo or the main dish). */
  thumb?: React.ReactNode;
  subtitle: string;
  value: string;
  /** Opens the meal detail (screen 61). */
  onPress?: () => void;
  /** VoiceOver / screen-reader hint of the row, e.g. "Xem chi tiết, sửa hoặc xoá". */
  openHint?: string;
  /** Opens the delete confirmation; omit when the meal cannot be deleted (signed out). */
  onDelete?: () => void;
  /** Name of the VoiceOver action (iOS), e.g. "Xoá". */
  deleteLabel: string;
  /** Label of the web delete button, naming the meal: "Xoá Cà phê sữa đá". */
  deleteA11yLabel: string;
  /** The delete is being saved: a spinner instead of the chevron / trash button, row disabled. */
  deleting?: boolean;
};

/**
 * A meal in the Diary (NUT-08). Tap opens the meal detail. iOS: long-press (or the VoiceOver "Xoá"
 * action) deletes; web: a trailing trash button, reachable with Tab, does the same.
 */
export function MealRow({
  title,
  thumb,
  subtitle,
  value,
  onPress,
  openHint,
  onDelete,
  deleteLabel,
  deleteA11yLabel,
  deleting = false,
}: MealRowProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  const spinner = <ActivityIndicator size="small" color={colors.secondaryLabel} />;
  const content = (
    <>
      {thumb}
      <View style={styles.texts}>
        <Text variant="body" numberOfLines={2}>
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {subtitle}
        </Text>
      </View>
      <Text variant="headline">{value}</Text>
      {/* Web shows the spinner in place of its trash button instead. */}
      {deleting && !DELETE_BUTTON ? (
        spinner
      ) : onPress ? (
        <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" />
      ) : null}
    </>
  );

  if (DELETE_BUTTON) {
    return (
      <View style={[styles.webRow, onDelete ? styles.rowWithAction : null]}>
        {onPress ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={[title, subtitle, value].join(', ')}
            accessibilityHint={openHint}
            accessibilityState={{ disabled: deleting, busy: deleting }}
            disabled={deleting}
            onPress={onPress}
            onHoverIn={() => setHovered(true)}
            onHoverOut={() => setHovered(false)}
            onFocus={ring.onFocus}
            onBlur={ring.onBlur}
            style={({ pressed }) => [
              styles.row,
              styles.flex,
              { backgroundColor: pressed ? colors.surfaceNested : hovered ? colors.fill : 'transparent' },
              ring.style,
            ]}>
            {content}
          </Pressable>
        ) : (
          <View style={[styles.row, styles.flex]}>{content}</View>
        )}
        {deleting ? (
          <View style={styles.action}>{spinner}</View>
        ) : onDelete ? (
          <RowActionButton symbol="trash" destructive accessibilityLabel={deleteA11yLabel} onPress={onDelete} />
        ) : null}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={[title, subtitle, value].join(', ')}
      accessibilityHint={onPress ? openHint : undefined}
      accessibilityState={{ disabled: deleting, busy: deleting }}
      accessibilityActions={onDelete && !deleting ? [{ name: 'delete', label: deleteLabel }] : undefined}
      onAccessibilityAction={() => onDelete?.()}
      disabled={deleting}
      onPress={onPress}
      onLongPress={onDelete}
      style={({ pressed }) => [
        styles.row,
        { backgroundColor: pressed && (onDelete || onPress) ? colors.surfaceNested : 'transparent' },
      ]}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  webRow: { flexDirection: 'row', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: MIN_TOUCH + 16,
  },
  flex: { flex: 1 },
  texts: { flex: 1, gap: 2 },
  /** The 44-pt button's glyph lines up with the 16-pt gutter. */
  rowWithAction: { paddingRight: spacing.xs },
  /** Same box as RowActionButton, so the row keeps its size while the spinner shows. */
  action: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
