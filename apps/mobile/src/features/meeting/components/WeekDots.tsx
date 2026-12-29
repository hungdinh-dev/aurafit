import { time, type coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Card, LineIcon, Text, spacing, useTheme } from '@/ui';

import { weekColumns } from '../model';
import { dayDot } from '../text';

const ASK = '?';

/** Food logged on the seven days: enough, to look at, or neither. `asks`: the page has questions about them. */
export function WeekDots({ weekStart, days, asks }: { weekStart: string; days: readonly coach.WeekDay[]; asks: boolean }) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  return (
    <Card padding={spacing.md} role="group" aria-label={t('meeting.days.week')} style={[styles.card, CARD_PADDING]}>
      {weekColumns(weekStart, days).map(({ date, day }) => {
        const { look, label } = dayDot(t, date, day, asks);
        const ring = look === 'full' ? null : { borderWidth: look === 'ask' ? 2 : 1.5, borderColor: look === 'ask' ? colors.warning : colors.separator };
        return (
          <View key={date} accessible accessibilityRole="image" accessibilityLabel={label} style={styles.day}>
            <Text variant="caption" color="secondary" numberOfLines={1}>
              {t(`meeting.weekdayShort.${time.isoWeekday(date)}`)}
            </Text>
            <View style={[styles.dot, look === 'full' ? { backgroundColor: colors.tint } : ring]}>
              {look === 'full' ? <LineIcon name="checkmark" size={18} strokeWidth={2.6} color={colors.onTint} /> : null}
              {look === 'ask' ? (
                <Text variant="headline" color="warning" maxFontSizeMultiplier={1}>
                  {ASK}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

// Not in `styles`: on web the card's own inline padding beats a class.
const CARD_PADDING = { paddingVertical: 14 };

const styles = StyleSheet.create({
  // Narrow sides: seven circles of 34 pt still fit a 320 pt phone.
  card: { flexDirection: 'row', gap: spacing.xs, marginTop: 18 },
  day: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
