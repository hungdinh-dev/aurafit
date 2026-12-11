import { health, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { SupplementDoseRow } from '@/features/health/components/SupplementDoseRow';
import { remindersAvailable } from '@/features/health/reminders';
import { ingredientsText, scheduleText, unitLabel } from '@/features/health/supplementFormat';
import { supplementDateOf, useLogDose, useSupplementLogs, useSupplements } from '@/features/health/tracking';
import { useSupplementReminders } from '@/features/health/useSupplementReminders';
import { useAuth } from '@/lib/auth';
import { Button, Card, GroupedList, ListRow, Screen, SkeletonRows, Text, haptics, spacing, useTheme } from '@/ui';
import { sfx } from '@/lib/sfx';

/** Thực phẩm chức năng: today's doses to tick, consistency, the list (GĐ1 of health tracking v2). */
export default function SupplementsScreen() {
  const { t } = useTranslation(['health', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const from = time.addDays(today, -29);

  const supplements = useSupplements();
  const logs = useSupplementLogs(from, today);
  const logDose = useLogDose(from, today);
  useSupplementReminders(supplements.data);

  const rows = supplements.data ?? [];
  const logRows = logs.data ?? [];
  const checklist = health.dayChecklist(rows, logRows, today, supplementDateOf);
  const counts = health.checklistCounts(checklist);
  const rate7 = health.adherence(rows, logRows, time.addDays(today, -6), today, supplementDateOf);
  const rate30 = health.adherence(rows, logRows, from, today, supplementDateOf);
  const streak = health.adherenceStreak(rows, logRows, today, supplementDateOf, 30);
  const pct = (a: health.Adherence) =>
    a.rate == null ? t('health:supp.rateNone') : t('health:supp.rateValue', { pct: f.num(Math.round(a.rate * 100)) });

  const loading = !!user && (supplements.isPending || logs.isPending);

  return (
    <>
      <BackHeader />
      <Screen title={t('health:supp.title')}>
        <Text variant="footnote" color="secondary">
          {t('health:supp.disclaimer')}
        </Text>

        {supplements.isError ? (
          <Card style={styles.stack}>
            <Text variant="subheadline" color="destructive">
              {t('health:supp.loadError')}
            </Text>
            <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => void supplements.refetch()} />
          </Card>
        ) : null}

        {loading ? (
          <SkeletonRows rows={2} subtitle />
        ) : rows.length === 0 ? (
          <Card style={styles.stack}>
            <Text variant="headline">{t('health:supp.emptyTitle')}</Text>
            <Text variant="subheadline" color="secondary">
              {t('health:supp.emptyBody')}
            </Text>
          </Card>
        ) : (
          <>
            <GroupedList
              header={`${t('health:supp.today')} · ${t('health:supp.todayCount', { taken: counts.taken, total: counts.total })}`}
              footer={checklist.length === 0 ? t('health:supp.noneToday') : undefined}>
              {checklist.map((item) => (
                <SupplementDoseRow
                  key={`${item.supplementId}:${item.dose.key}`}
                  item={item}
                  disabled={!user}
                  onSet={(status) => {
                    sfx.play(status === 'taken' ? 'tick' : 'undo');
                    logDose.mutate(
                      { supplementId: item.supplementId, date: today, doseKey: item.dose.key, status },
                      { onError: () => haptics.error() },
                    );
                  }}
                />
              ))}
            </GroupedList>

            <Card style={styles.stack}>
              <Text variant="headline" accessibilityRole="header">
                {t('health:supp.stats')}
              </Text>
              <View style={styles.stats}>
                <Stat label={t('health:supp.rate7')} value={pct(rate7)} />
                <Stat label={t('health:supp.rate30')} value={pct(rate30)} />
                <Stat label={t('health:supp.streak')} value={t('health:supp.streakValue', { count: streak })} />
              </View>
              <Text variant="caption" color="secondary">
                {t('health:supp.rateHint')}
              </Text>
            </Card>

            <GroupedList
              header={t('health:supp.list')}
              footer={remindersAvailable ? t('health:supp.remindNative') : t('health:supp.remindWeb')}>
              {rows.map((row) => {
                const stock = health.stockStatus(row, logRows);
                const unit = unitLabel(t, row.dose_unit, stock.left ?? 2);
                const stockText =
                  stock.left == null
                    ? t('health:supp.stockUnknown')
                    : stock.low
                      ? t('health:supp.stockLow', { left: f.num(stock.left, 1), unit, days: f.num(stock.daysLeft ?? 0) })
                      : t('health:supp.stockLeft', { left: f.num(stock.left, 1), unit, days: f.num(stock.daysLeft ?? 0) });
                const subtitle = [scheduleText(t, row), ingredientsText(t, row), stockText].filter(Boolean).join('\n');
                return (
                  <ListRow
                    key={row.id}
                    icon={row.kind === 'medicine' ? 'heart.text.square.fill' : 'leaf.fill'}
                    iconColor={stock.low ? colors.icon.orange : colors.icon.green}
                    title={row.name}
                    subtitle={subtitle}
                    onPress={() =>
                      router.push({ pathname: '/health/supplement-edit', params: { id: row.id } } as unknown as Href)
                    }
                  />
                );
              })}
            </GroupedList>
          </>
        )}

        <Button
          title={t('health:supp.add')}
          symbol="plus.circle.fill"
          disabled={!user}
          onPress={() => router.push('/health/supplement-edit' as Href)}
        />
      </Screen>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <Text variant="metric" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  stats: { flexDirection: 'row', gap: spacing.md },
  stat: { flex: 1, gap: 2 },
});
