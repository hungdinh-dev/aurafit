/**
 * Loading placeholders shaped like the content they stand in for, so a screen keeps its layout
 * while data loads and nothing jumps when it arrives. Every block pulses in step (`Pulse`); with
 * Reduce Motion they stand still. Swap the skeleton for the real content wrapped in `<FadeIn>`.
 *
 *   {query.isLoading ? <SkeletonRows rows={4} icon /> : <FadeIn>…</FadeIn>}
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';

import { LIST_ICON_GAP, LIST_ICON_INSET, LIST_ICON_SIZE } from './GroupedList';
import { Pulse } from './Pulse';
import { MIN_TOUCH, radii, spacing, type TextVariant } from './theme';
import { useTheme } from './useTheme';

export type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  /** Corner radius (default 6). `radii.pill` for circles and pills. */
  radius?: number;
  style?: StyleProp<ViewStyle>;
};

/** One placeholder block. */
export function Skeleton({ width = '100%', height = 14, radius = 6, style }: SkeletonProps) {
  const { colors } = useTheme();
  return <Pulse style={[{ width, height, borderRadius: radius, backgroundColor: colors.fill }, style]} />;
}

export type SkeletonTextProps = {
  lines?: number;
  /** Text style the lines stand in for – sets bar height and line spacing. Default `body`. */
  variant?: TextVariant;
  /** Width of every line but the last (default 100%). */
  width?: DimensionValue;
  /** Width of the last line when there are several (default 60%). */
  lastWidth?: DimensionValue;
  style?: StyleProp<ViewStyle>;
};

/** Bars that take the same height as the lines of text they replace. */
export function SkeletonText({ lines = 1, variant = 'body', width = '100%', lastWidth = '60%', style }: SkeletonTextProps) {
  const { typography } = useTheme();
  const fontSize = typography[variant].fontSize ?? 17;
  const lineHeight = typography[variant].lineHeight ?? fontSize * 1.3;
  const bar = Math.round(fontSize * 0.72);
  const inset = (lineHeight - bar) / 2;
  return (
    <View style={style}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          width={lines > 1 && i === lines - 1 ? lastWidth : width}
          height={bar}
          radius={bar / 2}
          style={{ marginVertical: inset }}
        />
      ))}
    </View>
  );
}

/** Wraps a loading layout: one "Loading…" element for screen readers instead of empty blocks. */
export function SkeletonGroup({ style, children }: { style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { t } = useTranslation('common');
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t('loading')}
      accessibilityState={{ busy: true }}
      style={style}>
      {children}
    </View>
  );
}

// Varied title widths so the rows don't look like a barcode.
const ROW_WIDTHS: DimensionValue[] = ['58%', '42%', '66%', '50%', '36%', '62%'];

export type SkeletonRowsProps = {
  rows?: number;
  /** Rows have an icon tile (Settings-style `ListRow icon`). */
  icon?: boolean;
  /** Rows have a second line. */
  subtitle?: boolean;
  /** Rows have a right-aligned value. */
  value?: boolean;
  /** Section caption above the group. */
  header?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Stand-in for a `GroupedList` of `ListRow`s. */
export function SkeletonRows({ rows = 3, icon = false, subtitle = false, value = false, header = false, style }: SkeletonRowsProps) {
  const { colors } = useTheme();
  return (
    <SkeletonGroup style={[styles.section, style]}>
      {header ? <SkeletonText variant="footnote" width="32%" style={styles.caption} /> : null}
      <View style={[styles.group, { backgroundColor: colors.surface }]}>
        {Array.from({ length: rows }, (_, i) => (
          <View key={i}>
            {i > 0 ? (
              <View
                style={{
                  height: StyleSheet.hairlineWidth,
                  backgroundColor: colors.separator,
                  marginLeft: icon ? LIST_ICON_INSET : spacing.lg,
                }}
              />
            ) : null}
            <View style={[styles.row, { minHeight: subtitle ? 60 : MIN_TOUCH + 8 }]}>
              {icon ? <Skeleton width={LIST_ICON_SIZE} height={LIST_ICON_SIZE} radius={LIST_ICON_SIZE / 2} style={styles.icon} /> : null}
              <View style={styles.texts}>
                <SkeletonText width={ROW_WIDTHS[i % ROW_WIDTHS.length]} />
                {subtitle ? <SkeletonText variant="footnote" width="38%" /> : null}
              </View>
              {value ? <SkeletonText variant="subheadline" width={48} /> : null}
            </View>
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}

export type SkeletonCardProps = {
  /** Body lines under the heading (default 2). */
  lines?: number;
  /** Heading bar (default true). */
  heading?: boolean;
  /** Custom placeholder content instead of heading + lines. */
  children?: React.ReactNode;
  level?: 'surface' | 'nested';
  style?: StyleProp<ViewStyle>;
};

/** Stand-in for a `Card`. */
export function SkeletonCard({ lines = 2, heading = true, children, level = 'surface', style }: SkeletonCardProps) {
  const { colors } = useTheme();
  return (
    <SkeletonGroup
      style={[
        styles.card,
        {
          backgroundColor: level === 'surface' ? colors.surface : colors.surfaceNested,
          borderRadius: level === 'surface' ? radii.group : radii.inner,
        },
        style,
      ]}>
      {children ?? (
        <>
          {heading ? <SkeletonText variant="headline" width="45%" /> : null}
          {lines > 0 ? <SkeletonText lines={lines} variant="subheadline" /> : null}
        </>
      )}
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  group: { borderRadius: radii.group, overflow: 'hidden' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  texts: { flex: 1, gap: 2 },
  /** Same spacing as ListRow: 14 pt from the icon to the title. */
  icon: { marginRight: LIST_ICON_GAP - spacing.md },
  card: { padding: spacing.lg, gap: spacing.sm, overflow: 'hidden' },
});
