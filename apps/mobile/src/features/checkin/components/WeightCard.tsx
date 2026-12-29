import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWeightFormat } from '@/features/health/components/weightBits';
import { Button, Text, haptics, spacing } from '@/ui';

import { WEIGHT_LIMITS } from '../defaults';
import type { PartStatus } from '../form';
import { PartCard } from './PartCard';
import { StepButton } from './StepButton';

const STEP_KG = 0.1;
/** A held button moves half a kilo at a time after the first ten steps. */
const FAST_STEPS = 5;

/** Weight: ± 0.1 kg, and the number itself confirms like the tick (board CI1a). */
export function WeightCard({ kg, status, note, hidden, onStep, onTick }: {
  kg: number;
  status: PartStatus;
  note: string;
  /** The user hides the numbers: nothing is shown until they ask for it. */
  hidden: boolean;
  onStep: (kg: number) => void;
  onTick: () => void;
}) {
  const { t } = useTranslation('checkin');
  const fmt = useWeightFormat();
  const [shown, setShown] = useState(false);
  if (hidden && !shown) {
    return (
      <PartCard symbol="scalemass" title={t('weight.title')} note={status === 'saved' ? t('weight.note.saved') : t('weight.note.hidden')}>
        <Button
          title={t(status === 'saved' ? 'weight.change' : 'weight.show')}
          variant="gray"
          size="medium"
          style={styles.show}
          onPress={() => setShown(true)}
        />
      </PartCard>
    );
  }
  const color = status === 'suggested' ? 'tertiary' : 'label';
  return (
    <PartCard symbol="scalemass" title={t('weight.title')} note={note} tick={{ label: t('weight.confirm'), status, onPress: onTick }}>
      <View style={styles.row}>
        <StepButton dir={-1} label={t('weight.less')} size={52} fast={FAST_STEPS} disabled={kg <= WEIGHT_LIMITS.min} onStep={(n) => onStep(n * STEP_KG)} />
        <Pressable
          role="button"
          aria-label={t(`weight.a11y.${status}`, { value: fmt.one(kg) })}
          aria-live="polite"
          disabled={status === 'saved'}
          onPress={() => {
            haptics.selection();
            onTick();
          }}
          style={({ pressed }) => [styles.value, { opacity: pressed ? 0.6 : 1 }]}>
          <Text variant="metricLarge" color={color} style={styles.number}>
            {fmt.one(kg)}
          </Text>
          <Text variant="headline" color={status === 'suggested' ? 'secondary' : 'label'}>
            {t('weight.unit')}
          </Text>
        </Pressable>
        <StepButton dir={1} label={t('weight.more')} size={52} fast={FAST_STEPS} disabled={kg >= WEIGHT_LIMITS.max} onStep={(n) => onStep(n * STEP_KG)} />
      </View>
    </PartCard>
  );
}

const styles = StyleSheet.create({
  show: { alignSelf: 'stretch', marginRight: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: spacing.sm },
  value: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: spacing.xs, minHeight: 52, minWidth: 120 },
  number: { fontSize: 40, lineHeight: 46 },
});
