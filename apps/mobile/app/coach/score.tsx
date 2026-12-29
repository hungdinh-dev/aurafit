import { coach, health, time } from '@aurafit/core';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useDailyScore } from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { InfoRow, PillarRow, StatusPill, useNoScoreText, usePartList } from '@/features/coach/components/ScoreParts';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import {
  buildScoreRows,
  excellentStatus,
  missingParts,
  noScoreReason,
  scoreHeadline,
  shownCoverage,
  viewFromClosedRow,
  viewFromProvisional,
  type ScoreRow,
} from '@/features/coach/scoreBreakdown';
import { useTodayReadiness } from '@/features/coach/useTodayReadiness';
import { useTodayScore } from '@/features/coach/useTodayScore';
import { useAddWater } from '@/features/health/api';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import {
  Button,
  Card,
  FadeIn,
  GroupedList,
  ListRow,
  ProgressRing,
  Screen,
  Skeleton,
  SkeletonGroup,
  SkeletonText,
  Text,
  haptics,
  radii,
  spacing,
  useTheme,
  type SFSymbol,
} from '@/ui';

const WATER_GLASS_ML = health.GLASS_PRESETS_ML[0];
const PILLARS = Object.keys(coach.PILLAR_MAX);
const PILLAR_TITLE_WIDTHS = ['52%', '38%', '46%', '30%', '42%', '34%'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const RESULT_ICON: Record<coach.DayResult, SFSymbol> = {
  excellent: 'star.fill',
  pass: 'checkmark.circle.fill',
  fail: 'exclamationmark.circle',
  incomplete: 'minus.circle',
};

/**
 * Điểm hôm nay – cách tính (screen 66, COA-01): points per pillar with sub-criteria, what is still
 * reachable today, strictness / free day / shield effects. `?date=YYYY-MM-DD` shows a closed day.
 * A day without food has no score: the hero says why, and how long it can still be logged.
 */
export default function ScoreScreen() {
  const { t } = useTranslation(['coach', 'today']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const noScoreText = useNoScoreText();
  const partList = usePartList();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ date?: string }>();

  const today = localToday();
  const yesterday = time.addDays(today, -1);
  const day = params.date && DATE_RE.test(params.date) && params.date <= today ? params.date : today;
  const isToday = day === today;
  const tz = deviceTimeZone();

  const closed = useDailyScore(day);
  const yesterdayScore = useDailyScore(yesterday);
  const live = useTodayScore(day);
  const readiness = useTodayReadiness(today);
  const addWater = useAddWater(day);

  // Today, or yesterday until close-day has run: show the provisional estimate.
  const canEstimate = day >= yesterday;
  const view = closed.data
    ? viewFromClosedRow(closed.data)
    : canEstimate
      ? viewFromProvisional(day, live.provisional.score, live.freeDay.kind, live.facts)
      : null;

  const title = isToday ? t('coach:scoreInfo.title') : t('coach:scoreInfo.titleDay', { date: f.dayMonth(day) });
  // First load: the closed row, or the inputs of the estimate when there is none (else it shows 0s).
  // A closed day without a score also needs its meals, which may have been logged since.
  const loading =
    closed.isLoading ||
    (!closed.data && canEstimate && live.isLoading) ||
    (view?.status === 'closed' && view.total === null && live.nutrition.isLoading);

  if (loading) {
    return (
      <>
        <BackHeader />
        <Screen title={title} eyebrow={f.longDate(day)}>
          <SkeletonGroup style={styles.block}>
            <Card style={styles.hero}>
              <Skeleton width={112} height={112} radius={radii.pill} />
              <View style={styles.heroText}>
                <Skeleton width={112} height={28} radius={radii.pill} />
                <SkeletonText lines={2} variant="subheadline" />
                <SkeletonText variant="footnote" width="70%" />
              </View>
            </Card>
            <GroupedList header={t('coach:scoreInfo.partsHeader')}>
              {PILLARS.map((p, i) => (
                <View key={p} style={styles.pillarSkeleton}>
                  <Skeleton width={30} height={30} radius={radii.tile} />
                  <View style={styles.pillarSkeletonBody}>
                    <View style={styles.pillarSkeletonTitle}>
                      <SkeletonText width={PILLAR_TITLE_WIDTHS[i % PILLAR_TITLE_WIDTHS.length]} style={styles.flex} />
                      <SkeletonText variant="metric" width={44} />
                    </View>
                    <Skeleton height={6} radius={3} />
                    <SkeletonText variant="footnote" width="75%" />
                  </View>
                </View>
              ))}
            </GroupedList>
          </SkeletonGroup>
        </Screen>
      </>
    );
  }

  if (!view) {
    return (
      <>
        <BackHeader />
        <Screen title={title} eyebrow={f.longDate(day)}>
          <Card level="nested">
            <Text variant="subheadline" color={closed.isError ? 'destructive' : 'secondary'}>
              {closed.isError ? t('coach:scoreInfo.loadError') : t('coach:scoreInfo.notScored')}
            </Text>
          </Card>
          <GroupedList>
            <ListRow
              icon="chart.bar.fill"
              iconColor={colors.icon.green}
              title={t('coach:scoreInfo.history')}
              onPress={() => router.dismissTo({ pathname: '/progress', params: { seg: 'score' } })}
            />
          </GroupedList>
        </Screen>
      </>
    );
  }

  const why = noScoreReason(view, today, live.facts);
  const rows = buildScoreRows(view, why);
  const head = scoreHeadline(view, rows);
  const rules = coach.rulesFor(view.strictness);
  const provisional = view.status === 'provisional';
  const { total } = view;
  const coverage = shownCoverage(view);
  const missing = missingParts(view);
  const lateDeadline = coach.lateLogDeadline(view.localDate);
  const closeIso = time.closeDayInstant(view.localDate, tz).toISOString();

  const resultLabel =
    view.result === 'fail'
      ? t('coach:scoreInfo.result.fail', { pass: head.passThreshold })
      : t(`coach:scoreInfo.result.${view.result}`);
  const star = excellentStatus(view);
  const starLine =
    star === null
      ? null
      : star.kind === 'reached'
        ? t('coach:scoreInfo.excellentReached', { threshold: head.excellentThreshold })
        : star.kind === 'points_left'
          ? t('coach:scoreInfo.toExcellent', { count: star.points, threshold: head.excellentThreshold })
          : // An earlier day can no longer get its sleep or weight from here.
            t(isToday ? 'coach:scoreInfo.excellentLogFirst' : 'coach:scoreInfo.excellentNotLogged', { parts: partList(star.parts) });
  const statusLine = provisional
    ? t(isToday ? 'coach:scoreInfo.closesTomorrow' : 'coach:scoreInfo.closesToday', { time: f.clock(closeIso) })
    : view.closedAt
      ? t('coach:scoreInfo.closedAt', {
          time: f.clock(view.closedAt),
          date: f.dayMonth(time.localDate(new Date(view.closedAt), tz)),
        })
      : null;

  // The health log writes to today, so it cannot fill in a day before it.
  const rowsShown = isToday ? rows : rows.map((r) => (r.action === 'log_sleep' || r.action === 'log_weight' ? { ...r, action: null } : r));

  const onAction = (row: ScoreRow) => {
    switch (row.action) {
      case 'log_food':
        // A past day that is still open logs on that day (today is dropped by useLogDate).
        router.push({ pathname: '/food/add', params: { date: day } });
        break;
      case 'add_water':
        addWater.mutate(WATER_GLASS_ML, { onError: () => haptics.error() });
        break;
      case 'open_tasks':
        router.push('/tasks');
        break;
      case 'train':
        router.dismissTo('/train');
        break;
      case 'log_sleep':
      case 'log_weight':
        router.push('/health/log');
        break;
      default:
        break;
    }
  };

  const freeDayBody =
    view.freeDay === 'quota'
      ? t('coach:scoreInfo.freeDayQuota')
      : view.freeDay === 'shield'
        ? t('coach:scoreInfo.freeDayShield')
        : view.freeDay === 'excess'
          ? t('coach:scoreInfo.freeDayExcess', { pts: view.penaltyPts || rules.excessFreeDayPenalty })
          : rules.excessFreeDayPenalty > 0
            ? t('coach:scoreInfo.freeDayRule', { pts: rules.excessFreeDayPenalty })
            : t('coach:scoreInfo.freeDayRuleNone');
  const shieldBody =
    view.status === 'closed' && view.shieldUsed
      ? t('coach:scoreInfo.shieldUsed')
      : rules.autoShield
        ? t('coach:scoreInfo.shieldAuto', { pass: rules.passThreshold })
        : t('coach:scoreInfo.shieldManual');
  const strictnessBody = [
    t('coach:strictnessRule', {
      pct: Math.round(rules.kcalTolerance * 100),
      pass: rules.passThreshold,
      shield: rules.autoShield ? t('coach:shieldAuto') : t('coach:shieldManual'),
    }),
    t('coach:scoreInfo.excellentFrom', { pts: rules.excellentThreshold }),
  ].join(' · ');

  const ready = readiness.result;
  const y = yesterdayScore.data ? viewFromClosedRow(yesterdayScore.data) : null;
  const yCoverage = y ? shownCoverage(y) : null;

  return (
    <>
      <BackHeader />
      <Screen title={title} eyebrow={f.longDate(day)}>
        <FadeIn style={styles.block}>
          {!user ? (
            <Card level="nested">
              <Text variant="footnote" color="secondary">
                {t('coach:scoreInfo.preview')}
              </Text>
            </Card>
          ) : null}

          <Card style={styles.hero}>
            <ProgressRing
              progress={(total ?? 0) / 100}
              size={112}
              strokeWidth={10}
              color={colors.tint}
              trackColor={colors.surfaceNested}
              accessibilityLabel={total === null ? resultLabel : t('coach:scoreInfo.ringA11y', { score: total })}>
              <Text variant="metricLarge">{total ?? '–'}</Text>
              {total === null ? null : (
                <Text variant="caption" color="secondary">
                  {t('today:scoreOutOf')}
                </Text>
              )}
            </ProgressRing>
            <View style={styles.heroText}>
              <StatusPill
                label={resultLabel}
                tone={view.result === 'fail' ? 'warning' : view.result === 'incomplete' ? 'neutral' : 'tint'}
                icon={RESULT_ICON[view.result]}
              />
              {why ? <Text variant="subheadline">{noScoreText(why, view.localDate)}</Text> : null}
              {why === 'log_late' ? (
                <Button
                  title={t('coach:scoreInfo.backfill')}
                  variant="tinted"
                  size="medium"
                  onPress={() => router.push({ pathname: '/diary', params: { date: view.localDate } })}
                />
              ) : null}
              {starLine ? <Text variant="subheadline">{starLine}</Text> : null}
              {head.toPass !== null && head.toPass > 0 ? (
                <Text variant="footnote" color="warning">
                  {t('coach:scoreInfo.toPass', { count: head.toPass, threshold: head.passThreshold })}
                </Text>
              ) : null}
              {coverage !== null ? (
                <Text variant="footnote" color="secondary">
                  {[
                    t('coach:scoreInfo.coverage', { pct: coverage }),
                    ...(missing.length > 0
                      ? [
                          t('coach:scoreInfo.missingList', {
                            parts: missing.map((p) => t(`coach:scoreInfo.missingParts.${p}`)).join(', '),
                          }),
                        ]
                      : []),
                  ].join(' · ')}
                </Text>
              ) : null}
              {statusLine && total !== null ? (
                <Text variant="footnote" color="secondary">
                  {statusLine}
                </Text>
              ) : null}
            </View>
          </Card>

          {closed.isError ? (
            <Text variant="footnote" color="destructive">
              {t('coach:scoreInfo.loadError')}
            </Text>
          ) : null}

          <GroupedList
            header={
              head.canGain > 0 ? t('coach:scoreInfo.partsHeaderGain', { pts: head.canGain }) : t('coach:scoreInfo.partsHeader')
            }
            footer={
              total === null
                ? undefined
                : view.missing?.length
                  ? t('coach:scoreInfo.redistributedMissing')
                  : view.tasksRedistributed
                    ? t('coach:scoreInfo.redistributed', { pts: coach.PILLAR_MAX.tasks })
                    : undefined
            }>
            {rowsShown.map((row) => (
              <PillarRow
                key={row.pillar}
                row={row}
                view={view}
                onAction={onAction}
                actionDisabled={row.action === 'add_water' && (!user || addWater.isPending)}
                waterGlassMl={WATER_GLASS_ML}
              />
            ))}
          </GroupedList>

          <GroupedList header={t('coach:scoreInfo.rulesHeader')}>
            {view.penaltyPts > 0 ? (
              <InfoRow
                icon="exclamationmark.triangle.fill"
                iconTone="warning"
                title={t('coach:scoreInfo.penalty')}
                value={t('coach:scoreInfo.penaltyValue', { pts: view.penaltyPts })}
                valueColor={colors.warning}
                body={t('coach:scoreInfo.freeDayExcess', { pts: view.penaltyPts })}
              />
            ) : null}
            <InfoRow
              icon="questionmark.circle"
              title={t('coach:scoreInfo.notLogged')}
              body={t('coach:scoreInfo.notLoggedRule', { days: coach.BACKFILL_DAYS })}
            />
            <InfoRow
              icon="gearshape.fill"
              iconColor={colors.icon.gray}
              title={t('coach:scoreInfo.strictness')}
              value={t(`coach:strictness.${view.strictness}`)}
              body={strictnessBody}
              onPress={isToday ? () => router.push('/settings') : undefined}
            />
            <InfoRow
              icon="party.popper.fill"
              iconColor={colors.icon.pink}
              title={t('coach:scoreInfo.freeDays')}
              value={
                provisional
                  ? t('coach:scoreInfo.freeDaysValue', { used: live.freeDay.quotaUsed, allowance: live.freeDay.allowance })
                  : undefined
              }
              body={freeDayBody}
              onPress={provisional && user ? () => router.push('/diary/free-day') : undefined}
            />
            <InfoRow
              icon="shield.fill"
              iconTone="shield"
              title={t('coach:scoreInfo.shields')}
              value={provisional ? String(live.shields) : undefined}
              body={shieldBody}
            />
          </GroupedList>

          <GroupedList header={t('coach:scoreInfo.moreHeader')}>
            {isToday ? (
              <ListRow
                icon="bolt.heart.fill"
                iconColor={colors.icon.indigo}
                title={t('coach:scoreInfo.readinessRow')}
                value={
                  readiness.isLoading
                    ? undefined
                    : ready.score === null
                      ? t('coach:readinessInfo.none')
                      : t('coach:scoreInfo.readinessValue', {
                          score: ready.score,
                          band: t(`coach:readinessInfo.band.${ready.band}`),
                        })
                }
                trailing={readiness.isLoading ? <SkeletonText variant="subheadline" width={64} /> : undefined}
                chevron
                onPress={() => router.push('/coach/readiness')}
              />
            ) : null}
            {isToday && (y || yesterdayScore.isLoading) ? (
              <ListRow
                icon="checkmark.circle.fill"
                iconColor={colors.icon.mint}
                title={t('coach:scoreInfo.yesterday')}
                subtitle={yCoverage !== null ? t('coach:scoreInfo.coverage', { pct: yCoverage }) : undefined}
                value={y ? (y.total === null ? t('coach:scoreInfo.result.incomplete') : String(y.total)) : undefined}
                trailing={y ? undefined : <SkeletonText variant="subheadline" width={32} />}
                chevron
                onPress={() => router.push({ pathname: '/coach/score', params: { date: yesterday } })}
              />
            ) : null}
            <ListRow
              icon="chart.bar.fill"
              iconColor={colors.icon.green}
              title={t('coach:scoreInfo.history')}
              onPress={() => router.dismissTo({ pathname: '/progress', params: { seg: 'score' } })}
            />
          </GroupedList>

          <Text variant="footnote" color="secondary" style={styles.footer}>
            {provisional
              ? t('coach:scoreInfo.footerProvisional', { time: f.clock(closeIso) })
              : today <= lateDeadline
                ? t('coach:scoreInfo.footerClosedOpen', { date: f.dayMonth(lateDeadline) })
                : t('coach:scoreInfo.footerClosed')}
          </Text>
        </FadeIn>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  /** Same gap as the Screen's direct children (default 20). */
  block: { gap: 20 },
  flex: { flex: 1 },
  pillarSkeleton: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  pillarSkeletonBody: { flex: 1, minWidth: 0, gap: spacing.xs },
  pillarSkeletonTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  hero: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  heroText: { flex: 1, minWidth: 0, gap: spacing.sm },
  footer: { paddingHorizontal: spacing.lg },
});
