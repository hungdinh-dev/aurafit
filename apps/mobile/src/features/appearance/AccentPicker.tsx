import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useAccentLayers } from '@/features/appConfig/accentLayers';
import {
  THEME_PRESETS,
  accentSourceOf,
  accentTokens,
  isHexChoice,
  matchPreset,
  type AccentChoice,
} from '@/features/appConfig/theme';
import { decorativeSvgProps } from '@/features/auth/icons';
import { Button, ProgressRing, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { useAccountAccent } from './accountAccent';
import { CustomColorSheet } from './CustomColorSheet';
import { Group } from './components';

/** Start of the custom picker when the account has no hand-picked colour yet. */
const CUSTOM_START = '#B146C2';
const RAINBOW = ['#FF6B6B', '#FFD43B', '#69DB7C', '#4DABF7', '#B197FC'] as const;

/** "Màu của bạn" (AppearanceColor.dc.html, 40b · UI-05): preview, default row, 8 palettes, own colour. */
export function AccentPicker() {
  const { t } = useTranslation(['settings', 'common']);
  const { colors, scheme } = useTheme();
  const published = useAccentLayers((s) => s.published);
  const { ready, choice, saving, failed, pick } = useAccountAccent();
  const [customOpen, setCustomOpen] = useState(false);

  const defaultPreset = published ? matchPreset(published) : THEME_PRESETS[0];
  const custom = isHexChoice(choice) ? choice : null;
  const select = (next: AccentChoice) => {
    haptics.selection();
    if (next !== choice) pick(next);
  };

  return (
    <>
      <View accessibilityRole="radiogroup" accessibilityLabel={t('appearance.color.title')}>
        <Group>
          <View style={styles.preview}>
            <ProgressRing progress={0.65} size={52} strokeWidth={6}>
              <Text variant="caption" weight="700" allowFontScaling={false} aria-hidden>
                {t('appearance.color.sampleProgress')}
              </Text>
            </ProgressRing>
            <View style={styles.previewText}>
              <Text variant="subheadline" weight="600" accessibilityLiveRegion="polite">
                {saving ? t('appearance.color.saving') : t('appearance.color.preview')}
              </Text>
              <View style={[styles.chip, { backgroundColor: colors.tintSoft }]}>
                <Text variant="caption" weight="600" color="tint">
                  {t('appearance.color.sampleStreak', { days: 6 })}
                </Text>
              </View>
            </View>
            {/* A picture of a button, not a control. */}
            <View aria-hidden style={[styles.sampleButton, { backgroundColor: colors.tint }]}>
              <Text variant="subheadline" weight="600" color="onTint" numberOfLines={1}>
                {t('appearance.color.sampleButton')}
              </Text>
            </View>
          </View>
          <OptionRow
            title={t('appearance.color.followDefault')}
            subtitle={t('appearance.color.followDefaultNow', {
              name: defaultPreset ? t(`appearance.color.names.${defaultPreset.key}`) : t('appearance.color.names.other'),
            })}
            selected={choice === null}
            disabled={!ready}
            leading={<View style={[styles.dot, { backgroundColor: accentTokens(published, scheme).tint }]} />}
            onPress={() => select(null)}
          />
          <View style={styles.grid}>
            {THEME_PRESETS.map((p) => (
              <Swatch
                key={p.key}
                name={t(`appearance.color.names.${p.key}`)}
                color={p[scheme]}
                selected={choice === p.key}
                disabled={!ready}
                onPress={() => select(p.key)}
              />
            ))}
          </View>
          <OptionRow
            title={t('appearance.custom.title')}
            subtitle={custom ? t('appearance.custom.current', { hex: custom }) : t('appearance.custom.subtitle')}
            selected={custom !== null}
            disabled={!ready}
            opensSheet
            leading={
              custom ? (
                <View style={[styles.dot, { backgroundColor: accentTokens(accentSourceOf(custom), scheme).tint }]} />
              ) : (
                <RainbowDot />
              )
            }
            onPress={() => setCustomOpen(true)}
          />
        </Group>
      </View>
      {failed && !saving ? (
        <View accessibilityRole="alert" style={[styles.failed, { backgroundColor: colors.surface }]}>
          <Text variant="headline" color="destructive">
            {t('appearance.color.failedTitle')}
          </Text>
          <Text variant="subheadline" color="secondary">
            {t('appearance.color.failedBody')}
          </Text>
          <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => pick(failed.choice)} />
        </View>
      ) : null}
      <CustomColorSheet
        visible={customOpen}
        start={custom ?? CUSTOM_START}
        onClose={() => setCustomOpen(false)}
        onUse={(hex) => {
          setCustomOpen(false);
          select(hex);
        }}
      />
    </>
  );
}

function OptionRow({
  title,
  subtitle,
  selected,
  disabled,
  opensSheet = false,
  leading,
  onPress,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  disabled: boolean;
  opensSheet?: boolean;
  leading: React.ReactNode;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={`${title}, ${subtitle}`}
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { opacity: disabled ? 0.4 : 1 },
        pressed ? { backgroundColor: colors.surfaceNested } : null,
      ]}>
      {leading}
      <View style={styles.rowText}>
        <Text variant="body">{title}</Text>
        <Text variant="footnote" color="secondary">
          {subtitle}
        </Text>
      </View>
      {selected ? <SymbolIcon name="checkmark" size={18} color="tint" weight="semibold" /> : null}
      {opensSheet ? <SymbolIcon name="chevron.right" size={14} color="tertiary" weight="semibold" /> : null}
    </Pressable>
  );
}

/** One palette in a 4-column grid. `showName={false}`: the name is only announced (quick settings). */
export function Swatch({
  name,
  color,
  selected,
  disabled,
  showName = true,
  onPress,
}: {
  name: string;
  color: string;
  selected: boolean;
  disabled: boolean;
  showName?: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={name}
      aria-checked={selected}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.swatch,
        { opacity: disabled ? 0.4 : pressed ? 0.75 : 1 },
        ring.style,
        ring.style ? styles.swatchFocus : null,
      ]}>
      <View style={[styles.swatchRing, { borderColor: selected ? color : 'transparent' }]}>
        <View style={[styles.swatchDot, { backgroundColor: color }]}>
          {selected ? <SymbolIcon name="checkmark" size={18} color={colors.onTint} weight="bold" /> : null}
        </View>
      </View>
      {showName ? (
        <Text variant="caption" weight={selected ? '600' : '400'} align="center" numberOfLines={2}>
          {name}
        </Text>
      ) : null}
    </Pressable>
  );
}

function RainbowDot() {
  return (
    <View style={[styles.dot, styles.clip]}>
      <Svg width="100%" height="100%" {...decorativeSvgProps}>
        <Defs>
          <LinearGradient id="accent-rainbow" x1="0" y1="0" x2="1" y2="1">
            {RAINBOW.map((c, i) => (
              <Stop key={c} offset={i / (RAINBOW.length - 1)} stopColor={c} />
            ))}
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#accent-rainbow)" />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  previewText: { flex: 1, minWidth: 0, gap: 6, alignItems: 'flex-start' },
  chip: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3 },
  sampleButton: { minHeight: 40, borderRadius: radii.pill, justifyContent: 'center', paddingHorizontal: spacing.lg },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowText: { flex: 1, minWidth: 0 },
  dot: { width: 28, height: 28, borderRadius: 14 },
  clip: { overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingVertical: spacing.md, paddingHorizontal: spacing.xs, rowGap: spacing.sm },
  swatch: { width: '25%', alignItems: 'center', gap: 2, paddingHorizontal: 2, paddingVertical: 2, borderRadius: radii.inner },
  swatchFocus: { borderRadius: radii.inner },
  swatchRing: { padding: 2, borderWidth: 2, borderRadius: 28 },
  swatchDot: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  failed: { borderRadius: radii.group, padding: spacing.lg, gap: spacing.sm },
});
