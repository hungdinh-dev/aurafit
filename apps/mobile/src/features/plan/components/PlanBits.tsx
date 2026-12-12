import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { LineIcon, RollingNumber, SymbolIcon, Text, radii, spacing, useTheme, type SFSymbol } from '@/ui';

import { SOURCES, sourceNumber, type SourceKey } from '../model';

/** Small pieces of the detailed plan page: source links "[n]", "why" lines, stats, list rows. */

export function openSource(key: SourceKey): void {
  const src = SOURCES.find((s) => s.key === key);
  if (src) void WebBrowser.openBrowserAsync(src.url);
}

/** "[1][2]" – each opens its source (FR-8: every number has a "why" line and clickable sources). */
export function SourceRefs({ refs }: { refs: readonly SourceKey[] }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  if (!refs.length) return null;
  return (
    <View style={styles.refs}>
      {refs.map((key) => {
        const n = sourceNumber(key);
        const src = SOURCES[n - 1]!;
        return (
          <Pressable
            key={key}
            accessibilityRole="link"
            accessibilityLabel={t('sources.open', { n, title: src.title })}
            hitSlop={12}
            onPress={() => openSource(key)}
            style={({ pressed }) => [styles.ref, { backgroundColor: colors.tintSoft, opacity: pressed ? 0.6 : 1 }]}>
            <Text variant="caption" weight="600" color={colors.tintText}>
              {t('sources.ref', { n })}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Footnote explaining a number, with its sources. */
export function WhyLine({ text, refs = [] }: { text: string; refs?: readonly SourceKey[] }) {
  return (
    <View style={styles.why}>
      <Text variant="footnote" color="secondary" style={styles.whyText}>
        {text}
      </Text>
      <SourceRefs refs={refs} />
    </View>
  );
}

/** One of the three summary numbers (rolling digits). */
export function Stat({ value, label, delay = 0 }: { value: string; label: string; delay?: number }) {
  return (
    <View accessible accessibilityLabel={`${value} ${label}`} style={styles.stat}>
      <RollingNumber value={value} variant="metric" delay={delay} />
      <Text variant="caption" color="secondary">
        {label}
      </Text>
    </View>
  );
}

/** Icon + title + description + sources (musts, tracking rhythm). */
export function PlanRow({
  symbol,
  title,
  desc,
  refs = [],
  border,
}: {
  symbol?: SFSymbol;
  title: string;
  desc?: string;
  refs?: readonly SourceKey[];
  border: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, border ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
      {symbol ? <LineIcon name={symbol} size={22} color="label" /> : null}
      <View style={styles.rowText}>
        <Text variant="subheadline" weight="600">
          {title}
        </Text>
        {desc || refs.length ? <WhyLine text={desc ?? ''} refs={refs} /> : null}
      </View>
    </View>
  );
}

/** Safety row: ok / warning icon, the limit, the value and an optional note. */
export function SafetyRow({ ok, title, value, note, border, okLabel, warnLabel }: {
  ok: boolean;
  title: string;
  value: string;
  note?: string;
  border: boolean;
  okLabel: string;
  warnLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={[ok ? okLabel : warnLabel, title, value, note].filter(Boolean).join(', ')}
      style={[styles.row, border ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
      <SymbolIcon name={ok ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} size={20} color={ok ? colors.tintText : colors.warning} />
      <View style={styles.rowText}>
        <Text variant="subheadline">{title}</Text>
        {note ? (
          <Text variant="footnote" color="secondary">
            {note}
          </Text>
        ) : null}
      </View>
      <Text variant="subheadline" weight="600" color={ok ? 'label' : 'warning'}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  refs: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  ref: { paddingHorizontal: spacing.xs + 2, paddingVertical: 2, borderRadius: radii.tile },
  why: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  whyText: { flexShrink: 1 },
  stat: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, paddingVertical: spacing.md },
  rowText: { flex: 1, gap: spacing.xxs },
});
