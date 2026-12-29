import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineIcon, MIN_TOUCH, Text, haptics, spacing, useTheme, type SFSymbol } from '@/ui';

import type { PartStatus } from '../form';

/** One part of the check-in: name, where its number comes from, the tick, then its control. */
export function PartCard({ symbol, title, note, tick, children }: {
  symbol: SFSymbol;
  title: string;
  note: string;
  /** The tick confirms the number shown; on a saved part it has nothing to do. */
  tick?: { label: string; status: PartStatus; onPress: () => void };
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View role="group" aria-label={title} style={[styles.card, { backgroundColor: colors.surfaceNested }]}>
      <View style={styles.head}>
        <LineIcon name={symbol} size={22} />
        <Text variant="headline">{title}</Text>
        <Text variant="footnote" color="secondary" align="right" style={styles.note}>
          {note}
        </Text>
        {tick ? <Tick {...tick} /> : null}
      </View>
      {children}
    </View>
  );
}

function Tick({ label, status, onPress }: { label: string; status: PartStatus; onPress: () => void }) {
  const { colors } = useTheme();
  const on = status !== 'suggested';
  const saved = status === 'saved';
  return (
    <Pressable
      role="checkbox"
      aria-label={label}
      aria-checked={on}
      aria-disabled={saved}
      disabled={saved}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.touch, { opacity: pressed ? 0.6 : 1 }]}>
      <View style={[styles.circle, on ? { backgroundColor: colors.tint } : { borderWidth: 1.5, borderColor: colors.separatorStrong }]}>
        {on ? <LineIcon name="checkmark" size={18} strokeWidth={2.6} color={colors.onTint} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, paddingTop: 6, paddingRight: spacing.sm, paddingBottom: 14, paddingLeft: spacing.lg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: MIN_TOUCH },
  note: { flex: 1, minWidth: 0 },
  touch: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  circle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
