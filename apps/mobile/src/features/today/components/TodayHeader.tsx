import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassButton, LineIcon, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

/**
 * Header icons of Today v2 (PRG-05 §5, FR-9, FR-14): Thống kê · Lịch · Thông báo, bare 24-pt line
 * icons in 44-pt targets (UI-01). The streak and shields moved next to the day score.
 */
export function TodayHeaderActions({
  onStats,
  onCalendar,
  onNotifications,
}: {
  onStats: () => void;
  onCalendar: () => void;
  onNotifications: () => void;
}) {
  const { t } = useTranslation('today');
  return (
    <>
      <GlassButton symbol="chart.xyaxis.line" accessibilityLabel={t('header.stats')} onPress={onStats} />
      <GlassButton symbol="calendar" accessibilityLabel={t('header.calendar')} onPress={onCalendar} />
      <GlassButton symbol="bell.fill" accessibilityLabel={t('header.notifications')} onPress={onNotifications} />
    </>
  );
}

/** "Đang xem T5, 10/12. Vẫn ghi và sửa được." + "Về hôm nay" (FR-4, AC-2). */
export function ViewingBar({ dayLabel, onToday }: { dayLabel: string; onToday: () => void }) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: colors.surface }]}>
      <LineIcon name="clock" size={22} color="secondary" />
      <Text variant="subheadline" style={styles.flex}>
        {t('viewing.text', { day: dayLabel })}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          haptics.selection();
          onToday();
        }}
        style={({ pressed }) => [styles.back, { opacity: pressed ? 0.5 : 1 }]}>
        <Text variant="subheadline" color="tint" weight="600">
          {t('viewing.back')}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderRadius: radii.inner,
    paddingVertical: spacing.xs,
    paddingLeft: 14,
    paddingRight: spacing.xs,
  },
  flex: { flex: 1 },
  back: { minHeight: MIN_TOUCH, paddingHorizontal: 10, justifyContent: 'center' },
});
