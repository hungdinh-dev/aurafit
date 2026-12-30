import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

/**
 * Time line and title of the workout summary. With `onEdit` the time line is one button (times in
 * the tint colour, a pencil); without it, plain text.
 */
export function SummaryHeader({
  title,
  date,
  range,
  place,
  onEdit,
}: {
  title: string;
  date: string;
  /** "18:39 – 20:30". */
  range: string;
  place: string | null;
  onEdit?: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const dated = `${date} ·`;
  const placed = place ? `· ${place}` : null;
  return (
    <View style={styles.header}>
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('sessionTime.lineA11y', { date, range })}
          onPress={onEdit}
          style={({ pressed }) => [styles.line, { opacity: pressed ? 0.7 : 1 }]}>
          <Text variant="subheadline" color="secondary">
            {dated}
          </Text>
          <Text variant="subheadline" weight="600" color="tint">
            {range}
          </Text>
          {placed ? (
            <Text variant="subheadline" color="secondary">
              {placed}
            </Text>
          ) : null}
          {/* The web icon subsets hold no pencil: drawn here, as on the board. */}
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none" aria-hidden>
            <Path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" stroke={colors.tint} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
      ) : (
        <Text variant="footnote" color="secondary">
          {[date, range, place].filter(Boolean).join(' · ')}
        </Text>
      )}
      <Text variant="largeTitle" accessibilityRole="header">
        {title}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: 2 },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexWrap: 'wrap',
    columnGap: spacing.xs,
    minHeight: MIN_TOUCH,
  },
});
