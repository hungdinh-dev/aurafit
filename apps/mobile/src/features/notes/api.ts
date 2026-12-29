import { randomUUID } from 'expo-crypto';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isMissingBackend } from '@/features/account/errors';
import { useAuth } from '@/lib/auth';
import { assertSupabase, isSupabaseConfigured, supabase } from '@/lib/supabase';

import { NOTE_COLUMNS, newNotes, noteFromRow, rowOfNote, stableIds, updateOfNote, type Note, type NoteFields } from './rows';

/**
 * Notes (NOT-01): one list per account, shared by the card on Today, `/notes` and the calendar, so a
 * tick shows everywhere at once. Every change is optimistic; offline it waits and is sent later.
 */
export const noteKeys = {
  all: ['notes'] as const,
  list: (uid: string) => ['notes', 'list', uid] as const,
};

const idOf = stableIds(randomUUID);

/** Open notes first, then the last ones done: more than anybody keeps, and one PostgREST page. */
const MAX_NOTES = 1000;

export function useNotes() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: noteKeys.list(user?.id ?? 'anonymous'),
    enabled: !!user && isSupabaseConfigured,
    retry: (count, error) => count < 2 && !isMissingBackend(error),
    queryFn: async (): Promise<Note[]> => {
      assertSupabase();
      const { data, error } = await supabase
        .from('notes')
        .select(NOTE_COLUMNS)
        .eq('user_id', user!.id)
        .order('done_at', { ascending: false, nullsFirst: true })
        .order('created_at', { ascending: false })
        .limit(MAX_NOTES);
      if (error) throw error;
      return (data ?? []).map(noteFromRow);
    },
  });
  return {
    notes: query.data ?? [],
    /** Loaded at least once. */
    ready: query.data !== undefined,
    /** The server does not have notes yet: show nothing instead of an error. */
    missing: isMissingBackend(query.error),
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: () => void query.refetch(),
  };
}

function useNoteChange<V>(save: (input: V) => PromiseLike<{ error: unknown }>, change: (list: Note[], input: V) => Note[]) {
  const qc = useQueryClient();
  const { user } = useAuth();
  const key = noteKeys.list(user?.id ?? 'anonymous');
  /** Several changes can be on their way: only the last one reads the list again. */
  const isLast = () => qc.isMutating({ mutationKey: noteKeys.all }) === 1;
  return useMutation({
    mutationKey: noteKeys.all,
    // One after another, also after being offline: an undo must not overtake the delete before it.
    scope: { id: 'notes' },
    mutationFn: async (input: V) => {
      assertSupabase();
      if (!user) throw new Error('not_signed_in');
      const { error } = await save(input);
      if (error) throw error;
    },
    onMutate: async (input) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<Note[]>(key);
      qc.setQueryData<Note[]>(key, (list) => change(list ?? [], input));
      return { before };
    },
    onError: (_e, _input, ctx) => {
      if (isLast()) qc.setQueryData(key, ctx?.before);
    },
    onSettled: () => (isLast() ? qc.invalidateQueries({ queryKey: key }) : undefined),
  });
}

/**
 * Changes to notes. Each function shows the result right away and returns a promise that rejects when
 * the server refused (the list is then back as it was).
 */
export function useNoteActions() {
  // The id comes from the app: sending the same rows twice adds nothing.
  const insert = useNoteChange<Note[]>(
    (list) => supabase.from('notes').upsert(list.map(rowOfNote), { onConflict: 'id', ignoreDuplicates: true }),
    (list, added) => [...added, ...list.filter((n) => !added.some((a) => a.id === n.id))],
  );
  const update = useNoteChange<{ id: string; fields: NoteFields }>(
    ({ id, fields }) => supabase.from('notes').update(updateOfNote(fields)).eq('id', id),
    (list, { id, fields }) => list.map((n) => (n.id === id ? { ...n, ...fields } : n)),
  );
  const done = useNoteChange<{ id: string; doneAt: string | null }>(
    ({ id, doneAt }) => supabase.from('notes').update({ done_at: doneAt }).eq('id', id),
    (list, { id, doneAt }) => list.map((n) => (n.id === id ? { ...n, doneAt } : n)),
  );
  const remove = useNoteChange<string>(
    (id) => supabase.from('notes').delete().eq('id', id),
    (list, id) => list.filter((n) => n.id !== id),
  );
  return {
    /** Resolves to the new notes, e.g. to undo a pasted list. */
    add: async (list: readonly NoteFields[]): Promise<Note[]> => {
      const added = newNotes(list, new Date(), idOf);
      if (added.length > 0) await insert.mutateAsync(added);
      return added;
    },
    edit: (id: string, fields: NoteFields) => update.mutateAsync({ id, fields }),
    setDone: (id: string, isDone: boolean) => done.mutateAsync({ id, doneAt: isDone ? new Date().toISOString() : null }),
    remove: (id: string) => remove.mutateAsync(id),
    /** Puts a deleted note back as it was. */
    restore: (note: Note) => insert.mutateAsync([note]),
  };
}
