import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { Text, haptics, radii, spacing, useTheme } from '@/ui';

import { CHART_PAD, areaPath, columnAt, smoothPath, weightChartModel, type ChartColumn, type WeightRange } from '../weightChart';
import type { WeightView } from '../weightTrendView';

import type { WeightFormat } from './weightBits';

const HEIGHT = 220;

/**
 * Weight chart card body (PRG-08): smooth trend line over a gradient area, scale dots, dashed plan
 * line, kg / date labels. Tap or press-and-drag selects a day (a week on 3 months / 1 year) and the
 * readout row above says what is under the finger; VoiceOver adjusts the selection with swipes.
 */
export function WeightTrendChart({
  view,
  range,
  accent,
  fmt,
}: {
  view: WeightView;
  range: WeightRange;
  accent: string;
  fmt: WeightFormat;
}) {
  const { t } = useTranslation('health');
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<{ range: WeightRange; index: number } | null>(null);
  const onLayout = (e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width));

  const model = weightChartModel(
    { days: view.days, today: view.today, plan: view.plan, showTrend: view.hasTrend },
    range,
    { width: Math.max(width, 120), height: HEIGHT, ...CHART_PAD },
  );
  const cols = model.columns;
  const sel = picked && picked.range === range ? Math.min(picked.index, cols.length - 1) : cols.length - 1;
  const col: ChartColumn | undefined = cols[sel];

  const pick = (index: number) => {
    if (index < 0 || index === sel) return;
    haptics.selection();
    setPicked({ range, index });
  };
  const pickAt = (x: number) => pick(columnAt(cols, x));

  const readout = readoutOf(col, model.weekly, view.today, fmt, t);
  const rangeLabel = t(`weightTrend.chart.range.${range}`);
  const firstTrend = model.trendSegments[0]?.[0] ? cols.find((c) => c.trendKg != null)?.trendKg : null;
  const a11y = view.hasTrend
    ? t('weightTrend.chart.a11y', {
        range: rangeLabel,
        n: model.weekly ? cols.reduce((s, c) => s + c.count, 0) : model.dots.length,
        from: firstTrend != null ? fmt.one(firstTrend) : t('weightTrend.dash'),
        to: view.trendKg != null ? fmt.one(view.trendKg) : t('weightTrend.dash'),
      })
    : t('weightTrend.chart.a11yFew', { range: rangeLabel, n: model.dots.length });

  const gradId = `wtFill-${accent.replace(/[^a-zA-Z0-9]/g, '')}`;
  const dotSize = range === '7' ? 4 : range === '30' ? 3 : 2.5;
  const segs = model.trendSegments.filter((s) => s.length > 1);

  return (
    <View style={{ gap: spacing.md }}>
      <View accessibilityLiveRegion="polite" style={styles.readout}>
        <Text variant="footnote" color="secondary">
          {readout.title}
        </Text>
        <Text variant="body" weight="600" style={styles.tabular}>
          {readout.line}
        </Text>
      </View>

      <View
        onLayout={onLayout}
        style={{ height: HEIGHT }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={a11y}
        accessibilityValue={{ text: `${readout.title}, ${readout.line}` }}
        accessibilityHint={t('weightTrend.chart.a11yHint')}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'increment') pick(Math.min(cols.length - 1, sel + 1));
          if (e.nativeEvent.actionName === 'decrement') pick(Math.max(0, sel - 1));
        }}>
        {width > 0 ? (
          <>
            <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
              <Defs>
                <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={accent} stopOpacity={0.3} />
                  <Stop offset="1" stopColor={accent} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              {model.yTicks.map((y) => (
                <Line key={y.kg} x1={CHART_PAD.padLeft} x2={width - CHART_PAD.padRight} y1={y.y} y2={y.y} stroke={colors.separator} strokeWidth={1} />
              ))}
              {col && model.weekly ? (
                <Rect x={col.x0} y={model.plotTop} width={col.x1 - col.x0} height={model.plotBottom - model.plotTop} fill={colors.fill} />
              ) : null}
              {segs.map((s, i) => (
                <Path key={`a${i}`} d={areaPath(s, model.plotBottom)} fill={`url(#${gradId})`} />
              ))}
              {model.plan ? (
                <Line
                  x1={model.plan.a.x}
                  y1={model.plan.a.y}
                  x2={model.plan.b.x}
                  y2={model.plan.b.y}
                  stroke={colors.secondaryLabel}
                  strokeWidth={1.5}
                  strokeDasharray="5 4"
                />
              ) : null}
              {col && !model.weekly ? (
                <Line x1={col.cx} x2={col.cx} y1={model.plotTop} y2={model.plotBottom} stroke={colors.tertiaryLabel} strokeWidth={1} />
              ) : null}
              {segs.map((s, i) => (
                <Path key={`t${i}`} d={smoothPath(s)} stroke={accent} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
              ))}
              {model.dots.map((d) => {
                const on = col != null && d.key === col.key;
                return <Circle key={d.key} cx={d.x} cy={d.y} r={on ? dotSize + 1 : dotSize} fill={on ? colors.label : colors.tertiaryLabel} />;
              })}
              {col?.trendY != null ? <Circle cx={col.cx} cy={col.trendY} r={5} stroke={accent} strokeWidth={2.5} fill={colors.surface} /> : null}
            </Svg>

            {model.yTicks.map((y) => (
              <Text
                key={y.kg}
                variant="caption"
                color="tertiary"
                weight="400"
                style={[styles.yLabel, styles.tabular, { top: y.y - 8 }]}
                accessible={false}>
                {model.step < 1 ? fmt.one(y.kg) : String(Math.round(y.kg))}
              </Text>
            ))}
            {model.xLabels.map((l) => {
              const strong = range === '7' && l.date === view.today;
              return (
                <Text
                  key={l.date}
                  variant="caption"
                  color={strong ? 'label' : 'tertiary'}
                  weight={strong ? '700' : '400'}
                  numberOfLines={1}
                  accessible={false}
                  style={[styles.xLabel, { left: Math.min(width - 44, Math.max(CHART_PAD.padLeft - 12, l.x - 22)) }]}>
                  {l.kind === 'weekday' ? fmt.wd(l.date) : fmt.dm(l.date)}
                </Text>
              );
            })}
            {model.blankWidth >= 48 ? (
              <Text
                variant="caption"
                color="tertiary"
                weight="400"
                align="center"
                accessible={false}
                style={[styles.blank, { left: CHART_PAD.padLeft, width: model.blankWidth }]}>
                {t('weightTrend.chart.blank')}
              </Text>
            ) : null}
            {!view.hasTrend ? (
              <View style={[styles.fewNote, { backgroundColor: colors.surfaceNested }]} pointerEvents="none">
                <Text variant="subheadline" align="center">
                  {t('weightTrend.few.chartNote', { n: Math.max(1, 3 - view.count) })}
                </Text>
              </View>
            ) : null}
            {/* Gesture layer on top: no children, so locationX is relative to the plot. */}
            <View
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={() => true}
              onMoveShouldSetResponder={() => true}
              onResponderGrant={(e) => pickAt(e.nativeEvent.locationX)}
              onResponderMove={(e) => pickAt(e.nativeEvent.locationX)}
              onResponderTerminationRequest={() => true}
            />
          </>
        ) : null}
      </View>
    </View>
  );
}

function readoutOf(
  col: ChartColumn | undefined,
  weekly: boolean,
  today: string,
  fmt: WeightFormat,
  t: TFunction<'health'>,
): { title: string; line: string } {
  if (!col) return { title: '', line: '' };
  if (weekly) {
    const range = fmt.weekRange(col.start, col.end);
    const current = today >= col.start && today <= col.end;
    return {
      title: t(current ? 'weightTrend.chart.thisWeek' : 'weightTrend.chart.week', { range }),
      line:
        col.weightKg != null
          ? t('weightTrend.chart.weekLine', { kg: fmt.one(col.weightKg), n: col.count })
          : t('weightTrend.chart.weekEmpty'),
    };
  }
  const day = fmt.dayLabel(col.start);
  const scale = col.weightKg != null ? t('weightTrend.chart.scale', { kg: fmt.one(col.weightKg) }) : t('weightTrend.chart.noScale');
  return {
    title: col.start === today ? t('weightTrend.chart.today', { day }) : day,
    line: col.trendKg != null ? t('weightTrend.chart.trend', { scale, kg: fmt.one(col.trendKg) }) : t('weightTrend.chart.noTrend', { scale }),
  };
}

const styles = StyleSheet.create({
  readout: { gap: 2, minHeight: 42 },
  tabular: { fontVariant: ['tabular-nums'] },
  yLabel: { position: 'absolute', left: 0, width: 26, textAlign: 'right' },
  xLabel: { position: 'absolute', top: HEIGHT - 18, width: 44, textAlign: 'center' },
  blank: { position: 'absolute', top: 80 },
  fewNote: {
    position: 'absolute',
    left: CHART_PAD.padLeft + 16,
    right: 16,
    top: 120,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderRadius: radii.inner,
  },
});
