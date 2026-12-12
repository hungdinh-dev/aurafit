import type { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, RollingNumber, Text, radii, spacing, useTheme } from '@/ui';

import { useEnergyText } from '../useEnergyText';

export type EnergyEstimateCardProps = {
  energy: health.SessionEnergy | null;
  /** Why there is no estimate yet. */
  missing: 'duration' | 'body' | null;
  activity: health.SessionActivity;
  kcalKind: health.DeviceKcalKind;
  avgHr: number | null;
  restHr: number | null;
  durationMin: number | null;
  weightKg: number | null;
  bmrKcal: number | null;
};

/** "Ước tính" card of the cardio log (HLT-08 FR-1, BurnLogV2): net kcal, range, source, breakdown. */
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

  const hours = f.num((props.durationMin ?? 0) / 60, 2);
  const how = text.how(e, { activity: props.activity, kcalKind: props.kcalKind, avgHr: props.avgHr, restHr: props.restHr });
  const rangeLine = `${text.range(e)} · ${how}`;
  const rows: { key: string; sign: string; label: string; hint: string; value: number; strong?: boolean }[] = [];
  if (e.method === 'device' && props.kcalKind === 'active') {
    rows.push({ key: 'device', sign: '', label: t('energy.rows.deviceActive'), hint: t('energy.rows.deviceActiveHint'), value: e.netKcal, strong: true });
  } else {
    rows.push(
      e.method === 'device'
        ? { key: 'gross', sign: '', label: t('energy.rows.deviceTotal'), hint: t('energy.rows.deviceTotalHint'), value: e.grossKcal }
        : {
            key: 'gross',
            sign: '',
            label: t('energy.rows.gross'),
            hint: t('energy.rows.grossHint', { met: f.num(e.met, 1), kg: f.num(props.weightKg, 1), hours }),
            value: e.grossKcal,
          },
      {
        key: 'rest',
        sign: '−',
        label: t('energy.rows.rest'),
        hint: t('energy.rows.restHint', { bmr: f.num(props.bmrKcal), hours }),
        value: e.restKcal,
      },
      { key: 'net', sign: '=', label: t('energy.rows.net'), hint: t('energy.rows.netHint'), value: e.netKcal, strong: true },
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
          {t('energy.estimate')}
        </Text>
        <View style={[styles.badge, { backgroundColor: colors.tintSoft }]}>
          <Text variant="caption" color="tint" weight="600">
            {text.methodLabel(e.method)}
          </Text>
        </View>
      </View>
      <View
        accessible
        accessibilityLabel={t('energy.estimateA11y', {
          value: f.num(e.netKcal),
          low: f.num(e.lowKcal),
          high: f.num(e.highKcal),
          method: text.methodLower(e.method),
        })}
        style={styles.hero}>
        <RollingNumber value={f.num(e.netKcal)} variant="metricLarge" />
        <Text variant="subheadline" color="secondary">
          {t('energy.unit')}
        </Text>
      </View>
      <Text variant="footnote" color="secondary">
        {rangeLine}
      </Text>
      <View style={[styles.rows, { borderTopColor: colors.separator }]}>
        {rows.map((r) => (
          <View key={r.key} style={styles.row} accessible accessibilityLabel={`${r.sign === '−' ? '− ' : ''}${r.label}, ${f.num(r.value)} kcal. ${r.hint}`}>
            <View style={styles.rowText}>
              <Text variant="subheadline" weight={r.strong ? '600' : undefined}>
                {r.sign ? `${r.sign} ${r.label}` : r.label}
              </Text>
              <Text variant="caption" color="secondary">
                {r.hint}
              </Text>
            </View>
            <Text variant="subheadline" weight={r.strong ? '700' : '600'} style={styles.value}>
              {f.num(r.value)}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  badge: { borderRadius: radii.pill, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs },
  hero: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm, flexWrap: 'wrap' },
  rows: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowText: { flex: 1, gap: spacing.xxs },
  value: { fontVariant: ['tabular-nums'] },
});
