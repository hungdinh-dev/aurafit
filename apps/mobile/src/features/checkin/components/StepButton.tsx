import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { Glyph } from '@/features/health/components/weightBits';
import { MIN_TOUCH, haptics, useTheme } from '@/ui';

const HOLD_DELAY_MS = 350;
const HOLD_STEP_MS = 100;
/** Steps before a held button goes faster. */
const SLOW_STEPS = 10;

/**
 * Round − / + button. Held down it keeps stepping: the sheet has no keyboard, and after a few weeks
 * without a scale the weight can be 30 taps away. `fast` = steps at once after the first ten.
 */
export function StepButton({ dir, label, size = MIN_TOUCH, fast = 1, disabled = false, onStep }: {
  dir: 1 | -1;
  label: string;
  size?: number;
  fast?: number;
  disabled?: boolean;
  /** Steps with their sign. */
  onStep: (steps: number) => void;
}) {
  const { colors } = useTheme();
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);
  const release = () => clearInterval(timer.current);
  // A disabled button gets no release event any more.
  useEffect(() => {
    if (disabled) clearInterval(timer.current);
    return () => clearInterval(timer.current);
  }, [disabled]);

  const step = (steps: number) => {
    haptics.selection();
    onStep(dir * steps);
  };
  const hold = () => {
    let count = 0;
    release();
    timer.current = setInterval(() => {
      count += 1;
      step(count > SLOW_STEPS ? fast : 1);
    }, HOLD_STEP_MS);
  };

  return (
    <Pressable
      role="button"
      aria-label={label}
      disabled={disabled}
      delayLongPress={HOLD_DELAY_MS}
      onPress={() => step(1)}
      onLongPress={hold}
      onPressOut={release}
      style={({ pressed }) => [
        styles.button,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.fill, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
      ]}>
      <Glyph name={dir > 0 ? 'plus' : 'minus'} size={20} color={colors.label} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Holding it must not select the number next to it.
  button: { alignItems: 'center', justifyContent: 'center', userSelect: 'none' },
});
