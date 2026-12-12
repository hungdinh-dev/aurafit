import { health } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { MIN_TOUCH, PressScale, SymbolIcon, Text, spacing } from '@/ui';

import { useEnergyBody } from '../useEnergyBody';
import { ACTIVITY_KCAL_ROUTE, useEnergyText } from '../useEnergyText';

/**
 * One line of a finished weights session (HLT-08 FR-3): net activity kcal from the MET table
 * (light weights, 3.5 MET – the level is not stored), its range and source; opens FR-6.
 */
export function GymEnergyLine({ durationMin }: { durationMin: number }) {
  const { t } = useTranslation('health');
  const router = useRouter();
  const { body } = useEnergyBody();
  const text = useEnergyText();
  const { f } = text;
  if (!(durationMin > 0)) return null;

  const { weightKg, bmrKcal } = body;
  const e =
    weightKg != null && weightKg > 0 && bmrKcal != null && bmrKcal > 0
      ? health.sessionEnergy({ activity: 'gym', gymLevel: 'light', durationMin, weightKg, bmrKcal })
      : null;

  const detail = e
    ? `${text.range(e)} · ${t('energy.gym.level', { met: f.num(e.met, 1) })} · ${text.methodLabel(e.method)}`
    : null;

  return (
    <PressScale
      accessibilityRole="button"
      accessibilityLabel={
        e
          ? `${t('energy.gym.a11y', { value: f.num(e.netKcal), low: f.num(e.lowKcal), high: f.num(e.highKcal) })}, ${text.methodLower(e.method)}`
          : t('energy.gym.needBody')
      }
      accessibilityHint={t('energy.howTitle')}
      onPress={() => router.push(ACTIVITY_KCAL_ROUTE)}
      style={styles.row}
      pressedStyle={styles.pressed}>
      <SymbolIcon name="flame.fill" size={20} color="secondary" />
      <View style={styles.text}>
        {e ? (
          <>
            <Text variant="subheadline" weight="600">
              {t('energy.session.kcal', { value: f.num(e.netKcal) })}
            </Text>
            <Text variant="caption" color="secondary">
              {detail}
            </Text>
          </>
        ) : (
          <Text variant="footnote" color="secondary">
            {t('energy.gym.needBody')}
          </Text>
        )}
      </View>
      <SymbolIcon name="chevron.right" size={14} color="tertiary" />
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH, paddingHorizontal: spacing.lg },
  pressed: { opacity: 0.7 },
  text: { flex: 1, gap: spacing.xxs },
});
