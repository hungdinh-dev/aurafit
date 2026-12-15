import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { accentTokens, type ContrastCheck, type ThemeConfig } from '@/features/appConfig/theme';
import {
  ProgressRing,
  SymbolIcon,
  Text,
  colors as baseColors,
  composite,
  haptics,
  radii,
  spacing,
  useTheme,
  type ColorSchemeName,
} from '@/ui';

import { formatRatio } from '../themeEditor';
import { Pill, useAdminFormat } from './common';

/** One radio row of the palette list: the two accents (dark / light), name, live / selected marks. */
export function SwatchRow({
  name,
  dark,
  light,
  selected,
  live,
  onPress,
}: {
  name: string;
  dark: string | null;
  light: string | null;
  selected: boolean;
  live: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation('admin');
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={live ? `${name}, ${t('theme.liveBadge')}` : name}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [styles.swatchRow, pressed ? { backgroundColor: colors.surfaceNested } : null]}>
      <View style={styles.dots}>
        {dark && light ? (
          <>
            <View style={[styles.dot, { backgroundColor: dark, borderColor: colors.separator }]} />
            <View style={[styles.dot, styles.dotOverlap, { backgroundColor: light, borderColor: colors.separator }]} />
          </>
        ) : (
          <View style={[styles.dot, styles.dotEmpty, { borderColor: colors.separatorStrong }]}>
            <SymbolIcon name="plus" size={12} color="secondary" weight="semibold" />
          </View>
        )}
      </View>
      <Text variant="body" style={styles.flex} numberOfLines={2}>
        {name}
      </Text>
      {live ? <Pill tone="accent" label={t('theme.liveBadge')} /> : null}
      <SymbolIcon
        name={selected ? 'checkmark.circle.fill' : 'circle'}
        size={22}
        color={selected ? colors.tint : colors.separatorStrong}
      />
    </Pressable>
  );
}

/** A24 contrast row: "Aa" sample, name, ratio, pass/fail as text + icon (never colour alone). */
export function ContrastRow({ check, name }: { check: ContrastCheck; name: string }) {
  const { t } = useTranslation('admin');
  const fmt = useAdminFormat();
  const ratio = formatRatio(check.ratio, fmt.language);
  const verdict = check.pass ? t('theme.pass') : t('theme.fail');
  return (
    <View accessible accessibilityLabel={t('theme.checkA11y', { name, ratio, verdict })} style={styles.checkRow}>
      <View style={[styles.sample, { backgroundColor: check.background }]}>
        <Text variant="subheadline" weight="700" color={check.foreground}>
          {t('theme.sample')}
        </Text>
      </View>
      <Text variant="subheadline" style={styles.flex}>
        {name}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.tabular}>
        {ratio}
      </Text>
      <View style={styles.verdict}>
        <SymbolIcon
          name={check.pass ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'}
          size={15}
          color={check.pass ? 'success' : 'destructive'}
        />
        <Text variant="footnote" weight="600" color={check.pass ? 'success' : 'destructive'}>
          {verdict}
        </Text>
      </View>
    </View>
  );
}

const PREVIEW_KCAL = 1240;
const PREVIEW_GOAL = 1900;

/**
 * Small "Hôm nay" card drawn with one scheme's base colours and the CANDIDATE accent – the app
 * itself keeps its current accent while previewing. Protein stays in its fixed data colour.
 */
export function TodayPreview({ config, scheme }: { config: ThemeConfig; scheme: ColorSchemeName }) {
  const { t } = useTranslation(['admin', 'common']);
  const fmt = useAdminFormat();
  const base = baseColors[scheme];
  const accent = accentTokens(config, scheme);
  const schemeName = scheme === 'dark' ? t('admin:theme.previewDark') : t('admin:theme.previewLight');
  return (
    <View
      accessible
      accessibilityLabel={t('admin:theme.previewA11y', { scheme: schemeName })}
      style={[styles.phone, { backgroundColor: base.background, borderColor: base.separator }]}>
      <Text variant="caption" color={base.secondaryLabel}>
        {schemeName}
      </Text>
      <Text variant="title" color={base.label}>
        {t('common:tabs.today')}
      </Text>
      <View style={[styles.card, { backgroundColor: base.surface }]}>
        <ProgressRing progress={PREVIEW_KCAL / PREVIEW_GOAL} size={56} strokeWidth={6} color={accent.tint} trackColor={base.fill} />
        <View style={styles.flex}>
          <Text variant="headline" color={base.label} style={styles.tabular}>
            {fmt.number(PREVIEW_KCAL)}
          </Text>
          <Text variant="caption" color={base.secondaryLabel}>
            {t('admin:theme.previewGoal', { goal: fmt.number(PREVIEW_GOAL) })}
          </Text>
        </View>
      </View>
      <View style={styles.chips}>
        <View style={[styles.chip, { backgroundColor: composite(accent.tintSoft, base.background) }]}>
          <Text variant="caption" weight="600" color={accent.tintText}>
            {t('admin:theme.previewStreak', { days: 6 })}
          </Text>
        </View>
        <View style={[styles.chip, { backgroundColor: base.surface }]}>
          <Text variant="caption" weight="600" color={base.data.protein}>
            {t('admin:theme.previewProtein', { grams: 96 })}
          </Text>
        </View>
      </View>
      <View style={[styles.button, { backgroundColor: accent.tint }]}>
        <Text variant="subheadline" weight="600" color={accent.onTint}>
          {t('admin:theme.previewCapture')}
        </Text>
      </View>
      <Text variant="subheadline" weight="600" color={accent.tintText} align="center">
        {t('admin:theme.previewPlan')}
      </Text>
      <View style={[styles.tabs, { backgroundColor: base.surface }]}>
        <Text variant="caption" weight="700" color={accent.tintText}>
          {t('common:tabs.today')}
        </Text>
        <Text variant="caption" color={base.secondaryLabel}>
          {t('common:tabs.handbook')}
        </Text>
        <Text variant="caption" color={base.secondaryLabel}>
          {t('common:tabs.train')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  swatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: 56,
  },
  dots: { flexDirection: 'row', width: 46 },
  dot: { width: 28, height: 28, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  dotOverlap: { marginLeft: -10 },
  dotEmpty: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed' },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    minHeight: 52,
  },
  sample: { width: 40, height: 32, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 82, justifyContent: 'flex-end' },
  phone: {
    flexGrow: 1,
    flexBasis: 160,
    borderRadius: radii.group,
    borderWidth: StyleSheet.hairlineWidth,
    padding: spacing.md,
    gap: spacing.sm,
  },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderRadius: radii.inner, padding: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4 },
  button: { height: 40, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    borderRadius: radii.pill,
    paddingVertical: spacing.sm,
  },
});
