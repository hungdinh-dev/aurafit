/**
 * Colours of the shared calendar (WRK-37 → NOT-03, board LC1): green = trained, purple = still to come,
 * red = missed, blue = a note, grey = a note that is done, or rest. The state is also said in words
 * (legend, screen reader), never by colour alone. Every pair reads at 4.5 : 1 or more on a card
 * (tested in `__tests__/looks.test.ts`).
 */
import type { ThemeColors } from '@/ui';
import { useTheme } from '@/ui/useTheme';

import type { BlockState } from './blocks';

export type ToneName = BlockState | 'note' | 'noteDone' | 'meeting' | 'rest';

export interface Tone {
  bg: string;
  fg: string;
  /** Dashed edge of a session at an estimated time, and the swatch of the legend. */
  edge: string;
}

export function calendarTones(colors: ThemeColors, isDark: boolean): Record<ToneName, Tone> {
  // 14 % on dark, 10 % on light: more would bring the text under 4.5 : 1.
  const soft = (color: string): Tone => ({ bg: `${color}${isDark ? '24' : '1A'}`, fg: color, edge: color });
  const quiet: Tone = { bg: colors.surfaceNested, fg: colors.secondaryLabel, edge: colors.secondaryLabel };
  return {
    done: { bg: colors.success, fg: colors.background, edge: colors.success },
    planned: soft(colors.data.protein),
    missed: { bg: colors.destructiveSoft, fg: colors.destructive, edge: colors.destructive },
    note: soft(colors.data.carb),
    noteDone: quiet,
    meeting: { bg: colors.tintSoft, fg: colors.tintText, edge: colors.tintText },
    rest: quiet,
  };
}

export function useCalendarTones(): Record<ToneName, Tone> {
  const { colors, isDark } = useTheme();
  return calendarTones(colors, isDark);
}
