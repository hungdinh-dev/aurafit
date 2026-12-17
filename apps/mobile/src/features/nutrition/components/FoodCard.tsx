import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { MIN_TOUCH, SymbolIcon, Text, haptics, radii, readableTextOn, spacing, useTheme, type ThemeColors } from '@/ui';

import type { FoodTag } from '../foodFilters';
import { FoodThumb } from './FoodThumb';
import { useFocusRing } from './focusRing';

/** Height of the card's picture (the width follows the grid column). */
const VISUAL_HEIGHT = 108;
/** Visible "+" circle; its hit area is 44 pt. */
const ADD_SIZE = 32;
const ADD_INSET = 2;

/** Pill colour per tag – the nutrient's data colour (protein, fiber); low calorie: water blue. */
function tagColor(tag: FoodTag, colors: ThemeColors): string {
  switch (tag) {
    case 'highProtein':
      return colors.data.protein;
    case 'highFiber':
      return colors.data.fiber;
    default:
      return colors.data.water;
  }
}

export type FoodCardProps = {
  title: string;
  /** For the picture: the dish emoji on its food group's soft colour. */
  builtinId?: string | null;
  /** The user's own photo of this food (`food_photos`), the same one its detail shows. */
  photoPath?: string | null;
  /** "450 kcal · P 28 g" (one serving). */
  meta: string;
  /** First tag of the food, shown as a pill over the picture. */
  tag?: FoodTag | null;
  tagLabel?: string;
  /** Servings of this food already in the tray (0 = none) and how to print them ("1½"). */
  count: number;
  countText: string;
  /** Opens the portion editor. */
  onOpen: () => void;
  openLabel: string;
  /** Adds one serving to the tray. */
  onAdd: () => void;
  addLabel: string;
};

/**
 * A food in the "Thêm món" grid: picture (emoji on a soft tile), a tag pill, the name and one
 * serving's kcal / protein. Tapping the card opens the portion editor; the round "+" at the bottom
 * right adds one serving at once and then shows how many servings are in the tray – the same two
 * actions and accessibility labels as the old list rows (`nutrition:add.*A11y`). Two separate
 * buttons (≥ 44 pt), so VoiceOver reaches both.
 */
export function FoodCard({ title, builtinId, photoPath, meta, tag, tagLabel, count, countText, onOpen, openLabel, onAdd, addLabel }: FoodCardProps) {
  const { colors } = useTheme();
  const [hovered, setHovered] = useState(false);
  const ring = useFocusRing(colors.tint);
  const addRing = useFocusRing(colors.tint);
  const inTray = count > 0;
  const pill = tag ? tagColor(tag, colors) : null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceNested }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={openLabel}
        onPress={onOpen}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        onFocus={ring.onFocus}
        onBlur={ring.onBlur}
        style={[styles.main, ring.style]}>
        {({ pressed }) => (
          <>
            <View>
              <FoodThumb name={title} builtinId={builtinId} photoPath={photoPath} variant="cover" size={VISUAL_HEIGHT} />
              {pill && tagLabel ? (
                <View style={[styles.tag, { backgroundColor: pill }]}>
                  <Text variant="caption" weight="700" color={readableTextOn(pill)} numberOfLines={1}>
                    {tagLabel}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.texts}>
              <Text variant="subheadline" weight="600" numberOfLines={2}>
                {title}
              </Text>
              <View style={styles.metaRow}>
                <Text variant="footnote" color="secondary" numberOfLines={2}>
                  {meta}
                </Text>
              </View>
            </View>
            {pressed || (hovered && Platform.OS === 'web') ? (
              <View style={[StyleSheet.absoluteFill, styles.overlay, { backgroundColor: colors.fill }]} />
            ) : null}
          </>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        onPress={() => {
          haptics.light();
          onAdd();
        }}
        onFocus={addRing.onFocus}
        onBlur={addRing.onBlur}
        style={({ pressed }) => [styles.addHit, { opacity: pressed ? 0.6 : 1 }, addRing.style]}>
        <View style={[styles.add, { backgroundColor: inTray ? colors.tint : colors.tintSoft }]}>
          {inTray ? (
            <Text variant="caption" weight="700" color={colors.onTint} numberOfLines={1} adjustsFontSizeToFit>
              {countText}
            </Text>
          ) : (
            <SymbolIcon name="plus" size={16} weight="semibold" color={colors.tintText} />
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radii.inner, overflow: 'hidden' },
  main: { flex: 1 },
  tag: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    maxWidth: '85%',
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  texts: {
    flex: 1,
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm + 2,
    paddingBottom: spacing.sm,
  },
  // Same height as the "+" circle and clear of it, so the name never runs under the button.
  metaRow: { minHeight: ADD_SIZE, justifyContent: 'center', paddingRight: ADD_SIZE + ADD_INSET },
  overlay: { opacity: 0.6, pointerEvents: 'none' },
  addHit: {
    position: 'absolute',
    right: ADD_INSET,
    bottom: ADD_INSET,
    width: MIN_TOUCH,
    height: MIN_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: MIN_TOUCH,
  },
  add: {
    width: ADD_SIZE,
    height: ADD_SIZE,
    borderRadius: ADD_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
});
