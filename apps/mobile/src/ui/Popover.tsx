import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { POPOVER_GAP, POPOVER_MARGIN, PopoverCard } from './PopoverCard';
import { useReducedMotion } from './reducedMotion';

export type PopoverProps = {
  visible: boolean;
  /** Tap outside, Esc / Android back: set `visible` false. */
  onClose: () => void;
  /** Bottom edge of the button that opens it, in window coordinates (`measureInWindow`: y + height). */
  anchorBottom: number;
  /** Accessible name of the card, already translated. */
  accessibilityLabel: string;
  children?: React.ReactNode;
};

/**
 * Small card that hangs under a header button, at the right edge of the screen (UI-08). For a few
 * quick controls; anything longer belongs in a `BottomSheet`. Web: `Popover.web.tsx`.
 */
export function Popover({ visible, onClose, anchorBottom, accessibilityLabel, children }: PopoverProps) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose}>
      <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
      <View
        pointerEvents="box-none"
        accessibilityViewIsModal
        accessibilityLabel={accessibilityLabel}
        onAccessibilityEscape={onClose}
        style={[styles.place, { top: anchorBottom + POPOVER_GAP, bottom: insets.bottom + POPOVER_MARGIN }]}>
        <PopoverCard>{children}</PopoverCard>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  place: { position: 'absolute', left: POPOVER_MARGIN, right: POPOVER_MARGIN, alignItems: 'flex-end' },
});
