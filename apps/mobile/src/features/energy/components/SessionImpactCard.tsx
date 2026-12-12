import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, Text, radii, spacing, useTheme } from '@/ui';

import type { SessionImpact } from '../impact';
import { useEnergyText } from '../useEnergyText';

import { EnergyHowLink } from './EnergyFootnote';

export type SessionImpactCardProps = {
  impact: SessionImpact;
  enabled: boolean;
  /** null = today. */
  dayLabel: string | null;
};

/** "Ảnh hưởng tới hôm nay" (HLT-08 FR-4, BurnLogV2): the extra food this session gives its day. */
export function SessionImpactCard({ impact, enabled, dayLabel }: SessionImpactCardProps) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const text = useEnergyText();
  const { f } = text;
  const { title, why } = text.impact(impact, enabled);
  const bonus = impact.bonus.bonusKcal;
  const pills: string[] = [];
  if (bonus > 0 && impact.planTargetKcal !== null && impact.targetKcal !== null) {
    pills.push(
      `${t('energy.impact.target')} ${t('energy.impact.targetValue', { from: f.num(impact.planTargetKcal), to: f.num(impact.targetKcal) })}`,
    );
  }
  if (bonus > 0 && impact.bonus.carbsG > 0) {
    pills.push(`${t('energy.impact.carbs')} ${t('energy.impact.carbsValue', { value: f.num(impact.bonus.carbsG) })}`);
  }

  return (
    <Card style={styles.card}>
      <Text variant="caption" color="secondary" style={styles.eyebrow} accessibilityRole="header">
        {dayLabel === null ? t('energy.impact.today') : t('energy.impact.day', { date: dayLabel })}
      </Text>
      <Text variant="title" weight="700" color={bonus > 0 ? 'tint' : 'label'}>
        {title}
      </Text>
      <Text variant="footnote" color="secondary">
        {why}
      </Text>
      {pills.length > 0 ? (
        <View style={styles.pills}>
          {pills.map((p) => (
            <View key={p} style={[styles.pill, { backgroundColor: colors.surfaceNested }]}>
              <Text variant="footnote" weight="600">
                {p}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <EnergyHowLink />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  eyebrow: { textTransform: 'uppercase', letterSpacing: 0.5 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
