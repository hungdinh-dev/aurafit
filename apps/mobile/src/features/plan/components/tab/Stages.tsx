import { coach } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, LineIcon, MIN_TOUCH, Text, radii, useTheme } from '@/ui';

import { STAGES } from '../../weekBars';
import { Section, Tap } from './bits';

const NODE = 22;
const GAP = 18;
/** Waist is measured again when the second stage ends. */
const WAIST_STAGE = 2;

/** "3 chặng" (board P6): the stages of the 12 weeks, what each is about and where the user is. */
export function Stages({ week, isLosing }: { week: coach.PlanWeek; isLosing: boolean }) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  return (
    <Section title={t('tab.stages.title')} label={t('tab.stages.a11y')}>
      <Card style={{ paddingVertical: GAP }}>
        {STAGES.map((stage) => {
          const { from, to } = coach.PLAN_STAGE_WEEKS[stage];
          const weeks = t(`tab.stages.weeks.${stage}`, { from, to });
          const isNow = stage === week.stage;
          const isPast = stage < week.stage;
          const isLast = stage === STAGES.length;
          return (
            <View key={stage} style={isLast ? styles.stage : [styles.stage, styles.spaced]}>
              {isLast ? null : <View style={[styles.line, { backgroundColor: colors.separator }]} />}
              <View
                style={[
                  styles.node,
                  isPast ? { backgroundColor: colors.tint } : { borderWidth: 2, borderColor: isNow ? colors.tint : colors.separator },
                ]}>
                {isPast ? <LineIcon name="checkmark" size={14} strokeWidth={3} color="onTint" /> : null}
                {isNow ? <View style={[styles.dot, { backgroundColor: colors.tint }]} /> : null}
              </View>
              <Text variant="footnote" color="secondary">
                {isPast ? t('tab.stages.past', { weeks }) : isNow ? t('tab.stages.now', { weeks }) : weeks}
              </Text>
              <Text variant="headline" style={styles.name}>
                {t(`tab.stages.names.${stage}`)}
              </Text>
              <Text variant="subheadline" color="secondary" style={styles.text}>
                {isLast && !isLosing ? t('tab.stages.lastOther') : t(`tab.stages.texts.${stage}`)}
              </Text>
              {isNow && stage === WAIST_STAGE ? <WaistLine text={week.week === to ? t('tab.stages.waistNow') : t('tab.stages.waist', { week: to })} /> : null}
            </View>
          );
        })}
      </Card>
    </Section>
  );
}

function WaistLine({ text }: { text: string }) {
  const router = useRouter();
  return (
    <Tap onPress={() => router.push('/health/measures')} style={styles.waist}>
      <LineIcon name="ruler" size={16} color="secondary" />
      <Text variant="footnote" style={styles.waistText}>
        {text}
      </Text>
      <LineIcon name="chevron.right" size={14} strokeWidth={2.2} color="tertiary" />
    </Tap>
  );
}

const styles = StyleSheet.create({
  stage: { paddingLeft: 34 },
  spaced: { paddingBottom: GAP },
  line: { position: 'absolute', left: NODE / 2 - 1, top: NODE + 2, bottom: -1, width: 2 },
  node: { position: 'absolute', left: 0, top: 1, width: NODE, height: NODE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: radii.pill },
  name: { marginTop: 1 },
  text: { marginTop: 2 },
  // 44 pt to tap with one line, and always 8 pt from the text above.
  waist: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 6, minHeight: MIN_TOUCH, paddingVertical: 13, marginTop: -5, marginBottom: -13 },
  waistText: { flexShrink: 1 },
});
