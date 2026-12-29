/**
 * Building blocks of the score / readiness explanation screens (screen 66): pillar rows with
 * sub-criteria and a "how to gain more" action, readiness factor rows and a small status pill.
 */
import { coach, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import {
  LIST_ICON_GAP,
  LIST_ICON_SIZE,
  LineIcon,
  MIN_TOUCH,
  ProgressBar,
  SymbolIcon,
  Text,
  haptics,
  listIconColor,
  radii,
  spacing,
  useTheme,
  type ListIconTone,
  type SFSymbol,
} from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { useFormat } from '../lib/format';
import { READINESS_RAMPS, type ReadinessFactorRow } from '../readiness';
import type { MissingPart, NoScoreReason, ScoreCheck, ScoreRow, ScoreView } from '../scoreBreakdown';

export const PILLAR_ICONS: Readonly<Record<coach.Pillar, SFSymbol>> = {
  nutrition: 'fork.knife',
  sleep: 'moon.fill',
  training: 'figure.strengthtraining.traditional',
  water: 'drop.fill',
  tasks: 'leaf.fill',
  weight: 'scalemass.fill',
};

export const FACTOR_ICONS: Readonly<Record<workout.ReadinessFactorCode, SFSymbol>> = {
  sleep_duration: 'moon.fill',
  sleep_quality: 'bed.double.fill',
  kcal_yesterday: 'fork.knife',
  protein_yesterday: 'fork.knife',
  training_load: 'dumbbell.fill',
  resting_hr: 'heart.fill',
  muscle_recovery: 'bolt.heart.fill',
};

/**
 * Row icon, same look as `ListRow` icons (UI-01 "Icon sạch"): a 24-pt line glyph in the label
 * colour, no tile; `tone` only when the colour means something.
 */
export function IconTile({
  icon,
  tone,
  style,
}: {
  icon: SFSymbol;
  /** @deprecated Icons no longer sit on a coloured tile – ignored. Use `tone`. */
  color?: string;
  tone?: ListIconTone;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  return <LineIcon name={icon} size={LIST_ICON_SIZE} color={listIconColor(colors, tone)} style={style} />;
}

export type PillTone = 'tint' | 'warning' | 'neutral';

/** Rounded status label ("Passing · streak kept"). */
export function StatusPill({ label, tone, icon }: { label: string; tone: PillTone; icon?: SFSymbol }) {
  const { colors } = useTheme();
  const bg = tone === 'tint' ? colors.tintSoft : tone === 'warning' ? colors.warningSoft : colors.fill;
  const fg = tone === 'tint' ? colors.tintText : tone === 'warning' ? colors.warning : colors.label;
  return (
    <View style={[styles.pill, { backgroundColor: bg }]}>
      {icon ? <SymbolIcon name={icon} size={13} color={fg} weight="semibold" /> : null}
      <Text variant="footnote" weight="600" color={fg}>
        {label}
      </Text>
    </View>
  );
}

/** Small tinted action button used inside explanation rows. */
export function RowAction({
  label,
  accessibilityLabel,
  onPress,
  disabled,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      style={({ pressed }) => [
        styles.action,
        { backgroundColor: colors.tintSoft, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 },
        ring.style,
      ]}>
      <Text variant="subheadline" weight="600" color="tint">
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * Explanation row: line icon, title + value and a body text without line limit (a `ListRow`
 * subtitle is cut at 2 lines). Pressable with a chevron when `onPress` is set.
 */
export function InfoRow({
  icon,
  iconTone,
  title,
  value,
  body,
  onPress,
  valueColor,
}: {
  icon: SFSymbol;
  /** @deprecated UI-01: icons no longer sit on a coloured tile – ignored. Use `iconTone`. */
  iconColor?: string;
  /** Semantic icon colour (danger, warning, streak, shield, done); default = label colour. */
  iconTone?: ListIconTone;
  title: string;
  value?: string;
  body?: string;
  onPress?: () => void;
  valueColor?: string;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  const content = (
    <View style={styles.infoRow}>
      <IconTile icon={icon} tone={iconTone} />
      <View style={styles.pillarBody}>
        <View style={styles.titleLine}>
          <Text variant="body" style={styles.flex}>
            {title}
          </Text>
          {value ? (
            <Text variant="subheadline" color={valueColor ?? 'secondary'}>
              {value}
            </Text>
          ) : null}
        </View>
        {body ? (
          <Text variant="footnote" color="secondary">
            {body}
          </Text>
        ) : null}
      </View>
      {onPress ? <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" style={styles.chevron} /> : null}
    </View>
  );
  const label = [title, value, body].filter(Boolean).join('. ');
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [{ backgroundColor: pressed ? colors.surfaceNested : 'transparent' }, ring.style]}>
      {content}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Score

/** The line that stands in for the score of a day that has none (`noScoreReason`). */
export function useNoScoreText() {
  const { t } = useTranslation('coach');
  const f = useFormat();
  return (why: NoScoreReason, day: string): string =>
    t(`scoreInfo.noScore.${why}`, { date: f.dayMonth(coach.lateLogDeadline(day)) });
}

/** Parts of a day named inside a sentence: "giấc ngủ", "giấc ngủ và nước". */
export function usePartList() {
  const { t } = useTranslation('coach');
  return (parts: readonly MissingPart[]): string => {
    const names = parts.map((p) => t(`scoreInfo.missingParts.${p}`));
    return [names.slice(0, -1).join(', '), names.at(-1)].filter(Boolean).join(t('scoreInfo.and'));
  };
}

function useScoreText() {
  const { t } = useTranslation(['coach', 'today']);
  const f = useFormat();
  const duration = (min: number) => t('today:sleepValue', f.hm(min));

  const reason = (row: ScoreRow): string => {
    const p = row.reason.params;
    switch (row.reason.code) {
      case 'nutrition_facts':
        return t('coach:scoreInfo.reason.nutrition_facts', { count: p.meals ?? 0, kcal: f.num(p.kcal), target: f.num(p.target) });
      case 'sleep_facts':
        return t('coach:scoreInfo.reason.sleep_facts', { value: duration(p.min ?? 0), target: duration(p.target ?? 0) });
      case 'water_facts':
        return t('coach:scoreInfo.reason.water_facts', { value: f.liters(p.ml ?? 0), target: f.liters(p.target ?? 0) });
      default:
        return t(`coach:scoreInfo.reason.${row.reason.code}`, p);
    }
  };

  const tip = (row: ScoreRow): string | null => {
    if (!row.tip) return null;
    const p = row.tip.params;
    switch (row.tip.code) {
      case 'nutrition_floor':
        return t('coach:scoreInfo.tip.nutrition_floor', { kcal: f.num(p.kcal) });
      case 'nutrition_kcal_under':
        return t('coach:scoreInfo.tip.nutrition_kcal_under', { kcal: f.num(p.kcal), pct: p.pct ?? 0 });
      case 'sleep_tonight':
        return t('coach:scoreInfo.tip.sleep_tonight', { value: duration(p.min ?? 0) });
      case 'water_more':
        return t('coach:scoreInfo.tip.water_more', { value: f.liters(p.ml ?? 0) });
      case 'tasks_more':
        return t('coach:scoreInfo.tip.tasks_more', { count: p.left ?? 0 });
      case 'tasks_none':
        return t('coach:scoreInfo.tip.tasks_none', { pts: coach.PILLAR_MAX.tasks });
      default:
        return t(`coach:scoreInfo.tip.${row.tip.code}`, p);
    }
  };

  const check = (c: ScoreCheck, view: ScoreView): { label: string; note: string | null } => {
    const rules = coach.rulesFor(view.strictness);
    const label =
      c.code === 'logged'
        ? t('coach:scoreInfo.checks.logged', { meals: coach.MIN_MEALS_FOR_FULL_DAY })
        : c.code === 'kcal'
          ? t('coach:scoreInfo.checks.kcal', { pct: Math.round(rules.kcalTolerance * 100) })
          : c.code === 'protein'
            ? t('coach:scoreInfo.checks.protein', { pct: Math.round(coach.PROTEIN_MET_RATIO * 100) })
            : c.code === 'sleep_wake'
              ? t('coach:scoreInfo.checks.sleep_wake', { min: coach.WAKE_TOLERANCE_MIN })
              : t(`coach:scoreInfo.checks.${c.code}`);
    let note: string | null = null;
    if (c.auto) note = t('coach:scoreInfo.checkAuto');
    else if (c.code === 'kcal' && view.criteria.belowFloor) note = t('coach:scoreInfo.checkFloor');
    else if (c.code === 'sleep_wake' && view.criteria.wakeOnTime === null) note = t('coach:scoreInfo.wakeNoTarget');
    return { label, note };
  };

  return { t, f, reason, tip, check };
}

export function PillarRow({
  row,
  view,
  onAction,
  actionDisabled,
  waterGlassMl,
}: {
  row: ScoreRow;
  view: ScoreView;
  onAction: (row: ScoreRow) => void;
  actionDisabled?: boolean;
  waterGlassMl: number;
}) {
  const { colors } = useTheme();
  const { t, f, reason, tip, check } = useScoreText();
  const name = t(`coach:scoreInfo.pillars.${row.pillar}`);
  const barColor = {
    nutrition: colors.data.fat,
    sleep: colors.data.sleep,
    training: colors.tint,
    water: colors.data.water,
    tasks: colors.data.fiber,
    weight: colors.data.carb,
  }[row.pillar];
  const checks = row.checks.map((c) => ({ c, ...check(c, view) }));
  const reasonText = reason(row);
  const tipText = tip(row);
  const ptsText = t('coach:scoreInfo.ptsA11y', { pts: row.pts, max: row.max });
  const summary = [
    row.max > 0 ? `${name}: ${ptsText}` : name,
    reasonText,
    ...checks.map(
      ({ c, label, note }) =>
        `${label}, ${c.met ? t('coach:scoreInfo.checkMet') : t('coach:scoreInfo.checkMissed')}${note ? ` (${note})` : ''}`,
    ),
    tipText,
  ]
    .filter(Boolean)
    .join('. ');

  const actionLabel =
    row.action === 'add_water'
      ? t('coach:scoreInfo.actions.add_water', { ml: waterGlassMl })
      : row.action
        ? t(`coach:scoreInfo.actions.${row.action}`)
        : '';

  return (
    <View style={styles.pillar}>
      <View accessible accessibilityLabel={summary} style={styles.pillarHead}>
        <IconTile icon={PILLAR_ICONS[row.pillar]} style={styles.metricLineIcon} />
        <View style={styles.pillarBody}>
          <View style={styles.titleLine}>
            <Text variant="body" style={styles.flex} numberOfLines={1}>
              {name}
            </Text>
            {row.max > 0 ? (
              <>
                <Text variant="metric" style={styles.pts}>
                  {row.pts}
                </Text>
                <Text variant="footnote" color="secondary">
                  /{row.max}
                </Text>
              </>
            ) : (
              <Text variant="metric" color="secondary" style={styles.pts}>
                –
              </Text>
            )}
          </View>
          {row.max > 0 ? <ProgressBar progress={row.pts / row.max} color={barColor} height={6} /> : null}
          <Text variant="footnote" color="secondary">
            {reasonText}
          </Text>
          {checks.length > 0 ? (
            <View style={styles.checks}>
              {checks.map(({ c, label, note }) => (
                <View key={c.code} style={styles.check}>
                  <SymbolIcon
                    name={c.met ? 'checkmark.circle.fill' : 'circle'}
                    size={15}
                    color={c.met ? colors.tint : colors.tertiaryLabel}
                  />
                  <Text variant="footnote" style={styles.flex}>
                    {note ? [label, note].join(' · ') : label}
                  </Text>
                  <Text variant="footnote" color="secondary">
                    {f.num(c.pts, 1)}/{c.max}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {tipText ? (
            <Text variant="footnote" color={row.gain > 0 ? 'label' : 'secondary'} weight={row.gain > 0 ? '600' : undefined}>
              {tipText}
            </Text>
          ) : null}
        </View>
      </View>
      {row.action ? (
        <View style={styles.actionLine}>
          <RowAction
            label={row.gain > 0 ? `${actionLabel} +${row.gain}` : actionLabel}
            accessibilityLabel={
              row.gain === 0
                ? actionLabel
                : row.action === 'add_water'
                  ? t('coach:scoreInfo.addWaterA11y', { ml: waterGlassMl, pts: row.gain })
                  : t('coach:scoreInfo.actionA11y', { action: actionLabel, pts: row.gain })
            }
            disabled={actionDisabled}
            onPress={() => onAction(row)}
          />
        </View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Readiness

function useFactorText() {
  const { t } = useTranslation(['coach', 'today']);
  const f = useFormat();
  const duration = (min: number) => t('today:sleepValue', f.hm(min));
  const detail = (row: ReadinessFactorRow): string => {
    const v = row.values;
    switch (row.code) {
      case 'sleep_duration':
        return t('coach:readinessInfo.values.sleep_duration', {
          value: duration(v.min ?? 0),
          target: duration(v.target ?? 0),
          pct: v.pct ?? 0,
        });
      case 'kcal_yesterday':
        return t('coach:readinessInfo.values.kcal_yesterday', { kcal: f.num(v.kcal), target: f.num(v.target), pct: v.pct ?? 0 });
      default:
        return t(`coach:readinessInfo.values.${row.code}`, v);
    }
  };
  const scale = (code: workout.ReadinessFactorCode): string => t(`coach:readinessInfo.scale.${code}`, READINESS_RAMPS[code]);
  return { t, detail, scale };
}

/** `showShare`: its part of the readiness number, left out while there is no number. */
export function FactorRow({ row, showShare = true }: { row: ReadinessFactorRow; showShare?: boolean }) {
  const { colors } = useTheme();
  const { t, detail, scale } = useFactorText();
  const name = t(`coach:readinessInfo.factors.${row.code}`);
  const score = row.score ?? 0;
  const color = row.impact === 'negative' ? colors.warning : row.impact === 'positive' ? colors.tint : colors.data.carb;
  const detailText = detail(row);
  const scaleText = scale(row.code);
  const a11y = { name, score, detail: detailText, scale: scaleText };
  return (
    <View
      accessible
      accessibilityLabel={
        showShare
          ? t('coach:readinessInfo.factorA11y', { ...a11y, share: row.sharePct ?? 0 })
          : t('coach:readinessInfo.factorA11yNoShare', a11y)
      }
      style={styles.pillarHead}>
      <IconTile icon={FACTOR_ICONS[row.code]} style={styles.metricLineIcon} />
      <View style={styles.pillarBody}>
        <View style={styles.titleLine}>
          <Text variant="body" style={styles.flex} numberOfLines={2}>
            {name}
          </Text>
          <Text variant="metric" style={styles.pts}>
            {score}
          </Text>
        </View>
        <ProgressBar progress={score / 100} color={color} height={6} />
        <Text variant="footnote">
          {showShare ? [detailText, t('coach:readinessInfo.share', { pct: row.sharePct ?? 0 })].join(' · ') : detailText}
        </Text>
        <Text variant="footnote" color="secondary">
          {scaleText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // Centres the 24-pt icon on a title line that shares its baseline with a `metric` number (32 pt).
  metricLineIcon: { marginTop: 4 },
  pill: {
    alignSelf: 'flex-start',
    minHeight: 28,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  action: {
    minHeight: MIN_TOUCH,
    minWidth: MIN_TOUCH,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillar: { paddingVertical: spacing.md, paddingHorizontal: spacing.lg, gap: spacing.sm },
  pillarHead: { flexDirection: 'row', alignItems: 'flex-start', gap: LIST_ICON_GAP },
  pillarBody: { flex: 1, minWidth: 0, gap: spacing.xs },
  titleLine: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  pts: { marginLeft: spacing.sm },
  checks: { gap: 2, paddingTop: 2 },
  check: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  actionLine: { flexDirection: 'row', justifyContent: 'flex-end' },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: LIST_ICON_GAP,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    minHeight: MIN_TOUCH + 8,
  },
  chevron: { alignSelf: 'center' },
});
