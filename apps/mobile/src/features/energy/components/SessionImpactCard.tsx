import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Text, radii, spacing, useTheme } from '@/ui';

import type { SessionImpact } from '../impact';
import { useEnergyText } from '../useEnergyText';

import { EnergyHowLink } from './EnergyFootnote';

export type SessionImpactCardProps = {
  impact: SessionImpact;
  enabled: boolean;
  /** The session's day, already formatted ("T7, 12/12"). */
  dayLabel: string;
};

/**
 * "Cộng vào ngày …" (HLT-08 FR-4, HLT-09 CardioLog): the extra food this session gives its day –
 * the new food target, the extra carbs and the rule of the current setting. Tinted when it adds.
 */
export function SessionImpactCard({ impact, enabled, dayLabel }: SessionImpactCardProps) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const text = useEnergyText();
  const { f, rules } = text;
  const { why } = text.impact(impact, enabled);
  const bonus = impact.bonus.bonusKcal;
  const title = bonus > 0 ? t('cardioEstimate.bonus', { value: f.num(bonus) }) : t('energy.impact.none');
  const pills: string[] = [];
  if (bonus > 0 && impact.planTargetKcal !== null && impact.targetKcal !== null) {
    pills.push(t('cardioEstimate.targetPill', { from: f.num(impact.planTargetKcal), to: f.num(impact.targetKcal) }));
  }
  if (bonus > 0 && impact.bonus.carbsG > 0) {
    pills.push(t('cardioEstimate.carbPill', { value: f.num(impact.bonus.carbsG) }));
  }

  return (
    <Card style={[styles.card, bonus > 0 ? { backgroundColor: colors.tintSoft } : null]}>
      <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
        {t('cardioEstimate.day', { date: dayLabel })}
      </Text>
      <Text variant="title" weight="700" color={bonus > 0 ? 'tint' : 'label'} accessibilityLiveRegion="polite">
        {title}
      </Text>
      <Text variant="footnote">{why}</Text>
      {pills.length > 0 ? (
        <View style={styles.pills}>
          {pills.map((p) => (
            <View key={p} style={[styles.pill, { backgroundColor: colors.surface }]}>
              <Text variant="footnote" weight="600">
                {p}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {enabled ? (
        <Text variant="caption" color="secondary">
          {t('cardioEstimate.rule', { share: rules.share, min: rules.min, max: rules.max })}
        </Text>
      ) : null}
      <EnergyHowLink />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { borderRadius: radii.field, paddingHorizontal: 10, paddingVertical: spacing.sm },
});
