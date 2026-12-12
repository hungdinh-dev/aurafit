import type { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';

import { useFormat } from '@/features/coach/lib/format';
import { DrawLine, useTheme } from '@/ui';

import { chartModel } from '../model';

const HEIGHT = 170;
const BOX = { padX: 16, padTop: 26, padBottom: 30 };

/**
 * Expected weight (FR-7): the path from today to the target, the ETA range band (×0.9 … ×1.25),
 * the deadline line and week ticks. The line draws itself on mount (Reduce Motion aware).
 */
export function WeightChart({
  plan,
  weightKg,
  targetWeightKg,
  accessibilityLabel,
}: {
  plan: nutrition.PlanSummary;
  weightKg: number;
  targetWeightKg: number | null;
  accessibilityLabel: string;
}) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const f = useFormat();
  const [width, setWidth] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width);
  const m = width > 0 ? chartModel(plan, { weightKg, targetWeightKg }, { width, height: HEIGHT, ...BOX }) : null;
  const deadline = plan.deadline;
  const etaAnchor = m?.eta ? (m.eta.x > width - 70 ? 'end' : m.eta.x < 70 ? 'start' : 'middle') : 'middle';
  const below = plan.losing;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} onLayout={onLayout} style={styles.box}>
      {m ? (
        <Svg width={width} height={HEIGHT}>
          {m.band.length ? <Polygon points={m.band.map((p) => `${p.x},${p.y}`).join(' ')} fill={colors.tintSoft} /> : null}
          {m.yTarget != null ? (
            <Line x1={BOX.padX} x2={width - BOX.padX} y1={m.yTarget} y2={m.yTarget} stroke={colors.separator} strokeDasharray="3 4" />
          ) : null}
          {m.xDeadline != null && deadline ? (
            <>
              <Line
                x1={m.xDeadline}
                x2={m.xDeadline}
                y1={BOX.padTop - 12}
                y2={HEIGHT - BOX.padBottom}
                stroke={deadline.meets ? colors.tint : colors.warning}
                strokeDasharray="4 4"
              />
              <SvgText x={m.xDeadline} y={BOX.padTop - 16} fontSize={11} fill={deadline.meets ? colors.tintText : colors.warning} textAnchor="middle">
                {t('chart.deadline', { date: f.dayMonth(deadline.date) })}
              </SvgText>
            </>
          ) : null}
          <DrawLine points={m.line} stroke={colors.tint} strokeWidth={3} />
          <Circle cx={m.line[0]!.x} cy={m.yStart} r={4} fill={colors.label} />
          <SvgText x={m.line[0]!.x + 6} y={m.yStart - 8} fontSize={11} fill={colors.secondaryLabel}>
            {t('chart.kg', { kg: f.num(weightKg, 1) })}
          </SvgText>
          {m.eta && targetWeightKg != null && plan.eta ? (
            <>
              <Circle cx={m.eta.x} cy={m.eta.y} r={5} fill={colors.tint} />
              <SvgText x={m.eta.x} y={below ? m.eta.y + 18 : m.eta.y - 10} fontSize={11} fontWeight="600" fill={colors.label} textAnchor={etaAnchor}>
                {t('chart.eta', { kg: f.num(targetWeightKg, 1), date: f.dayMonth(plan.eta) })}
              </SvgText>
            </>
          ) : null}
          <SvgText x={BOX.padX} y={HEIGHT - 8} fontSize={11} fill={colors.secondaryLabel}>
            {t('chart.today')}
          </SvgText>
          {m.ticks.map((tick) => (
            <SvgText key={tick.week} x={tick.x} y={HEIGHT - 8} fontSize={11} fill={colors.secondaryLabel} textAnchor="middle">
              {t('chart.week', { n: tick.week })}
            </SvgText>
          ))}
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { height: HEIGHT },
});
