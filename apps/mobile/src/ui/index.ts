/**
 * AuraFit UI kit – HIG + Liquid Glass (docs/03-design/design-language.md).
 * Import from '@/ui' only; see apps/mobile/CONVENTIONS.md for props and rules.
 */
export * from './theme';
export { useTheme, resolveColor, type Theme, type SemanticColor } from './useTheme';
export { hasLiquidGlass } from './glass';
export { haptics } from './haptics';
export { Text, type TextProps } from './Text';
export { SymbolIcon, type SymbolProps, type SFSymbol } from './Symbol';
export { Screen, type ScreenProps } from './Screen';
export { EnterScrollView, EnterView, type EnterProps } from './ScreenEnter';
export { Card, type CardProps } from './Card';
export { GroupedList, ListRow, type GroupedListProps, type ListRowProps } from './GroupedList';
export { LIST_ICON_GAP, LIST_ICON_INSET, LIST_ICON_SIZE, listIconColor, type ListIconTone } from './GroupedList';
export { LineIcon, hasLineIcon, type LineIconProps, type LineIconVariant } from './icons/LineIcon';
export { Button, type ButtonProps, type ButtonVariant, type ButtonSize } from './Button';
export { GlassButton, GlassSurface, type GlassButtonProps, type GlassSurfaceProps } from './GlassButton';
export { ProgressRing, type ProgressRingProps } from './ProgressRing';
export { ProgressBar, type ProgressBarProps } from './ProgressBar';
export {
  Skeleton,
  SkeletonCard,
  SkeletonGroup,
  SkeletonRows,
  SkeletonText,
  type SkeletonCardProps,
  type SkeletonProps,
  type SkeletonRowsProps,
  type SkeletonTextProps,
} from './Skeleton';
export { FadeIn, type FadeInProps } from './FadeIn';
export { useReducedMotion } from './reducedMotion';
export { RollingNumber, type RollingNumberProps } from './RollingNumber';
export { GrowIn, type GrowInProps } from './GrowIn';
export { DrawLine, type DrawLineProps } from './DrawLine';
export { type DrawPoint, polylineLength, polylinePoints } from './drawPath';
export { PressScale, type PressScaleProps } from './PressScale';
export { BottomSheet, type BottomSheetProps } from './BottomSheet';
export { Popover, type PopoverProps } from './Popover';
export {
  staggerDelay,
  STAGGER_STEP_MS,
  ROLL_DURATION_MS,
  GROW_DURATION_MS,
  DRAW_DURATION_MS,
  SHEET_OPEN_MS,
  SHEET_CLOSE_MS,
} from './motionTokens';
export { Stepper, type StepperProps } from './Stepper';
export { RangeSlider, type RangeSliderProps } from './RangeSlider';
export {
  WheelPicker,
  TimeWheel,
  DurationWheel,
  type WheelPickerProps,
  type WheelColumn,
  type TimeWheelProps,
  type DurationWheelProps,
} from './WheelPicker';
export { RulerPicker, type RulerPickerProps, type RulerMark } from './RulerPicker';
export { RepStrip, type RepStripProps } from './RepStrip';
export { formatMinSec } from './pickerMath';
export { SegmentedControl, type SegmentedControlProps, type SegmentOption } from './SegmentedControl';
export { Chip, type ChipProps } from './Chip';
export { TextField, type TextFieldProps } from './TextField';
export { sheetOptions, SheetContent, type SheetOptionsInput, type SheetContentProps } from './Sheet';
export { dialog, DialogHost } from './dialog';
export { GestureRoot, type GestureRootProps } from './GestureRoot';
export { SwipeRow, type SwipeRowProps } from './SwipeRow';
export { DragList, type DragListProps, type DragListItemInfo } from './DragList';
export type { DialogApi, ConfirmOptions, ChooseOptions, ChoiceOption, NotifyOptions } from './dialog.types';
