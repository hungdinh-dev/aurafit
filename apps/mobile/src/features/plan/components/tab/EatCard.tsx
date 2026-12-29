import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, GroupedList, LIST_ICON_GAP, LineIcon, ListRow, Text, spacing, type SFSymbol } from '@/ui';

import type { ReadyPlan } from '../../usePlanTab';
import { LoadFailed, Section, Tap } from './bits';
import { WhyNumbers } from './WhyNumbers';

/** "Ăn mỗi ngày" (board P6): the targets in use, the weekly budget and, folded, where the numbers come from. */
export function EatCard({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation(['plan', 'today']);
  const router = useRouter();
  const [isOpen, setOpen] = useState(false);
  const { eat, hideNumbers } = data;
  const title = t('tab.eat.title');

  if (hideNumbers) {
    return (
      <Section title={title}>
        <Card style={styles.hidden}>
          <Text variant="headline">{t('today:hidden.title')}</Text>
          <Text variant="subheadline" color="secondary">
            {t('today:hidden.body')}
          </Text>
          <Button title={t('today:hidden.open')} variant="gray" size="medium" onPress={() => router.push('/settings/rest-mode')} style={styles.settings} />
        </Card>
      </Section>
    );
  }
  if (!eat.current) {
    return (
      <Section title={title}>
        {eat.isKnown ? (
          <GroupedList>
            <ListRow
              title={t('tab.eat.unsaved')}
              subtitle={t('tab.eat.unsavedSub')}
              accessibilityLabel={`${t('tab.eat.unsaved')}. ${t('tab.eat.unsavedSub')}`}
              onPress={() => router.push('/plan/details' as Href)}
            />
          </GroupedList>
        ) : (
          <Card>
            <LoadFailed text={t('tab.eat.failed')} isRetrying={eat.isRetrying} onRetry={eat.retry} />
          </Card>
        )}
      </Section>
    );
  }
  return (
    <Section title={title}>
      <GroupedList>
        <Numbers target={eat.current} />
        {data.week.firstWeek ? null : (
          <ListRow
            icon="arrow.left.arrow.right"
            title={t('tab.eat.budget')}
            subtitle={t('tab.eat.budgetSub')}
            accessibilityLabel={`${t('tab.eat.budget')}. ${t('tab.eat.budgetSub')}`}
            onPress={() => router.push('/diary/free-day')}
          />
        )}
        <WhyToggle icon="info.circle" isOpen={isOpen} onPress={() => setOpen(!isOpen)} />
        {isOpen ? <WhyNumbers data={data} /> : null}
      </GroupedList>
    </Section>
  );
}

function Numbers({ target }: { target: NonNullable<ReadyPlan['eat']['current']> }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const kcal = f.num(target.kcal);
  const [protein, carb, fat] = [f.num(target.protein_g), f.num(target.carb_g), f.num(target.fat_g)];
  const cells = [
    { value: kcal, name: t('tab.eat.kcal') },
    { value: t('tab.eat.grams', { g: protein }), name: t('tab.eat.protein') },
    { value: t('tab.eat.grams', { g: carb }), name: t('tab.eat.carb') },
    { value: t('tab.eat.grams', { g: fat }), name: t('tab.eat.fat') },
  ];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('tab.eat.a11y', { kcal, protein, carb, fat })} style={styles.numbers}>
      {cells.map(({ value, name }) => (
        <View key={name} style={styles.cell}>
          <Text variant="headline" style={styles.digits}>
            {value}
          </Text>
          <Text variant="footnote" color="secondary">
            {name}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** `icon` is a prop so that `GroupedList` starts the hairline under the title. */
function WhyToggle({ icon, isOpen, onPress }: { icon: SFSymbol; isOpen: boolean; onPress: () => void }) {
  const { t } = useTranslation('plan');
  return (
    <Tap isRow isOpen={isOpen} onPress={onPress} style={styles.toggle}>
      <LineIcon name={icon} />
      <Text style={styles.toggleText}>{t('tab.eat.why')}</Text>
      <LineIcon name="chevron.down" size={18} strokeWidth={2.2} color="tertiary" style={[styles.chevron, isOpen ? styles.turned : null]} />
    </Tap>
  );
}

const styles = StyleSheet.create({
  hidden: { gap: spacing.xs },
  settings: { marginTop: spacing.sm },
  numbers: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg },
  cell: { flex: 1, minWidth: 0, gap: 1 },
  digits: { fontVariant: ['tabular-nums'] },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: LIST_ICON_GAP, minHeight: 52, paddingVertical: spacing.sm, paddingHorizontal: spacing.lg },
  toggleText: { flex: 1, minWidth: 0 },
  chevron: { transitionProperty: 'transform', transitionDuration: '200ms' } as unknown as ViewStyle,
  turned: { transform: [{ rotate: '180deg' }] },
});
