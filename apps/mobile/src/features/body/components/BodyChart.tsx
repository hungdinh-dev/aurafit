import { Fragment, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';

import { Card, Text, haptics, spacing, useTheme } from '@/ui';

import type { BodyScan } from '../model';
import type { BodyFormat } from '../useBodyFormat';
import { PLOT, bodyChart, type BodyView, type PanelPoint } from '../view';

/** Dates closer than this would overlap on the axis. */
const LABEL_GAP = 42;
const LABEL_WIDTH = 44;

const lineOf = (points: readonly PanelPoint[]) => points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('');

/** Fat and muscle over time on one kg scale; grey band = the noise of the device. Tap a report to read it. */
export function BodyChart({ scans, view, fmt }: { scans: readonly BodyScan[]; view: BodyView; fmt: BodyFormat }) {
  const { t } = fmt;
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const base = view.comparison?.a ?? view.now;
  const { panels, xs } = bodyChart({ scans, device: view.device, baseId: base.id, width: Math.max(width, 160) });
  const selected = scans.find((s) => s.id === picked) ?? view.now;
  const selectedX = xs.find((x) => x.id === selected.id)?.x ?? 0;
  const color = { fatKg: colors.data.fat, muscleKg: colors.data.protein };

  // The selected date always shows; the others fill in from the newest where there is room.
  const labels = [xs.find((x) => x.id === selected.id)!];
  for (const x of [...xs].reverse()) if (labels.every((l) => Math.abs(l.x - x.x) >= LABEL_GAP)) labels.push(x);

  const note = view.comparison
    ? t('chart.band', { date: fmt.dm(base.date) })
    : view.sinceFirst
      ? t('chart.bandDevice', { date: fmt.dm(base.date) })
      : t('chart.bandFirst', { date: fmt.dm(base.date) });

  return (
    <Card style={{ gap: spacing.md }}>
      <View style={styles.head}>
        <Text variant="title" accessibilityRole="header">
          {t('chart.title')}
        </Text>
        <Text variant="footnote" color="secondary" accessibilityLiveRegion="polite">
          {fmt.dayDate(selected.date)}
        </Text>
      </View>
      <View onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} style={{ gap: spacing.md }}>
        {panels.map((p) => {
          const value = selected.main[p.key];
          return (
            <View key={p.key} style={{ gap: 6 }}>
              <View style={styles.legend}>
                <View style={[styles.swatch, { backgroundColor: color[p.key] }]} />
                <Text variant="subheadline" style={styles.flex}>
                  {t(`metric.${p.key}`)}
                </Text>
                <Text variant="headline" style={styles.tabular}>
                  {value === null ? t('dash') : t('withUnit', { n: fmt.one(value), unit: fmt.unit(p.key) })}
                </Text>
              </View>
              <View style={{ height: PLOT.height }}>
                {width > 0 ? (
                  <>
                    <Svg width={width} height={PLOT.height} style={StyleSheet.absoluteFill}>
                      {p.band ? (
                        <Rect x={p.band.x} y={p.band.y} width={Math.max(0, width - p.band.x)} height={p.band.height} fill={colors.fill} />
                      ) : null}
                      {p.ticks.map((y) => (
                        <Line key={y.value} x1={PLOT.left} x2={width} y1={y.y} y2={y.y} stroke={colors.separator} strokeWidth={StyleSheet.hairlineWidth} />
                      ))}
                      <Line x1={selectedX} x2={selectedX} y1={0} y2={PLOT.height} stroke={colors.tertiaryLabel} strokeWidth={1} />
                      {p.faded.map((points, i) => (
                        <Fragment key={i}>
                          <Path d={lineOf(points)} stroke={color[p.key]} strokeOpacity={0.45} strokeWidth={2} fill="none" />
                          {points.map((d) => (
                            <Circle key={d.id} cx={d.x} cy={d.y} r={d.id === selected.id ? 6 : 4} fill={color[p.key]} fillOpacity={0.55} stroke={colors.surface} strokeWidth={2} />
                          ))}
                        </Fragment>
                      ))}
                      {p.points.length > 1 ? (
                        <Path d={lineOf(p.points)} stroke={color[p.key]} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                      ) : null}
                      {p.points.map((d) => (
                        <Circle key={d.id} cx={d.x} cy={d.y} r={d.id === selected.id ? 6 : 4} fill={color[p.key]} stroke={colors.surface} strokeWidth={2} />
                      ))}
                    </Svg>
                    {p.ticks.map((y) => (
                      <Text key={y.value} variant="caption" color="tertiary" weight="400" style={[styles.tick, { top: y.y - 8 }]}>
                        {fmt.num(y.value)}
                      </Text>
                    ))}
                    {xs.map((x, i) => {
                      const from = i === 0 ? PLOT.left - 10 : (xs[i - 1]!.x + x.x) / 2;
                      const to = i === xs.length - 1 ? width : (x.x + xs[i + 1]!.x) / 2;
                      const scan = scans[i]!;
                      const v = scan.main[p.key];
                      return (
                        <Pressable
                          key={x.id}
                          accessibilityRole="button"
                          accessibilityState={{ selected: x.id === selected.id }}
                          accessibilityLabel={t('chart.pointA11y', {
                            date: fmt.dayDate(scan.date),
                            name: t(`metric.${p.key}`),
                            value: v === null ? t('dash') : t('withUnit', { n: fmt.one(v), unit: fmt.unit(p.key) }),
                          })}
                          onPress={() => {
                            haptics.selection();
                            setPicked(x.id);
                          }}
                          style={[styles.column, { left: from, width: Math.max(1, to - from) }]}
                        />
                      );
                    })}
                  </>
                ) : null}
              </View>
            </View>
          );
        })}
        <View style={styles.axis} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {width > 0
            ? labels.map((l) => (
                <Text
                  key={l.id}
                  variant="caption"
                  align="center"
                  color={l.id === selected.id ? 'label' : 'tertiary'}
                  weight={l.id === selected.id ? '700' : '400'}
                  style={[styles.xLabel, { left: Math.min(width - LABEL_WIDTH, Math.max(0, l.x - LABEL_WIDTH / 2)) }]}>
                  {fmt.dm(l.date)}
                </Text>
              ))
            : null}
        </View>
      </View>
      <View style={[styles.note, { borderTopColor: colors.separator }]}>
        <View style={[styles.band, { backgroundColor: colors.fill }]} />
        <Text variant="footnote" color="secondary" style={styles.flex}>
          {note}
        </Text>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  swatch: { width: 14, height: 3, borderRadius: 2 },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  tick: { position: 'absolute', left: 0, width: 22, textAlign: 'right', fontSize: 11, lineHeight: 16 },
  column: { position: 'absolute', top: 0, bottom: 0 },
  axis: { height: 16, marginTop: -6 },
  xLabel: { position: 'absolute', width: LABEL_WIDTH, fontSize: 11, lineHeight: 14 },
  note: { flexDirection: 'row', gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  band: { width: 14, height: 10, marginTop: 4, borderRadius: 3 },
});
