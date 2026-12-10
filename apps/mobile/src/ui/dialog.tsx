/**
 * Native dialogs: thin promise wrappers over `Alert.alert` / `ActionSheetIOS` (iOS looks unchanged).
 * The web build uses dialog.web.tsx instead (Metro picks it), see dialog.types.ts.
 */
import { ActionSheetIOS, Alert, Platform, type ActionSheetIOSOptions, type AlertButton } from 'react-native';

import type { ChooseOptions, ConfirmOptions, DialogApi, NotifyOptions } from './dialog.types';

/** Android alerts hold at most 3 buttons: 2 choices + cancel. */
export const ANDROID_MAX_CHOICES = 2;

function confirm({ title, message, confirmLabel, cancelLabel, destructive }: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
        { text: confirmLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

function choose<T>({ title, message, options, cancelLabel, presentation = 'actionSheet' }: ChooseOptions<T>): Promise<T | null> {
  return new Promise((resolve) => {
    const pick = (index: number) => {
      const option = options[index];
      resolve(option ? option.value : null);
    };

    if (Platform.OS === 'ios' && presentation === 'actionSheet') {
      const destructive = options.flatMap((o, i) => (o.destructive ? [i] : []));
      // Only set keys that are used, so the native call matches the previous hand-written ones.
      const sheet: ActionSheetIOSOptions = {
        ...(title !== undefined ? { title } : null),
        ...(message !== undefined ? { message } : null),
        options: [...options.map((o) => o.label), cancelLabel],
        cancelButtonIndex: options.length,
        ...(destructive.length > 0 ? { destructiveButtonIndex: destructive } : null),
      };
      ActionSheetIOS.showActionSheetWithOptions(sheet, pick);
      return;
    }

    const shown = Platform.OS === 'ios' ? options : options.slice(0, ANDROID_MAX_CHOICES);
    const buttons: AlertButton[] = shown.map((o, i) => ({
      text: o.label,
      ...(o.destructive ? { style: 'destructive' as const } : null),
      onPress: () => pick(i),
    }));
    buttons.push({ text: cancelLabel, style: 'cancel', onPress: () => resolve(null) });
    Alert.alert(title ?? '', message, buttons, { cancelable: true, onDismiss: () => resolve(null) });
  });
}

function notify({ title, message, okLabel = 'OK' }: NotifyOptions): Promise<void> {
  return new Promise((resolve) => {
    // Same as the system default button of `Alert.alert(title)`: one cancel-style "OK".
    Alert.alert(title, message, [{ text: okLabel, style: 'cancel', onPress: () => resolve() }], {
      cancelable: true,
      onDismiss: () => resolve(),
    });
  });
}

/**
 * `await dialog.confirm({ title, message, confirmLabel, cancelLabel, destructive })` → boolean
 * `await dialog.choose({ title, options: [{ label, value }], cancelLabel })` → value | null
 * `await dialog.notify({ title, message })`
 */
export const dialog: DialogApi = { confirm, choose, notify };

/** Draws web dialogs. Native dialogs are system UI, so nothing to render here. */
export function DialogHost(): null {
  return null;
}
