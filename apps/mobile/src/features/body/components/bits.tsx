import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';

export type TagTone = 'good' | 'warn' | 'plain';

/** Small word pill: "Rõ", "Chưa rõ", "Khá chắc". */
export function Tag({ label, tone = 'plain' }: { label: string; tone?: TagTone }) {
  const { colors } = useTheme();
  const bg = tone === 'good' ? colors.tintSoft : tone === 'warn' ? colors.warningSoft : colors.fill;
  const fg = tone === 'good' ? colors.tintText : tone === 'warn' ? colors.warning : colors.secondaryLabel;
  return (
    <View style={[styles.tag, { backgroundColor: bg }]}>
      <Text variant="caption" weight="600" color={fg}>
        {label}
      </Text>
    </View>
  );
}

/** Grouped block with free-form rows (the kit's `ListRow` holds one short value only). */
export function Group({ header, footer, children }: { header?: string; footer?: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      {header ? (
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      <View style={[styles.group, { backgroundColor: colors.surface }]}>{children}</View>
      {footer ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

export function GroupRow({ first, children, column }: { first?: boolean; children: ReactNode; column?: boolean }) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.row,
        column ? styles.column : styles.line,
        first ? null : { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator },
      ]}>
      {children}
    </View>
  );
}

/** Label with an optional note, and its value on the right. */
export function InfoRow({ first, label, value, note }: { first?: boolean; label: string; value: string; note?: string }) {
  return (
    <GroupRow first={first}>
      <View style={styles.texts}>
        <Text>{label}</Text>
        {note ? (
          <Text variant="footnote" color="secondary">
            {note}
          </Text>
        ) : null}
      </View>
      <Text weight="600" style={styles.tabular}>
        {value}
      </Text>
    </GroupRow>
  );
}

/** Row that opens and closes the rows under it. */
export function DisclosureRow({ title, hint, open, onToggle }: { title: string; hint?: string; open: boolean; onToggle: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={() => {
        haptics.selection();
        onToggle();
      }}
      style={[styles.row, styles.line]}>
      <View style={styles.texts}>
        <Text weight="600">{title}</Text>
        {hint ? (
          <Text variant="footnote" color="secondary">
            {hint}
          </Text>
        ) : null}
      </View>
      <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={13} color="secondary" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tag: { borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' },
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  group: { borderRadius: radii.group, overflow: 'hidden' },
  row: { paddingHorizontal: spacing.lg, paddingVertical: 10, minHeight: 52 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  column: { gap: spacing.sm },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
