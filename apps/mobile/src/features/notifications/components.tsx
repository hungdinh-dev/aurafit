import { Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { KIND_ICON, type NotificationKind } from './kinds';

/** Rounded colour tile with a symbol (Notifications.dc.html `.nic`). */
export function IconTile({ symbol, color, size = 36 }: { symbol: SFSymbol; color: string; size?: number }) {
  return (
    <View
      style={[styles.tile, { width: size, height: size, borderRadius: size * 0.28, backgroundColor: `${color}26` }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <SymbolIcon name={symbol} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

/** Small pill action under a notification (open the related screen). */
export function PillButton({ label, onPress, tint = false }: { label: string; onPress: () => void; tint?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: tint ? colors.tintSoft : colors.fill, opacity: pressed ? 0.7 : 1 },
      ]}>
      <Text variant="subheadline" weight="600" color={tint ? 'tint' : 'label'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export type NotificationRowProps = {
  /** Lets GroupedList inset the separator past the tile (it reads `icon`). */
  icon: SFSymbol;
  kind: NotificationKind;
  title: string;
  body: string;
  time: string;
  unread: boolean;
  /** Full VoiceOver sentence: state, type, text, time, what a tap does. */
  accessibilityLabel: string;
  onToggleRead: () => void;
  action?: { label: string; onPress: () => void } | null;
};

/** One notification: tap toggles read / unread; the optional pill opens the related screen. */
export function NotificationRow({ kind, title, body, time, unread, accessibilityLabel, onToggleRead, action }: NotificationRowProps) {
  const { colors } = useTheme();
  const tone = KIND_ICON[kind];
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        onPress={() => {
          haptics.selection();
          onToggleRead();
        }}
        style={({ pressed }) => [styles.main, { backgroundColor: pressed ? colors.surfaceNested : 'transparent' }]}>
        <IconTile symbol={tone.symbol} color={colors.icon[tone.tone]} />
        <View style={styles.texts}>
          <View style={styles.head}>
            <Text variant="subheadline" weight={unread ? '600' : '400'} style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Text variant="caption" color="secondary">
              {time}
            </Text>
          </View>
          <Text variant="footnote" color="secondary" numberOfLines={3}>
            {body}
          </Text>
        </View>
        <View style={[styles.dot, { backgroundColor: unread ? colors.tint : 'transparent' }]} />
      </Pressable>
      {action ? (
        <View style={styles.actions}>
          <PillButton label={action.label} onPress={action.onPress} tint />
        </View>
      ) : null}
    </View>
  );
}

const TILE = 36;

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
  pill: {
    minHeight: MIN_TOUCH - 8,
    paddingHorizontal: spacing.md + 2,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { paddingBottom: spacing.xs },
  main: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: MIN_TOUCH + 16,
  },
  texts: { flex: 1, gap: 2 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  actions: { flexDirection: 'row', gap: spacing.sm, paddingLeft: spacing.lg + TILE + spacing.md, paddingBottom: spacing.sm },
});
