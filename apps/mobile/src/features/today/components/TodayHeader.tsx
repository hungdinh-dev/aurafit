import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { QuickSettingsButton } from '@/features/appearance/QuickSettings';
import { GlassButton, LineIcon, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

/**
 * Header icons of Today v2 (PRG-05 §5, FR-9, FR-14): Thống kê · Lịch · Tuỳ chỉnh nhanh (UI-08) ·
 * Thông báo, bare 24-pt line icons in 44-pt targets (UI-01). The streak and shields moved next to the day score.
 */
export function TodayHeaderActions({
  onStats,
  onCalendar,
  onNotifications,
  unread = 0,
}: {
  onStats: () => void;
  onCalendar: () => void;
  onNotifications: () => void;
  /** Unread in-app notifications (NTF-01): a dot on the bell and a count in its label. */
  unread?: number;
}) {
  const { t } = useTranslation('today');
  const { colors } = useTheme();
  return (
    <View style={styles.actions}>
      <GlassButton symbol="chart.xyaxis.line" accessibilityLabel={t('header.stats')} onPress={onStats} />
      <GlassButton symbol="calendar" accessibilityLabel={t('header.calendar')} onPress={onCalendar} />
      <QuickSettingsButton />
      <View>
        <GlassButton
          symbol="bell.fill"
          accessibilityLabel={unread > 0 ? t('header.notificationsUnread', { count: unread }) : t('header.notifications')}
          onPress={onNotifications}
        />
        {unread > 0 ? (
          <View pointerEvents="none" style={[styles.dot, { backgroundColor: colors.destructive, borderColor: colors.background }]} />
        ) : null}
      </View>
    </View>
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
  // Four 44-pt targets side by side: their own padding is the gap, so "Hôm qua" fits beside them at 375 pt.
  actions: { flexDirection: 'row', marginLeft: -spacing.sm, marginRight: -10 },
  dot: { position: 'absolute', top: 9, right: 9, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },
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
