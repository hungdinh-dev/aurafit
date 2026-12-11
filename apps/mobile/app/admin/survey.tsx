import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View } from 'react-native';

import {
  adminErrorKey,
  canEditConfig,
  canPublishConfig,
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
import { ReauthStep } from '@/features/admin/components/ReauthStep';
import { QuestionRow, issueText } from '@/features/admin/components/survey';
import { MAX_QUESTIONS, newCustomKey, surveyRows } from '@/features/admin/surveyEditor';
import { useReauthGate } from '@/features/admin/useReauthGate';
import { useSurveyEditor } from '@/features/admin/useSurveyEditor';
import { SECTION_LABELS, SURVEY_QUESTIONS, SURVEY_SECTIONS, pickText, type SurveySection } from '@/features/appConfig/survey';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { Button, GroupedList, Screen, SkeletonRows, TextField, dialog, haptics, spacing } from '@/ui';

const LOCKED_COUNT = SURVEY_QUESTIONS.filter((q) => q.locked).length;

/**
 * Khảo sát vào app – admin editor of the entry survey (AdminSurvey.dc.html · A23), phone-first.
 * Edits stay on this device until "Lưu nháp" (admin_save_draft) or "Xuất bản" (new version for
 * new users; existing plans are kept). Publishing / rolling back may ask for an email code first.
 */
export default function AdminSurveyScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const router = useRouter();
  const [language] = useLanguage();
  const { user } = useAuth();
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const publisher = access.state === 'ok' && canPublishConfig(access.role);
  const ed = useSurveyEditor(allowed);
  const save = useSaveDraft('survey');
  const discard = useDiscardDraft('survey');
  const publish = usePublishConfig('survey');
  const rollback = useRollbackConfig('survey');
  const [reorder, setReorder] = useState(false);
  const [note, setNote] = useState('');

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: t(adminErrorKey(error)) });
  };
  const gate = useReauthGate(fail);

  const title = t('survey.title');

  if (access.state !== 'ok' || !allowed) {
    return (
      <>
        <BackHeader />
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={title} />
      </>
    );
  }

  if (gate.pending) {
    return (
      <>
        <BackHeader />
        <ReauthStep
          email={user?.email ?? null}
          purpose={gate.pending.purpose}
          title={title}
          onCancel={gate.cancel}
          onVerified={gate.retry}
        />
      </>
    );
  }

  const data = ed.data;
  const rows = surveyRows(ed.current, language);
  const enabledTotal = rows.filter((r) => r.n != null).length;
  const nextVersion = (data?.live?.version ?? 0) + 1;
  const issueByKey = new Map(ed.issues.map((i) => [i.key, i]));
  const titleOf = (key: string) => rows.find((r) => r.key === key)?.title || t('survey.untitled');
  const busy = save.isPending || discard.isPending || publish.isPending || rollback.isPending;
  const hasDraft = !!data?.draft;

  const openQuestion = (key: string) => router.push({ pathname: '/admin/survey-question', params: { key } });

  const addQuestion = async () => {
    const section = await dialog.choose<SurveySection>({
      title: t('survey.addTitle'),
      options: SURVEY_SECTIONS.map((s) => ({ label: pickText(SECTION_LABELS[s], language), value: s })),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!section) return;
    const key = newCustomKey();
    ed.dispatch({ type: 'addCustom', key, section, kind: 'single' });
    openQuestion(key);
  };

  const saveDraft = () =>
    save.mutate(ed.body, {
      onSuccess: () => {
        ed.reset();
        haptics.success();
      },
      onError: fail,
    });

  const discardDraft = async () => {
    const ok = await dialog.confirm({
      title: hasDraft ? t('survey.discardTitle') : t('survey.discardLocalTitle'),
      message: hasDraft ? t('survey.discardBody') : t('survey.discardLocalBody'),
      confirmLabel: hasDraft ? t('survey.discard') : t('survey.discardLocal'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    if (!hasDraft) {
      ed.reset();
      return;
    }
    discard.mutate(undefined, { onSuccess: () => ed.reset(), onError: fail });
  };

  const publishNow = async () => {
    const ok = await dialog.confirm({
      title: t('survey.publishTitle', { version: nextVersion }),
      message: t('survey.publishBody'),
      confirmLabel: t('survey.publishConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    // What the admin confirmed – also what is retried after the email code.
    const body = ed.body;
    const publishNote = note;
    await gate.run('publish', async () => {
      const version = await publish.mutateAsync({ body, note: publishNote });
      ed.reset();
      setNote('');
      haptics.success();
      void dialog.notify({ title: t('survey.published', { version }), message: t('survey.publishedBody') });
    });
  };

  const rollbackTo = async (entry: ConfigHistoryEntry) => {
    const ok = await dialog.confirm({
      title: t('history.rollbackTitle', { version: entry.version }),
      message: t('survey.rollbackBody', { version: entry.version, next: nextVersion }),
      confirmLabel: t('history.rollbackConfirm'),
      cancelLabel: t('common:actions.cancel'),
    });
    if (!ok) return;
    await gate.run('rollback', async () => {
      const version = await rollback.mutateAsync(entry.version);
      haptics.success();
      void dialog.notify({ title: t('history.rolledBackDone', { from: entry.version, version }) });
    });
  };

  const publishLabel =
    ed.publishCount > 0
      ? t('survey.publishChanges', { version: nextVersion, count: ed.publishCount })
      : t('survey.nothingToPublish');

  return (
    <>
      <BackHeader />
      <Screen
        title={title}
        contentStyle={adminContentStyle}
        scrollProps={{
          refreshControl: <RefreshControl refreshing={ed.query.isRefetching} onRefresh={() => void ed.query.refetch()} />,
        }}>
        {ed.query.isLoading ? (
          <SkeletonRows rows={6} subtitle />
        ) : ed.query.isError ? (
          <>
            <Notice tone="danger" title={t('loadError')} text={t(adminErrorKey(ed.query.error))} />
            <Button title={t('common:actions.retry')} variant="gray" onPress={() => void ed.query.refetch()} />
          </>
        ) : (
          <>
            <LiveStatus
              live={data?.live ?? null}
              draft={data?.draft}
              unsavedCount={ed.unsavedCount}
              extra={t('survey.audience')}
            />
            {ed.unreadable ? <Notice tone="warning" text={t('survey.unreadable')} /> : null}
            <Notice text={t('survey.lockedNote', { count: LOCKED_COUNT })} symbol="lock.fill" />

            <AdminSection
              title={t('survey.questions')}
              note={reorder ? t('survey.reorderHint') : t('survey.count', { on: enabledTotal, total: rows.length })}
              right={
                <Button
                  title={reorder ? t('common:actions.done') : t('survey.reorder')}
                  variant="plain"
                  size="small"
                  onPress={() => setReorder((r) => !r)}
                />
              }>
              <View style={styles.sections}>
                {SURVEY_SECTIONS.map((s) => {
                  const list = rows.filter((r) => r.section === s);
                  if (list.length === 0) return null;
                  return (
                    <GroupedList key={s} header={pickText(SECTION_LABELS[s], language)}>
                      {list.map((row) => {
                        const issue = issueByKey.get(row.key);
                        return (
                          <QuestionRow
                            key={row.key}
                            row={row}
                            reorder={reorder}
                            issue={issue ? t(`survey.issueShort.${issue.kind}`) : null}
                            onOpen={() => openQuestion(row.key)}
                            onToggle={(enabled) => ed.dispatch({ type: 'toggle', key: row.key, enabled })}
                            onMove={(dir) => ed.dispatch({ type: 'move', key: row.key, dir })}
                          />
                        );
                      })}
                    </GroupedList>
                  );
                })}
              </View>
            </AdminSection>

            <Button
              title={t('survey.add')}
              symbol="plus"
              variant="tinted"
              size="medium"
              disabled={ed.current.questions.length >= MAX_QUESTIONS}
              accessibilityHint={t('survey.addHint', { max: MAX_QUESTIONS })}
              onPress={() => void addQuestion()}
            />

            <AdminSection title={t('survey.publishSection')} note={publisher ? undefined : t('survey.editorOnly')}>
              {ed.issues.length > 0 ? (
                <Notice
                  tone="danger"
                  title={t('survey.issuesTitle')}
                  text={ed.issues.map((i) => `• ${issueText(t, i, titleOf(i.key))}`).join('\n')}
                />
              ) : null}
              <View style={styles.row}>
                <Button
                  title={t('survey.save')}
                  variant="tinted"
                  size="medium"
                  block
                  style={styles.flex}
                  loading={save.isPending}
                  disabled={busy || ed.unsavedCount === 0}
                  onPress={saveDraft}
                />
                {hasDraft || ed.unsavedCount > 0 ? (
                  <Button
                    title={hasDraft ? t('survey.discard') : t('survey.discardLocal')}
                    variant="gray"
                    size="medium"
                    destructive
                    loading={discard.isPending}
                    disabled={busy}
                    onPress={() => void discardDraft()}
                  />
                ) : null}
              </View>
              {publisher ? (
                <>
                  <TextField
                    label={t('survey.note')}
                    placeholder={t('survey.notePlaceholder')}
                    value={note}
                    onChangeText={setNote}
                    maxLength={200}
                  />
                  <Button
                    title={publishLabel}
                    loading={publish.isPending}
                    disabled={busy || ed.publishCount === 0 || ed.issues.length > 0}
                    onPress={() => void publishNow()}
                  />
                </>
              ) : null}
            </AdminSection>

            <HistoryList
              history={data?.history ?? []}
              canRollback={publisher}
              busyVersion={rollback.isPending ? (rollback.variables ?? null) : null}
              onRollback={(entry) => void rollbackTo(entry)}
            />
          </>
        )}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
