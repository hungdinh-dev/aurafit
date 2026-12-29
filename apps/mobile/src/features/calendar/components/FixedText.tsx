import { Platform, type TextStyle } from 'react-native';

import { Text, type TextProps } from '@/ui';

import type { Line } from '../looks';

/** `ellipsizeMode` does nothing on the web, and its type does not know this property. */
const CLIP = Platform.OS === 'web' ? ({ textOverflow: 'clip' } as object as TextStyle) : null;

/**
 * Text inside the calendar's blocks and chips. Its size follows the block, not the text size setting: the
 * grid cannot grow, the page behind a tap does. `isClipped` = it ends without "…".
 */
export function FixedText({ look, isClipped = false, style, ...rest }: TextProps & { look: Line; isClipped?: boolean }) {
  return (
    <Text
      variant="caption"
      numberOfLines={1}
      maxFontSizeMultiplier={1}
      ellipsizeMode={isClipped ? 'clip' : 'tail'}
      {...rest}
      style={[look, isClipped ? CLIP : null, style]}
    />
  );
}
