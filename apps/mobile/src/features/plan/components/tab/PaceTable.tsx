import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

import type { ReadyPlan } from '../../usePlanTab';
import { paceRows } from '../../whyNumbers';
import { Tap } from './bits';

/** The paces side by side (board P6). A row changes nothing by itself: it opens the plan, where "Áp dụng" is. */
export function PaceTable({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const f = useFormat();
  const { colors } = useTheme();
  const { plan, compare, steps, targetKg } = data.why;
  const rows = paceRows(compare, plan?.pace ?? null, steps ? { kcal: steps.eatKcal, kgPerWeek: steps.change?.kgPerWeek ?? null } : null);
  if (rows.length === 0) return null;
  // 0,18 / 0,35 / 0,50: the same number of decimals under each other.
  const rate = new Intl.NumberFormat(f.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const heads = [
    t('tab.why.paces.pace'),
    t('tab.eat.kcal'),
    t('tab.why.paces.rate'),
    ...(targetKg === null ? [] : [t('tab.why.paces.until', { kg: f.num(targetKg, 1) })]),
  ];
  return (
    <View role="group" aria-label={t('tab.why.paces.a11y')} style={styles.table}>
      <View aria-hidden style={[styles.row, styles.heads, { borderTopColor: colors.separator }]}>
        {heads.map((head, i) => (
          <Text key={i} variant="footnote" color="secondary" style={styles.cell}>
            {head}
          </Text>
        ))}
      </View>
      {rows.map((r) => {
        const pace = t(`paces.${r.pace}`);
        const kcal = f.num(r.kcal);
        const kg = rate.format(r.kgPerWeek);
        const weeks = targetKg === null || r.weeks === null ? '' : t('tab.why.paces.weeks', { count: r.weeks });
        const cells = targetKg === null ? [pace, kcal, kg] : [pace, kcal, kg, weeks];
        const label = [t('tab.why.paces.rowA11y', { pace, kcal, rate: kg }), weeks, r.current ? t('tab.why.paces.currentA11y') : ''];
        return (
          <Tap key={r.pace} label={label.filter(Boolean).join(', ')} onPress={() => router.push('/plan/details' as Href)} style={[styles.row, styles.pace]}>
            {cells.map((cell, i) => (
              <Text
                key={i}
                variant="subheadline"
                weight={r.current ? '600' : undefined}
                color={r.current ? 'tint' : 'label'}
                style={[styles.cell, styles.digits]}>
                {cell}
              </Text>
            ))}
          </Tap>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  table: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  heads: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  pace: { minHeight: MIN_TOUCH },
  cell: { flex: 1, minWidth: 0 },
  digits: { fontVariant: ['tabular-nums'] },
});
