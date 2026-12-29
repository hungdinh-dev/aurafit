import { time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';

import { dateFromLocal, useFormat } from '@/features/coach/lib/format';
import type { DayPoint, PlanLine } from '@/features/health/weightTrendView';
import { DrawLine, Text, spacing, useTheme } from '@/ui';

import { monthName, monthPart, pathChart } from '../../pathChart';

const HEIGHT = 122;
/** Width of a letter and place of the baseline, as a share of the text size (a little generous). */
const LETTER = 0.55;
const BASELINE = 1;
/** A month needs its year when it is about a year away. */
const NAME_YEAR_AFTER_DAYS = 300;

/** From the first weight to the target: the plan as a dotted line, the weight trend on top of it (board P6). */
export function PathChart({ plan, days, today, hideNumbers }: {
  plan: PlanLine;
  days: readonly DayPoint[];
  today: string;
  hideNumbers: boolean;
}) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const { colors, typography } = useTheme();
  const [width, setWidth] = useState(0);
  const textSize = typography.caption.fontSize ?? 12;

  const now = days.findLast((d) => d.trendKg !== null && d.date >= plan.from && d.date <= today);
  if (!now || now.trendKg === null) return null;
  const isToday = now.date === today;
  const at = { kg: f.num(now.trendKg, 1), date: f.dayMonth(now.date) };
  const nowText = hideNumbers ? t(isToday ? 'tab.path.todayHidden' : 'tab.path.onHidden', at) : t(isToday ? 'tab.path.today' : 'tab.path.on', at);
  const month = monthName(dateFromLocal(plan.to), f.locale, time.diffDays(today, plan.to) > NAME_YEAR_AFTER_DAYS);
  const when = t(`tab.path.${monthPart(plan.to)}`, { month });
  const endText = hideNumbers ? when : t('tab.path.end', { kg: f.num(plan.toKg, 1), when });
  const planText = t('tab.path.plan');

  const widthOf = (text: string) => text.length * LETTER * textSize;
  const model =
    width > 0
      ? pathChart(
          { plan, days, today },
          { width, height: HEIGHT, textSize, nowWidth: widthOf(nowText), endWidth: widthOf(endText), planWidth: widthOf(planText) },
        )
      : null;
  const top = (baseline: number) => baseline - BASELINE * textSize;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        hideNumbers
          ? t('tab.path.a11yHidden', { when })
          : t('tab.path.a11y', { from: f.num(plan.fromKg, 1), now: nowText, to: f.num(plan.toKg, 1), when })
      }
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={styles.chart}>
      {model ? (
        <>
          <Svg width={width} height={HEIGHT} style={StyleSheet.absoluteFill}>
            <Line
              x1={model.plan.a.x}
              y1={model.plan.a.y}
              x2={model.plan.b.x}
              y2={model.plan.b.y}
              stroke={colors.tertiaryLabel}
              strokeWidth={2}
              strokeDasharray="2 6"
              strokeLinecap="round"
            />
            {model.trend.map((points) => (
              <DrawLine key={points[0]!.x} points={points} stroke={colors.tint} strokeWidth={3} />
            ))}
            <Circle cx={model.now.x} cy={model.now.y} r={5.5} fill={colors.tint} stroke={colors.surface} strokeWidth={2.5} />
            <Circle cx={model.plan.b.x} cy={model.plan.b.y} r={4} fill={colors.surface} stroke={colors.tertiaryLabel} strokeWidth={2} />
          </Svg>
          <Text variant="caption" weight="600" numberOfLines={1} style={[styles.label, { left: model.nowLabel.x, top: top(model.nowLabel.y) }]}>
            {nowText}
          </Text>
          <Text
            variant="caption"
            weight="600"
            numberOfLines={1}
            style={[styles.label, { right: width - model.endLabel.x, top: top(model.endLabel.y) }]}>
            {endText}
          </Text>
          {model.planLabel ? (
            <Text
              variant="caption"
              weight="400"
              color="secondary"
              numberOfLines={1}
              style={[styles.label, { left: model.planLabel.x, top: top(model.planLabel.y) }]}>
              {planText}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  chart: { height: HEIGHT, marginTop: spacing.sm + 2 },
  label: { position: 'absolute' },
});
