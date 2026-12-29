import { health, nutrition } from '@aurafit/core';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePlanScreen } from '@/features/plan/hooks';
import { useMyProfile } from '@/features/profile/api';
import { BottomSheet, Button, Card, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { useUpdateProfileBodyFat } from '../api';
import { seriesOf, type BodyScan } from '../model';
import type { BodyFormat } from '../useBodyFormat';

/** The profile accepts this range (`profiles.body_fat_pct`). */
const PROFILE_PCT = [2, 70] as const;

/**
 * After saving: what changed since the first and the previous report, and – only when it is not
 * noise around the plan's mark – an offer to copy the body fat into the profile (plan BR-4).
 */
export function SavedSheet({
  scan,
  scans,
  weightFailed,
  onClose,
  fmt,
}: {
  scan: BodyScan;
  /** Every report, oldest first, the saved one included. */
  scans: readonly BodyScan[];
  /** The report is saved but its weigh-in is not. */
  weightFailed: boolean;
  onClose: () => void;
  fmt: BodyFormat;
}) {
  const { t } = fmt;
  const { colors } = useTheme();
  const profile = useMyProfile().data ?? null;
  const planData = usePlanScreen('account');
  const update = useUpdateProfileBodyFat();
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null);
  // The offer must not change under the finger once the profile refetches.
  const [profilePct] = useState(() => (profile?.body_fat_pct == null ? null : Number(profile.body_fat_pct)));

  const earlier = scans.filter((s) => seriesOf(s) === seriesOf(scan) && s.measuredAt < scan.measuredAt);
  const first = earlier[0] ?? null;
  const previous = earlier.length > 1 ? earlier[earlier.length - 1]! : null;
  const against = (key: 'sinceFirst' | 'sincePrevious', ref: BodyScan | null) => {
    const change = ref ? health.bodyChange('fatKg', ref.main.fatKg, scan.main.fatKg) : null;
    if (!ref || !change) return null;
    if (change.diff === 0) return t(`saved.${key}.same`, { date: fmt.dm(ref.date) });
    return t(`saved.${key}.${change.diff < 0 ? 'down' : 'up'}`, {
      date: fmt.dm(ref.date),
      n: fmt.one(Math.abs(change.diff)),
      verdict: t(change.clear ? 'saved.clear' : 'saved.unclear'),
    });
  };
  const lines = [against('sinceFirst', first), against('sincePrevious', previous)].filter((l) => l !== null);
  const summary =
    lines.length > 0 ? lines.join(' ') : t('saved.first', { date: fmt.dm(health.remeasureOn(scan.date)) });

  const pct = scan.main.fatPct;
  const sex = profile?.sex === 'male' || profile?.sex === 'female' ? profile.sex : null;
  const isLatest = scans[scans.length - 1]?.id === scan.id;
  const offer =
    isLatest &&
    pct !== null &&
    pct >= PROFILE_PCT[0] &&
    pct <= PROFILE_PCT[1] &&
    health.offerProfileBodyFat({ sex, profilePct, scanPct: pct, previousScanPct: earlier[earlier.length - 1]?.main.fatPct ?? null });
  const input = planData.input;
  const before = input ? nutrition.planSummary({ ...input, bodyFatPct: profilePct }).kcal : null;
  const after = input && pct !== null ? nutrition.planSummary({ ...input, bodyFatPct: pct }).kcal : null;

  return (
    <BottomSheet visible onClose={onClose} title={t('saved.title', { date: fmt.dm(scan.date) })}>
      <View style={{ gap: spacing.lg }}>
        <Text variant="subheadline">{summary}</Text>
        {weightFailed ? (
          <Text variant="footnote" color="warning" accessibilityRole="alert">
            {t('saved.weightFailed')}
          </Text>
        ) : null}

        {offer && pct !== null && answer === null ? (
          <>
            <Card level="nested" style={{ gap: spacing.md }}>
              <View style={{ gap: 3 }}>
                <Text variant="headline" accessibilityRole="header">
                  {t('offer.title')}
                </Text>
                <Text variant="footnote" color="secondary">
                  {t('offer.body')}
                </Text>
              </View>
              <View>
                <OfferRow
                  label={t('offer.pct')}
                  from={profilePct === null ? t('offer.empty') : t('withUnit', { n: fmt.one(profilePct), unit: '%' })}
                  to={t('withUnit', { n: fmt.one(pct), unit: '%' })}
                  border={colors.separator}
                />
                {before !== null && after !== null && before !== after ? (
                  <OfferRow
                    label={t('offer.kcal')}
                    from={fmt.num(before)}
                    to={t('withUnit', { n: fmt.num(after), unit: t('kcal') })}
                    border={colors.separator}
                  />
                ) : null}
              </View>
              {update.isError ? (
                <Text variant="footnote" color="destructive" accessibilityRole="alert">
                  {t('offer.error')}
                </Text>
              ) : null}
              <View style={styles.buttons}>
                <Button title={t('offer.keep')} variant="gray" size="medium" style={styles.flex} disabled={update.isPending} onPress={() => setAnswer('no')} />
                <Button
                  title={t('offer.update')}
                  size="medium"
                  style={styles.flex}
                  loading={update.isPending}
                  onPress={() => update.mutate(pct, { onSuccess: () => setAnswer('yes') })}
                />
              </View>
            </Card>
            <Text variant="footnote" color="secondary">
              {t('offer.note')}
            </Text>
          </>
        ) : null}

        {answer !== null ? (
          <Card level="nested" style={{ gap: spacing.md }}>
            <Text variant="subheadline" accessibilityLiveRegion="polite">
              {t(answer === 'yes' ? 'offer.updated' : 'offer.kept')}
            </Text>
            {answer === 'yes' && before !== after ? (
              <Button title={t('offer.openPlan')} variant="gray" size="medium" onPress={() => router.replace('/plan/details' as Href)} />
            ) : null}
          </Card>
        ) : null}

        <Button title={t('saved.view')} variant={offer && answer === null ? 'gray' : 'filled'} onPress={onClose} />
      </View>
    </BottomSheet>
  );
}

function OfferRow({ label, from, to, border }: { label: string; from: string; to: string; border: string }) {
  return (
    <View style={[styles.row, { borderTopColor: border }]}>
      <Text variant="subheadline" style={styles.flex}>
        {label}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.tabular}>
        {from}
      </Text>
      <SymbolIcon name="chevron.right" size={11} color="tertiary" />
      <Text variant="subheadline" weight="600" style={styles.tabular}>
        {to}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, borderTopWidth: StyleSheet.hairlineWidth },
  buttons: { flexDirection: 'row', gap: 10 },
  tabular: { fontVariant: ['tabular-nums'] },
});
