/**
 * Platform-neutral state for the web dialogs (dialog.web.tsx): what to draw and a FIFO queue,
 * so two dialogs opened back-to-back are shown one after the other. No React, no DOM.
 */
import type { ChooseOptions, ConfirmOptions, NotifyOptions } from './dialog.types';

export type DialogAction = {
  label: string;
  /** Second, smaller line. */
  detail?: string;
  destructive?: boolean;
  /** Semibold label (the confirm action of `confirm`). */
  emphasized?: boolean;
};

export type DialogSpec = {
  /** `alertdialog` interrupts (confirmations, errors); `dialog` is a plain choice list. */
  role: 'dialog' | 'alertdialog';
  title?: string;
  message?: string;
  actions: readonly DialogAction[];
  /** Always present; Esc and a backdrop click pick it too. */
  cancelLabel: string;
  /** Button focused on open: the safe choice when something destructive is offered. */
  initialFocus: 'cancel' | 'firstAction';
};

/** Index of the pressed action, or `null` for cancel / Esc / backdrop. */
export type DialogResult = number | null;

export type PendingDialog = DialogSpec & {
  id: number;
  settle: (result: DialogResult) => void;
};

export function confirmSpec({ title, message, confirmLabel, cancelLabel, destructive }: ConfirmOptions): DialogSpec {
  return {
    role: 'alertdialog',
    title,
    message,
    actions: [{ label: confirmLabel, destructive: !!destructive, emphasized: true }],
    cancelLabel,
    initialFocus: destructive ? 'cancel' : 'firstAction',
  };
}

export function chooseSpec<T>({ title, message, options, cancelLabel, presentation }: ChooseOptions<T>): DialogSpec {
  const anyDestructive = options.some((o) => o.destructive);
  return {
    role: presentation === 'alert' ? 'alertdialog' : 'dialog',
    title,
    message,
    actions: options.map((o) => ({ label: o.label, detail: o.detail, destructive: !!o.destructive })),
    cancelLabel,
    initialFocus: anyDestructive || options.length === 0 ? 'cancel' : 'firstAction',
  };
}

export function notifySpec({ title, message, okLabel = 'OK' }: NotifyOptions): DialogSpec {
  return { role: 'alertdialog', title, message, actions: [], cancelLabel: okLabel, initialFocus: 'cancel' };
}

/** Maps a `choose` result index back to the option value. */
export function choiceValue<T>(options: ChooseOptions<T>['options'], result: DialogResult): T | null {
  if (result == null) return null;
  const option = options[result];
  return option ? option.value : null;
}

export function createDialogQueue() {
  let queue: readonly PendingDialog[] = [];
  let nextId = 1;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((listener) => listener());

  return {
    open(spec: DialogSpec): Promise<DialogResult> {
      return new Promise((resolve) => {
        const id = nextId++;
        const settle = (result: DialogResult) => {
          if (!queue.some((d) => d.id === id)) return; // already settled
          queue = queue.filter((d) => d.id !== id);
          emit();
          resolve(result);
        };
        queue = [...queue, { ...spec, id, settle }];
        emit();
      });
    },
    /** The dialog on screen (head of the queue). Stable reference until the queue changes. */
    current(): PendingDialog | null {
      return queue[0] ?? null;
    },
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** True while a `<DialogHost />` is mounted and listening. */
    hasHost(): boolean {
      return listeners.size > 0;
    },
  };
}

export type DialogQueue = ReturnType<typeof createDialogQueue>;
