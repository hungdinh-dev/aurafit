import type { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { paceParts } from '@/features/health/cardioFormat';
import { approxKcal, estimateSource, type EstimateSource } from '@/features/health/cardioEstimate';
import { Card, RollingNumber, Text, radii, spacing, useTheme } from '@/ui';

import { useEnergyText } from '../useEnergyText';

export type EnergyEstimateCardProps = {
  energy: health.SessionEnergy | null;
  /** Why there is no estimate yet. */
  missing: 'duration' | 'body' | null;
  activity: health.CardioActivity;
  kcalKind: health.DeviceKcalKind;
  distanceM: number | null;
  avgHr: number | null;
  restHr: number | null;
  durationMin: number | null;
  weightKg: number | null;
  bmrKcal: number | null;
};

/**
 * "Ước tính" card of the cardio log (HLT-08 FR-1, HLT-09 CardioLog): "~N kcal ròng", the range and
 * where the number comes from (watch, speed with the cycling band, heart rate, MET table), then the
 * formula rows – MET × kg × hours, minus the resting burn, equals the net activity kcal.
 */
export function EnergyEstimateCard(props: EnergyEstimateCardProps) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const text = useEnergyText();
  const { f } = text;
  const e = props.energy;

  if (!e) {
    return (
      <Card style={styles.card}>
        <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
          {t('energy.estimate')}
        </Text>
        <Text variant="footnote" color="secondary">
          {props.missing === 'body' ? t('energy.needBody') : t('energy.needDuration')}
        </Text>
      </Card>
    );
  }

  const sourceText = (s: EstimateSource): string => {
    switch (s.kind) {
      case 'device':
        return s.kcalKind === 'total' ? t('cardioEstimate.source.deviceTotal') : t('cardioEstimate.source.deviceActive');
      case 'speedCycle': {
        const speed = f.num(s.speedKmh, 1);
        const b = s.band;
        if (!b) return t('cardioEstimate.source.speedCycleNoBand', { speed });
        const band =
          b.fromKmh === null
            ? t('cardioEstimate.band.below', { to: f.num(b.toKmh) })
            : b.toKmh === null
              ? t('cardioEstimate.band.above', { from: f.num(b.fromKmh) })
              : t('cardioEstimate.band.between', { from: f.num(b.fromKmh), to: f.num(b.toKmh) });
        return t('cardioEstimate.source.speedCycle', { speed, band });
      }
      case 'speedPace':
        return t('cardioEstimate.source.speedPace', paceParts(s.paceMinPerKm));
      case 'hr':
        return t('cardioEstimate.source.hr', { hr: f.num(s.avgHr), rest: f.num(s.restHr), max: f.num(s.hrMax) });
      case 'table': {
        const label = text.activityLabel(s.activity);
        // "đạp xe" in the sentence; acronyms such as HIIT stay as they are.
        const activity = label === label.toLocaleUpperCase(f.locale) ? label : label.toLocaleLowerCase(f.locale);
        if (s.noDistance) return t('cardioEstimate.source.tableNoDistance', { activity });
        if (s.speedOutOfRange) return t('cardioEstimate.source.tableOutOfRange', { activity });
        return t('cardioEstimate.source.table', { activity, met: f.num(s.met, 1) });
      }
    }
  };

  const source = sourceText(
    estimateSource(e, {
      activity: props.activity,
      kcalKind: props.kcalKind,
      durationMin: props.durationMin ?? 0,
      distanceM: props.distanceM,
      avgHr: props.avgHr,
      restHr: props.restHr,
    }),
  );
  const hours = f.num((props.durationMin ?? 0) / 60, 2);
  const approx = f.num(approxKcal(e.netKcal));
  const rows: { key: string; sign: string; label: string; hint: string; value: number; strong?: boolean }[] = [];
  if (e.method === 'device' && props.kcalKind === 'active') {
    rows.push({ key: 'device', sign: '', label: t('cardioEstimate.rows.deviceActive'), hint: t('cardioEstimate.rows.deviceActiveHint'), value: e.netKcal });
  } else {
    rows.push(
      e.method === 'device'
        ? { key: 'gross', sign: '', label: t('cardioEstimate.rows.deviceTotal'), hint: t('cardioEstimate.rows.deviceTotalHint'), value: e.grossKcal }
        : {
            key: 'gross',
            sign: '',
            label: t('cardioEstimate.rows.gross'),
            hint: t('cardioEstimate.rows.grossHint', { met: f.num(e.met, 1), kg: f.num(props.weightKg, 1), hours }),
            value: e.grossKcal,
          },
      {
        key: 'rest',
        sign: '−',
        label: t('cardioEstimate.rows.rest'),
        hint: t('cardioEstimate.rows.restHint', { bmr: f.num(props.bmrKcal), hours }),
        value: e.restKcal,
      },
    );
  }
  rows.push({ key: 'net', sign: '=', label: t('cardioEstimate.rows.net'), hint: t('cardioEstimate.rows.netHint'), value: e.netKcal, strong: true });

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
          {t('energy.estimate')}
        </Text>
        <View style={[styles.badge, { backgroundColor: colors.fill }]}>
          <Text variant="caption" weight="600">
            {text.methodLabel(e.method)}
          </Text>
        </View>
      </View>
      <View
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={t('cardioEstimate.a11y', { value: approx, low: f.num(e.lowKcal), high: f.num(e.highKcal), source })}
        style={styles.heroBlock}>
        <View style={styles.hero}>
          <RollingNumber value={`~${approx}`} variant="metricLarge" color="tint" />
          <Text variant="headline">{t('cardioEstimate.unit')}</Text>
        </View>
        <Text variant="footnote" color="secondary">
          {t('cardioEstimate.range', { low: f.num(e.lowKcal), high: f.num(e.highKcal), source })}
        </Text>
      </View>
      <View style={styles.rows}>
        {rows.map((r) => (
          <View
            key={r.key}
            style={[styles.row, { borderTopColor: colors.separator }]}
            accessible
            accessibilityLabel={`${r.sign === '−' ? '− ' : r.sign === '=' ? '= ' : ''}${r.label}, ${f.num(r.value)} kcal. ${r.hint}`}>
            <Text variant="body" weight="700" color="secondary" style={styles.sign}>
              {r.sign}
            </Text>
            <View style={styles.rowText}>
              <Text variant="subheadline">{r.label}</Text>
              <Text variant="caption" color="secondary">
                {r.hint}
              </Text>
            </View>
            <Text variant="body" weight="700" color={r.strong ? 'tint' : 'label'} style={styles.value}>
              {f.num(r.value)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.xs },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  badge: { borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: spacing.xxs },
  heroBlock: { gap: spacing.xxs },
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' },
  rows: { marginTop: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingVertical: 7,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sign: { width: 14 },
  rowText: { flex: 1, gap: 1 },
  value: { fontVariant: ['tabular-nums'] },
});
