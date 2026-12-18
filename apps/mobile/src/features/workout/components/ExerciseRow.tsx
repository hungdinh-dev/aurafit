/**
 * A library row: the exercise drawing (or a body thumbnail of the target muscles), the name, equipment · level, and a star
 * that adds / removes the exercise from the account's favourites. The row itself opens the
 * exercise (or adds it to the running workout in pick mode, shown by the "+" badge).
 */
import { workout } from '@aurafit/core';
import { memo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { RowActionButton } from '@/features/nutrition/components/RowActionButton';
import { useFocusRing } from '@/features/nutrition/components/focusRing';
import { SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { hasExerciseMedia } from '../exerciseMedia';
import { ExerciseThumb } from './ExerciseMedia';
import { MuscleThumb } from './MuscleThumb';

export interface ExerciseRowProps {
  exercise: workout.Exercise;
  title: string;
  subtitle: string;
  favorite: boolean;
  onToggleFavorite: () => void;
  favoriteLabel: string;
  onPress: () => void;
  /** Adding to the running workout: show a "+" badge. */
  pick?: boolean;
}

export const ExerciseRow = memo(function ExerciseRow({
  exercise,
  title,
  subtitle,
  favorite,
  onToggleFavorite,
  favoriteLabel,
  onPress,
  pick,
}: ExerciseRowProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${subtitle}`}
        onPress={onPress}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={({ pressed }) => [
          styles.main,
          {
            backgroundColor: pressed
              ? colors.surfaceNested
              : hovered && Platform.OS === 'web'
                ? colors.fill
                : 'transparent',
          },
          ring.style,
        ]}>
        <View style={[styles.thumb, { backgroundColor: colors.surfaceNested }]}>
          {/* The exercise drawing when one is licensed (WRK-32), else the target muscles. */}
          {hasExerciseMedia(exercise.slug) ? (
            <ExerciseThumb slug={exercise.slug} />
          ) : (
            <MuscleThumb primary={[exercise.primaryMuscle]} secondary={exercise.secondaryMuscles} height={40} />
          )}
        </View>
        <View style={styles.texts}>
          <Text variant="body" numberOfLines={2}>
            {title}
          </Text>
          <Text variant="footnote" color="secondary" numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
        {pick ? (
          <View style={[styles.add, { backgroundColor: colors.tintSoft }]}>
            <SymbolIcon name="plus" size={16} weight="semibold" color={colors.tintText} />
          </View>
        ) : null}
      </Pressable>
      <RowActionButton
        symbol={favorite ? 'star.fill' : 'star'}
        color={favorite ? colors.warning : undefined}
        accessibilityLabel={favoriteLabel}
        onPress={onToggleFavorite}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  main: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    minHeight: 60,
  },
  thumb: { width: 44, height: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  add: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
