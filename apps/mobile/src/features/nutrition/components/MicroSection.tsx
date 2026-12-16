import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { SymbolIcon, Text, haptics, spacing, useTheme, MIN_TOUCH } from '@/ui';

import { useFoodMicros } from '../api';

type Props = {
  builtinId: string | null | undefined;
  /** How many library servings the portion is (`servingsOf`); 0 while the amount is invalid. */
  servings: number;
  signedIn: boolean;
};

/**
 * "Xem vi chất" under the nutrition label of food detail (screen 90, NUT-21): minerals, vitamins,
 * carotenoids, fatty acids and amino acids of the portion from the Viện Dinh dưỡng library, with
 * the share of an adult Daily Value. Loaded only when opened.
 */
export function MicroSection({ builtinId, servings, signedIn }: Props) {
  const { t } = useTranslation('nutrition');
  const { colors } = useTheme();
  const f = useFormat();
  const [open, setOpen] = useState(false);
  const fromVdd = !!builtinId?.startsWith('vdd:');
  // Loaded with the screen (one small request, kept a day) so the button can show the count.
  const micros = useFoodMicros(signedIn ? builtinId : null);

  if (!fromVdd) {
    return (
      <Text variant="footnote" color="secondary" style={styles.pad}>
        {t('micros.notVdd')}
      </Text>
    );
  }
  if (!signedIn) {
    return (
      <Text variant="footnote" color="secondary" style={styles.pad}>
        {t('micros.signIn')}
      </Text>
    );
  }

  const groups = micros.data ? nutrition.microLines(micros.data, servings) : [];
  const count = groups.reduce((n, g) => n + g.lines.length, 0);
  const dish = builtinId!.startsWith('vdd:dish:');

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open, disabled: micros.isSuccess && count === 0 }}
        disabled={micros.isSuccess && count === 0}
        onPress={() => {
          haptics.selection();
          setOpen((o) => !o);
        }}
        style={({ pressed }) => [styles.toggle, { borderTopColor: colors.separator, opacity: pressed ? 0.6 : 1 }]}>
        <Text variant="body" color={micros.isSuccess && count === 0 ? 'secondary' : 'tint'} weight="600" style={styles.flex}>
          {micros.isSuccess && count === 0 ? t('micros.none') : open ? t('micros.hide') : t('micros.show', { count: micros.isSuccess ? count : '…' })}
        </Text>
        {micros.isSuccess && count === 0 ? null : (
          <SymbolIcon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={colors.tint} weight="semibold" />
        )}
      </Pressable>

      {open ? (
        micros.isLoading ? (
          <View style={[styles.state, styles.pad]} accessibilityLiveRegion="polite">
            <ActivityIndicator color={colors.secondaryLabel} />
            <Text variant="footnote" color="secondary">
              {t('micros.loading')}
            </Text>
          </View>
        ) : micros.isError ? (
          <Pressable accessibilityRole="button" onPress={() => micros.refetch()} style={[styles.state, styles.pad]}>
            <Text variant="footnote" color="secondary" style={styles.flex}>
              {t('micros.error')}
            </Text>
            <Text variant="footnote" color="tint" weight="600">
              {t('micros.retry')}
            </Text>
          </Pressable>
        ) : (
          <View>
            {groups.map((g) => (
              <View key={g.group}>
                <Text variant="footnote" color="secondary" weight="600" accessibilityRole="header" style={[styles.groupHead, { backgroundColor: colors.fill }]}>
                  {t(`micros.groups.${g.group}`)}
                </Text>
                {g.lines.map((l, i) => {
                  const value = `${f.num(l.amount, nutrition.microDecimals(l.amount))} ${l.unit}`;
                  const name = t(`micros.names.${l.key}` as 'micros.names.iron_mg');
                  return (
                    <View
                      key={l.key}
                      accessible
                      accessibilityLabel={[`${name}: ${value}`, l.dvPct != null ? t('micros.dvA11y', { pct: f.num(l.dvPct) }) : null].filter(Boolean).join(', ')}
                      style={[styles.row, i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null]}>
                      <Text variant="subheadline" style={styles.flex}>
                        {name}
                      </Text>
                      <Text variant="subheadline" weight="600" style={styles.num}>
                        {value}
                      </Text>
                      <Text variant="footnote" color="secondary" align="right" style={[styles.num, styles.dv]}>
                        {l.dvPct != null ? t('micros.dv', { pct: f.num(l.dvPct) }) : ''}
                      </Text>
                    </View>
                  );
                })}
              </View>
            ))}
            <Text variant="footnote" color="secondary" style={styles.pad}>
              {[t('micros.note'), dish ? t('micros.dishNote') : null].filter(Boolean).join(' ')}
            </Text>
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: MIN_TOUCH,
    paddingHorizontal: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  state: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  groupHead: { paddingHorizontal: spacing.lg, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, minHeight: 36, paddingVertical: 6, paddingHorizontal: spacing.lg },
  num: { fontVariant: ['tabular-nums'] },
  dv: { width: 48 },
});
