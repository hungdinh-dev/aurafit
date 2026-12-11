import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { decorativeSvgProps } from '@/features/auth/icons';
import { SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

/**
 * Balance wheel (OnbPlan): one ring segment per pillar of Q1. The user's picks are filled, the
 * first one strongest; no scores – the survey knows priorities, not results.
 */
export function BalanceWheel({ count, picked, size = 120 }: { count: number; picked: readonly number[]; size?: number }) {
  const { colors } = useTheme();
  const stroke = 16;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gap = count > 1 ? 6 : 0;
  const seg = c / Math.max(1, count);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} {...decorativeSvgProps}>
      {Array.from({ length: count }, (_, i) => {
        const rank = picked.indexOf(i);
        const opacity = rank < 0 ? 1 : [1, 0.75, 0.55][rank] ?? 0.55;
        return (
          <Circle
            key={i}
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={rank < 0 ? colors.fill : colors.tint}
            strokeOpacity={opacity}
            strokeWidth={stroke}
            strokeDasharray={`${Math.max(0, seg - gap)} ${c}`}
            strokeDashoffset={-(i * seg)}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        );
      })}
    </Svg>
  );
}

/** Protein / carb / fat share of kcal as one bar (data colors). */
export function MacroBar({ protein, carb, fat }: { protein: number; carb: number; fat: number }) {
  const { colors } = useTheme();
  const parts = [
    { kcal: protein * 4, color: colors.data.protein },
    { kcal: carb * 4, color: colors.data.carb },
    { kcal: fat * 9, color: colors.data.fat },
  ];
  return (
    <View style={styles.macroBar} aria-hidden>
      {parts.map((p, i) => (
        <View key={i} style={{ flex: Math.max(1, p.kcal), backgroundColor: p.color }} />
      ))}
    </View>
  );
}

/** Seven small day markers (Mon…Sun), filled on the task's days. */
export function DayDots({ days, labels }: { days: readonly number[]; labels: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.dots} aria-hidden>
      {labels.map((label, i) => {
        const on = days.includes(i + 1);
        return (
          <View key={label} style={[styles.dot, { backgroundColor: on ? colors.tint : colors.fill }]}>
            <Text variant="caption" weight="600" color={on ? 'onTint' : 'secondary'} style={styles.dotText}>
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** One row of the 12-week roadmap with its timeline dot. */
export function PhaseRow({ when, title, desc, now, last }: { when: string; title: string; desc: string; now: boolean; last: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.phase}>
      <View style={styles.rail}>
        <View
          style={[
            styles.phaseDot,
            now ? { backgroundColor: colors.tint } : { borderWidth: 2, borderColor: colors.tertiaryLabel },
          ]}
        />
        {last ? null : <View style={[styles.line, { backgroundColor: colors.separator }]} />}
      </View>
      <View style={styles.phaseText}>
        <Text variant="footnote" weight="600" color={now ? 'tint' : 'secondary'}>
          {when}
        </Text>
        <Text variant="headline">{title}</Text>
        <Text variant="subheadline" color="secondary">
          {desc}
        </Text>
      </View>
    </View>
  );
}

/** Icon tile + title + description row (tools list, built-from-answers). */
export function IconRow({ symbol, title, desc, border }: { symbol?: SFSymbol; title: string; desc: string; border: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.iconRow, border ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
      {symbol ? (
        <View style={[styles.tile, { backgroundColor: colors.tintSoft }]}>
          <SymbolIcon name={symbol} size={18} color="tint" />
        </View>
      ) : null}
      <View style={styles.flex}>
        <Text variant="body" weight="600">
          {title}
        </Text>
        <Text variant="footnote" color="secondary">
          {desc}
        </Text>
      </View>
    </View>
  );
}

/** Small numbered heading badge ("01"). */
export function StepBadge({ n }: { n: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.badge, { backgroundColor: colors.fill }]} aria-hidden>
      <Text variant="caption" weight="700" color="secondary">
        {String(n).padStart(2, '0')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  macroBar: { flexDirection: 'row', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 },
  dots: { flexDirection: 'row', gap: 4 },
  dot: { flex: 1, height: 24, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontSize: 10, lineHeight: 12 },
  phase: { flexDirection: 'row', gap: spacing.md },
  rail: { width: 14, alignItems: 'center' },
  phaseDot: { width: 14, height: 14, borderRadius: 7, marginTop: 2 },
  line: { flex: 1, width: 2, marginVertical: spacing.xs },
  phaseText: { flex: 1, gap: 2, paddingBottom: spacing.lg },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  tile: { width: 36, height: 36, borderRadius: radii.tile + 2, alignItems: 'center', justifyContent: 'center' },
  badge: { borderRadius: radii.tile, paddingHorizontal: 6, paddingVertical: 2 },
});
