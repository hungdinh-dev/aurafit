import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Text, spacing } from '@/ui';

import { SLEEP_STEP_MIN, sleepMinutes, type SleepTimes } from '../defaults';
import { moveSleep, type PartStatus } from '../form';
import { useSleepText, useTextScale } from '../useCheckinText';
import { PartCard } from './PartCard';
import { StepButton } from './StepButton';

/** Two buttons and a time between them. When two of these do not fit (320-px phones), they stack. */
const COLUMN_WIDTH = 140;

/** Bedtime and wake time in steps of ten minutes (board CI1a). */
export function SleepCard({ times, status, source, onStep, onTick }: {
  times: SleepTimes;
  status: PartStatus;
  /** Where the dim times come from. */
  source: 'usual' | 'suggested';
  onStep: (end: 'bed' | 'wake', min: number) => void;
  onTick: () => void;
}) {
  const { t } = useTranslation('checkin');
  const f = useFormat();
  const sleepText = useSleepText();
  const scale = useTextScale();
  const note = status === 'suggested' ? source : status;

  const end = (which: 'bed' | 'wake', labels: { name: string; earlier: string; later: string }) => (
    <View role="group" aria-label={labels.name} style={[styles.end, { flexBasis: COLUMN_WIDTH * scale }]}>
      <Text variant="footnote" color="secondary">
        {labels.name}
      </Text>
      <View style={styles.row}>
        <StepButton
          dir={-1}
          label={labels.earlier}
          disabled={moveSleep(times, which, -SLEEP_STEP_MIN) === null}
          onStep={(n) => onStep(which, n * SLEEP_STEP_MIN)}
        />
        <Text
          variant="headline"
          weight="700"
          color={status === 'suggested' ? 'tertiary' : 'label'}
          aria-live="polite"
          style={[styles.time, { fontSize: 20 * scale, lineHeight: 26 * scale }]}>
          {f.timeOfDay(which === 'bed' ? times.bedMin : times.wakeMin)}
        </Text>
        <StepButton
          dir={1}
          label={labels.later}
          disabled={moveSleep(times, which, SLEEP_STEP_MIN) === null}
          onStep={(n) => onStep(which, n * SLEEP_STEP_MIN)}
        />
      </View>
    </View>
  );

  return (
    <PartCard
      symbol="bed.double.fill"
      title={t('sleep.title')}
      note={t(`sleep.note.${note}`, { duration: sleepText(sleepMinutes(times)) })}
      tick={{ label: t('sleep.confirm'), status, onPress: onTick }}>
      <View style={styles.ends}>
        {end('bed', { name: t('sleep.bed'), earlier: t('sleep.bedEarlier'), later: t('sleep.bedLater') })}
        {end('wake', { name: t('sleep.wake'), earlier: t('sleep.wakeEarlier'), later: t('sleep.wakeLater') })}
      </View>
    </PartCard>
  );
}

const styles = StyleSheet.create({
  ends: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: spacing.sm, paddingRight: spacing.sm },
  end: { flexGrow: 1, flexShrink: 1, alignItems: 'center', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' },
  time: { fontVariant: ['tabular-nums'] },
});
