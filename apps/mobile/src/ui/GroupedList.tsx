import { Children, Fragment, isValidElement } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityActionEvent,
  type AccessibilityActionInfo,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { haptics } from './haptics';
import { LineIcon } from './icons/LineIcon';
import { SymbolIcon, type SFSymbol } from './Symbol';
import { Text } from './Text';
import { MIN_TOUCH, radii, spacing, type ThemeColors } from './theme';
import { useTheme } from './useTheme';

export type GroupedListProps = {
  /** Section header (already translated). */
  header?: string;
  /** Section footer / explanation (already translated). */
  footer?: string;
  /** Rows straight on the page, without the card: text lines up with the 16-pt screen gutter. */
  plain?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/** Row icon (UI-01 "Icon sạch"): a 24-pt line glyph, no tile behind it. */
export const LIST_ICON_SIZE = 24;
/** Space between the row icon and the title. */
export const LIST_ICON_GAP = 14;
/** Separator inset of rows with an icon, so the hairline starts under the title: 16 + 24 + 14 = 54. */
export const LIST_ICON_INSET = spacing.lg + LIST_ICON_SIZE + LIST_ICON_GAP;

/** iOS inset-grouped list section. Children are usually `<ListRow>`; hairline separators are inserted. */
export function GroupedList({ header, footer, plain, children, style }: GroupedListProps) {
  const { colors } = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.section, style]}>
      {header ? (
        <Text variant="footnote" color="secondary" style={styles.caption} accessibilityRole="header">
          {header}
        </Text>
      ) : null}
      <View style={plain ? styles.plain : [styles.group, { backgroundColor: colors.surface }]}>
        {rows.map((row, i) => {
          const hasIcon = !!(row.props as Partial<ListRowProps>).icon;
          return (
            <Fragment key={row.key ?? i}>
              {i > 0 ? (
                <View
                  style={{
                    height: StyleSheet.hairlineWidth,
                    backgroundColor: colors.separator,
                    marginLeft: hasIcon ? LIST_ICON_INSET : spacing.lg,
                    marginRight: plain ? spacing.lg : 0,
                  }}
                />
              ) : null}
              {row}
            </Fragment>
          );
        })}
      </View>
      {footer ? (
        <Text variant="footnote" color="secondary" style={styles.caption}>
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * Meaningful icon colours (UI-01 FR-5) – everything else uses the label colour.
 * `danger` destructive actions · `warning` needs attention · `streak` streak (orange) ·
 * `shield` streak shields (blue) · `tint` done / the user's own progress (mint).
 */
export type ListIconTone = 'danger' | 'warning' | 'streak' | 'shield' | 'tint';

/**
 * Colour of a row icon: label by default, a semantic colour for a tone. Every result is a text
 * token (≥ 4.5:1 on `surface`, light and dark, Increase Contrast too), so icons clear 3:1.
 */
export function listIconColor(colors: ThemeColors, tone?: ListIconTone): string {
  switch (tone) {
    case 'danger':
      return colors.destructive;
    case 'warning':
      return colors.warning;
    case 'streak':
      return colors.streak;
    case 'shield':
      return colors.shield;
    case 'tint':
      return colors.tintText;
    default:
      return colors.label;
  }
}

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Most lines the subtitle may take (default 2). */
  subtitleLines?: number;
  /** Longest title before it is cut (default 2 lines). */
  titleLines?: number;
  /** Right-aligned secondary value, e.g. "1,2 / 2,6 L". */
  value?: string;
  /** `tint` = the value is something to do now (bold accent text). Default `secondary`. */
  valueTone?: 'secondary' | 'tint';
  /**
   * Leading icon: SF Symbol name, drawn as a 24-pt line glyph in the label colour (no tile).
   * `.fill` names are fine – the line set draws their outline.
   */
  icon?: SFSymbol;
  /**
   * @deprecated UI-01 "Icon sạch": icons no longer sit on a coloured tile, so this is ignored.
   * Use `iconTone` when the colour carries meaning (danger, warning, streak, shield, done).
   */
  iconColor?: string;
  /** Semantic icon colour; default = label colour. `destructive` rows use `danger` automatically. */
  iconTone?: ListIconTone;
  /**
   * A data colour that must match a chart or legend (e.g. recovery band dots next to the muscle map).
   * Wins over `iconTone`. Not for decoration.
   */
  iconDataColor?: string;
  /** Custom right element (Switch, Button, Stepper…). */
  trailing?: React.ReactNode;
  /** Show a chevron (defaults to true when `onPress` is set and there is no `trailing`). */
  chevron?: boolean;
  onPress?: () => void;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  /** VoiceOver / TalkBack actions of a pressable row, e.g. the delete behind a `SwipeRow`. */
  accessibilityActions?: readonly AccessibilityActionInfo[];
  onAccessibilityAction?: (event: AccessibilityActionEvent) => void;
  testID?: string;
};

/** A row inside `<GroupedList>` (≥ 52 pt, 60 with subtitle). */
export function ListRow({
  title,
  subtitle,
  subtitleLines = 2,
  titleLines = 2,
  value,
  valueTone = 'secondary',
  icon,
  iconTone,
  iconDataColor,
  trailing,
  chevron,
  onPress,
  destructive,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  accessibilityActions,
  onAccessibilityAction,
  testID,
}: ListRowProps) {
  const { colors } = useTheme();
  const showChevron = chevron ?? (!!onPress && !trailing);

  const content = (
    <View style={[styles.row, { minHeight: subtitle ? 60 : MIN_TOUCH + 8 }]}>
      {icon ? (
        <LineIcon
          name={icon}
          size={LIST_ICON_SIZE}
          color={iconDataColor ?? listIconColor(colors, destructive ? 'danger' : iconTone)}
          style={styles.icon}
        />
      ) : null}
      <View style={styles.texts}>
        <Text variant="body" color={destructive ? 'destructive' : 'label'} numberOfLines={titleLines}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="footnote" color="secondary" numberOfLines={subtitleLines}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="subheadline" color={valueTone} weight={valueTone === 'tint' ? '600' : undefined} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing}
      {showChevron ? <SymbolIcon name="chevron.right" size={13} color="tertiary" weight="semibold" /> : null}
    </View>
  );

  if (!onPress) {
    return (
      <View testID={testID} accessible={!trailing} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [title, value].filter(Boolean).join(', ')}
      accessibilityHint={accessibilityHint}
      accessibilityActions={accessibilityActions}
      onAccessibilityAction={onAccessibilityAction}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        haptics.selection();
        onPress();
      }}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.surfaceNested : 'transparent',
        opacity: disabled ? 0.4 : 1,
      })}>
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  caption: { paddingHorizontal: spacing.lg },
  group: { borderRadius: radii.group, overflow: 'hidden' },
  plain: { marginHorizontal: -spacing.gutter },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  // The row gap is 12; the icon adds 2 so the title starts 14 pt after it.
  icon: { marginRight: LIST_ICON_GAP - spacing.md },
  texts: { flex: 1, gap: 2 },
});
