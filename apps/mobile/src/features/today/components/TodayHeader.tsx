import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { GlassButton, LineIcon, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';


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
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <>
      <GlassButton symbol="chart.xyaxis.line" accessibilityLabel={t('header.stats')} onPress={onStats} />
      {/* No `calendar` glyph in the UI kit's line set yet: same 24-pt line icon, drawn locally. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('header.calendar')}
        onPress={() => {
          haptics.light();
          onCalendar();
        }}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [styles.icon, { opacity: pressed ? 0.5 : 1 }, ring.style ? [ring.style, styles.round] : null]}>
        <LineIcon name="calendar" />
      </Pressable>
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
  icon: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
  round: { borderRadius: MIN_TOUCH / 2 },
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
