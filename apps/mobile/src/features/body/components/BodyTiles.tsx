import { health } from '@aurafit/core';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Card, SymbolIcon, Text, spacing } from '@/ui';

import { deviceLabel } from '../model';
import type { BodyFormat } from '../useBodyFormat';
import { GOOD_DIRECTION, valueOf, type BodyContext, type BodyView, type ChangeKey } from '../view';

import { Tag } from './bits';

const TILES = ['fatKg', 'muscleKg', 'fatPct', 'waistCm'] as const satisfies readonly ChangeKey[];

/** Fat, skeletal muscle, body fat % and waist, each with its change and whether it is clear. */
export function BodyTiles({ view, waist, fmt }: { view: BodyView; waist: BodyContext['waist']; fmt: BodyFormat }) {
  const { t } = fmt;
  const { now, comparison: c, sinceFirst } = view;
  const [why, setWhy] = useState(false);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.grid}>
        {TILES.map((key) => {
          const v = valueOf(now, key, waist);
          // The waist does not depend on the device, so it keeps its history across machines.
          const ref = c ?? (key === 'waistCm' ? sinceFirst : null);
          const change = ref?.changes[key] ?? null;
          return (
            <Card key={key} padding={14} style={styles.tile}>
              <Text variant="footnote" color="secondary">
                {t(`metric.${key}`)}
              </Text>
              <View style={styles.value}>
                <Text style={styles.big}>{v === null ? t('dash') : fmt.value(key, v)}</Text>
                {v === null ? null : (
                  <Text variant="subheadline" weight="600" color="secondary">
                    {fmt.unit(key)}
                  </Text>
                )}
              </View>
              {change && ref ? (
                <>
                  <View style={styles.change}>
                    <Text variant="subheadline" weight="600" style={styles.tabular}>
                      {t('withUnit', { n: fmt.signedValue(key, change.diff), unit: fmt.diffUnit(key) })}
                    </Text>
                    <Tag
                      label={t(change.clear ? 'clear' : 'unclear')}
                      tone={!change.clear ? 'plain' : change.direction === GOOD_DIRECTION[key] ? 'good' : 'warn'}
                    />
                  </View>
                  <Text variant="caption" color="tertiary" weight="400">
                    {t('fromValue', { n: fmt.value(key, valueOf(ref.a, key, waist)!), unit: fmt.unit(key), date: fmt.dm(ref.a.date) })}
                  </Text>
                </>
              ) : (
                <>
                  {v === null ? null : <Tag label={t('firstMark')} />}
                  <Text variant="caption" color="tertiary" weight="400">
                    {v === null ? t(key === 'waistCm' ? 'noWaistNear' : 'notOnSheet') : key === 'waistCm' ? t('fromTape') : deviceLabel(now)}
                  </Text>
                </>
              )}
            </Card>
          );
        })}
      </View>
      {c ? (
        <View style={styles.why}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: why }} onPress={() => setWhy(!why)} style={styles.whyButton}>
            <Text variant="subheadline" color="tint">
              {t('why.title')}
            </Text>
            <SymbolIcon name={why ? 'chevron.up' : 'chevron.down'} size={12} color="tint" weight="semibold" />
          </Pressable>
          {why ? (
            <Text variant="footnote" color="secondary">
              {t('why.body', {
                fat: fmt.num(health.BODY_NOISE.fatKg, 1),
                pct: fmt.num(health.BODY_NOISE.fatPct, 1),
                muscle: fmt.num(health.BODY_NOISE.muscleKg, 1),
                waist: fmt.num(health.BODY_NOISE.waistCm, 1),
              })}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { flexGrow: 1, flexBasis: '46%', gap: 4 },
  value: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  big: { fontSize: 28, lineHeight: 34, fontWeight: '700', fontVariant: ['tabular-nums'] },
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  why: { paddingHorizontal: spacing.lg },
  whyButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 },
  tabular: { fontVariant: ['tabular-nums'] },
});
