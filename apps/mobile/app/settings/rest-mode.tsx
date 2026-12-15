import { time } from '@aurafit/core';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { useCoachState } from '@/features/coach/api';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { IconTile } from '@/features/notifications/components';
import {
  REST_MAX_DAYS,
  REST_MIN_DAYS,
  REST_REASONS,
  restLength,
  useActiveRest,
  useEndRest,
  useExtendRest,
  useHideNumbers,
  useStartRest,
  useUpdateHideNumbers,
  type RestReason,
} from '@/features/rest/api';
import { useAuth } from '@/lib/auth';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GroupedList,
  ListRow,
  Screen,
  Skeleton,
  SkeletonCard,
  Stepper,
  SymbolIcon,
  Text,
  dialog,
  haptics,
  radii,
  spacing,
  useTheme,
} from '@/ui';

/** Line with a check mark (RestMode.dc.html `.li`). */
function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bullet}>
      <SymbolIcon name="checkmark" size={14} color="tint" weight="semibold" style={styles.bulletIcon} />
      <Text variant="subheadline" style={styles.flex}>
        {text}
      </Text>
    </View>
  );
}

/** Chế độ nghỉ & ẩn số (COA-09, COA-10 – RestMode.dc.html). */
export default function RestModeScreen() {
  const { t } = useTranslation(['settings', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const fmt = useFormat();
  const { user } = useAuth();
  const rest = useActiveRest();
  const coachState = useCoachState();
  const hide = useHideNumbers();
  const updateHide = useUpdateHideNumbers();
  const start = useStartRest();
  const extend = useExtendRest();
  const end = useEndRest();
  const [reason, setReason] = useState<RestReason | null>(null);
  const [days, setDays] = useState(3);

  const today = localToday();
  const streak = coachState.data?.streak ?? 0;
  const showStreak = !hide.hideScores && streak > 0;
  const endText = (endDate: string) => fmt.longDate(endDate);
  const period = rest.period;

  const onError = () => {
    haptics.error();
    void dialog.notify({ title: t('rest.error') });
  };
  const announce = (msg: string) => AccessibilityInfo.announceForAccessibility(msg);

  const onStart = () =>
    start.mutate(
      { days, reason },
      {
        onSuccess: () => {
          haptics.success();
          announce(t('rest.started', { count: days }));
        },
        onError,
      },
    );

  const onEnd = async () => {
    if (!period) return;
    const ok = await dialog.confirm({
      title: t('rest.endTitle'),
      message: t('rest.endBody'),
      confirmLabel: t('rest.endConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    end.mutate(period, {
      onSuccess: () => {
        haptics.success();
        announce(t('rest.ended'));
      },
      onError,
    });
  };

  const hideSwitch = (key: 'hide_numbers' | 'hide_scores', value: boolean, label: string) =>
    hide.isLoading ? (
      <Skeleton width={51} height={31} radius={radii.pill} />
    ) : (
      <ThemedSwitch
        value={value}
        disabled={!user}
        accessibilityLabel={label}
        onValueChange={(v) => updateHide.mutate({ [key]: v }, { onError })}
      />
    );

  return (
    <>
      <BackHeader />
      <Screen title={t('rest.title')}>
        <Text variant="subheadline" color="secondary">
          {t('rest.lead')}
        </Text>

        {!user ? (
          <Text variant="footnote" color="secondary">
            {t('rest.signedOut')}
          </Text>
        ) : rest.isLoading ? (
          <SkeletonCard />
        ) : period ? (
          <FadeIn>
            <View
              style={[styles.active, { backgroundColor: colors.tintSoft }]}
              accessibilityRole="summary"
              accessibilityLabel={t('rest.active.a11y')}>
              <View style={styles.activeHead}>
                <IconTile symbol="moon.fill" color={colors.tint} size={40} />
                <View style={styles.flex}>
                  <Text variant="headline">
                    {period.reason
                      ? t('rest.active.titleReason', { reason: t(`rest.reasons.${period.reason as RestReason}`) })
                      : t('rest.active.title')}
                  </Text>
                  <Text variant="subheadline">
                    {t('rest.active.summary', { count: restLength(period), end: endText(period.end_date) })}
                  </Text>
                </View>
              </View>
              <View style={styles.bullets}>
                <Bullet text={showStreak ? t('rest.active.held', { count: streak }) : t('rest.active.heldHidden')} />
                <Bullet text={t('rest.active.remindersOff')} />
                <Bullet text={t('rest.active.noScore')} />
              </View>
              <View style={styles.row}>
                <Button
                  title={t('rest.addDay')}
                  variant="gray"
                  style={styles.flex}
                  disabled={restLength(period) >= REST_MAX_DAYS}
                  loading={extend.isPending}
                  onPress={() => extend.mutate(period, { onError })}
                />
                <Button
                  title={t('rest.endEarly')}
                  variant="gray"
                  style={styles.flex}
                  loading={end.isPending}
                  onPress={() => void onEnd()}
                />
              </View>
            </View>
          </FadeIn>
        ) : (
          <FadeIn style={styles.section}>
            <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
              {t('rest.section')}
            </Text>
            <Card style={styles.form}>
              <View style={styles.fieldset} accessibilityRole="radiogroup" accessibilityLabel={t('rest.reasonLegend')}>
                <Text variant="footnote" color="secondary">
                  {t('rest.reasonLegend')}
                </Text>
                <View style={styles.chips}>
                  {REST_REASONS.map((r) => (
                    <Chip
                      key={r}
                      label={t(`rest.reasons.${r}`)}
                      selected={reason === r}
                      onPress={() => setReason(reason === r ? null : r)}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.duration}>
                <View style={styles.flex}>
                  <Text variant="body">{t('rest.duration')}</Text>
                  <Text variant="footnote" color="secondary">
                    {days === 1
                      ? t('rest.rangeToday', { start: fmt.dayMonth(today) })
                      : t('rest.range', { start: fmt.dayMonth(today), end: endText(time.addDays(today, days - 1)) })}
                  </Text>
                </View>
                <Stepper
                  value={days}
                  min={REST_MIN_DAYS}
                  max={REST_MAX_DAYS}
                  onChange={setDays}
                  format={(v) => t('rest.days', { count: v })}
                  accessibilityLabel={t('rest.duration')}
                  decrementLabel={t('rest.fewer')}
                  incrementLabel={t('rest.more')}
                />
              </View>

              <View style={[styles.bullets, styles.promises, { borderTopColor: colors.separator }]}>
                <Bullet text={showStreak ? t('rest.promises.streak', { count: streak }) : t('rest.promises.streakHidden')} />
                <Bullet text={t('rest.promises.reminders')} />
                <Bullet text={t('rest.promises.score')} />
                <Bullet text={t('rest.promises.quests')} />
                <Text variant="footnote" color="secondary">
                  {t('rest.note')}
                </Text>
              </View>

              <Button title={t('rest.start', { count: days })} loading={start.isPending} onPress={onStart} />
            </Card>
          </FadeIn>
        )}

        <GroupedList header={t('hide.section')}>
          <ListRow
            title={t('hide.numbers')}
            subtitle={t('hide.numbersSub')}
            trailing={hideSwitch('hide_numbers', hide.hideNumbers, t('hide.numbers'))}
          />
          <View accessible accessibilityLabel={t('hide.previewA11y')} style={styles.preview}>
            <View style={[styles.photo, { backgroundColor: colors.fill }]} />
            <View style={styles.flex}>
              <Text variant="subheadline">{t('hide.previewMeal')}</Text>
              <Text variant="footnote" color="secondary">
                {hide.hideNumbers ? t('hide.previewMetaHidden') : t('hide.previewMeta')}
              </Text>
            </View>
            {hide.hideNumbers ? (
              <View style={[styles.tag, { backgroundColor: colors.tintSoft }]}>
                <SymbolIcon name="checkmark" size={12} color="tint" weight="semibold" />
                <Text variant="footnote" weight="600" color="tint">
                  {t('hide.previewTag')}
                </Text>
              </View>
            ) : (
              <View style={styles.previewNums}>
                <Text variant="subheadline" weight="700">
                  {t('hide.previewKcal', { kcal: fmt.num(640) })}
                </Text>
                <Text variant="caption" color="secondary">
                  {t('hide.previewDay', { eaten: fmt.num(910), target: fmt.num(2150) })}
                </Text>
              </View>
            )}
          </View>
          <ListRow
            title={t('hide.scores')}
            subtitle={t('hide.scoresSub')}
            trailing={hideSwitch('hide_scores', hide.hideScores, t('hide.scores'))}
          />
        </GroupedList>

        <Card style={styles.support}>
          <View style={styles.supportHead}>
            <SymbolIcon name="heart.fill" size={18} color={colors.data.sugar} />
            <Text variant="subheadline" weight="600" style={styles.flex} accessibilityRole="header">
              {t('support.title')}
            </Text>
          </View>
          <Text variant="subheadline" color="secondary">
            {t('support.body')}
          </Text>
          <Button title={t('support.link')} variant="plain" symbol="chevron.right" onPress={() => router.push('/help')} />
        </Card>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  active: { borderRadius: radii.group, padding: spacing.lg, gap: spacing.md },
  activeHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  row: { flexDirection: 'row', gap: spacing.sm },
  bullets: { gap: spacing.xs },
  bullet: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  bulletIcon: { marginTop: 3 },
  form: { gap: spacing.lg },
  fieldset: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  duration: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  promises: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.md },
  preview: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  photo: { width: 44, height: 44, borderRadius: 12 },
  previewNums: { alignItems: 'flex-end' },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 14 },
  support: { gap: spacing.sm },
  supportHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
