/**
 * Promise-based dialogs (`dialog` from '@/ui').
 * Native (dialog.ts): `Alert.alert` / `ActionSheetIOS`. Web (dialog.web.tsx): a drawn, accessible sheet
 * rendered by `<DialogHost />` (mounted once in app/_layout.tsx) – React Native Web ignores `Alert.alert`.
 * Every label is already translated (`t()`), like the rest of the UI kit.
 */

export type ConfirmOptions = {
  title: string;
  message?: string;
  /** Label of the action button (e.g. `t('common:actions.delete')`). */
  confirmLabel: string;
  cancelLabel: string;
  /** Red action button; on web the cancel button gets the initial focus. */
  destructive?: boolean;
};

export type ChoiceOption<T> = {
  label: string;
  /** Second line under the label (web; the native system buttons have one line). */
  detail?: string;
  value: T;
  destructive?: boolean;
};

export type ChooseOptions<T> = {
  title?: string;
  message?: string;
  options: readonly ChoiceOption<T>[];
  cancelLabel: string;
  /**
   * iOS look: `actionSheet` (default, `ActionSheetIOS`) or `alert` (`Alert.alert` with stacked buttons).
   * On web `alert` renders as an `alertdialog`. Android always uses an Alert with at most 2 options.
   */
  presentation?: 'actionSheet' | 'alert';
};

export type NotifyOptions = {
  title: string;
  message?: string;
  /** Dismiss button label (default 'OK', same as the iOS system alert). */
  okLabel?: string;
};

export type DialogApi = {
  /** Resolves `true` when the action button is pressed, `false` on cancel / dismiss. */
  confirm(options: ConfirmOptions): Promise<boolean>;
  /** Resolves the chosen option's `value`, or `null` on cancel / dismiss. */
  choose<T>(options: ChooseOptions<T>): Promise<T | null>;
  /** One-button notice (errors, info). Resolves when dismissed. */
  notify(options: NotifyOptions): Promise<void>;
};
