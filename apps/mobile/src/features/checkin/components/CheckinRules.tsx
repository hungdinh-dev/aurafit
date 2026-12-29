import { health } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWeightFormat } from '@/features/health/components/weightBits';
import { FadeIn, LineIcon, MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

import { FirstLine } from './FirstLine';
import { SheetBody } from './SheetBody';

/** In the order core checks them (`health.checkinReply`): the first one that fits is said. */
const RULES = ['short_and_tired', 'short_sleep', 'weight_jump', 'tired', 'first', 'steady'] as const;
const PROMISES = ['prefilled', 'skip', 'later'] as const;

/** "Vì sao nói vậy?": the six replies and what they rest on, then what the app promises (board CI1d). */
export function CheckinRules({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation(['checkin', 'common']);
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const limits = { hours: health.SHORT_SLEEP_MIN / 60, kg: fmt.one(health.WEIGHT_JUMP_KG) };

  return (
    <SheetBody>
      <FadeIn>
        <View style={styles.head}>
          <Pressable
            role="button"
            aria-label={t('common:actions.back')}
            onPress={onBack}
            style={({ pressed }) => [styles.back, { opacity: pressed ? 0.6 : 1 }]}>
            <LineIcon name="chevron.left" size={24} />
          </Pressable>
          <FirstLine heading variant="title" style={styles.title}>
            {t('rules.title')}
          </FirstLine>
        </View>
        <Text variant="subheadline" color="secondary" style={styles.lead}>
          {t('rules.lead')}
        </Text>
        <View role="list" style={[styles.group, { backgroundColor: colors.surfaceNested }]}>
          {RULES.map((rule, i) => {
            const when = `${i + 1}. ${t(`rules.row.${rule}.when`, limits)}`;
            const basis = `${t('rules.basis')}: ${t(`rules.row.${rule}.basis`)}`;
            return (
              <View key={rule} role="listitem">
                {i > 0 ? <View style={[styles.line, { backgroundColor: colors.separator }]} /> : null}
                <View style={styles.rule}>
                  <Text variant="subheadline" weight="600">
                    {when}
                  </Text>
                  <Detail label={t('rules.says')} text={t(`rules.row.${rule}.says`)} />
                  <Detail label={t('rules.suggests')} text={t(`rules.row.${rule}.suggests`)} />
                  <Text variant="footnote" color="secondary">
                    {basis}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
        <Text variant="headline" role="heading" style={styles.promises}>
          {t('rules.promises')}
        </Text>
        <View role="list" style={styles.list}>
          {PROMISES.map((promise, i) => {
            const number = `${i + 1}.`;
            return (
              <View key={promise} role="listitem" style={styles.item}>
                <Text variant="subheadline" color="secondary">
                  {number}
                </Text>
                <Text variant="subheadline" style={styles.itemText}>
                  {t(`rules.promise.${promise}`)}
                </Text>
              </View>
            );
          })}
        </View>
      </FadeIn>
    </SheetBody>
  );
}

function Detail({ label, text }: { label: string; text: string }) {
  const intro = `${label}: `;
  return (
    <Text variant="subheadline">
      <Text variant="subheadline" color="secondary">
        {intro}
      </Text>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginLeft: -10 },
  back: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  // The first line stands level with the back arrow.
  title: { flex: 1, paddingTop: spacing.sm },
  lead: { marginTop: spacing.sm, marginBottom: spacing.lg },
  group: { borderRadius: 22, overflow: 'hidden' },
  line: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  rule: { gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: 14 },
  promises: { marginTop: spacing.xl, marginBottom: 10 },
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.sm },
  itemText: { flex: 1 },
});
