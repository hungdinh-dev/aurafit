import { health } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useEnergyBody } from '@/features/energy/useEnergyBody';
import { useCardioSessions, useDeleteCardio, useHrMax, useLatestWeightKg, useRestingHr } from '@/features/health/cardio';
import { bucketLabel, km, periodLabel, sessionDate } from '@/features/health/cardioFormat';
import { CardioSessionList } from '@/features/health/components/CardioSessionList';
import { HrMaxRow } from '@/features/health/components/HrMaxRow';
import { RestingHrCard } from '@/features/health/components/RestingHrCard';
import { ZoneDistribution } from '@/features/health/components/ZoneDistribution';
import { buildBars } from '@/features/progress/chart';
import { BarChart } from '@/features/progress/components/BarChart';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  MIN_TOUCH,
  ProgressRing,
  Screen,
  SegmentedControl,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  spacing,
  useTheme,
} from '@/ui';

const KINDS: readonly health.CardioPeriodKind[] = ['week', 'month', 'threeMonths'];
const LOG_ROUTE = '/health/cardio-log' as Href;

/** Cardio & nhịp tim: minutes, WHO 150-minute goal, minutes per day/week, HR zones, resting HR, sessions. */
export default function CardioReportScreen() {
  const { t } = useTranslation(['health', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();

  const [kind, setKind] = useState<health.CardioPeriodKind>('week');
  const [offset, setOffset] = useState(0);
  const period = health.shiftCardioPeriod(health.cardioPeriod(kind, today), offset);
  const previous = health.shiftCardioPeriod(period, -1);

  const sessionsQuery = useCardioSessions(period.start, period.end);
  // The previous period also feeds the first 7-day means of the trend.
  const restingQuery = useRestingHr(previous.start, period.end);
  const weight = useLatestWeightKg();
  const { hrMax, setOverride } = useHrMax();
  const { body } = useEnergyBody();
  const remove = useDeleteCardio();

  // With a BMR the kcal are net activity kcal (HLT-08 BR-1), heart rate included when a resting HR is known.
  const net = body.bmrKcal != null && body.bmrKcal > 0;
  const ctx: health.CardioContext = {
    hrMax: hrMax.bpm,
    weightKg: weight.data ?? null,
    bmrKcal: net ? body.bmrKcal : null,
    restHr: body.restHr,
  };
  const sessions = health.sessionsInRange(sessionsQuery.data ?? [], period);
  const totals = health.summarizeCardio(sessions, ctx);
  const who = health.whoProgress(period, totals.moderateEqMin, today);
  const buckets = health.aggregateCardio(sessions, period, period.bucket, ctx);
  const chart = buildBars(buckets.map((b) => ({ key: b.start, label: bucketLabel(b, period, f), value: b.minutes })));
  const best = buckets.reduce<health.CardioBucket | null>((a, b) => (b.minutes > (a?.minutes ?? 0) ? b : a), null);
  const bestLabel = best ? (period.bucket === 'day' ? sessionDate(best.start, f) : f.dayMonth(best.start)) : '';
  const restingSamples = restingQuery.data ?? [];
  const restingStats = health.restingHrStats(restingSamples, period, previous);
  const restingTrend = health.restingHrTrend(restingSamples, period);
  const zoneTotal = health.HR_ZONES.reduce((a, z) => a + totals.zoneMin[z], 0);
  const range = periodLabel(period, f);

  const ringValue = f.num(who.value);
  const whoText =
    who.mode === 'week'
      ? who.met
        ? t('health:cardio.summary.whoMetWeek')
        : t('health:cardio.summary.whoLeftWeek', { value: f.num(who.target - who.value) })
      : who.met
        ? t('health:cardio.summary.whoMetAvg')
        : t('health:cardio.summary.whoLeftAvg', { value: f.num(who.target - who.value) });

  const confirmDelete = async (s: health.CardioSession) => {
    if (!s.id) return;
    const activity = t(`health:activity.${s.activity}`);
    const ok = await dialog.confirm({
      title: t('health:cardio.sessions.deleteTitle'),
      message: t('health:cardio.sessions.deleteBody', {
        activity,
        date: sessionDate(s.localDate, f),
        minutes: f.num(s.durationMin),
      }),
      confirmLabel: t('common:actions.delete'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(s.id, {
      onSuccess: () => haptics.success(),
      onError: () => {
        haptics.error();
        void dialog.notify({ title: t('health:cardio.sessions.deleteError') });
      },
    });
  };

  const stat = (label: string, value: string) => (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="caption" color="secondary">
        {label}
      </Text>
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
  );

  return (
    <>
      <BackHeader />
      <Screen title={t('health:cardio.title')}>
        {!user ? (
          <Text variant="footnote" color="secondary">
            {t('health:cardio.preview')}
          </Text>
        ) : null}

        <SegmentedControl
          accessibilityLabel={t('health:cardio.periodA11y')}
          options={KINDS.map((k) => ({ value: k, label: t(`health:cardio.period.${k}`) }))}
          value={kind}
          onChange={(k) => {
            setKind(k);
            setOffset(0);
          }}
        />

        <View style={styles.nav}>
          <NavButton
            symbol="chevron.left"
            label={t('health:cardio.prev')}
            onPress={() => setOffset((o) => o - 1)}
          />
          <Text
            variant="headline"
            align="center"
            style={styles.navLabel}
            accessibilityRole="header"
            accessibilityLabel={t('health:cardio.rangeA11y', { range })}
            accessibilityLiveRegion="polite">
            {range}
          </Text>
          <NavButton
            symbol="chevron.right"
            label={t('health:cardio.next')}
            disabled={offset >= 0}
            onPress={() => setOffset((o) => Math.min(0, o + 1))}
          />
        </View>

        <Button title={t('health:cardio.logAction')} symbol="plus.circle.fill" onPress={() => router.push(LOG_ROUTE)} />

        {sessionsQuery.isError ? (
          <Card style={{ gap: spacing.sm }}>
            <Text variant="subheadline" color="destructive" accessibilityLiveRegion="polite">
              {t('health:cardio.loadError')}
            </Text>
            <Button
              title={t('common:actions.retry')}
              variant="gray"
              size="medium"
              onPress={() => {
                void sessionsQuery.refetch();
                void restingQuery.refetch();
              }}
            />
          </Card>
        ) : null}

        <Card style={{ gap: spacing.md }}>
          <View style={styles.summary}>
            <ProgressRing
              progress={who.ratio}
              color={colors.tint}
              accessibilityLabel={
                who.mode === 'week'
                  ? t('health:cardio.summary.ringA11yWeek', { value: ringValue, target: who.target })
                  : t('health:cardio.summary.ringA11yAvg', { value: ringValue, target: who.target })
              }>
              <Text variant="metric" align="center" numberOfLines={1} adjustsFontSizeToFit style={styles.ringText}>
                {ringValue}/{who.target}
              </Text>
              <Text variant="caption" color="secondary" align="center" numberOfLines={2} style={styles.ringText}>
                {who.mode === 'week' ? t('health:cardio.summary.ringUnitWeek') : t('health:cardio.summary.ringUnitAvg')}
              </Text>
            </ProgressRing>
            <View style={styles.stats}>
              {stat(t('health:cardio.summary.minutes'), t('health:cardio.summary.minutesValue', { value: f.num(totals.minutes) }))}
              {stat(t('health:cardio.summary.sessions'), f.num(totals.sessions))}
              {stat(t('health:cardio.summary.distance'), t('health:cardio.summary.distanceValue', { value: km(f, totals.distanceM) }))}
              {stat(
                net ? t('health:cardio.summary.activeKcal') : t('health:cardio.summary.kcal'),
                totals.kcalEstimated
                  ? t('health:cardio.summary.kcalEstimatedValue', { value: f.num(totals.kcal) })
                  : t('health:cardio.summary.kcalValue', { value: f.num(totals.kcal) }),
              )}
            </View>
          </View>
          <Text variant="subheadline" color={who.met ? 'tint' : 'label'}>
            {whoText}
          </Text>
          <Text variant="caption" color="secondary">
            {t('health:cardio.summary.whoHint')}
          </Text>
          {net && totals.kcal > 0 ? (
            <Text variant="caption" color="secondary">
              {t('health:cardio.summary.activeKcalHint')}
            </Text>
          ) : totals.kcalEstimated ? (
            <Text variant="caption" color="secondary">
              {t('health:cardio.summary.kcalHint')}
            </Text>
          ) : null}
          {totals.kcalMissing > 0 ? (
            <Text variant="caption" color="secondary">
              {t('health:cardio.summary.kcalNoWeight')}
            </Text>
          ) : null}
        </Card>

        <Card style={{ gap: spacing.md }}>
          <Text variant="headline" accessibilityRole="header">
            {period.bucket === 'day' ? t('health:cardio.chart.titleDay') : t('health:cardio.chart.titleWeek')}
          </Text>
          {totals.minutes > 0 && best ? (
            <>
              <BarChart
                chart={chart}
                accessibilityLabel={t('health:cardio.chart.a11y', {
                  total: f.num(totals.minutes),
                  max: f.num(best.minutes),
                  label: bestLabel,
                })}
              />
              <Text variant="footnote" color="secondary">
                {t('health:cardio.chart.best', { value: f.num(best.minutes), label: bestLabel })}
              </Text>
            </>
          ) : (
            <Text
              variant="footnote"
              color="secondary"
              accessibilityLabel={t('health:cardio.chart.a11yEmpty')}>
              {sessionsQuery.isPending && !!user ? t('health:cardio.loading') : t('health:cardio.chart.empty')}
            </Text>
          )}
        </Card>

        <Card style={{ gap: spacing.md }}>
          <Text variant="headline" accessibilityRole="header">
            {t('health:cardio.zones.title')}
          </Text>
          {zoneTotal === 0 ? (
            <Text variant="footnote" color="secondary">
              {t('health:cardio.zones.noHr')}
            </Text>
          ) : null}
          <ZoneDistribution zoneMin={totals.zoneMin} hrMax={hrMax.bpm} />
          {zoneTotal > 0 && totals.noHrMin > 0 ? (
            <Text variant="caption" color="secondary">
              {t('health:cardio.zones.noHrMinutes', { value: f.num(totals.noHrMin) })}
            </Text>
          ) : null}
          {totals.belowZoneMin > 0 ? (
            <Text variant="caption" color="secondary">
              {t('health:cardio.zones.belowMinutes', { value: f.num(totals.belowZoneMin) })}
            </Text>
          ) : null}
          <Text variant="caption" color="tertiary">
            {t('health:cardio.zones.hint')}
          </Text>
          <HrMaxRow hrMax={hrMax} onChange={setOverride} />
        </Card>

        <RestingHrCard
          stats={restingStats}
          trend={restingTrend}
          canLog={!!user && offset === 0}
          lastKnownBpm={restingStats.latest?.bpm ?? null}
        />

        {sessions.length > 0 ? (
          <CardioSessionList
            sessions={sessions}
            ctx={ctx}
            onDelete={confirmDelete}
            deletingId={remove.isPending ? (remove.variables ?? null) : null}
          />
        ) : sessionsQuery.isPending && !!user ? null : (
          <Card style={{ gap: spacing.sm }}>
            <Text variant="headline">{t('health:cardio.sessions.emptyTitle')}</Text>
            <Text variant="subheadline" color="secondary">
              {t('health:cardio.sessions.emptyBody')}
            </Text>
          </Card>
        )}
      </Screen>
    </>
  );
}

function NavButton({
  symbol,
  label,
  onPress,
  disabled,
}: {
  symbol: 'chevron.left' | 'chevron.right';
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => [
        styles.navButton,
        { backgroundColor: colors.fill, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      <SymbolIcon name={symbol} size={17} color="label" weight="semibold" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  navLabel: { flex: 1 },
  navButton: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  ringText: { maxWidth: 84 },
  stats: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
  stat: { width: '50%', gap: 2, paddingRight: spacing.xs },
});
