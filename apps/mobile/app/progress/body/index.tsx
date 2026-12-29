import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { localToday } from '@/features/coach/lib/clock';
import { useBodyContext, useBodyScans } from '@/features/body/api';
import { BodyChart } from '@/features/body/components/BodyChart';
import { BodyRegions, RegionFigure } from '@/features/body/components/BodyRegions';
import { BodyTiles } from '@/features/body/components/BodyTiles';
import { StatusCard } from '@/features/body/components/StatusCard';
import { deviceLabel, sheetLabel } from '@/features/body/model';
import { useBodyFormat } from '@/features/body/useBodyFormat';
import { bodyView, type Base } from '@/features/body/view';
import { useCanSync } from '@/features/workout/api';
import { ErrorCard, PreviewNote, PushedHeader } from '@/features/workout/components/common';
import {
  Button,
  Card,
  Chip,
  FadeIn,
  GlassButton,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  Text,
  radii,
  spacing,
  useTheme,
} from '@/ui';

/**
 * Cơ thể (HLT-15 · PRG-09): body-composition reports over time. One line per device, a state read
 * from fat, muscle, weight trend, waist and strength, and changes called clear only past the
 * device's noise (AuraFit's own rule, `@aurafit/core` bodyComposition).
 */
export default function BodyScreen() {
  const fmt = useBodyFormat();
  const { t } = fmt;
  const { t: th } = useTranslation('health');
  const { colors } = useTheme();
  const canSync = useCanSync();
  const query = useBodyScans();
  const scans = query.data ?? [];
  const ctx = useBodyContext(scans);
  const today = localToday();
  const [base, setBase] = useState<Base>('first');
  const [device, setDevice] = useState<string | null>(null);
  const view = bodyView(scans, device, base, ctx);
  const add = () => router.push('/progress/body/scan' as Href);
  const c = view?.comparison ?? null;

  return (
    <Screen
      title={t('title')}
      headerRight={view ? <GlassButton symbol="plus" accessibilityLabel={t('add')} color={colors.tintText} onPress={add} /> : null}>
      <PushedHeader />
      {!canSync ? <PreviewNote text={t('preview')} /> : null}

      {query.isError ? (
        <ErrorCard message={t('loadError')} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <SkeletonGroup style={{ gap: spacing.lg }}>
          <Skeleton height={36} radius={radii.pill} />
          <SkeletonCard lines={5} />
          <View style={styles.row}>
            <Skeleton height={120} radius={18} style={styles.flex} />
            <Skeleton height={120} radius={18} style={styles.flex} />
          </View>
          <Skeleton height={320} radius={radii.group} />
        </SkeletonGroup>
      ) : !view ? (
        <FadeIn style={{ gap: spacing.lg }}>
          <Card style={styles.empty}>
            <RegionFigure view="front" height={199} />
            <Text variant="title" align="center" accessibilityRole="header">
              {t('empty.title')}
            </Text>
            <Text variant="subheadline" color="secondary" align="center">
              {t('empty.body')}
            </Text>
            <Button title={t('empty.add')} onPress={add} disabled={!canSync} style={styles.stretch} />
            <Text variant="footnote" color="secondary" align="center">
              {t('empty.old')}
            </Text>
          </Card>
          <GroupedList header={t('empty.tracking')}>
            <ListRow
              icon="scalemass"
              title={th('weightTrend.entry.row')}
              onPress={() => router.push('/progress/weight' as Href)}
            />
          </GroupedList>
        </FadeIn>
      ) : (
        <FadeIn style={{ gap: spacing.lg }}>
          {view.devices.length > 1 ? (
            <View style={styles.chips} accessibilityLabel={t('form.device')}>
              {view.devices.map((d) => (
                <Chip key={d.key} label={d.label} selected={d.key === view.device} onPress={() => setDevice(d.key)} />
              ))}
            </View>
          ) : null}
          {c ? (
            <View style={{ gap: spacing.sm }}>
              <SegmentedControl
                accessibilityLabel={t('base.a11y')}
                options={(['first', 'last'] as const).map((b) => ({ value: b, label: t(`base.${b}`) }))}
                value={base}
                onChange={setBase}
              />
              <Text variant="footnote" color="secondary" align="center">
                {t('span', { from: fmt.dm(c.a.date), to: fmt.dm(c.b.date), gap: gapLabel(c.days, t), device: deviceLabel(c.b) })}
              </Text>
            </View>
          ) : null}
          <StatusCard view={view} today={today} fmt={fmt} />
          <BodyTiles view={view} waist={ctx.waist} fmt={fmt} />
          <BodyChart scans={scans} view={view} fmt={fmt} />
          <BodyRegions
            now={view.now}
            before={c?.a ?? null}
            fmt={fmt}
            onAdd={() => router.push(`/progress/body/scan?id=${view.now.id}` as Href)}
          />
          <View style={{ gap: spacing.md }}>
            <GroupedList header={t('list', { count: scans.length })}>
              {[...scans].reverse().map((s) => {
                const parts = [
                  s.main.fatKg === null ? null : t('listFat', { n: fmt.one(s.main.fatKg) }),
                  s.main.muscleKg === null ? null : t('listMuscle', { n: fmt.one(s.main.muscleKg) }),
                ].filter((p) => p !== null);
                const kg = t('withUnit', { n: fmt.one(s.main.weightKg!), unit: t('kg') });
                return (
                  <ListRow
                    key={s.id}
                    title={fmt.dayDate(s.date)}
                    subtitle={sheetLabel(s)}
                    chevron
                    trailing={
                      <View style={styles.numbers}>
                        <Text variant="subheadline" weight="600" style={styles.tabular}>
                          {kg}
                        </Text>
                        <Text variant="footnote" color="secondary" style={styles.tabular}>
                          {parts.join(' · ')}
                        </Text>
                      </View>
                    }
                    accessibilityLabel={[fmt.dayDate(s.date), sheetLabel(s), kg, ...parts].join(', ')}
                    onPress={() => router.push(`/progress/body/${s.id}` as Href)}
                  />
                );
              })}
            </GroupedList>
            {scans.length > 1 ? (
              <Button title={t('compareTwo')} variant="gray" onPress={() => router.push('/progress/body/compare' as Href)} />
            ) : null}
            <Text variant="caption" color="tertiary" weight="400" style={styles.caption}>
              {t('disclaimer')}
            </Text>
          </View>
        </FadeIn>
      )}
    </Screen>
  );
}

function gapLabel(days: number, t: ReturnType<typeof useBodyFormat>['t']): string {
  return days < 14 ? t('days', { count: days }) : t('weeks', { count: Math.round(days / 7) });
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  stretch: { alignSelf: 'stretch' },
  empty: { alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  numbers: { alignItems: 'flex-end', gap: 2 },
  caption: { paddingHorizontal: spacing.lg },
  tabular: { fontVariant: ['tabular-nums'] },
});
