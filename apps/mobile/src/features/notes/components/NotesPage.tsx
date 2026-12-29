import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { UndoToast } from '@/features/nutrition/components/UndoToast';
import { EmptyCard, PushedHeader } from '@/features/workout/components/common';
import { useAuth } from '@/lib/auth';
import { Button, Screen, Text, spacing, useTheme } from '@/ui';

import { noteKeys, useNotes } from '../api';
import { NEW_VISIT, pageView } from '../groups';
import { useNoteNow } from '../now';
import type { Note } from '../rows';
import { useNoteChanges } from '../useNoteChanges';
import { useNoteLine } from '../useNoteLine';

import { DoneNotes, OpenNotes, type RowActions } from './NoteGroups';
import { NoteInput } from './NoteInput';
import { NoteSheet, type NoteSheetTarget } from './NoteSheet';
import { EmptyNotes, NotesError, NotesSkeleton } from './NotesStates';

/** "Ghi chú": every note by day (NOT-01, board GC3). */
export function NotesPage() {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { notes, ready, missing, isLoading, isError, refetch } = useNotes();
  const [isPulling, setIsPulling] = useState(false);
  const refresh = () => {
    setIsPulling(true);
    void queryClient.refetchQueries({ queryKey: noteKeys.all }).finally(() => setIsPulling(false));
  };
  return (
    <View style={styles.fill}>
      <PushedHeader
        headerRight={() => (
          <Button title={t('calendar')} symbol="calendar" variant="plain" size="medium" onPress={() => router.push('/calendar' as Href)} />
        )}
      />
      <Screen
        title={t('title')}
        // Clears the toast with "Hoàn tác".
        bottomInset={spacing.xxxl + spacing.xl}
        scrollProps={ready ? { refreshControl: <RefreshControl refreshing={isPulling} onRefresh={refresh} tintColor={colors.tint} /> } : undefined}>
        {!user ? (
          <EmptyCard symbol="note.text" body={t('page.guest')} />
        ) : missing ? (
          <EmptyCard symbol="note.text" body={t('page.missing')} />
        ) : ready ? (
          <NoteBoard list={notes} isStale={isError} onRetry={refetch} />
        ) : isLoading ? (
          <NotesSkeleton />
        ) : (
          <NotesError onRetry={refetch} />
        )}
      </Screen>
      <UndoToast />
    </View>
  );
}

function NoteBoard({ list, isStale, onRetry }: { list: readonly Note[]; isStale: boolean; onRetry: () => void }) {
  const { t } = useTranslation('notes');
  const now = useNoteNow();
  const { line, input } = useNoteLine({ now });
  const { setDone, remove } = useNoteChanges();
  const [ticked, setTicked] = useState(NEW_VISIT.ticked);
  const [openId, setOpenId] = useState<string | null>(null);
  const [target, setTarget] = useState<NoteSheetTarget | null>(null);
  // Leaving the page ends the visit: next time the ticked rows are under "Đã xong".
  useFocusEffect(useCallback(() => () => setTicked(NEW_VISIT.ticked), []));

  const { groups, done, doneCount } = pageView(list, now, ticked);
  const actions: RowActions = {
    onToggle: (note) => {
      const isDone = note.doneAt === null;
      if (isDone) setTicked((ids) => new Set(ids).add(note.id));
      setDone(note, isDone);
    },
    onOpen: (note) => setTarget({ kind: 'edit', note }),
    onDelete: (note) => {
      setOpenId(null);
      remove(note);
    },
  };
  const rows = { ...actions, now, openId, setOpenId };
  return (
    <View style={styles.board}>
      <NoteInput input={input} line={line} now={now} place="page" />
      {isStale ? <StaleNotice onRetry={onRetry} /> : null}
      {list.length === 0 ? <EmptyNotes onTry={line.fill} /> : null}
      {groups.map(({ key, notes }) => (
        <OpenNotes key={key} group={key} notes={notes} {...rows} />
      ))}
      {list.length > 0 ? (
        <View style={styles.end}>
          {doneCount > 0 ? <DoneNotes notes={done} count={doneCount} {...rows} /> : null}
          <Text variant="footnote" color="secondary" style={styles.hint}>
            {t('page.hint')}
          </Text>
        </View>
      ) : null}
      <NoteSheet target={target} onClose={() => setTarget(null)} />
    </View>
  );
}

function StaleNotice({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['notes', 'common']);
  const isFetching = useIsFetching({ queryKey: noteKeys.all }) > 0;
  return (
    <View role="status" style={styles.stale}>
      <Text variant="footnote" color="secondary" style={styles.staleText}>
        {t('page.stale')}
      </Text>
      <Button title={t('common:actions.retry')} variant="plain" size="medium" loading={isFetching} onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  board: { gap: 20 },
  end: { gap: spacing.md },
  hint: { marginHorizontal: spacing.xs },
  stale: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.xs },
  staleText: { flex: 1, minWidth: 0 },
});
