import { health } from '@aurafit/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useBodyContext, useBodyScans } from '@/features/body/api';
import { DisclosureRow, Group, GroupRow, InfoRow, Tag } from '@/features/body/components/bits';
import { PlaceNote, againLine, changeLine } from '@/features/body/components/StatusCard';
import { REGIONS, deviceLabel, seriesOf, sheetLabel, type BodyScan } from '@/features/body/model';
import { useBodyFormat, type BodyFormat } from '@/features/body/useBodyFormat';
import { GOOD_DIRECTION, compareScans, valueOf, type BodyContext, type ChangeKey, type Comparison } from '@/features/body/view';
import { localToday } from '@/features/coach/lib/clock';
import { EmptyCard, ErrorCard, PushedHeader } from '@/features/workout/components/common';
import { Button, Card, FadeIn, Screen, SkeletonCard, SkeletonRows, SymbolIcon, Text, dialog, spacing, useTheme } from '@/ui';

const ROWS = ['weightKg', 'fatKg', 'fatPct', 'leanKg', 'muscleKg', 'visceralLevel', 'waistCm'] as const;
type RowKey = (typeof ROWS)[number];
const read = (s: BodyScan, key: RowKey, waist: BodyContext['waist']) => (key === 'weightKg' ? s.main.weightKg : valueOf(s, key, waist));

/** So sánh hai lần đo (PRG-09): the change of each number against the device's noise; never across devices. */
export default function BodyCompareScreen() {
  const fmt = useBodyFormat();
  const { t } = fmt;
  const params = useLocalSearchParams<{ b?: string }>();
  const query = useBodyScans();
  const scans = query.data ?? [];
  const ctx = useBodyContext(scans);
  const [picked, setPicked] = useState<{ a?: string; b?: string }>({});

  // The report the user came from is the later one, unless it is the very first.
  const from = scans.findIndex((s) => s.id === params.b);
  const b = scans.find((s) => s.id === picked.b) ?? (from > 0 ? scans[from]! : scans[scans.length - 1]);
  const before = b ? scans.filter((s) => s.measuredAt < b.measuredAt) : [];
  const a =
    before.find((s) => s.id === (picked.a ?? (from === 0 ? params.b : undefined))) ??
    before.find((s) => seriesOf(s) === seriesOf(b!)) ??
    before[before.length - 1];

  const choose = async (side: 'a' | 'b') => {
    const list = side === 'a' ? before : scans.slice(1);
    const id = await dialog.choose({
      title: t(side === 'a' ? 'compare.before' : 'compare.after'),
      options: [...list].reverse().map((s) => ({ label: `${fmt.date(s.date)} · ${sheetLabel(s)}`, value: s.id })),
      cancelLabel: t('form.cancel'),
    });
    if (id) setPicked((p) => ({ ...p, [side]: id }));
  };

  return (
    <Screen title={t('compare.title')}>
      <PushedHeader />
      {query.isError ? (
        <ErrorCard message={t('loadError')} onRetry={() => void query.refetch()} />
      ) : query.isLoading ? (
        <>
          <SkeletonCard lines={2} />
          <SkeletonRows rows={5} value />
        </>
      ) : !a || !b ? (
        <EmptyCard symbol="figure.arms.open" title={t('compare.needTwo')} body={t('compare.needTwoBody')} />
      ) : (
        <FadeIn style={{ gap: spacing.lg }}>
          <View style={styles.pickers}>
            <PickCard label={t('compare.before')} scan={a} fmt={fmt} onPress={() => void choose('a')} />
            <PickCard label={t('compare.after')} scan={b} fmt={fmt} onPress={() => void choose('b')} />
          </View>
          <Body key={`${a.id}|${b.id}`} c={compareScans(a, b, ctx)} scans={scans} waist={ctx.waist} fmt={fmt} onPick={setPicked} />
        </FadeIn>
      )}
    </Screen>
  );
}

function PickCard({ label, scan, fmt, onPress }: { label: string; scan: BodyScan; fmt: BodyFormat; onPress: () => void }) {
  const { colors } = useTheme();
  const date = fmt.date(scan.date);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${date}, ${sheetLabel(scan)}`}
      accessibilityHint={fmt.t('compare.pickHint')}
      onPress={onPress}
      style={[styles.picker, { backgroundColor: colors.surface }]}>
      <Text variant="footnote" color="secondary">
        {label}
      </Text>
      <View style={styles.pickerDate}>
        <Text variant="headline" style={styles.flex}>
          {date}
        </Text>
        <SymbolIcon name="chevron.down" size={12} color="tertiary" weight="semibold" />
      </View>
      <Text variant="caption" color="secondary" weight="400">
        {sheetLabel(scan)}
      </Text>
    </Pressable>
  );
}

function Body({
  c,
  scans,
  waist,
  fmt,
  onPick,
}: {
  c: Comparison;
  scans: readonly BodyScan[];
  waist: BodyContext['waist'];
  fmt: BodyFormat;
  onPick: (pair: { a: string; b: string }) => void;
}) {
  const { t } = fmt;
  const [regions, setRegions] = useState(false);
  const { a, b } = c;
  const rows = ROWS.filter((k) => read(a, k, waist) !== null || read(b, k, waist) !== null);

  if (!c.sameDevice) {
    // The newest pair of reports that share a device.
    const pair = [...scans].reverse().flatMap((s, i, list) => {
      const older = list.slice(i + 1).find((o) => seriesOf(o) === seriesOf(s));
      return older ? [{ a: older, b: s }] : [];
    })[0];
    const cell = (s: BodyScan, k: RowKey) => {
      const v = read(s, k, waist);
      return v === null ? t('dash') : k === 'visceralLevel' ? fmt.value(k, v) : t('withUnit', { n: fmt.value(k, v), unit: fmt.unit(k) });
    };
    const weight = (b.main.weightKg ?? 0) - (a.main.weightKg ?? 0);
    const girth = c.changes.waistCm;
    return (
      <>
        <Card style={{ gap: spacing.sm }}>
          <View style={styles.title}>
            <SymbolIcon name="info.circle" size={20} color="secondary" />
            <Text variant="headline" accessibilityRole="header" style={styles.flex}>
              {t('compare.otherDevice')}
            </Text>
          </View>
          <Text variant="subheadline" color="secondary">
            {t('compare.otherDeviceBody')}
          </Text>
          {pair ? (
            <Button
              title={t('compare.sameDevice', { device: deviceLabel(pair.b) })}
              variant="gray"
              size="medium"
              onPress={() => onPick({ a: pair.a.id, b: pair.b.id })}
            />
          ) : null}
        </Card>
        <Group
          header={t('compare.side')}
          footer={
            girth
              ? t('compare.independentWaist', { weight: fmt.signed(weight) || fmt.one(0), waist: fmt.signedValue('waistCm', girth.diff) })
              : t('compare.independent', { weight: fmt.signed(weight) || fmt.one(0) })
          }>
          <GroupRow first>
            <Text variant="footnote" color="secondary" style={styles.flex}>
              {t('compare.number')}
            </Text>
            {[a, b].map((s) => (
              <Text key={s.id} variant="footnote" color="secondary" align="right" style={styles.cell}>
                {fmt.dm(s.date)}
              </Text>
            ))}
          </GroupRow>
          {rows.map((k) => (
            <GroupRow key={k}>
              <Text style={styles.flex}>{t(`metric.${k}`)}</Text>
              {[a, b].map((s) => (
                <Text key={s.id} align="right" style={styles.cell}>
                  {cell(s, k)}
                </Text>
              ))}
            </GroupRow>
          ))}
        </Group>
      </>
    );
  }

  const shared = REGIONS.filter((r) => a.segments[r]?.muscleKg != null && b.segments[r]?.muscleKg != null);
  const gap = c.days < 14 ? t('days', { count: c.days }) : t('weeks', { count: Math.round(c.days / 7) });
  return (
    <>
      <Card style={{ gap: 6 }}>
        <Text variant="footnote" color="secondary">
          {t(c.places === 'same' ? 'compare.spanSamePlace' : 'compare.span', { gap, device: deviceLabel(b) })}
        </Text>
        <Text variant="title" accessibilityRole="header">
          {c.state ? t(`state.${c.state}`) : t('state.missing')}
        </Text>
        <Text variant="subheadline">
          {c.state === 'unclear' ? `${changeLine(c, fmt)} ${againLine(b.date, localToday(), fmt)}` : changeLine(c, fmt)}
        </Text>
        {c.places === 'different' ? <PlaceNote a={a} b={b} fmt={fmt} /> : null}
      </Card>

      {c.conditionsDiffer ? (
        <Card style={{ gap: 10 }}>
          <View style={styles.title}>
            <SymbolIcon name="exclamationmark.triangle.fill" size={18} color="warning" />
            <Text variant="headline" accessibilityRole="header" style={styles.flex}>
              {t('compare.conditions')}
            </Text>
          </View>
          <View style={styles.pickers}>
            {[a, b].map((s) => (
              <Text key={s.id} variant="footnote" style={styles.flex}>
                {[
                  `${fmt.dm(s.date)} · ${fmt.clockOf(s)}`,
                  s.conditions.meal ? t(`conditions.mealLine.${s.conditions.meal}`) : t('conditions.mealUnknown'),
                  s.conditions.training ? t(`conditions.trainings.${s.conditions.training}`) : t('conditions.trainingUnknown'),
                  s.conditions.creatine === null ? null : `${t('conditions.creatineShort')}: ${t(s.conditions.creatine ? 'conditions.yes' : 'conditions.no')}`,
                ]
                  .filter(Boolean)
                  .join('\n')}
              </Text>
            ))}
          </View>
          <Text variant="footnote" color="secondary">
            {t('compare.conditionsNote')}
          </Text>
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <Group header={t('compare.changes')} footer={t('compare.bandNote')}>
          {rows.map((k, i) => (
            <GroupRow key={k} first={i === 0} column>
              <ChangeRow rowKey={k} from={read(a, k, waist)} to={read(b, k, waist)} fmt={fmt} />
            </GroupRow>
          ))}
        </Group>
      </View>

      {shared.length > 0 ? (
        <Group>
          <DisclosureRow title={t('regions.title')} hint={t('compare.regionsHint')} open={regions} onToggle={() => setRegions(!regions)} />
          {regions
            ? shared.map((r) => (
                <InfoRow
                  key={r}
                  label={t(`region.${r}`)}
                  value={t('compare.fromTo', {
                    from: fmt.region(a.segments[r]!.muscleKg!),
                    to: fmt.region(b.segments[r]!.muscleKg!),
                    unit: t('kg'),
                  })}
                />
              ))
            : null}
        </Group>
      ) : null}
    </>
  );
}

function ChangeRow({ rowKey, from, to, fmt }: { rowKey: RowKey; from: number | null; to: number | null; fmt: BodyFormat }) {
  const { t } = fmt;
  const { colors } = useTheme();
  const key: ChangeKey | null = rowKey === 'weightKg' ? null : rowKey;
  const change = key ? health.bodyChange(key, from, to) : null;
  const diff = change ? change.diff : from !== null && to !== null ? Math.round((to - from) * 10) / 10 : null;
  const good = change && key ? change.direction === GOOD_DIRECTION[key] : false;
  const show = (v: number | null) => (v === null ? t('dash') : fmt.value(rowKey, v));
  const signed = diff === null ? t('dash') : diff === 0 ? '0' : fmt.signedValue(rowKey, diff);
  const limit = key ? health.BODY_NOISE[key] : null;
  const position = change && limit ? Math.max(2, Math.min(98, 50 + (change.diff / limit) * 25)) : 50;
  return (
    <>
      <View style={styles.title}>
        <Text weight="600" style={styles.flex}>
          {t(`metric.${rowKey}`)}
        </Text>
        {change ? <Tag label={t(change.clear ? 'clear' : 'unclear')} tone={!change.clear ? 'plain' : good ? 'good' : 'warn'} /> : null}
      </View>
      <View style={styles.values}>
        <Text variant="subheadline" color="secondary" style={[styles.flex, styles.tabular]}>
          {t('compare.fromTo', { from: show(from), to: show(to), unit: fmt.unit(rowKey) })}
        </Text>
        <Text variant="title" style={styles.tabular}>
          {signed}
        </Text>
        <Text variant="footnote" color="secondary">
          {fmt.diffUnit(rowKey)}
        </Text>
      </View>
      {change && limit ? (
        <>
          <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.rail, { backgroundColor: colors.fill }]} />
            <View style={[styles.noise, { backgroundColor: colors.fill }]} />
            <View style={[styles.zero, { backgroundColor: colors.tertiaryLabel }]} />
            <View
              style={[
                styles.dot,
                {
                  left: `${position}%`,
                  backgroundColor: !change.clear ? colors.secondaryLabel : good ? colors.tint : colors.warning,
                  borderColor: colors.surface,
                },
              ]}
            />
          </View>
          <Text variant="caption" color="secondary" weight="400">
            {t('compare.limit', { n: fmt.num(limit, 1), unit: fmt.diffUnit(rowKey) })}
          </Text>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  pickers: { flexDirection: 'row', gap: 10 },
  picker: { flex: 1, minWidth: 0, borderRadius: 20, paddingHorizontal: 14, paddingVertical: spacing.md, gap: 2 },
  pickerDate: { flexDirection: 'row', alignItems: 'center', minHeight: 28 },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  values: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  cell: { width: 92, fontVariant: ['tabular-nums'] },
  track: { height: 16, justifyContent: 'center' },
  rail: { height: 2, borderRadius: 1 },
  noise: { position: 'absolute', left: '25%', width: '50%', height: 12, borderRadius: 6 },
  zero: { position: 'absolute', left: '50%', width: 1, height: 12 },
  dot: { position: 'absolute', width: 14, height: 14, borderRadius: 7, borderWidth: 2, marginLeft: -7 },
  tabular: { fontVariant: ['tabular-nums'] },
});
