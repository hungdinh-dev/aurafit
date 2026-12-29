import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWeightFormat } from '@/features/health/components/weightBits';
import { LineIcon, Text, spacing, useTheme } from '@/ui';
import type { health } from '@aurafit/core';

import { sleepMinutes } from '../defaults';
import { asFeeling, type SavedToday } from '../form';
import { useSleepText } from '../useCheckinText';
import { FaceIcon } from './FaceIcon';

/** What is saved for today, each with one short remark (board CI1c). */
export function ReplyFacts({ saved, reply, hideNumbers }: { saved: SavedToday; reply: health.CheckinReply; hideNumbers: boolean }) {
  const { t } = useTranslation('checkin');
  const { colors } = useTheme();
  const fmt = useWeightFormat();
  const sleepText = useSleepText();
  const feeling = asFeeling(saved.feeling);

  const weightNote = () => {
    const { weightDeltaKg: delta, weightDaysAgo: count } = reply;
    if (delta === null || count === null) return t('facts.first');
    const change = delta === 0 ? 'same' : delta < 0 ? 'less' : 'more';
    const kg = fmt.one(Math.abs(delta));
    return count === 1 ? t(`facts.${change}Yesterday`, { kg }) : t(`facts.${change}Days`, { kg, count });
  };

  const rows: { key: string; icon: ReactNode; value: string; note?: string }[] = [];
  if (saved.weightKg !== null) {
    rows.push({
      key: 'weight',
      icon: <LineIcon name="scalemass" size={22} color={colors.secondaryLabel} />,
      ...(hideNumbers
        ? { value: t('facts.weightHidden') }
        : { value: t('facts.weight', { value: fmt.one(saved.weightKg) }), note: weightNote() }),
    });
  }
  if (saved.sleep) {
    rows.push({
      key: 'sleep',
      icon: <LineIcon name="bed.double.fill" size={22} color={colors.secondaryLabel} />,
      value: sleepText(sleepMinutes(saved.sleep)),
      note: reply.sleepGrade ? t(`facts.grade.${reply.sleepGrade}`) : undefined,
    });
  }
  if (feeling !== null) {
    rows.push({ key: 'feeling', icon: <FaceIcon value={feeling} size={22} color="secondary" strokeWidth={1.8} />, value: t(`feeling.level.${feeling}`) });
  }

  return (
    <View role="group" aria-label={t('facts.group')} style={[styles.group, { backgroundColor: colors.surfaceNested }]}>
      {rows.map((row, i) => (
        <View key={row.key}>
          {i > 0 ? <View style={[styles.line, { backgroundColor: colors.separator }]} /> : null}
          <View style={styles.row}>
            {row.icon}
            <Text variant="body" style={styles.value}>
              {row.value}
            </Text>
            {row.note ? (
              <Text variant="footnote" color="secondary" align="right" style={styles.note}>
                {row.note}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { borderRadius: 22, overflow: 'hidden' },
  line: { height: StyleSheet.hairlineWidth, marginLeft: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
  value: { flexGrow: 1 },
  note: { flexShrink: 1 },
});
