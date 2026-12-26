/** Khung giờ tập (WRK-40, step 2): start time for every training day, length of the window, reminder. */
import { time } from '@aurafit/core';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import { BottomSheet, Button, Chip, GlassButton, SegmentedControl, SymbolIcon, Text, TimeWheel, haptics, radii, spacing, useTheme } from '@/ui';

import { COMMON_TIMES } from '../../calendar/components/SessionTimeSheet';
import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME } from '../../split';
import { REMIND_MIN, WINDOW_OPTIONS, type SetupPlan } from '../model';
import { useSetupStore } from '../store';

export function TimeWindowSheet({ visible, plan, onClose }: { visible: boolean; plan: SetupPlan; onClose: () => void }) {
  const { t } = useDayLabels();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('setup.time.title')}
      maxHeight={0.92}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      {visible ? <Body plan={plan} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Body({ plan, onClose }: { plan: SetupPlan; onClose: () => void }) {
  const { t } = useDayLabels();
  const { colors } = useTheme();
  const [start, setStart] = useState(plan.startMin);
  const [windowMin, setWindowMin] = useState(plan.windowMin);
  const [remind, setRemind] = useState(plan.remind);
  const lengths = [...new Set([...WINDOW_OPTIONS, plan.windowMin])].sort((a, b) => a - b);
  const longest = [...plan.days].sort((a, b) => b.minutes - a.minutes)[0] ?? null;
  return (
    <View style={styles.body}>
      <Text variant="footnote" color="secondary" style={styles.label}>
        {t('scheduleTime.sheet.start')}
      </Text>
      <TimeWheel value={start} onChange={setStart} step={5} accessibilityLabel={t('scheduleTime.sheet.wheel', { time: time.formatTimeOfDay(start) })} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel={t('scheduleTime.sheet.chips')}
        contentContainerStyle={styles.chips}>
        {COMMON_TIMES.map((m) => (
          <Chip key={m} label={time.formatTimeOfDay(m)} selected={m === start} onPress={() => setStart(m)} />
        ))}
      </ScrollView>

      <Text variant="footnote" color="secondary" style={styles.label}>
        {t('setup.time.length')}
      </Text>
      <SegmentedControl
        accessibilityLabel={t('setup.time.length')}
        options={lengths.map((m) => ({ value: String(m), label: t('setup.time.minutes', { minutes: m }) }))}
        value={String(windowMin)}
        onChange={(v) => setWindowMin(Number(v))}
      />
      <View style={styles.window}>
        <SymbolIcon name="clock" size={16} color="secondary" />
        <Text variant="headline" style={styles.num}>
          {t('setup.time.range', { from: time.formatTimeOfDay(start), to: time.formatTimeOfDay(start + windowMin) })}
        </Text>
      </View>
      {longest ? (
        <Text variant="footnote" color={longest.minutes > windowMin ? 'warning' : 'secondary'} style={styles.label}>
          {t('setup.time.longest', { name: SPLIT_NAME[longest.tag], minutes: longest.minutes })}
        </Text>
      ) : null}

      <View style={[styles.remind, { backgroundColor: colors.surfaceNested }]}>
        <Text variant="body" style={styles.flex}>
          {t('scheduleTime.sheet.remind', { minutes: REMIND_MIN })}
        </Text>
        <ThemedSwitch value={remind} onValueChange={setRemind} accessibilityLabel={t('scheduleTime.sheet.remind', { minutes: REMIND_MIN })} />
      </View>
      <Button
        title={t('setup.time.apply')}
        onPress={() => {
          haptics.success();
          useSetupStore.getState().setTime(start, windowMin, remind);
          onClose();
        }}
      />
      <Text variant="footnote" color="secondary" align="center">
        {t('setup.time.applyNote')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm, paddingBottom: spacing.lg },
  label: { paddingHorizontal: spacing.xs },
  chips: { gap: spacing.xs, paddingVertical: spacing.xs },
  window: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm, minHeight: 44 },
  num: { fontVariant: ['tabular-nums'] },
  flex: { flex: 1 },
  remind: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, borderRadius: radii.inner, paddingHorizontal: spacing.lg, marginVertical: spacing.sm },
});
