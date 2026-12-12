import { nutrition } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { MIN_TOUCH, PressScale, SymbolIcon, Text, haptics, radii, spacing, useTheme, type SFSymbol } from '@/ui';

/**
 * Pieces of the NUT-17 target / pace questions, also used by the plan page: a tone-coloured note
 * (deadline status, banners), the zone bar of the rate a deadline needs, and a pace option card with
 * several badges, the kcal on the right and the rate line.
 */

export type Tone = 'tint' | 'warning' | 'destructive';

/** Tone of a BR-7 zone: comfortable / fast are fine, express is a warning, over the limit is red. */
export function toneOfStatus(status: nutrition.DeadlineStatus | 'none'): Tone {
  return status === 'over' ? 'destructive' : status === 'hard' ? 'warning' : 'tint';
}

function useToneColors(tone: Tone) {
  const { colors } = useTheme();
  if (tone === 'destructive') return { fg: colors.destructive, bg: colors.destructiveSoft };
  if (tone === 'warning') return { fg: colors.warning, bg: colors.warningSoft };
  return { fg: colors.tintText, bg: colors.tintSoft };
}

/** Icon + optional title + text on the tone's soft background (status, banner, warning). */
export function StatusNote({ tone, title, text, symbol }: { tone: Tone; title?: string; text: string; symbol?: SFSymbol }) {
  const c = useToneColors(tone);
  const icon: SFSymbol = symbol ?? (tone === 'tint' ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill');
  return (
    <View
      accessible
      accessibilityRole={tone === 'destructive' ? 'alert' : undefined}
      accessibilityLabel={[title, text].filter(Boolean).join('. ')}
      style={[styles.note, { backgroundColor: c.bg }]}>
      <SymbolIcon name={icon} size={20} color={c.fg} />
      <View style={styles.noteText}>
        {title ? (
          <Text variant="subheadline" weight="600" color={c.fg}>
            {title}
          </Text>
        ) : null}
        <Text variant="footnote" color={title ? 'label' : c.fg}>
          {text}
        </Text>
      </View>
    </View>
  );
}

export type Zone = { key: nutrition.DeadlineStatus; upTo: number; label: string };

/**
 * The rate a deadline needs on a bar split into zones (FR-3: Thoải mái ≤ 0,5 · Nhanh ≤ 0,75 ·
 * Cấp tốc ≤ 1 · Quá giới hạn, % of body weight per week). `max` is the right end of the scale.
 */
export function ZoneBar({ zones, max, value, accessibilityLabel }: { zones: readonly Zone[]; max: number; value: number; accessibilityLabel: string }) {
  const { colors } = useTheme();
  const zoneColor = (key: nutrition.DeadlineStatus) =>
    key === 'over' ? colors.destructive : key === 'hard' ? colors.warning : key === 'ok' ? colors.tint : colors.tintSoft;
  const pct = (x: number) => Math.min(100, Math.max(0, (x / max) * 100));
  const parts = zones.map((z, i) => {
    const from = i === 0 ? 0 : zones[i - 1]!.upTo;
    return { ...z, left: pct(from), width: pct(Math.min(z.upTo, max)) - pct(from) };
  });
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} style={styles.zoneWrap}>
      <View style={styles.zoneTrack}>
        <View style={[styles.zoneFill, { backgroundColor: colors.fill }]}>
          {parts.map((p) => (
            <View
              key={p.key}
              style={[styles.zone, { left: `${p.left}%`, width: `${p.width}%`, backgroundColor: zoneColor(p.key), opacity: p.key === 'easy' ? 1 : 0.55 }]}
            />
          ))}
        </View>
        <View style={[styles.zoneMarker, { left: `${pct(value)}%`, backgroundColor: colors.label, borderColor: colors.surface }]} />
      </View>
      <View style={styles.zoneLabels}>
        {parts.map((p) => (
          <Text key={p.key} variant="caption" color="secondary" numberOfLines={1} style={{ width: `${p.width}%` }}>
            {p.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

export type Badge = { text: string; tone: Tone };

function BadgePill({ badge }: { badge: Badge }) {
  const c = useToneColors(badge.tone);
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      <Text variant="caption" weight="600" color={c.fg}>
        {badge.text}
      </Text>
    </View>
  );
}

/** One pace (Nhẹ … Cấp tốc, App quyết): name, badges, kcal/day, rate and the "muscle · ETA" line. */
export function PaceOption({
  label,
  kcal,
  rate,
  desc,
  badges,
  selected,
  disabled = false,
  onPress,
}: {
  label: string;
  kcal?: string;
  rate?: string;
  desc: string;
  badges: readonly Badge[];
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <PressScale
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={[label, kcal, rate, ...badges.map((b) => b.text), desc].filter(Boolean).join(', ')}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={[
        styles.card,
        {
          backgroundColor: selected ? colors.tintSoft : colors.surface,
          borderColor: selected ? colors.tint : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
      ]}>
      <View style={styles.cardText}>
        <View style={styles.titleRow}>
          <Text variant="headline" style={styles.flex}>
            {label}
          </Text>
          {kcal ? (
            <Text variant="subheadline" weight="600" color={selected ? 'tint' : 'secondary'}>
              {kcal}
            </Text>
          ) : null}
        </View>
        {badges.length ? (
          <View style={styles.badges}>
            {badges.map((b) => (
              <BadgePill key={b.text} badge={b} />
            ))}
          </View>
        ) : null}
        {rate ? (
          <Text variant="subheadline" weight="600">
            {rate}
          </Text>
        ) : null}
        <Text variant="footnote" color="secondary">
          {desc}
        </Text>
      </View>
      {selected ? (
        <SymbolIcon name="checkmark.circle.fill" size={24} color="tint" />
      ) : (
        <View style={[styles.radio, { borderColor: colors.tertiaryLabel }]} />
      )}
    </PressScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radii.inner },
  noteText: { flex: 1, gap: spacing.xxs },
  zoneWrap: { gap: spacing.xs },
  zoneTrack: { height: 10 },
  zoneFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: 5, overflow: 'hidden' },
  zone: { position: 'absolute', top: 0, bottom: 0 },
  zoneMarker: { position: 'absolute', top: -5, width: 6, height: 20, borderRadius: 3, marginLeft: -3, borderWidth: 1 },
  zoneLabels: { flexDirection: 'row' },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.inner + 4,
    borderWidth: 2,
    padding: spacing.md,
    minHeight: MIN_TOUCH + 12,
  },
  cardText: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  badge: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: radii.pill },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2 },
});
