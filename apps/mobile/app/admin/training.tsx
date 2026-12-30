import { workout } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl } from 'react-native';

import {
  adminErrorKey,
  canEditConfig,
  canPublishConfig,
  useAdminConfig,
  useDiscardDraft,
  usePublishConfig,
  useRollbackConfig,
  useSaveDraft,
  type ConfigHistoryEntry,
} from '@/features/admin/api';
import {
  AccessState,
  AdminSection,
  HistoryList,
  LiveStatus,
  Notice,
  adminContentStyle,
  useAdminAccess,
} from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { ConfirmedNotice, ReauthStep } from '@/features/admin/components/ReauthStep';
import { TrainingControls, TrainingPushPreview, TrainingTry } from '@/features/admin/components/training';
import { AdminWidePage, WideColumns } from '@/features/admin/components/wide';
import { REAUTH_WINDOW_MINUTES, loadReturnedWork, trainingReturnSchema } from '@/features/admin/reauth';
import { countTrainingChanges, describeRollbacks, noteRoom, versionNote } from '@/features/admin/trainingEditor';
import { useReauthGate } from '@/features/admin/useReauthGate';
import type { TrainingRules } from '@/features/appConfig/training';
import { useAuth } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, Screen, SkeletonRows, TextField, dialog, haptics } from '@/ui';

/**
 * Quy tắc tập luyện – admin rules for a workout nobody ended (AdminTrainingRules.dc.html · A28,
 * ADM-22): ask and remind, the silence that triggers it, when the server ends the session. Draft,
 * publish, history and roll back work as for the survey and the theme.
 */
export default function AdminTrainingScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const { user } = useAuth();
  const wide = useAdminWide();
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const publisher = access.state === 'ok' && canPublishConfig(access.role);
  const query = useAdminConfig('training', allowed);
  const save = useSaveDraft('training');
  const discard = useDiscardDraft('training');
  const publish = usePublishConfig('training');
  const rollback = useRollbackConfig('training');
  /** Back from confirming with Google: the rules and note that were being published. */
  const [returned] = useState(() => loadReturnedWork('/admin/training', user?.id ?? null, trainingReturnSchema));
  /** Local change; null = show the draft, else what is live. */
  const [edit, setEdit] = useState<TrainingRules | null>(returned?.data.edits ?? null);
  const [note, setNote] = useState(returned?.data.note ?? '');

  const data = query.data;
  const live = data?.live?.body ?? workout.DEFAULT_TRAINING_RULES;
  const saved = data?.draft?.body ?? live;
  const rules = edit ?? saved;
  const unsaved = edit ? countTrainingChanges(saved, edit) : 0;
  const unreadable = !!data && ((!!data.live && !data.live.body) || (!!data.draft && !data.draft.body));
  const changed = countTrainingChanges(live, rules) > 0 || (!!data?.live && !data.live.body);
  const valid = workout.isValidTrainingRules(rules);
  const hasDraft = !!data?.draft;
  const busy = save.isPending || discard.isPending || publish.isPending || rollback.isPending;

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: t(adminErrorKey(error)) });
  };
  const gate = useReauthGate(fail, returned);
  useUnsavedChangesGuard((unsaved > 0 || note.trim() !== '') && !gate.leaving);
  const title = t('training.title');

  if (access.state !== 'ok' || !allowed) {
    return (
      <AdminFrame>
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={title} />
      </AdminFrame>
    );
  }

  if (gate.pending) {
    return (
      <AdminFrame>
        <ReauthStep
          gate={gate}
          title={title}
          path="/admin/training"
          work={{ purpose: gate.pending.purpose, edits: unsaved > 0 ? rules : null, note }}
        />
      </AdminFrame>
    );
  }

  const ruleLine = (r: TrainingRules) =>
    r.remind
      ? t('training.ruleLine', { minutes: r.remindAfterMin, hours: r.autoEndHours })
      : t('training.ruleLineOff', { hours: r.autoEndHours });

  const change = (next: TrainingRules) => setEdit(next);

  const saveDraft = () =>
    save.mutate(rules, {
      onSuccess: () => {
        setEdit(null);
        haptics.success();
      },
      onError: fail,
    });

  const discardDraft = async () => {
    const ok = await dialog.confirm({
      title: hasDraft ? t('training.discardTitle') : t('training.discardLocalTitle'),
      message: hasDraft ? t('training.discardBody') : t('training.discardLocalBody'),
      confirmLabel: hasDraft ? t('training.discard') : t('training.discardLocal'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (!hasDraft) {
      setEdit(null);
      return;
    }
    discard.mutate(undefined, { onSuccess: () => setEdit(null), onError: fail });
  };

  const publishNow = async () => {
    // What the admin confirmed – also what is retried after confirming with Google (native).
    const body = rules;
    const line = ruleLine(body);
    const publishNote = versionNote(line, note);
    const ok = await dialog.confirm({
      title: t('training.publishTitle'),
      message: t('training.publishBody', { rule: line, minutes: REAUTH_WINDOW_MINUTES }),
      confirmLabel: t('training.publish'),
      cancelLabel: t('training.publishLater'),
    });
    if (!ok) return;
    await gate.run('publish', async () => {
      const version = await publish.mutateAsync({ body, note: publishNote });
      setEdit(null);
      setNote('');
      haptics.success();
      void dialog.notify({ title: t('training.published', { version }), message: t('training.publishedBody') });
    });
  };

  const rollbackTo = async (entry: ConfigHistoryEntry) => {
    const next = (data?.live?.version ?? 0) + 1;
    const ok = await dialog.confirm({
      title: t('history.rollbackTitle', { version: entry.version }),
      message: t('training.rollbackBody', { version: entry.version, next }),
      confirmLabel: t('history.rollbackConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    await gate.run('rollback', async () => {
      const version = await rollback.mutateAsync(entry.version);
      setEdit(null);
      haptics.success();
      void dialog.notify({ title: t('history.rolledBackDone', { from: entry.version, version }) });
    });
  };

  const loading = query.isLoading ? (
    <SkeletonRows rows={5} subtitle />
  ) : query.isError ? (
    <>
      <Notice tone="danger" title={t('loadError')} text={t(adminErrorKey(query.error))} />
      <Button title={t('common:actions.retry')} variant="gray" block={!wide} onPress={() => void query.refetch()} />
    </>
  ) : null;

  const status = (
    <>
      <ConfirmedNotice gate={gate} />
      <LiveStatus
        live={data?.live ?? null}
        draft={data?.draft}
        unsavedCount={unsaved}
        unsavedLabel={hasDraft ? undefined : t('training.unpublished', { count: unsaved })}
        extra={t('training.audience')}
      />
      {unreadable ? <Notice tone="warning" text={t('training.unreadable')} /> : null}
    </>
  );

  const controls = <TrainingControls rules={rules} onChange={change} />;

  const noteField = publisher ? (
    <TextField
      label={t('training.note')}
      placeholder={t('training.notePlaceholder')}
      value={note}
      onChangeText={setNote}
      maxLength={noteRoom(ruleLine(rules))}
    />
  ) : null;

  const editorOnly = publisher ? null : <Notice text={t('training.editorOnly')} />;

  const discardButton =
    hasDraft || unsaved > 0 ? (
      <Button
        title={hasDraft ? t('training.discard') : t('training.discardLocal')}
        variant="gray"
        size="medium"
        block={!wide}
        destructive
        loading={discard.isPending}
        disabled={busy}
        onPress={() => void discardDraft()}
      />
    ) : null;

  const saveButton = (
    <Button
      title={t('training.save')}
      variant="gray"
      size={wide ? 'medium' : 'large'}
      block={!wide}
      loading={save.isPending}
      disabled={busy || unsaved === 0 || !valid}
      onPress={saveDraft}
    />
  );

  const publishButton = publisher ? (
    <Button
      title={changed ? t('training.publish') : t('training.inUse')}
      size={wide ? 'medium' : 'large'}
      block={!wide}
      loading={publish.isPending}
      disabled={busy || !changed || !valid}
      onPress={() => void publishNow()}
    />
  ) : null;

  const history = (
    <HistoryList
      history={describeRollbacks(data?.history ?? [], (version) => t('history.rolledBack', { version }))}
      canRollback={publisher}
      busyVersion={rollback.isPending ? (rollback.variables ?? null) : null}
      onRollback={(entry) => void rollbackTo(entry)}
    />
  );

  // ---------------------------------------------------------------------------------------------
  // Wide window: rules and history on the left, the real data and the push on the right (A28)

  if (wide) {
    return (
      <AdminFrame>
        <AdminWidePage
          crumb={`${t('hub.content')} / ${title}`}
          title={title}
          actions={
            loading ? null : (
              <>
                {discardButton}
                {saveButton}
                {publishButton}
              </>
            )
          }>
          {loading ?? (
            <>
              {status}
              <WideColumns
                left={
                  <>
                    {controls}
                    {noteField}
                    {editorOnly}
                    {history}
                  </>
                }
                right={
                  <>
                    <TrainingTry rules={rules} />
                    <TrainingPushPreview rules={rules} />
                  </>
                }
              />
            </>
          )}
        </AdminWidePage>
      </AdminFrame>
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Phone (A28b)

  return (
    <AdminFrame>
      <Screen
        title={title}
        contentStyle={adminContentStyle}
        scrollProps={{
          refreshControl: <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />,
        }}>
        {loading ?? (
          <>
            {status}
            {controls}
            {noteField}
            <TrainingTry rules={rules} />
            <TrainingPushPreview rules={rules} />
            <AdminSection>
              {editorOnly}
              {publishButton}
              {saveButton}
              {discardButton}
            </AdminSection>
            {history}
          </>
        )}
      </Screen>
    </AdminFrame>
  );
}
