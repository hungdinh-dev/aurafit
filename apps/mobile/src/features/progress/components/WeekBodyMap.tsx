/**
 * Top of the weekly report (WRK-44, board BT1c): the muscle model from the front and the back,
 * coloured by the sets of the week, with a leader line from every muscle to its name and sets.
 * Muscles without a target (`MINOR_MUSCLES`) stay grey and have no label.
 */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { MuscleMap, type MuscleMapValue, type MuscleMapView } from '@/features/recovery/components/MuscleMap';
import { Text, haptics, spacing, useTheme } from '@/ui';

import { useReportFormat } from '../reportFormat';
import { LEVELS, SectionHead, levelColor } from './WeekReportSections';

/** Width the layout is drawn for; the figures scale with the real width, the labels do not. */
const BASE = 358;
const MAX_WIDTH = 420;
const HEIGHT = 308;
const FIGURE = { scale: 0.51, height: 457.1, top: 36, x: { front: 58, back: 170 } } as const;
const LABEL_WIDTH = 72;
/** Middle of the first label and the distance to the next one (= the touch height). */
const LABEL_TOP = 22;
const LABEL_STEP = 44;

/**
 * Labels from top to bottom, with the end of the leader line in figure coordinates. This order and
 * these points keep the lines from crossing each other or running through another dot (328–420 px).
 */
const CALLOUTS: Readonly<Record<MuscleMapView, readonly [workout.MuscleCode, x: number, y: number][]>> = {
  front: [
    ['front_delts', 84, 84],
    ['side_delts', 62, 92],
    ['biceps', 60, 134],
    ['chest', 112, 104],
    ['abs', 120, 155],
    ['quads', 98, 290],
  ],
  back: [
    ['upper_back', 160, 112],
    ['rear_delts', 192, 88],
    ['triceps', 206, 122],
    ['lats', 160, 158],
    ['glutes', 150, 212],
    ['hamstrings', 168, 300],
    ['calves', 168, 355],
  ],
};
const SIDES: readonly MuscleMapView[] = ['front', 'back'];

const open = (m: workout.MuscleCode) => router.push({ pathname: '/progress/muscle', params: { m } });

export function WeekBodyMap({ report }: { report: workout.WeekReport }) {
  const { t, names, num } = useReportFormat();
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const byCode = new Map(report.muscles.map((m) => [m.muscle, m]));
  const count = (level: workout.MuscleLevel) => report.muscles.filter((m) => m.level === level).length;

  const values: Partial<Record<workout.MuscleHeadCode, MuscleMapValue>> = {};
  for (const m of report.muscles) {
    const value: MuscleMapValue =
      m.level === 'none'
        ? { percent: 0, color: colors.surface, outline: colors.secondaryLabel }
        : { percent: 0, color: levelColor(colors, m.level) };
    // The rhomboids lie under the middle trapezius: that zone stays with the traps.
    for (const h of workout.MUSCLE_HEADS_BY_MUSCLE[m.muscle]) if (h !== 'rhomboids') values[h] = value;
  }

  const size = width / BASE;
  const callouts = SIDES.flatMap((side) =>
    CALLOUTS[side].flatMap(([muscle, x, y], i) => {
      const m = byCode.get(muscle);
      const left = side === 'front';
      return m
        ? [
            {
              m,
              left,
              y: LABEL_TOP + i * LABEL_STEP,
              from: left ? LABEL_WIDTH : width - LABEL_WIDTH,
              bend: left ? LABEL_WIDTH + 6 : width - LABEL_WIDTH - 6,
              dot: { x: (FIGURE.x[side] + x * FIGURE.scale) * size, y: FIGURE.top + y * FIGURE.scale * size },
            },
          ]
        : [];
    })
  );
  const summary = [
    count('none') ? t('weekReport.body.none', { count: count('none') }) : null,
    count('low') ? t('weekReport.body.low', { count: count('low') }) : null,
  ].filter(Boolean);

  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.body.title')} note={summary.length ? summary.join(', ') : t('weekReport.body.allIn')} />
      <View style={styles.map} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 ? (
          <>
            {SIDES.map((side) => (
              <View key={side} style={[styles.figure, { left: FIGURE.x[side] * size, top: FIGURE.top }]}>
                <MuscleMap
                  view={side}
                  values={values}
                  height={Math.round(FIGURE.height * FIGURE.scale * size)}
                  onPressHead={(h) => open(workout.muscleOfHead(h))}
                />
                <Text variant="footnote" color="secondary" align="center" style={styles.side}>
                  {t(`weekReport.body.${side}`)}
                </Text>
              </View>
            ))}
            <View style={styles.lines} aria-hidden>
              <Svg width={width} height={HEIGHT}>
                {callouts.map(({ m, y, from, bend, dot }) => {
                  const d = `M${dot.x} ${dot.y}L${bend} ${y}H${from}`;
                  return [
                    <Path key={`${m.muscle}-halo`} d={d} stroke={colors.background} strokeWidth={3.5} fill="none" />,
                    <Path key={m.muscle} d={d} stroke={colors.secondaryLabel} strokeWidth={1.2} fill="none" />,
                    <Circle key={`${m.muscle}-dot`} cx={dot.x} cy={dot.y} r={3.2} fill={colors.label} stroke={colors.background} strokeWidth={1.5} />,
                  ];
                })}
              </Svg>
            </View>
            {callouts.map(({ m, left, y }) => {
              const name = names.muscle(m.muscle);
              const sets = num(m.sets, 1);
              return (
                <Pressable
                  key={m.muscle}
                  accessibilityRole="button"
                  accessibilityLabel={`${name}: ${t('weekReport.sets', { count: m.sets, formattedCount: sets })}, ${t(`weekReport.level.${m.level}`)}`}
                  onPress={() => {
                    haptics.selection();
                    open(m.muscle);
                  }}
                  style={({ pressed }) => [
                    styles.label,
                    { top: y - LABEL_STEP / 2, opacity: pressed ? 0.5 : 1 },
                    left ? styles.left : styles.right,
                  ]}>
                  <Text variant="footnote" color="secondary" numberOfLines={1}>
                    {name}
                  </Text>
                  <Text variant="headline" numberOfLines={1}>
                    {sets}
                  </Text>
                </Pressable>
              );
            })}
          </>
        ) : null}
      </View>
      <View style={styles.legend}>
        {LEVELS.filter((l) => l !== 'high' || count('high') > 0).map((l) => (
          <View key={l} style={styles.legendItem}>
            <View
              style={[
                styles.dot,
                l === 'none' ? { borderWidth: 1.6, borderColor: colors.secondaryLabel } : { backgroundColor: levelColor(colors, l) },
              ]}
            />
            <Text variant="footnote" color="secondary">
              {t(`weekReport.level.${l}`)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  map: { width: '100%', maxWidth: MAX_WIDTH, height: HEIGHT, alignSelf: 'center' },
  figure: { position: 'absolute' },
  side: { position: 'absolute', top: -FIGURE.top + 4, left: 0, right: 0 },
  lines: { position: 'absolute', left: 0, top: 0, pointerEvents: 'none' },
  label: { position: 'absolute', width: LABEL_WIDTH, height: LABEL_STEP, justifyContent: 'center' },
  left: { left: 0, alignItems: 'flex-start' },
  right: { right: 0, alignItems: 'flex-end' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: spacing.lg, rowGap: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 11, height: 11, borderRadius: 6 },
});
