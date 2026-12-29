import { Pressable, StyleSheet, type LayoutChangeEvent } from 'react-native';

import { MIN_TOUCH, Text, haptics, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { onSpace } from './press';

/** One answer inside a `role="radiogroup"` (board GC2). */
export function RadioChip({ label, isOn, onPress, onLayout }: {
  label: string;
  isOn: boolean;
  onPress: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
}) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  const press = () => {
    haptics.selection();
    onPress();
  };
  return (
    <Pressable
      role="radio"
      aria-checked={isOn}
      onPress={press}
      {...onSpace(press)}
      onLayout={onLayout}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: isOn ? colors.tint : 'transparent', borderColor: isOn ? colors.tint : colors.separator, opacity: pressed ? 0.7 : 1 },
        ring.style,
      ]}>
      <Text variant="subheadline" weight={isOn ? '600' : '500'} color={isOn ? 'onTint' : 'label'} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: { minHeight: MIN_TOUCH, justifyContent: 'center', borderRadius: MIN_TOUCH / 2, borderWidth: 1, paddingHorizontal: 13 },
});
