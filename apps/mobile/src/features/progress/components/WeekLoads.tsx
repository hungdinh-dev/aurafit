/** Loads of the weekly report (WRK-44, board BT1c): kg up or down per exercise, and new exercises. */
import { workout } from '@aurafit/core';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { GroupedList, MIN_TOUCH, SymbolIcon, Text, haptics, spacing } from '@/ui';

import { useReportFormat } from '../reportFormat';
import { Row, SectionHead } from './WeekReportSections';

/** New exercises shown before "see all". */
const FIRST = 4;

const open = (slug: string) => router.push({ pathname: '/exercises/[slug]', params: { slug, tab: 'history' } });

/** "70 kg × 13", "12 rep", "45 s". */
function useSetText() {
  const { mf, num } = useReportFormat();
  return (s: workout.BestSet) => (s.metric === 'load' && s.reps ? `${mf.value(s.value, 'load')} × ${num(s.reps, 0)}` : mf.value(s.value, s.metric));
}

function Names({ slug, detail }: { slug: string; detail?: string }) {
  const { names } = useReportFormat();
  const local = names.exerciseLocal(slug);
  return (
    <View style={styles.texts}>
      <Text variant="body" numberOfLines={2}>
        {names.exerciseEn(slug)}
      </Text>
      {local ? (
        <Text variant="footnote" color="secondary" numberOfLines={1}>
          {local}
        </Text>
      ) : null}
      {detail ? <Text variant="footnote">{detail}</Text> : null}
    </View>
  );
}

export function WeekLoads({ loads }: { loads: workout.WeekLoads }) {
  const { t, names, mf } = useReportFormat();
  const text = useSetText();
  if (loads.changes.length === 0) return null;
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.loads.title')} note={t('weekReport.loads.note')} />
      <GroupedList>
        {loads.changes.map((e) => {
          const detail = e.before ? `${text(e.before)} → ${text(e.now)}` : text(e.now);
          const change = e.delta === null ? t('weekReport.loads.noBefore') : mf.delta(e.delta, e.now.metric);
          return (
            <Row key={e.slug} label={[names.exerciseEn(e.slug), detail, change].join(', ')} onPress={() => open(e.slug)}>
              <Names slug={e.slug} detail={detail} />
              {e.delta === null ? (
                <Text variant="caption" color="secondary" align="right" style={styles.none}>
                  {change}
                </Text>
              ) : (
                <Text variant="headline" color={e.delta > 0 ? 'success' : e.delta < 0 ? 'destructive' : 'secondary'}>
                  {change}
                </Text>
              )}
            </Row>
          );
        })}
      </GroupedList>
    </View>
  );
}

export function WeekNewExercises({ loads }: { loads: workout.WeekLoads }) {
  const { t, names } = useReportFormat();
  const text = useSetText();
  const [all, setAll] = useState(false);
  const { fresh } = loads;
  if (fresh.length === 0) return null;
  // One hidden row is not worth a button.
  const foldable = fresh.length > FIRST + 1;
  const shown = foldable && !all ? fresh.slice(0, FIRST) : fresh;
  return (
    <View style={styles.section}>
      <SectionHead title={t('weekReport.fresh.title')} note={t('weekReport.fresh.note', { count: fresh.length })} />
      <GroupedList>
        {shown.map((e) => (
          <Row key={e.slug} label={`${names.exerciseEn(e.slug)}, ${text(e.now)}`} onPress={() => open(e.slug)}>
            <Names slug={e.slug} />
            <Text variant="subheadline">{text(e.now)}</Text>
          </Row>
        ))}
        {foldable ? (
          <Pressable
            accessibilityRole="button"
            aria-expanded={all}
            onPress={() => {
              haptics.selection();
              setAll((v) => !v);
            }}
            style={({ pressed }) => [styles.more, { opacity: pressed ? 0.5 : 1 }]}>
            <Text variant="subheadline" weight="600" color="tint">
              {all ? t('weekReport.fresh.less') : t('weekReport.fresh.all', { count: fresh.length })}
            </Text>
            <SymbolIcon name={all ? 'chevron.up' : 'chevron.down'} size={12} color="tint" weight="semibold" />
          </Pressable>
        ) : null}
      </GroupedList>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.md },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  none: { maxWidth: 96 },
  more: { minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
