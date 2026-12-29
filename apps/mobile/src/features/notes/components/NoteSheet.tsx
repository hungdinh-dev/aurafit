import type { Note, NoteFields } from '../rows';
import { useNoteChanges } from '../useNoteChanges';

import { NoteEditor } from './NoteEditor';

/** What the sheet edits: a saved note, or a new one with what is known already (a tapped hour, a typed line). */
export type NoteSheetTarget = { kind: 'edit'; note: Note } | { kind: 'new'; fields: Partial<NoteFields> };

/** Add or change one note (NOT-01, board GC2). `null` = closed. The page shows `<UndoToast />` for "Xoá". */
export function NoteSheet({ target, onClose }: { target: NoteSheetTarget | null; onClose: () => void }) {
  const { add } = useNoteChanges();
  return <NoteEditor target={target} onClose={onClose} onAdd={add} />;
}
