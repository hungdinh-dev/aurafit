import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { FIGURES, FIGURE_ASPECT, type MuscleMapView } from '@/features/recovery/components/MuscleMap';
import { Button, Card, SegmentedControl, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { REGIONS, type BodyScan, type Region } from '../model';
import { REGION_PATHS } from '../regions';
import type { BodyFormat } from '../useBodyFormat';

const SELECTED = [1, 0.86, 0.72] as const;
const RESTING = [0.44, 0.36, 0.29] as const;
const PAIR: Partial<Record<Region, readonly [Region, Region]>> = {
  right_arm: ['right_arm', 'left_arm'],
  left_arm: ['right_arm', 'left_arm'],
  right_leg: ['right_leg', 'left_leg'],
  left_leg: ['right_leg', 'left_leg'],
};

// react-native-svg turns onPress into responder props React DOM rejects; use onClick on web (see MuscleMap).
const pressProps = (fn: () => void): object =>
  Platform.OS === 'web' ? { onClick: fn, style: { cursor: 'pointer' } } : { onPress: fn };

/** The muscle figure split into the five regions of the sheet. */
export function RegionFigure({
  view,
  height,
  color,
  selected,
  onPick,
  label,
}: {
  view: MuscleMapView;
  height: number;
  /** Omit for the plain grey figure of the empty state. */
  color?: string;
  selected?: Region;
  onPick?: (region: Region) => void;
  label?: string;
}) {
  const { colors } = useTheme();
  const width = Math.round(height * FIGURE_ASPECT);
  return (
    <View style={{ width, height }} accessible={!!label} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}>
      <Svg width={width} height={height} viewBox={FIGURES[view].viewBox}>
        {REGION_PATHS[view].map((p, i) => {
          const region = p.region;
          if (!region || !color) return <Path key={i} d={p.d} fill={region ? colors.recovery.ready : colors.recovery.body} />;
          return (
            <Path
              key={i}
              d={p.d}
              fill={color}
              fillOpacity={(region === selected ? SELECTED : RESTING)[p.shade]}
              {...(onPick ? pressProps(() => onPick(region)) : {})}
            />
          );
        })}
      </Svg>
    </View>
  );
}

/** Muscle or fat of arms, trunk and legs. Regions are never called clear or unclear (plan BR-2). */
export function BodyRegions({ now, before, fmt, onAdd }: { now: BodyScan; before: BodyScan | null; fmt: BodyFormat; onAdd: () => void }) {
  const { t } = fmt;
  const { colors } = useTheme();
  const [kind, setKind] = useState<'muscleKg' | 'fatKg'>('muscleKg');
  const [side, setSide] = useState<MuscleMapView>('front');
  const [region, setRegion] = useState<Region>('trunk');
  const color = kind === 'muscleKg' ? colors.data.protein : colors.data.fat;
  const of = (scan: BodyScan | null, r: Region) => scan?.segments[r]?.[kind] ?? null;
  const has = REGIONS.some((r) => now.segments[r]);
  const kg = (v: number | null) => (v === null ? t('dash') : t('withUnit', { n: fmt.region(v), unit: t('kg') }));

  if (!has) {
    return (
      <Card style={{ gap: spacing.sm }}>
        <Text variant="title" accessibilityRole="header">
          {t('regions.title')}
        </Text>
        <Text variant="subheadline" color="secondary">
          {t('regions.none')}
        </Text>
        <Button title={t('regions.add')} variant="gray" size="medium" onPress={onAdd} />
      </Card>
    );
  }

  const pair = PAIR[region];
  const a = pair ? of(now, pair[0]) : null;
  const b = pair ? of(now, pair[1]) : null;
  const line = [
    t('regions.line', { region: t(`region.${region}`), value: kg(of(now, region)), kind: t(`regions.${kind}Lower`) }),
    of(before, region) !== null ? t('regions.before', { date: fmt.dm(before!.date), value: kg(of(before, region)) }) : '',
    pair && a !== null && b !== null
      ? t(Math.abs(a - b) < 0.005 ? 'regions.pairSame' : 'regions.pairDiff', {
          pair: t(pair[0] === 'right_arm' ? 'regions.arms' : 'regions.legs'),
          n: fmt.region(Math.abs(a - b)),
        })
      : '',
  ];
  const pick = (r: Region) => {
    haptics.selection();
    setRegion(r);
  };

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {t('regions.title')}
        </Text>
        <SegmentedControl
          accessibilityLabel={t('regions.kindA11y')}
          options={(['muscleKg', 'fatKg'] as const).map((k) => ({ value: k, label: t(`regions.${k}`) }))}
          value={kind}
          onChange={setKind}
          style={styles.kind}
        />
      </View>
      <View style={styles.body}>
        <View style={styles.figure}>
          <RegionFigure
            view={side}
            height={320}
            color={color}
            selected={region}
            onPick={pick}
            label={t(side === 'front' ? 'regions.frontA11y' : 'regions.backA11y')}
          />
          <SegmentedControl
            accessibilityLabel={t('regions.sideA11y')}
            options={(['front', 'back'] as const).map((k) => ({ value: k, label: t(`regions.${k}`) }))}
            value={side}
            onChange={setSide}
            style={styles.side}
          />
        </View>
        <View style={styles.list}>
          {REGIONS.map((r) => {
            const on = r === region;
            return (
              <Pressable
                key={r}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={`${t(`region.${r}`)}, ${kg(of(now, r))}`}
                onPress={() => pick(r)}
                style={[styles.region, { backgroundColor: on ? colors.fill : 'transparent' }]}>
                <View style={styles.name}>
                  <View style={[styles.dot, { backgroundColor: color, opacity: on ? 1 : 0.44 }]} />
                  <Text variant="footnote" color="secondary">
                    {t(`region.${r}`)}
                  </Text>
                </View>
                <Text variant="headline" style={styles.tabular}>
                  {kg(of(now, r))}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={[styles.line, { backgroundColor: colors.fill }]} accessibilityLiveRegion="polite">
        <Text variant="footnote">{line.filter(Boolean).join(' ')}</Text>
      </View>
      <Text variant="footnote" color="secondary">
        {t('regions.note')}
      </Text>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  kind: { width: 132 },
  body: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  figure: { alignItems: 'center', gap: 10 },
  side: { width: 150 },
  list: { flex: 1, minWidth: 0, gap: 4 },
  region: { minHeight: 60, paddingHorizontal: spacing.md, paddingVertical: 7, borderRadius: radii.inner, justifyContent: 'center' },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  line: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  tabular: { fontVariant: ['tabular-nums'] },
});
