import { ActionSheetIOS, Alert, Platform, type AlertButton, type AlertOptions } from 'react-native';

import { ANDROID_MAX_CHOICES, dialog } from '../dialog';
import { choiceValue, chooseSpec, confirmSpec, createDialogQueue, notifySpec } from '../dialogQueue';

type AlertCall = [string | null | undefined, string | null | undefined, AlertButton[] | undefined, AlertOptions | undefined];

const alertSpy = () => jest.spyOn(Alert, 'alert').mockImplementation(() => {});
const lastAlert = (spy: jest.SpyInstance) => spy.mock.calls.at(-1) as AlertCall;
const press = (buttons: AlertButton[] | undefined, text: string) => buttons?.find((b) => b.text === text)?.onPress?.();

afterEach(() => {
  jest.restoreAllMocks();
});

describe('dialog.confirm (native)', () => {
  it('shows cancel + destructive action like the old Alert.alert calls and resolves true on confirm', async () => {
    const spy = alertSpy();
    const result = dialog.confirm({
      title: 'Delete meal?',
      message: 'Cannot be undone.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      destructive: true,
    });
    const [title, message, buttons] = lastAlert(spy);
    expect(title).toBe('Delete meal?');
    expect(message).toBe('Cannot be undone.');
    expect(buttons?.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    press(buttons, 'Delete');
    await expect(result).resolves.toBe(true);
  });

  it('resolves false on cancel and on Android back-dismiss', async () => {
    const spy = alertSpy();
    const cancelled = dialog.confirm({ title: 'T', confirmLabel: 'OK', cancelLabel: 'Cancel' });
    const first = lastAlert(spy);
    expect(first[2]?.[1]?.style).toBe('default');
    press(first[2], 'Cancel');
    await expect(cancelled).resolves.toBe(false);

    const dismissed = dialog.confirm({ title: 'T', confirmLabel: 'OK', cancelLabel: 'Cancel' });
    lastAlert(spy)[3]?.onDismiss?.();
    await expect(dismissed).resolves.toBe(false);
  });
});

describe('dialog.choose (native)', () => {
  const portions = [0.5, 1, 1.5, 2].map((p) => ({ label: `×${p}`, value: p }));

  it('iOS action sheet: same options object as the old ActionSheetIOS call, index → value', async () => {
    const spy = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
    const result = dialog.choose({ title: 'Portion', options: portions, cancelLabel: 'Cancel' });
    const [options, callback] = spy.mock.calls[0]!;
    expect(options).toEqual({ title: 'Portion', options: ['×0.5', '×1', '×1.5', '×2', 'Cancel'], cancelButtonIndex: 4 });
    expect(Object.keys(options)).not.toContain('message');
    expect(Object.keys(options)).not.toContain('destructiveButtonIndex');
    callback(2);
    await expect(result).resolves.toBe(1.5);
  });

  it('iOS action sheet: cancel index → null, destructive indices are passed', async () => {
    const spy = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions').mockImplementation(() => {});
    const result = dialog.choose({
      options: [
        { label: 'Keep', value: 'keep' },
        { label: 'Remove', value: 'remove', destructive: true },
      ],
      cancelLabel: 'Cancel',
    });
    const [options, callback] = spy.mock.calls[0]!;
    expect(options.destructiveButtonIndex).toEqual([1]);
    callback(2);
    await expect(result).resolves.toBeNull();
  });

  it('presentation "alert" on iOS: Alert.alert with every option then cancel', async () => {
    const spy = alertSpy();
    const result = dialog.choose({
      presentation: 'alert',
      title: 'Finish workout?',
      message: '3/5 sets',
      options: [
        { label: 'Cancel session', value: 'cancelled' as const, destructive: true },
        { label: 'Finish', value: 'completed' as const },
      ],
      cancelLabel: 'Cancel',
    });
    const [title, message, buttons] = lastAlert(spy);
    expect([title, message]).toEqual(['Finish workout?', '3/5 sets']);
    expect(buttons?.map((b) => [b.text, b.style])).toEqual([
      ['Cancel session', 'destructive'],
      ['Finish', undefined],
      ['Cancel', 'cancel'],
    ]);
    press(buttons, 'Finish');
    await expect(result).resolves.toBe('completed');
  });

  it('Android: Alert with at most 2 options + cancel, dismiss → null', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    const spy = alertSpy();
    const sheet = jest.spyOn(ActionSheetIOS, 'showActionSheetWithOptions');
    const result = dialog.choose({ title: 'Portion', options: portions, cancelLabel: 'Cancel' });
    expect(sheet).not.toHaveBeenCalled();
    const [, , buttons, options] = lastAlert(spy);
    expect(buttons?.map((b) => b.text)).toEqual(['×0.5', '×1', 'Cancel']);
    expect(buttons).toHaveLength(ANDROID_MAX_CHOICES + 1);
    options?.onDismiss?.();
    await expect(result).resolves.toBeNull();
  });
});

describe('dialog.notify (native)', () => {
  it('one cancel-style OK button (like Alert.alert(title)) and resolves when pressed', async () => {
    const spy = alertSpy();
    let done = false;
    const result = dialog.notify({ title: 'Could not save' }).then(() => {
      done = true;
    });
    const [title, message, buttons] = lastAlert(spy);
    expect([title, message]).toEqual(['Could not save', undefined]);
    expect(buttons?.map((b) => [b.text, b.style])).toEqual([['OK', 'cancel']]);
    expect(done).toBe(false);
    press(buttons, 'OK');
    await result;
    expect(done).toBe(true);
  });
});

describe('web dialog specs', () => {
  it('destructive confirm is an alertdialog that focuses cancel first', () => {
    expect(confirmSpec({ title: 'T', confirmLabel: 'Delete', cancelLabel: 'Cancel', destructive: true })).toEqual({
      role: 'alertdialog',
      title: 'T',
      message: undefined,
      actions: [{ label: 'Delete', destructive: true, emphasized: true }],
      cancelLabel: 'Cancel',
      initialFocus: 'cancel',
    });
    expect(confirmSpec({ title: 'T', confirmLabel: 'Go', cancelLabel: 'Cancel' }).initialFocus).toBe('firstAction');
  });

  it('choose: role follows presentation, cancel focused when an option is destructive', () => {
    const plain = chooseSpec({ title: 'T', options: [{ label: 'A', value: 1 }], cancelLabel: 'C' });
    expect([plain.role, plain.initialFocus]).toEqual(['dialog', 'firstAction']);
    const risky = chooseSpec({
      presentation: 'alert',
      options: [{ label: 'Drop', value: 1, destructive: true }],
      cancelLabel: 'C',
    });
    expect([risky.role, risky.initialFocus]).toEqual(['alertdialog', 'cancel']);
    expect(notifySpec({ title: 'Oops' })).toMatchObject({ actions: [], cancelLabel: 'OK', role: 'alertdialog' });
  });

  it('choiceValue maps indexes (including falsy values) and cancel', () => {
    const options = [
      { label: 'zero', value: 0 },
      { label: 'one', value: 1 },
    ];
    expect(choiceValue(options, 0)).toBe(0);
    expect(choiceValue(options, 1)).toBe(1);
    expect(choiceValue(options, null)).toBeNull();
    expect(choiceValue(options, 5)).toBeNull();
  });
});

describe('createDialogQueue', () => {
  it('shows dialogs one at a time (FIFO) and settles each once', async () => {
    const queue = createDialogQueue();
    const seen: (string | undefined)[] = [];
    const unsubscribe = queue.subscribe(() => seen.push(queue.current()?.title));
    expect(queue.hasHost()).toBe(true);

    const first = queue.open(notifySpec({ title: 'first' }));
    const second = queue.open(confirmSpec({ title: 'second', confirmLabel: 'Yes', cancelLabel: 'No' }));
    const head = queue.current();
    expect(head?.title).toBe('first');
    expect(queue.current()).toBe(head); // stable snapshot for useSyncExternalStore

    head?.settle(null);
    head?.settle(0); // ignored: already settled
    await expect(first).resolves.toBeNull();
    expect(queue.current()?.title).toBe('second');

    queue.current()?.settle(0);
    await expect(second).resolves.toBe(0);
    expect(queue.current()).toBeNull();
    expect(seen).toEqual(['first', 'first', 'second', undefined]);

    unsubscribe();
    expect(queue.hasHost()).toBe(false);
  });
});
