import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, type TextInput } from 'react-native';

import { useUndoToast } from '@/features/nutrition/undo';
import { dialog } from '@/ui';

import { useNoteActions } from './api';
import { EMPTY_LINE, NO_SKIP, cleared, isCut, putBack, readNotes, withUnsaved } from './line';
import { readNow, type NoteNow } from './now';
import type { Note, NoteFields } from './rows';
import { attempt } from './useNoteChanges';
import { usePushHint } from './usePushHint';

/** How long the empty field says that the line before was added. */
const ADDED_MS = 4000;

/** With the keyboard up, the toast with "Hoàn tác" is behind it. */
const hasScreenKeyboard = () => Platform.OS !== 'web' || window.matchMedia('(pointer: coarse)').matches;

export type NoteLine = ReturnType<typeof useNoteLine>['line'];
export type NoteFieldRef = ReturnType<typeof useNoteLine>['input'];

/** The line being typed (boards GC1, GC3): what it says so far, adding it, and keeping it when the server refused. */
export function useNoteLine({ now, onAdd, onSeeAll }: {
  now: NoteNow;
  /** Gets the moment (ms) at which notes are added. */
  onAdd?: (at: number) => void;
  /** Offered after a pasted list, where the whole list is on another page. */
  onSeeAll?: () => void;
}) {
  const { t } = useTranslation(['notes', 'common']);
  const { add, remove } = useNoteActions();
  const push = usePushHint();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [line, setLine] = useState(EMPTY_LINE);
  const [added, setAdded] = useState<{ title: string } | null>(null);

  const isInView = useRef(true);
  useFocusEffect(
    useCallback(() => {
      isInView.current = true;
      return () => {
        isInView.current = false;
      };
    }, []),
  );
  useEffect(() => {
    if (!added) return;
    const timer = setTimeout(() => setAdded(null), ADDED_MS);
    return () => clearTimeout(timer);
  }, [added]);

  const announce = (list: readonly NoteFields[]) => {
    onAdd?.(Date.now());
    if (list.some((n) => n.remindBeforeMin !== null)) void push.offer();
  };
  /** Here the line under the field says that it failed; on another page only a question can. */
  const askAgain = async (list: readonly NoteFields[]) =>
    !isInView.current &&
    (await dialog.confirm({
      title: list.length === 1 ? t('change.saveFailed') : t('input.unsavedMany', { count: list.length }),
      message: list.length === 1 ? t('change.retry', { title: list[0]!.title }) : t('change.retryMany'),
      confirmLabel: t('common:actions.retry'),
      cancelLabel: t('change.later'),
    }));
  const keep = (list: readonly NoteFields[]) => setLine((l) => withUnsaved(l, list));
  const send = (list: readonly NoteFields[], onFail: () => void) => {
    announce(list);
    void attempt(() => add(list), () => askAgain(list)).then((isSaved) => {
      if (!isSaved) onFail();
    });
  };

  const submit = () => {
    const [note] = readNotes(line.text, readNow(), line.skip);
    if (!note) {
      input.current?.focus();
      return;
    }
    setLine(cleared);
    setAdded({ title: note.title });
    send([note], () => {
      setAdded(null);
      setLine((l) => putBack(l, line, note));
    });
  };

  /** One note per line of a pasted list, and one undo for all of them. */
  const addAll = (pasted: string) => {
    const list = readNotes(pasted, readNow());
    if (list.length === 0) return;
    setLine(cleared);
    announce(list);
    let saving: Promise<readonly Note[]> = Promise.resolve([]);
    let isUndone = false;
    const toasts = useUndoToast.getState();
    const toast = toasts.show({
      message: t(isCut(pasted, list.length) ? 'input.pastedFirst' : 'input.pasted', { count: list.length }),
      onUndo: async () => {
        isUndone = true;
        await Promise.all((await saving).map((note) => remove(note.id)));
      },
      link: onSeeAll && { label: t('input.see'), onPress: onSeeAll },
    });
    if (hasScreenKeyboard()) input.current?.blur();
    const change = () => {
      saving = add(list);
      return saving;
    };
    void attempt(change, () => askAgain(list)).then((isSaved) => {
      if (isSaved) return;
      toasts.dismiss(toast);
      if (!isUndone) keep(list);
    });
  };

  return {
    input,
    line: {
      text: line.text,
      /** What Enter would add; null = nothing typed. */
      note: readNotes(line.text, now, line.skip)[0] ?? null,
      isBack: line.isBack,
      unsaved: line.unsaved,
      added,
      push,
      type: (text: string) => {
        // Android lets the line breaks of a paste through.
        if (/[\r\n]/.test(text)) addAll(text);
        else setLine((l) => ({ ...l, text, skip: text.trim() ? l.skip : NO_SKIP, isBack: false }));
      },
      fill: (text: string) => {
        setLine((l) => ({ ...cleared(l), text }));
        input.current?.focus();
      },
      /** × on a chip: that part stays plain words until the line is added or emptied. */
      drop: (part: 'date' | 'time') => setLine((l) => ({ ...l, skip: { ...l.skip, [part]: true } })),
      submit,
      addAll,
      /** The line, finished in the sheet. */
      addFromSheet: (note: NoteFields) => {
        setLine(cleared);
        setAdded({ title: note.title });
        send([note], () => {
          setAdded(null);
          keep([note]);
        });
      },
      retry: () => {
        setLine((l) => ({ ...l, unsaved: [] }));
        send(line.unsaved, () => keep(line.unsaved));
      },
    },
  };
}
