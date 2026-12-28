import { nutrition, time } from '@aurafit/core';
import { useRouter, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localToday } from '@/features/coach/lib/clock';
import { useFormat } from '@/features/coach/lib/format';
import { useDailySummaries } from '@/features/health/api';
import { useExtrasItems, useSetCholesterolLimit } from '@/features/health/tracking';
import { useCurrentTargets } from '@/features/nutrition/api';
import { ExtrasSummary } from '@/features/nutrition/components/ExtrasSummary';
import { useMyProfile } from '@/features/profile/api';
import { useAuth } from '@/lib/auth';
import { deviceTimeZone } from '@/lib/locale';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, Card, GroupedList, ListRow, Screen, SkeletonRows, Text, TextField, haptics, spacing, useTheme } from '@/ui';

/** After this local time caffeine is counted as "late" (next to that night's sleep). */
const LATE_CAFFEINE_MIN = 14 * 60;

/**
 * Tim mạch & chất béo (GĐ2 + GĐ4): today's saturated fat / cholesterol / caffeine / alcohol, the
 * biggest contributors, 7 days next to sleep, the personal cholesterol limit and what to know.
 */
export default function HeartScreen() {
  const { t } = useTranslation(['nutrition', 'common']);
  const router = useRouter();
  const { colors } = useTheme();
  const f = useFormat();
  const { user } = useAuth();
  const today = localToday();
  const from = time.addDays(today, -6);
  const items = useExtrasItems(from, today);
  const targets = useCurrentTargets();
  const profile = useMyProfile();
  const sleep = useDailySummaries(time.addDays(from, 1), time.addDays(today, 1));
  const setLimit = useSetCholesterolLimit();
  const tz = deviceTimeZone();

  const limitMg = profile.data?.cholesterol_limit_mg ?? null;
  // null = show the saved limit; a string = what the user is typing.
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const limitText = limitDraft ?? (limitMg != null ? String(limitMg) : '');
  const [limitMsg, setLimitMsg] = useState<{ text: string; error: boolean } | null>(null);
  useUnsavedChangesGuard(limitDraft != null && limitDraft.trim() !== (limitMg != null ? String(limitMg) : ''));

  const all = items.data ?? [];
  const todayItems = all.filter((i) => i.local_date === today);
  const eatenKcal = todayItems.reduce((s, i) => s + i.kcal, 0);
  const kcalBasis = targets.data?.current?.kcal ?? eatenKcal;
  const summary = nutrition.extraDaySummary(todayItems, { kcalBasis, cholesterolLimitMg: limitMg });
  const topChol = nutrition.topContributors(todayItems, 'cholesterol_mg');
  const topSat = nutrition.topContributors(todayItems, 'sat_fat_g');
  const unknownToday = todayItems.some((i) => !nutrition.hasAnyExtra(i));

  const sleepByDay = new Map((sleep.data ?? []).map((s) => [s.local_date, s.sleep_min]));
  const week = time
    .datesBetween(from, today)
    .reverse()
    .map((date) => {
      const dayItems = all.filter((i) => i.local_date === date);
      const sum = nutrition.sumExtras(dayItems);
      const late = dayItems
        .filter((i) => time.localMinutesOfDay(i.eaten_at, tz) >= LATE_CAFFEINE_MIN)
        .reduce((s, i) => s + (i.caffeine_mg ?? 0), 0);
      // Sleep is stored on the day you wake up: the night after `date` belongs to `date + 1`.
      const sleepMin = sleepByDay.get(time.addDays(date, 1)) ?? null;
      return { date, count: dayItems.length, sum, late, sleepMin };
    });

  const saveLimit = (value: number | null) => {
    if (value != null && (value < nutrition.CHOLESTEROL_LIMIT_RANGE.min || value > nutrition.CHOLESTEROL_LIMIT_RANGE.max)) {
      setLimitMsg({ text: t('nutrition:heart.limitInvalid'), error: true });
      return;
    }
    setLimit.mutate(value, {
      onSuccess: () => {
        haptics.success();
        setLimitDraft(null);
        setLimitMsg({ text: t('nutrition:heart.limitSaved'), error: false });
      },
      onError: () => {
        haptics.error();
        setLimitMsg({ text: t('nutrition:heart.limitInvalid'), error: true });
      },
    });
  };

  const dash = t('nutrition:heart.dash');
  const cell = (known: number, text: string) => (known > 0 ? text : dash);

  return (
    <>
      <BackHeader />
      <Screen title={t('nutrition:heart.title')}>
        <Card style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            {t('nutrition:heart.today')}
          </Text>
          {items.isPending && !!user ? <SkeletonRows rows={4} /> : <ExtrasSummary summary={summary} />}
          {unknownToday ? (
            <Text variant="caption" color="secondary">
              {t('nutrition:heart.oldNote')}
            </Text>
          ) : null}
        </Card>

        <GroupedList
          header={`${t('nutrition:heart.top')} · ${t('nutrition:heart.cholesterol')}`}
          footer={topChol.length === 0 ? t('nutrition:heart.topEmpty') : undefined}>
          {topChol.map((i, idx) => (
            <ListRow
              key={`c${idx}`}
              title={i.name}
              value={t('nutrition:heart.cholValue', { mg: f.num(i.cholesterol_mg ?? 0) })}
            />
          ))}
        </GroupedList>
        <GroupedList
          header={`${t('nutrition:heart.top')} · ${t('nutrition:heart.satFat')}`}
          footer={topSat.length === 0 ? t('nutrition:heart.topEmpty') : undefined}>
          {topSat.map((i, idx) => (
            <ListRow
              key={`s${idx}`}
              title={i.name}
              value={t('nutrition:heart.satFatNoLimit', { g: f.num(i.sat_fat_g ?? 0, 1) })}
            />
          ))}
        </GroupedList>

        <Card style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            {t('nutrition:heart.week')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View accessibilityRole="list">
              <View style={[styles.tr, { borderBottomColor: colors.separator }]}>
                {(['day', 'sat', 'chol', 'caf', 'alc', 'sleep'] as const).map((c) => (
                  <Text key={c} variant="caption" color="secondary" style={[styles.td, c === 'caf' ? styles.tdWide : null]}>
                    {t(`nutrition:heart.col.${c}`)}
                  </Text>
                ))}
              </View>
              {week.map((d) => (
                <View key={d.date} style={[styles.tr, { borderBottomColor: colors.separator }]} accessible>
                  <Text variant="footnote" style={styles.td}>
                    {f.dayMonth(d.date)}
                  </Text>
                  <Text variant="footnote" style={styles.td}>
                    {cell(d.sum.known.sat_fat_g, f.num(d.sum.totals.sat_fat_g, 1))}
                  </Text>
                  <Text variant="footnote" style={styles.td}>
                    {cell(d.sum.known.cholesterol_mg, f.num(d.sum.totals.cholesterol_mg))}
                  </Text>
                  <Text variant="footnote" style={[styles.td, styles.tdWide]}>
                    {cell(
                      d.sum.known.caffeine_mg,
                      t('nutrition:heart.cafValue', { mg: f.num(d.sum.totals.caffeine_mg), late: f.num(d.late) }),
                    )}
                  </Text>
                  <Text variant="footnote" style={styles.td}>
                    {cell(d.sum.known.alcohol_g, f.num(nutrition.standardDrinks(d.sum.totals.alcohol_g), 1))}
                  </Text>
                  <Text variant="footnote" style={styles.td}>
                    {d.sleepMin != null ? t('nutrition:heart.sleepValue', { h: f.num(d.sleepMin / 60, 1) }) : dash}
                  </Text>
                </View>
              ))}
            </View>
          </ScrollView>
          <Text variant="caption" color="secondary">
            {t('nutrition:heart.weekHint')}
          </Text>
        </Card>

        <Card style={styles.stack}>
          <TextField
            label={t('nutrition:heart.limit')}
            // The error takes the hint's place, at the field.
            message={limitMsg?.error ? limitMsg.text : t('nutrition:heart.limitHint')}
            error={limitMsg?.error}
            value={limitText}
            onChangeText={(v) => {
              setLimitMsg(null);
              setLimitDraft(v);
            }}
            keyboardType="number-pad"
            maxLength={4}
          />
          {limitMsg && !limitMsg.error ? (
            <Text variant="footnote" color="tint" accessibilityLiveRegion="polite">
              {limitMsg.text}
            </Text>
          ) : null}
          <View style={styles.row}>
            <View style={styles.flex}>
              <Button
                title={t('nutrition:heart.limitSave')}
                size="medium"
                disabled={!user || !limitText.trim()}
                loading={setLimit.isPending}
                onPress={() => saveLimit(Math.round(Number(limitText.trim())))}
              />
            </View>
            {limitMg != null ? (
              <View style={styles.flex}>
                <Button title={t('nutrition:heart.limitClear')} size="medium" variant="gray" onPress={() => saveLimit(null)} />
              </View>
            ) : null}
          </View>
        </Card>

        <Card style={styles.stack}>
          <Text variant="headline" accessibilityRole="header">
            {t('nutrition:heart.learn')}
          </Text>
          {(['fact1', 'fact2', 'fact3', 'fact4'] as const).map((k) => (
            <Text key={k} variant="subheadline">
              {t(`nutrition:heart.${k}`)}
            </Text>
          ))}
          <Text variant="caption" color="secondary">
            {t('nutrition:heart.sources')}
          </Text>
        </Card>

        <GroupedList>
          <ListRow
            icon="doc.text.fill"
            iconColor={colors.icon.red}
            title={t('nutrition:heart.labsLink')}
            onPress={() => router.push('/health/measures' as Href)}
          />
        </GroupedList>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
  tr: { flexDirection: 'row', paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth },
  td: { width: 64, paddingRight: spacing.xs },
  tdWide: { width: 112 },
});
