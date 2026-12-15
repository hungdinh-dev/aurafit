import type { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Line, Polygon, Polyline } from 'react-native-svg';

import {
  Card,
  GlassSurface,
  MIN_TOUCH,
  SkeletonText,
  SymbolIcon,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { parseDecimal } from './tdee';

// ---------------------------------------------------------------------------------------------
// Number input card (age / height / weight / body fat / target weight)

export type NumberFieldProps = {
  label: string;
  unit: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  /** Formats the value in the app language ("74,5"). */
  format: (value: number) => string;
  /** Shown while the typed text is not a number in [min, max]. */
  rangeMessage: string;
  decrementLabel: string;
  incrementLabel: string;
  decimals?: boolean;
};

/**
 * Value you can type (keyboard / screen reader) or nudge with −/+ (mockup stepper cards). A typed
 * value is applied as soon as it is valid; leaving the field shows the applied value again.
 */
export function NumberField({
  label,
  unit,
  value,
  onChange,
  min,
  max,
  step,
  format,
  rangeMessage,
  decrementLabel,
  incrementLabel,
  decimals = false,
}: NumberFieldProps) {
  const { colors, typography } = useTheme();
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft == null ? value : parseDecimal(draft);
  const invalid = draft != null && (parsed == null || parsed < min || parsed > max);

  const nudge = (delta: number) => {
    const next = Math.round(Math.min(max, Math.max(min, value + delta)) * 10) / 10;
    setDraft(null);
    if (next !== value) {
      haptics.selection();
      onChange(next);
    }
  };

  return (
    <Card padding={spacing.md} style={styles.numberCard}>
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
      <View style={styles.numberRow}>
        <RoundButton symbol="minus" label={decrementLabel} disabled={value - step < min} onPress={() => nudge(-step)} />
        <View style={styles.numberValue}>
          <TextInput
            value={draft ?? format(value)}
            onChangeText={(text) => {
              setDraft(text);
              const n = parseDecimal(text);
              if (n != null && n >= min && n <= max) onChange(decimals ? Math.round(n * 10) / 10 : Math.round(n));
            }}
            onBlur={() => setDraft(null)}
            onSubmitEditing={() => setDraft(null)}
            keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
            inputMode={decimals ? 'decimal' : 'numeric'}
            returnKeyType="done"
            selectTextOnFocus
            maxLength={5}
            accessibilityLabel={`${label} (${unit})`}
            accessibilityHint={rangeMessage}
            selectionColor={colors.tint}
            style={[
              typography.metric,
              styles.numberInput,
              { color: colors.label, backgroundColor: colors.fill, borderColor: invalid ? colors.destructive : 'transparent' },
            ]}
          />
          <Text variant="subheadline" color="secondary">
            {unit}
          </Text>
        </View>
        <RoundButton symbol="plus" label={incrementLabel} disabled={value + step > max} onPress={() => nudge(step)} />
      </View>
      {invalid ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
          {rangeMessage}
        </Text>
      ) : null}
    </Card>
  );
}

function RoundButton({
  symbol,
  label,
  disabled,
  onPress,
}: {
  symbol: SFSymbol;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: colors.fill, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
        ring.style,
      ]}>
      <SymbolIcon name={symbol} size={16} weight="semibold" />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Radio rows (activity level, pace)

export type ChoiceRowProps = {
  title: string;
  subtitle?: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
  /** Right column (kcal value, pills…). */
  trailing?: React.ReactNode;
  accessibilityLabel?: string;
  first?: boolean;
};

/** Selectable row inside a `ChoiceGroup` (role radio, ≥ 44 pt, keyboard focus ring). */
export function ChoiceRow({ title, subtitle, detail, selected, onPress, trailing, accessibilityLabel, first }: ChoiceRowProps) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="radio"
      aria-checked={selected}
      accessibilityLabel={accessibilityLabel ?? [title, subtitle, detail].filter(Boolean).join(', ')}
      onPress={() => {
        if (!selected) haptics.selection();
        onPress();
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? colors.tintSoft : pressed ? colors.fill : 'transparent',
          borderTopColor: colors.separator,
          borderTopWidth: first ? 0 : StyleSheet.hairlineWidth,
        },
        ring.style,
      ]}>
      <View style={[styles.radio, { borderColor: selected ? colors.tint : colors.tertiaryLabel }]}>
        {selected ? <View style={[styles.radioDot, { backgroundColor: colors.tint }]} /> : null}
      </View>
      <View style={styles.flex}>
        <Text variant="body" weight={selected ? '600' : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" color="secondary">
            {subtitle}
          </Text>
        ) : null}
        {detail ? (
          <Text variant="footnote" color="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

/** Card holding `ChoiceRow`s, announced as a radio group. */
export function ChoiceGroup({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.group, { backgroundColor: colors.surface }]}>
      {children}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Small blocks

/** Section caption above a card (HIG footnote, header role). */
export function SectionTitle({ children }: { children: string }) {
  return (
    <Text variant="footnote" color="secondary" accessibilityRole="header" style={styles.sectionTitle}>
      {children}
    </Text>
  );
}

/** Icon + text note (info / warning). */
export function Note({ text, tone = 'info', icon }: { text: string; tone?: 'info' | 'warning'; icon?: SFSymbol }) {
  const { colors } = useTheme();
  const warning = tone === 'warning';
  return (
    <View
      style={[styles.note, { backgroundColor: warning ? colors.warningSoft : colors.fill }]}
      accessible
      accessibilityLabel={text}>
      <SymbolIcon
        name={icon ?? (warning ? 'exclamationmark.triangle.fill' : 'info.circle')}
        size={16}
        color={warning ? colors.warning : colors.secondaryLabel}
      />
      <Text variant="footnote" color={warning ? 'label' : 'secondary'} style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

/** Numbered explanation list ("Vì sao con số này?"). */
export function StepList({ items }: { items: readonly string[] }) {
  const { colors } = useTheme();
  return (
    <View style={styles.steps}>
      {items.map((item, i) => (
        <View key={i} style={styles.step}>
          <View style={[styles.stepNo, { backgroundColor: colors.tintSoft }]}>
            <Text variant="caption" color="tint">
              {String(i + 1)}
            </Text>
          </View>
          <Text variant="subheadline" style={styles.flex}>
            {item}
          </Text>
        </View>
      ))}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Macro split

export function MacroSplit({ targets, format }: { targets: nutrition.NutritionTargets; format: (n: number) => string }) {
  const { t } = useTranslation('tools');
  const { colors } = useTheme();
  const energy = {
    protein: targets.protein_g * 4,
    carb: targets.carb_g * 4,
    fat: targets.fat_g * 9,
  };
  const total = Math.max(1, energy.protein + energy.carb + energy.fat);
  const pct = {
    protein: Math.round((energy.protein / total) * 100),
    fat: Math.round((energy.fat / total) * 100),
    carb: 0,
  };
  pct.carb = Math.max(0, 100 - pct.protein - pct.fat);
  const items = [
    { key: 'protein', name: t('tdee.macros.protein'), g: targets.protein_g, pct: pct.protein, color: colors.data.protein },
    { key: 'carb', name: t('tdee.macros.carb'), g: targets.carb_g, pct: pct.carb, color: colors.data.carb },
    { key: 'fat', name: t('tdee.macros.fat'), g: targets.fat_g, pct: pct.fat, color: colors.data.fat },
  ] as const;

  return (
    <View style={styles.macros}>
      <View
        style={[styles.macroBar, { backgroundColor: colors.fill }]}
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('tdee.macros.barA11y', { p: pct.protein, c: pct.carb, f: pct.fat })}>
        {items.map((m) => (m.pct > 0 ? <View key={m.key} style={{ flex: m.pct, backgroundColor: m.color }} /> : null))}
      </View>
      <View style={styles.macroItems}>
        {items.map((m) => (
          <View
            key={m.key}
            style={styles.macroItem}
            accessible
            accessibilityLabel={t('tdee.macros.itemA11y', { name: m.name, g: format(m.g), pct: m.pct })}>
            <View style={styles.macroName}>
              <View style={[styles.swatch, { backgroundColor: m.color }]} />
              <Text variant="footnote" color="secondary">
                {m.name}
              </Text>
            </View>
            <Text variant="headline">{t('tdee.macros.grams', { g: format(m.g) })}</Text>
            <Text variant="caption" color="secondary">
              {t('tdee.macros.pct', { pct: m.pct })}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Roadmap chart

const CHART_HEIGHT = 150;
const PAD = { top: 10, bottom: 10, left: 4, right: 4 };

/**
 * Weekly weight forecast (CalcTdee mockup): accent line + soft area, dashed target line. The
 * chart is one image for screen readers; the caption under it says the same in words.
 */
export function RoadmapChart({
  points,
  targetKg,
  accessibilityLabel,
  startLabel,
  endLabel,
  targetLabel,
}: {
  points: readonly nutrition.WeightPathPoint[];
  targetKg: number | null;
  accessibilityLabel: string;
  startLabel: string;
  endLabel: string;
  targetLabel: string | null;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const values = points.map((p) => p.weightKg).concat(targetKg != null ? [targetKg] : []);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(2, max - min);
  const lo = min - span * 0.15;
  const hi = max + span * 0.15;
  const lastWeek = points.length > 0 ? points[points.length - 1]!.week : 1;
  const x = (week: number) => PAD.left + (week / Math.max(1, lastWeek)) * (width - PAD.left - PAD.right);
  const y = (kg: number) => PAD.top + (1 - (kg - lo) / (hi - lo)) * (CHART_HEIGHT - PAD.top - PAD.bottom);
  const line = points.map((p) => `${x(p.week)},${y(p.weightKg)}`).join(' ');
  const area = `${x(0)},${CHART_HEIGHT} ${line} ${x(lastWeek)},${CHART_HEIGHT}`;

  return (
    <View style={styles.chart}>
      {targetLabel ? (
        <Text variant="caption" color="secondary" align="right">
          {targetLabel}
        </Text>
      ) : null}
      <View
        onLayout={onLayout}
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
        style={{ height: CHART_HEIGHT }}>
        {width > 0 && points.length > 1 ? (
          <Svg width={width} height={CHART_HEIGHT}>
            <Polygon points={area} fill={colors.tintSoft} />
            {targetKg != null ? (
              <Line
                x1={PAD.left}
                x2={width - PAD.right}
                y1={y(targetKg)}
                y2={y(targetKg)}
                stroke={colors.secondaryLabel}
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            ) : null}
            <Polyline
              points={line}
              fill="none"
              stroke={colors.tint}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </Svg>
        ) : null}
      </View>
      <View style={styles.chartAxis} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="caption" color="secondary">
          {startLabel}
        </Text>
        <Text variant="caption" color="secondary">
          {endLabel}
        </Text>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Bottom action bar

/** Height the floating bar takes (for `Screen bottomInset`). */
export const ACTION_BAR_HEIGHT = 96;

/**
 * Floating glass bar (CalcTdee mockup): a caption + value on the left, the main action on the
 * right. `value` null: still loading (placeholder line).
 */
export function ActionBar({ caption, value, children }: { caption: string; value: string | null; children: React.ReactNode }) {
  const { t } = useTranslation('common');
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.barWrap, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      <GlassSurface style={styles.bar}>
        <View style={styles.flex} accessible accessibilityLabel={`${caption}: ${value ?? t('loading')}`}>
          <Text variant="caption" color="secondary" numberOfLines={1}>
            {caption}
          </Text>
          {value === null ? (
            <SkeletonText variant="headline" width={96} />
          ) : (
            <Text variant="headline" numberOfLines={1}>
              {value}
            </Text>
          )}
        </View>
        {children}
      </GlassSurface>
    </View>
  );
}


// ---------------------------------------------------------------------------------------------
// Calculator pieces (CalcMacro / CalcBody / CalcWater)

/** Small colour dot of a legend (never the only carrier of meaning – always next to a label). */
export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }} />;
}

/** Rounded label with a colour dot (BMI / body-fat category). */
export function CategoryPill({ label, color }: { label: string; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.pill, { backgroundColor: colors.fill }]}>
      {color ? <Dot color={color} /> : null}
      <Text variant="footnote" weight="600">
        {label}
      </Text>
    </View>
  );
}

/** Row with a title (and caption) on the left and a control or value on the right. */
export function ValueRow({
  title,
  subtitle,
  dot,
  trailing,
  first,
}: {
  title: string;
  subtitle?: string;
  dot?: string;
  trailing?: React.ReactNode;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.valueRow,
        { borderTopColor: colors.separator, borderTopWidth: first ? 0 : StyleSheet.hairlineWidth },
      ]}>
      <View style={styles.flex}>
        <View style={styles.macroName}>
          {dot ? <Dot color={dot} /> : null}
          <Text variant="body">{title}</Text>
        </View>
        {subtitle ? (
          <Text variant="footnote" color="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
    </View>
  );
}

const DONUT_SIZE = 128;
const DONUT_STROKE = 16;

/**
 * Energy split ring (CalcMacro mockup): one arc per macro in its data colour, kcal in the middle.
 * One image for screen readers (`accessibilityLabel` says the shares in words).
 */
export function Donut({
  parts,
  center,
  centerUnit,
  accessibilityLabel,
}: {
  parts: readonly { value: number; color: string }[];
  center: string;
  centerUnit: string;
  accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  const r = (DONUT_SIZE - DONUT_STROKE) / 2;
  const circumference = 2 * Math.PI * r;
  const total = parts.reduce((sum, p) => sum + p.value, 0) || 1;
  const arcs = parts.map((p, i) => {
    const length = (p.value / total) * circumference;
    const before = parts.slice(0, i).reduce((sum, q) => sum + (q.value / total) * circumference, 0);
    const gap = length > 4 ? 2.5 : 0;
    return { color: p.color, dash: `${Math.max(0, length - gap)} ${circumference}`, offset: -before };
  });
  return (
    <View
      style={styles.donut}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}>
      <Svg width={DONUT_SIZE} height={DONUT_SIZE}>
        <Circle cx={DONUT_SIZE / 2} cy={DONUT_SIZE / 2} r={r} fill="none" stroke={colors.fill} strokeWidth={DONUT_STROKE} />
        {arcs.map((a, i) => (
          <Circle
            key={i}
            cx={DONUT_SIZE / 2}
            cy={DONUT_SIZE / 2}
            r={r}
            fill="none"
            stroke={a.color}
            strokeWidth={DONUT_STROKE}
            strokeDasharray={a.dash}
            strokeDashoffset={a.offset}
            transform={`rotate(-90 ${DONUT_SIZE / 2} ${DONUT_SIZE / 2})`}
          />
        ))}
      </Svg>
      <View style={styles.donutCenter} pointerEvents="none">
        <Text variant="headline">{center}</Text>
        <Text variant="caption" color="secondary">
          {centerUnit}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // 2 × 44 pt buttons + input + unit + padding need ~236 pt: narrower cards wrap to their own row instead of overlapping.
  numberCard: { gap: spacing.sm, flex: 1, minWidth: 240 },
  numberRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  numberValue: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  numberInput: {
    minWidth: 64,
    maxWidth: 96,
    minHeight: MIN_TOUCH,
    textAlign: 'center',
    borderRadius: radii.field,
    borderWidth: 1,
    paddingHorizontal: spacing.xs,
  },
  round: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  group: { borderRadius: radii.group, overflow: 'hidden' },
  choice: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, minHeight: 56 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  sectionTitle: { paddingHorizontal: spacing.xs, marginBottom: -spacing.sm },
  note: { flexDirection: 'row', gap: spacing.sm, padding: spacing.md, borderRadius: radii.inner, alignItems: 'flex-start' },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  stepNo: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  macros: { gap: spacing.md },
  macroBar: { flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 },
  macroItems: { flexDirection: 'row', gap: spacing.sm },
  macroItem: { flex: 1, gap: 2 },
  macroName: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swatch: { width: 10, height: 10, borderRadius: 3 },
  chart: { gap: spacing.xs },
  chartAxis: { flexDirection: 'row', justifyContent: 'space-between' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.md, minHeight: 32, borderRadius: radii.pill },
  valueRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 60, paddingVertical: spacing.sm },
  donut: { width: DONUT_SIZE, height: DONUT_SIZE },
  donutCenter: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  barWrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter },
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radii.group },
});
