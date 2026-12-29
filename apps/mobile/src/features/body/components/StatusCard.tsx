import { health } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { Glyph } from '@/features/health/components/weightBits';
import { Card, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { deviceLabel, type BodyScan } from '../model';
import type { BodyFormat } from '../useBodyFormat';
import { signalsOf, type BodyView, type Comparison, type Signal } from '../view';

import { Tag } from './bits';

/** "Mỡ giảm 4,3 kg. Cơ xương thay đổi ít hơn sai số của máy." */
export function changeLine(c: Comparison, fmt: BodyFormat): string {
  const { t } = fmt;
  if (!c.state) return t('line.missing');
  if (c.state === 'unclear') return t('line.unclear');
  const part = (key: 'fatKg' | 'muscleKg') => {
    const change = c.changes[key]!;
    if (!change.clear) return t(`line.${key}.noise`);
    return t(change.diff < 0 ? `line.${key}.down` : `line.${key}.up`, { n: fmt.one(Math.abs(change.diff)) });
  };
  return `${part('fatKg')} ${part('muscleKg')}`;
}

/** When a next report is worth doing; nothing once that day has passed. */
export function againLine(last: string, today: string, fmt: BodyFormat): string {
  const on = health.remeasureOn(last);
  return on > today ? fmt.t('line.againFrom', { date: fmt.dm(on) }) : fmt.t('line.againNow');
}

/** The two sheets come from two gyms, so from two machines: the change is less certain. */
export function PlaceNote({ a, b, fmt }: { a: BodyScan; b: BodyScan; fmt: BodyFormat }) {
  return (
    <View style={styles.note}>
      <SymbolIcon name="exclamationmark.triangle.fill" size={16} color="warning" />
      <Text variant="footnote" style={styles.flex}>
        {fmt.t('place.differ', { from: a.place, to: b.place })}
      </Text>
    </View>
  );
}

export function StatusCard({ view, today, fmt }: { view: BodyView; today: string; fmt: BodyFormat }) {
  const { t } = fmt;
  const { colors } = useTheme();
  const { now, comparison: c, sinceFirst } = view;

  let title: string;
  let tag: string;
  let good = false;
  let body: string;
  let basisTitle: string;
  let rows: { key: string; label: string; value: string; on: boolean }[];
  const signalRow = (cmp: Comparison) => (s: Signal) => ({ key: s.key, label: t(`signal.${s.key}`), value: signalValue(s, cmp, fmt), on: s.agrees });

  if (c) {
    const signals = signalsOf(c);
    title = c.state ? t(`state.${c.state}`) : t('state.missing');
    tag = t(`confidence.${c.confidence}`);
    good = c.confidence === 'likely';
    const wait = c.state === null || c.state === 'unclear' || c.confidence === 'early';
    body = wait ? `${changeLine(c, fmt)} ${againLine(now.date, today, fmt)}` : changeLine(c, fmt);
    const agree = signals.filter((s) => s.agrees).length;
    basisTitle = good ? t('signal.agree', { count: agree }) : t('signal.title');
    rows = signals.map(signalRow(c));
  } else if (sinceFirst) {
    title = t('state.newDevice');
    tag = t('oneReport');
    body = t('line.newDevice', { device: deviceLabel(now) });
    basisTitle = t('signal.noDevice');
    rows = signalsOf(sinceFirst, false).map(signalRow(sinceFirst));
  } else {
    title = t('state.first');
    tag = t('oneReport');
    body = t('line.first', { device: deviceLabel(now), again: againLine(now.date, today, fmt) });
    basisTitle = t('tips.title');
    rows = (['device', 'time', 'training', 'water'] as const).map((k) => ({
      key: k,
      label: t(`tips.${k}`),
      value: k === 'device' ? deviceLabel(now) : '',
      on: true,
    }));
  }

  return (
    <Card style={{ gap: 10 }}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header" style={styles.flex}>
          {title}
        </Text>
        <Tag label={tag} tone={good ? 'good' : 'plain'} />
      </View>
      <Text variant="subheadline">{body}</Text>
      {c?.places === 'different' ? <PlaceNote a={c.a} b={c.b} fmt={fmt} /> : null}
      <View style={[styles.basis, { borderTopColor: colors.separator }]}>
        <Text variant="footnote" color="secondary">
          {basisTitle}
        </Text>
        {rows.map((r) => (
          <View key={r.key} style={styles.signal}>
            <Glyph name={r.on ? 'check' : 'minus'} size={18} color={r.on ? colors.tintText : colors.tertiaryLabel} />
            <Text variant="subheadline" style={styles.flex}>
              {r.label}
            </Text>
            <Text variant="subheadline" weight="600" color={r.on ? 'label' : 'secondary'} style={styles.tabular}>
              {r.value}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function signalValue(s: Signal, c: Comparison, fmt: BodyFormat): string {
  const { t } = fmt;
  switch (s.key) {
    case 'weight':
      return c.weightPerWeek === null ? t('signal.noWeight') : t('signal.perWeek', { n: fmt.signed(c.weightPerWeek) || fmt.one(0) });
    case 'strength':
      return s.direction === null ? t('signal.noStrength') : t(s.direction > 0 ? 'signal.stronger' : s.direction < 0 ? 'signal.weaker' : 'signal.sameStrength');
    case 'waist':
    case 'fat':
    case 'muscle': {
      const key = s.key === 'waist' ? 'waistCm' : s.key === 'fat' ? 'fatKg' : 'muscleKg';
      const change = c.changes[key];
      if (!change) return t(s.key === 'waist' ? 'signal.noWaist' : 'signal.noNumber');
      return change.clear ? t('withUnit', { n: fmt.signedValue(key, change.diff), unit: fmt.diffUnit(key) }) : t('unclear');
    }
  }
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  basis: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: spacing.sm, marginTop: 2 },
  signal: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 34 },
  tabular: { fontVariant: ['tabular-nums'] },
});
