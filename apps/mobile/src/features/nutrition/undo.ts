import { create } from 'zustand';

/** How long a deletion / add can be undone (mockup 61: "Hoàn tác được trong 10 giây"). */
export const UNDO_MS = 10_000;

export type UndoToastData = {
  id: number;
  message: string;
  /** "Hoàn tác" – runs `onUndo`; the toast closes when it settles. */
  onUndo?: () => Promise<void> | void;
  /** Secondary link, e.g. "Xem" → My foods. */
  link?: { label: string; onPress: () => void };
  expiresAt: number;
};

type UndoStore = {
  toast: UndoToastData | null;
  show: (toast: Omit<UndoToastData, 'id' | 'expiresAt'> & { durationMs?: number }) => number;
  dismiss: (id?: number) => void;
};

let nextId = 1;

/**
 * One app-wide toast (zustand, so it survives navigation: delete a meal in its detail screen, go
 * back, and the Diary still offers "Hoàn tác" until the time runs out). Rendered by <UndoToast />.
 */
export const useUndoToast = create<UndoStore>((set, get) => ({
  toast: null,
  show: ({ durationMs = UNDO_MS, ...toast }) => {
    const id = nextId++;
    set({ toast: { ...toast, id, expiresAt: Date.now() + durationMs } });
    return id;
  },
  dismiss: (id) => {
    const current = get().toast;
    if (current && (id === undefined || current.id === id)) set({ toast: null });
  },
}));
