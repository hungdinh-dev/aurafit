import { nutrition } from '@aurafit/core';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useBodyScans, useDeleteBodyScan, useWeightLink } from '@/features/body/api';
import { Group, GroupRow, InfoRow } from '@/features/body/components/bits';
import { moreUnit } from '@/features/body/components/ScanForm';
import { MORE_KEYS, REGIONS, deviceLabel, type BodyScan, type MoreKey } from '@/features/body/model';
import { useBodyFormat, type BodyFormat } from '@/features/body/useBodyFormat';
import { useMyProfile } from '@/features/profile/api';
import { ErrorCard, PushedHeader } from '@/features/workout/components/common';
import { Button, FadeIn, Screen, SkeletonRows, Text, dialog, spacing } from '@/ui';

/** Numbers kept only to look back at; the rest of `MORE_KEYS` is listed under "Chỉ số phụ". */
const KEPT = new Set<MoreKey>(['softLeanKg', 'proteinKg', 'mineralKg', 'score']);
const NOTED = new Set<MoreKey>(['visceralLevel', 'bmrKcal', 'waistHipRatio', 'score', 'softLeanKg']);

/** Chi tiết phiếu đo (HLT-15): what the sheet says, as typed. Numbers the app worked out say so. */
export default function BodyScanDetailScreen() {
  const fmt = useBodyFormat();
  const { t } = fmt;
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useBodyScans();
  const scan = query.data?.find((s) => s.id === id) ?? null;
  return (
    <Screen
      eyebrow={scan ? t('detail.eyebrow', { date: fmt.dayDate(scan.date), time: fmt.clockOf(scan), device: deviceLabel(scan) }) : undefined}
      title={scan ? t('detail.title', { date: fmt.dm(scan.date) }) : t('title')}
      headerRight={
        scan ? (
          <Button title={t('detail.edit')} variant="plain" size="medium" onPress={() => router.push(`/progress/body/scan?id=${scan.id}` as Href)} />
        ) : null
      }>
      <PushedHeader />
      {scan ? (
        <Detail scan={scan} count={query.data!.length} fmt={fmt} />
      ) : query.isLoading ? (
        <SkeletonRows rows={6} value />
      ) : (
        <ErrorCard message={t(query.isError ? 'loadError' : 'detail.gone')} onRetry={query.isError ? () => void query.refetch() : undefined} />
      )}
    </Screen>
  );
}

function Detail({ scan, count, fmt }: { scan: BodyScan; count: number; fmt: BodyFormat }) {
  const { t } = fmt;
  const profileHeight = useMyProfile().data?.height_cm ?? null;
  const height = scan.heightCm ?? (profileHeight === null ? null : Number(profileHeight));
  const link = useWeightLink(scan.id);
  const remove = useDeleteBodyScan();
  const weight = scan.main.weightKg!;
  const main = (['weightKg', 'fatKg', 'fatPct', 'leanKg', 'muscleKg'] as const).filter((k) => scan.main[k] !== null);
  const more = (key: MoreKey) => {
    const v = scan.more[key]!;
    const n = key === 'waistHipRatio' ? fmt.num(v, 2) : key === 'bmrKcal' ? fmt.num(v) : fmt.num(v, 1);
    const unit = moreUnit(key, scan.brand, fmt);
    return key === 'visceralLevel' ? t('level', { n }) : unit ? t('withUnit', { n, unit }) : n;
  };
  const secondary = MORE_KEYS.filter((k) => scan.more[k] !== null && !KEPT.has(k));
  const kept = MORE_KEYS.filter((k) => scan.more[k] !== null && KEPT.has(k));
  const regions = REGIONS.filter((r) => scan.segments[r]);
  const kg = (v: number | null) => (v === null ? t('dash') : t('withUnit', { n: fmt.region(v), unit: t('kg') }));
  const moreRow = (key: MoreKey, first: boolean) => (
    <InfoRow key={key} first={first} label={t(`more.${key}`)} value={more(key)} note={NOTED.has(key) ? t(`moreNote.${key as 'score'}`) : undefined} />
  );

  const askRemove = async () => {
    const ok = await dialog.confirm({
      title: t('detail.removeTitle', { date: fmt.dm(scan.date) }),
      message: link.data ? t('detail.removeBodyWeight', { count: count - 1 }) : t('detail.removeBody', { count: count - 1 }),
      confirmLabel: t('detail.remove'),
      cancelLabel: t('detail.keep'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await remove.mutateAsync(scan.id);
      if (router.canGoBack()) router.back();
      else router.replace('/progress/body' as Href);
    } catch {
      await dialog.notify({ title: t('detail.removeFailed') });
    }
  };

  return (
    <FadeIn style={{ gap: spacing.lg }}>
      <Group header={t('form.main')}>
        {main.map((k, i) => (
          <InfoRow
            key={k}
            first={i === 0}
            label={t(`metric.${k}`)}
            value={t('withUnit', { n: fmt.one(scan.main[k]!), unit: fmt.unit(k) })}
            note={scan.calculated.includes(k) ? t('detail.calculated') : undefined}
          />
        ))}
      </Group>

      {secondary.length > 0 || height !== null ? (
        <Group header={t('detail.secondary')}>
          {height !== null ? (
            <InfoRow first label={t('detail.bmi')} value={fmt.one(nutrition.bmiOf(weight, height))} note={t(scan.heightCm === null ? 'detail.bmiNote' : 'detail.bmiNoteSheet', { cm: fmt.num(height, 1) })} />
          ) : null}
          {secondary.map((k, i) => moreRow(k, i === 0 && height === null))}
        </Group>
      ) : null}

      {regions.length > 0 ? (
        <Group header={t('regions.title')}>
          <GroupRow first>
            <Text variant="footnote" color="secondary" style={styles.flex}>
              {t('detail.region')}
            </Text>
            <Text variant="footnote" color="secondary" align="right" style={styles.cell}>
              {t('regions.muscleKg')}
            </Text>
            <Text variant="footnote" color="secondary" align="right" style={styles.cell}>
              {t('regions.fatKg')}
            </Text>
          </GroupRow>
          {regions.map((r) => (
            <GroupRow key={r}>
              <Text style={styles.flex}>{t(`region.${r}`)}</Text>
              <Text weight="600" align="right" style={styles.cell}>
                {kg(scan.segments[r]!.muscleKg)}
              </Text>
              <Text align="right" style={styles.cell}>
                {kg(scan.segments[r]!.fatKg)}
              </Text>
            </GroupRow>
          ))}
        </Group>
      ) : null}

      {kept.length > 0 ? <Group header={t('detail.kept')}>{kept.map((k, i) => moreRow(k, i === 0))}</Group> : null}

      <Group header={t('conditions.title')}>
        <InfoRow first label={t('place.label')} value={scan.place ?? t('conditions.unknown')} />
        <InfoRow
          label={t('conditions.meal')}
          value={scan.conditions.meal ? t(`conditions.meals.${scan.conditions.meal}`) : t('conditions.unknown')}
        />
        <InfoRow
          label={t('conditions.training')}
          value={scan.conditions.training ? t(`conditions.trainings.${scan.conditions.training}`) : t('conditions.unknown')}
        />
        <InfoRow label={t('conditions.creatineShort')} value={t(scan.conditions.creatine === null ? 'conditions.unknown' : scan.conditions.creatine ? 'conditions.yes' : 'conditions.no')} />
        {link.data === undefined ? null : <InfoRow label={t('weight.short')} value={t(link.data ? 'weight.written' : 'weight.notWritten')} />}
      </Group>

      <View style={{ gap: spacing.sm }}>
        {count > 1 ? (
          <Button title={t('detail.compare')} variant="gray" onPress={() => router.push(`/progress/body/compare?b=${scan.id}` as Href)} />
        ) : null}
        <Button title={t('detail.remove')} variant="plain" destructive loading={remove.isPending} onPress={() => void askRemove()} />
      </View>
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  cell: { width: 84, fontVariant: ['tabular-nums'] },
});
