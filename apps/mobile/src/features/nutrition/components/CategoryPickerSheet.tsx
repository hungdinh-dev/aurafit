import { nutrition } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, Text as RNText, StyleSheet, View } from 'react-native';

import { BottomSheet, GlassButton, LineIcon, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { CATEGORY_EMOJI, DEFAULT_FOOD_EMOJI, type FoodCategory } from '../foodVisual';
import { useFocusRing } from './focusRing';

export type CategoryPickerSheetProps = {
  visible: boolean;
  onClose: () => void;
  value: FoodCategory | null;
  /** Picks a food group (null = all) and closes. */
  onChange: (category: FoodCategory | null) => void;
};

/** "Nhóm món": the built-in database's food groups (emoji, name, number of dishes) plus "Tất cả". */
export function CategoryPickerSheet({ visible, onClose, value, onChange }: CategoryPickerSheetProps) {
  const { t } = useTranslation(['nutrition', 'common']);
  const pick = (category: FoodCategory | null) => {
    haptics.selection();
    onChange(category);
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('nutrition:filter.category')}
      maxHeight={0.85}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('common:actions.close')} onPress={onClose} />}>
      <View style={styles.list}>
        <Option
          emoji={DEFAULT_FOOD_EMOJI}
          label={t('nutrition:filter.allCategories')}
          count={t('nutrition:add.categoryCount', { count: nutrition.FOOD_DB.length })}
          selected={value == null}
          onPress={() => pick(null)}
        />
        {nutrition.FOOD_CATEGORIES.map((c) => (
          <Option
            key={c}
            emoji={CATEGORY_EMOJI[c]}
            label={t(`nutrition:categories.${c}`)}
            count={t('nutrition:add.categoryCount', { count: nutrition.foodsInCategory(c).length })}
            selected={value === c}
            onPress={() => pick(c)}
          />
        ))}
      </View>
    </BottomSheet>
  );
}

function Option({
  emoji,
  label,
  count,
  selected,
  onPress,
}: {
  emoji: string;
  label: string;
  count: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${count}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.option,
        {
          backgroundColor: selected
            ? colors.tintSoft
            : pressed || (hovered && Platform.OS === 'web')
              ? colors.fill
              : 'transparent',
        },
        ring.style,
      ]}>
      <View style={[styles.emojiTile, { backgroundColor: colors.surfaceNested }]}>
        {/* Plain RN Text: emoji must not take the app's text color or font weight. */}
        <RNText style={styles.emoji} allowFontScaling={false}>
          {emoji}
        </RNText>
      </View>
      <View style={styles.texts}>
        <Text variant="body" weight={selected ? '600' : '400'} numberOfLines={2}>
          {label}
        </Text>
        <Text variant="footnote" color="secondary">
          {count}
        </Text>
      </View>
      {selected ? <LineIcon name="checkmark" size={22} color="tint" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: 2 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: MIN_TOUCH + 8,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs + 2,
    borderRadius: radii.field,
  },
  emojiTile: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  emoji: { fontSize: 22, lineHeight: 28 },
  texts: { flex: 1, gap: 1 },
});
