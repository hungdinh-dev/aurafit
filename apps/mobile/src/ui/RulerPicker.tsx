/**
 * UI-04 load ruler: a big readout (tap to type a value), a horizontal ruler you drag under a centre
 * needle – one tick per load step of the user's gym, labelled major ticks, dots for "last time" and
 * "personal best" – and −/+ buttons (44 pt) for precise steps and for mouse / switch users.
 * The ruler is an `adjustable` element (VoiceOver swipe up/down, web arrow keys).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type KeyDownEvent,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptics } from './haptics';
import { clean, defaultMajorEvery, isMultiple, nearestIndex, parseTyped, snapToStep, stepValues, valueAt } from './pickerMath';
import { SnapScroller } from './SnapScroller';
import { SymbolIcon } from './Symbol';
import { Text } from './Text';
import { MIN_TOUCH, radii, spacing } from './theme';
import { useTheme } from './useTheme';

const TICK = 12;
const RULER_H = 76;
const IS_WEB = Platform.OS === 'web';

export type RulerMark = { value: number; kind: 'last' | 'best'; label: string };

export type RulerPickerProps = {
  value: number;
  onChange: (value: number) => void;
  /** One tick = one step (the gym's load step). */
  step: number;
  min: number;
  max: number;
  /** Labelled tick every this many units (default: a round multiple of `step`, ≥ 4 steps). */
  majorEvery?: number;
  /** "Last time" / "personal best" dots on the ruler; their labels form the legend between −/+. */
  marks?: RulerMark[];
  /** Number only, e.g. "62,5" (the unit is shown apart). */
  format: (value: number) => string;
  /** Name of the control (already translated), e.g. "Tạ". */
  label: string;
  /** Unit after the readout, e.g. "kg". */
  unit: string;
  /**
   * Optional list of the loads that really exist (fixed dumbbells / kettlebells, plates), ascending.
   * One tick per entry; overrides `min` / `max` / `step` for the ticks.
   */
  values?: readonly number[];
  /** `stacked` (board 31b): label + hint, big centred number. `inline` (board L3b): label left, number right. */
  layout?: 'stacked' | 'inline';
  /** Small note right of the label in the stacked layout, e.g. "Bước 2 kg theo kho dụng cụ". */
  hint?: string;
  /** Horizontal padding of the text rows; the ruler itself runs edge to edge (default 16). */
  inset?: number;
  style?: StyleProp<ViewStyle>;
};

export function RulerPicker({
  value,
  onChange,
  step,
  min,
  max,
  majorEvery,
  marks = [],
  format,
  label,
  unit,
  values: valuesProp,
  layout = 'stacked',
  hint,
  inset = spacing.lg,
  style,
}: RulerPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation('common');
  const [width, setWidth] = useState(0);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const values = valuesProp && valuesProp.length > 0 ? valuesProp : stepValues(min, max, step);
  const major = majorEvery ?? defaultMajorEvery(step);
  const index = nearestIndex(values, value);
  const first = values[0] as number;
  const last = values[values.length - 1] as number;
  const lower = [...values].reverse().find((v) => v < value - 1e-9);
  const higher = values.find((v) => v > value + 1e-9);
  const markColor = (kind: RulerMark['kind']) => (kind === 'best' ? colors.streak : colors.secondaryLabel);
  const markAt = new Map<number, RulerMark>();
  for (const m of marks) if (m.value >= first - 1e-9 && m.value <= last + 1e-9) markAt.set(nearestIndex(values, m.value), m);

  const set = (next: number | undefined) => {
    if (next === undefined || next === value) return;
    haptics.selection();
    onChange(next);
  };
  const pickIndex = (i: number) => {
    const next = valueAt(values, i);
    if (next !== value) onChange(next);
  };
  const snapTyped = (n: number) =>
    valuesProp && valuesProp.length > 0 ? valueAt(values, nearestIndex(values, n)) : snapToStep(n, step, min, max);

  const startTyping = () => {
    setDraft(format(value));
    setEditing(true);
  };
  const commit = () => {
    const n = parseTyped(draft);
    setEditing(false);
    if (n !== null) set(snapTyped(n));
  };

  const onKeyDown = (e: KeyDownEvent) => {
    const moves: Record<string, () => void> = {
      ArrowRight: () => set(higher),
      ArrowUp: () => set(higher),
      ArrowLeft: () => set(lower),
      ArrowDown: () => set(lower),
      PageUp: () => set(valueAt(values, index + 5)),
      PageDown: () => set(valueAt(values, index - 5)),
      Home: () => set(first),
      End: () => set(last),
    };
    const move = moves[e.nativeEvent.key];
    if (!move) return;
    e.preventDefault();
    move();
  };

  const delta = (to: number | undefined) => `${format(clean(Math.abs((to ?? value) - value)))} ${unit}`;
  const typeLabel = t('picker.typeValue', { unit });
  const big = layout === 'stacked';

  const readout = editing ? (
    <TextInput
      value={draft}
      onChangeText={setDraft}
      autoFocus
      selectTextOnFocus
      keyboardType="decimal-pad"
      returnKeyType="done"
      // Single-line inputs blur on submit (native and react-native-web), so Return / Enter commits
      // through onBlur, once.
      onBlur={commit}
      accessibilityLabel={typeLabel}
      style={[
        big ? styles.bigNumber : styles.inlineNumber,
        styles.input,
        { color: colors.label, borderColor: colors.tint, backgroundColor: colors.fill },
      ]}
    />
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={typeLabel}
      accessibilityValue={{ text: `${format(value)} ${unit}` }}
      onPress={startTyping}
      style={[styles.readout, big ? styles.readoutBig : null]}>
      <Text variant={big ? 'metricLarge' : 'metric'} style={big ? styles.bigNumber : styles.inlineNumber} numberOfLines={1}>
        {format(value)}
      </Text>
      <Text variant={big ? 'headline' : 'subheadline'} color="secondary">
        {unit}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, style]}>
      {big ? (
        <>
          <View style={[styles.header, { paddingHorizontal: inset }]}>
            <Text variant="footnote" color="secondary">
              {label}
            </Text>
            {hint ? (
              <Text variant="caption" color="tertiary" style={styles.hint} numberOfLines={1}>
                {hint}
              </Text>
            ) : null}
          </View>
          <View style={styles.center}>{readout}</View>
        </>
      ) : (
        <View style={[styles.inlineHeader, { paddingHorizontal: inset }]}>
          <Text variant="body" style={styles.flex}>
            {label}
          </Text>
          {readout}
        </View>
      )}

      <View
        onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        aria-valuenow={value}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuetext={`${format(value)} ${unit}`}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(e.nativeEvent.actionName === 'increment' ? higher : lower)}
        tabIndex={IS_WEB ? 0 : undefined}
        onKeyDown={IS_WEB ? onKeyDown : undefined}
        style={styles.ruler}>
        {width > 0 ? (
          <SnapScroller
            horizontal
            count={values.length}
            itemSize={TICK}
            viewport={width}
            cross={RULER_H}
            index={index}
            onIndexChange={pickIndex}
            renderItem={(i) => {
              const v = valueAt(values, i);
              const isMajor = isMultiple(v, major);
              const mark = markAt.get(i);
              const distance = Math.abs(i - index);
              const fade = distance <= 9 ? 1 : Math.max(0.15, 1 - (distance - 9) * 0.15);
              return (
                <Pressable accessible={false} focusable={false} onPress={() => set(v)} style={styles.tick}>
                  {mark ? <View style={[styles.markDot, { backgroundColor: markColor(mark.kind) }]} /> : null}
                  <View
                    style={[
                      styles.line,
                      { height: isMajor ? 26 : 14, opacity: fade, backgroundColor: mark ? markColor(mark.kind) : colors.tertiaryLabel },
                    ]}
                  />
                  {isMajor ? (
                    <View pointerEvents="none" style={[styles.tickLabel, { opacity: fade }]}>
                      <Text variant="caption" color="tertiary" numberOfLines={1} style={styles.tickText}>
                        {format(v)}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              );
            }}
          />
        ) : null}
        <View pointerEvents="none" style={[styles.needle, { left: width / 2 - 2, backgroundColor: colors.tint }]} />
      </View>

      <View style={[styles.controls, { paddingHorizontal: inset }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('picker.decrease', { value: delta(lower) })}
          disabled={lower === undefined}
          onPress={() => set(lower)}
          style={({ pressed }) => [
            styles.stepBtn,
            { backgroundColor: colors.fill, opacity: lower === undefined ? 0.35 : pressed ? 0.6 : 1 },
          ]}>
          <SymbolIcon name="minus" size={18} weight="semibold" />
        </Pressable>
        <View style={styles.legend}>
          {marks.map((m) => (
            <View key={`${m.kind}-${m.value}`} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: markColor(m.kind) }]} />
              <Text variant="caption" color="secondary">
                {m.label}
              </Text>
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('picker.increase', { value: delta(higher) })}
          disabled={higher === undefined}
          onPress={() => set(higher)}
          style={({ pressed }) => [
            styles.stepBtn,
            { backgroundColor: colors.fill, opacity: higher === undefined ? 0.35 : pressed ? 0.6 : 1 },
          ]}>
          <SymbolIcon name="plus" size={18} weight="semibold" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  hint: { flexShrink: 1, textAlign: 'right' },
  center: { alignItems: 'center' },
  inlineHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH },
  flex: { flex: 1 },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs, minHeight: MIN_TOUCH, justifyContent: 'center' },
  readoutBig: { minHeight: 56 },
  bigNumber: { fontSize: 48, lineHeight: 56 },
  inlineNumber: { fontSize: 28, lineHeight: 34 },
  input: {
    minWidth: 120,
    textAlign: 'center',
    fontWeight: '700',
    borderWidth: 2,
    borderRadius: radii.field,
    paddingHorizontal: spacing.md,
  },
  ruler: { height: RULER_H, position: 'relative' },
  tick: { width: TICK, height: RULER_H, alignItems: 'center' },
  markDot: { position: 'absolute', top: 8, width: 8, height: 8, borderRadius: 4 },
  line: { position: 'absolute', top: 22, width: 2, borderRadius: 1 },
  tickLabel: { position: 'absolute', top: 52, width: 44, left: (TICK - 44) / 2, alignItems: 'center' },
  tickText: { textAlign: 'center' },
  needle: { position: 'absolute', top: 14, width: 4, height: 42, borderRadius: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: 6 },
  stepBtn: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  legend: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
});
