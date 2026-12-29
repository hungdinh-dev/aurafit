import { useTranslation } from 'react-i18next';

import { useUndoToast } from '@/features/nutrition/undo';
import { dialog, haptics } from '@/ui';

import { useNoteActions } from './api';
import type { Note, NoteFields } from './rows';

/** Runs `change` until the server takes it or `askAgain` says no. Resolves to whether it was taken. */
export async function attempt(change: () => Promise<unknown>, askAgain: () => Promise<boolean>): Promise<boolean> {
  for (;;) {
    try {
      await change();
      return true;
    } catch {
      haptics.error();
      if (!(await askAgain())) return false;
    }
  }
}

/**
 * Changes to notes with what goes around them: undo after a delete, and a question when the server
 * refused. From a sheet, call them once it has closed: toast and question would show under it.
 */
export function useNoteChanges() {
  const { t } = useTranslation(['notes', 'common']);
  const { add, edit, setDone, remove, restore } = useNoteActions();

  const askAgain = (key: 'saveFailed' | 'deleteFailed', title: string) =>
    dialog.confirm({
      title: t(`change.${key}`),
      message: t('change.retry', { title }),
      confirmLabel: t('common:actions.retry'),
      cancelLabel: t('change.later'),
    });
  const save = (change: () => Promise<unknown>, title: string) => void attempt(change, () => askAgain('saveFailed', title));

  return {
    add: (fields: NoteFields) => save(() => add([fields]), fields.title),
    edit: (note: Note, fields: NoteFields) => save(() => edit(note.id, fields), fields.title),
    setDone: (note: Note, isDone: boolean) => save(() => setDone(note.id, isDone), note.title),
    remove: (note: Note) => {
      const toasts = useUndoToast.getState();
      let toast = 0;
      let isUndone = false;
      const onUndo = () => {
        isUndone = true;
        save(() => restore(note), note.title);
      };
      const change = () => {
        toast = toasts.show({ message: t('change.deleted'), onUndo });
        return remove(note.id);
      };
      void attempt(change, async () => {
        toasts.dismiss(toast);
        return !isUndone && (await askAgain('deleteFailed', note.title));
      });
    },
  };
}
