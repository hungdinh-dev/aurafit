import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';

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
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { QuestionEditor } from '@/features/admin/components/QuestionEditor';
import { ConfirmedNotice, ReauthStep } from '@/features/admin/components/ReauthStep';
import { QuestionPreview, QuestionRow, QuestionTable, issueText } from '@/features/admin/components/survey';
import { AdminWidePage, HistoryTable, WideCard, WideColumns } from '@/features/admin/components/wide';
import { MAX_QUESTIONS, newCustomKey, resolvedQuestion, surveyRows } from '@/features/admin/surveyEditor';
import { loadReturnedWork, surveyReturnSchema } from '@/features/admin/reauth';
import { useReauthGate } from '@/features/admin/useReauthGate';
import { useSurveyEditor } from '@/features/admin/useSurveyEditor';
import {
  SECTION_LABELS,
  SURVEY_QUESTIONS,
  SURVEY_SECTIONS,
  pickText,
  type Lang,
  type SurveySection,
} from '@/features/appConfig/survey';
import { useLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { Button, GroupedList, Screen, SkeletonRows, Text, TextField, dialog, haptics, spacing } from '@/ui';

const LOCKED_COUNT = SURVEY_QUESTIONS.filter((q) => q.locked).length;

/** Below this window width the wide table moves section and "show when" under the title. */
const ROOMY_TABLE_MIN = 1320;

/**
 * Khảo sát vào app – admin editor of the entry survey (AdminSurvey.dc.html · A23). Phone: list,
 * a question opens /admin/survey-question. Wide window: menu, table of questions on the left,
 * the selected question's editor and preview on the right. Edits stay on this device until
 * "Lưu nháp" (admin_save_draft) or "Xuất bản" (new version for new users; existing plans are
 * kept). Publishing / rolling back may ask to confirm with
 * Google first.
 */
export default function AdminSurveyScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const router = useRouter();
  const params = useLocalSearchParams<{ key?: string }>();
  const [language] = useLanguage();
  const { width } = useWindowDimensions();
  const { user } = useAuth();
  const wide = useAdminWide();
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const publisher = access.state === 'ok' && canPublishConfig(access.role);
  const ed = useSurveyEditor(allowed);
  const save = useSaveDraft('survey');
  const discard = useDiscardDraft('survey');
  const publish = usePublishConfig('survey');
  const rollback = useRollbackConfig('survey');
  const [reorder, setReorder] = useState(false);
  /** Back from confirming with Google: the questions and note that were being published. */
  const [returned] = useState(() => loadReturnedWork('/admin/survey', user?.id ?? null, surveyReturnSchema));
  const [note, setNote] = useState(returned?.data.note ?? '');
  /** Wide layout: question in the editor column, and the language of its texts. */
  const [selected, setSelected] = useState<string | null>(typeof params.key === 'string' ? params.key : null);
  const [editLang, setEditLang] = useState<Lang>(language);

  const fail = (error: unknown) => {
    haptics.error();
    void dialog.notify({ title: t(adminErrorKey(error)) });
  };
  const gate = useReauthGate(fail, returned);
  useUnsavedChangesGuard(ed.unsavedCount > 0 && !gate.leaving);
  useEffect(() => {
    if (returned?.data.edits) ed.restore(returned.data.edits);
    // Once, with what the screen opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const title = t('survey.title');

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
          path="/admin/survey"
          work={{ purpose: gate.pending.purpose, edits: ed.unsavedCount > 0 ? ed.body : null, note }}
        />
      </AdminFrame>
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
  const sectionName = (s: SurveySection, lang: Lang = language) => pickText(SECTION_LABELS[s], lang);

  const openQuestion = (key: string) =>
    wide ? setSelected(key) : router.push({ pathname: '/admin/survey-question', params: { key } });

  const addQuestion = async () => {
    const section = await dialog.choose<SurveySection>({
      title: t('survey.addTitle'),
      options: SURVEY_SECTIONS.map((s) => ({ label: sectionName(s), value: s })),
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
    // What the admin confirmed – also what is retried after confirming with Google (native).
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

  const status = (
    <>
      <ConfirmedNotice gate={gate} />
      <LiveStatus live={data?.live ?? null} draft={data?.draft} unsavedCount={ed.unsavedCount} extra={t('survey.audience')} />
      {ed.unreadable ? <Notice tone="warning" text={t('survey.unreadable')} /> : null}
      <Notice text={t('survey.lockedNote', { count: LOCKED_COUNT })} symbol="lock.fill" />
    </>
  );

  const issuesNotice =
    ed.issues.length > 0 ? (
      <Notice
        tone="danger"
        title={t('survey.issuesTitle')}
        text={ed.issues.map((i) => `• ${issueText(t, i, titleOf(i.key))}`).join('\n')}
      />
    ) : null;

  const discardButton =
    hasDraft || ed.unsavedCount > 0 ? (
      <Button
        title={hasDraft ? t('survey.discard') : t('survey.discardLocal')}
        variant="gray"
        size="medium"
        destructive
        loading={discard.isPending}
        disabled={busy}
        onPress={() => void discardDraft()}
      />
    ) : null;

  const noteField = publisher ? (
    <TextField
      label={t('survey.note')}
      placeholder={t('survey.notePlaceholder')}
      value={note}
      onChangeText={setNote}
      maxLength={200}
    />
  ) : null;

  const history = {
    history: data?.history ?? [],
    canRollback: publisher,
    busyVersion: rollback.isPending ? (rollback.variables ?? null) : null,
    onRollback: (entry: ConfigHistoryEntry) => void rollbackTo(entry),
  };

  // ---------------------------------------------------------------------------------------------
  // Wide window: table + editor side by side (A23)

  if (wide) {
    const ordered = SURVEY_SECTIONS.flatMap((s) => rows.filter((r) => r.section === s));
    const selectedKey = ordered.some((r) => r.key === selected) ? selected : (ordered[0]?.key ?? null);
    const langRows = surveyRows(ed.current, editLang);
    const selectedRow = langRows.find((r) => r.key === selectedKey);
    const resolved = selectedKey ? resolvedQuestion(ed.current, selectedKey) : null;
    const otherLang: Lang = editLang === 'vi' ? 'en' : 'vi';
    const editorEyebrow = selectedRow ? `${selectedRow.key} · ${sectionName(selectedRow.section, editLang)}` : '';

    return (
      <AdminFrame>
        <AdminWidePage
          crumb={`${t('hub.content')} / ${title}`}
          title={title}
          actions={
            ed.query.isLoading || ed.query.isError ? null : (
              <>
                {discardButton}
                <Button
                  title={t('survey.save')}
                  variant="tinted"
                  size="medium"
                  block={false}
                  loading={save.isPending}
                  disabled={busy || ed.unsavedCount === 0}
                  onPress={saveDraft}
                />
                {publisher ? (
                  <Button
                    title={publishLabel}
                    size="medium"
                    block={false}
                    loading={publish.isPending}
                    disabled={busy || ed.publishCount === 0 || ed.issues.length > 0}
                    onPress={() => void publishNow()}
                  />
                ) : null}
              </>
            )
          }>
          {ed.query.isLoading ? (
            <SkeletonRows rows={8} subtitle />
          ) : ed.query.isError ? (
            <>
              <Notice tone="danger" title={t('loadError')} text={t(adminErrorKey(ed.query.error))} />
              <Button title={t('common:actions.retry')} variant="gray" block={false} onPress={() => void ed.query.refetch()} />
            </>
          ) : (
            <>
              {status}
              {issuesNotice}
              <WideColumns
                left={
                  <>
                    <WideCard
                      title={t('survey.questions')}
                      detail={t('survey.countWide', { on: enabledTotal, total: rows.length })}
                      footer={reorder ? t('survey.reorderHint') : t('wide.tableHint')}
                      right={
                        <>
                          <Button
                            title={reorder ? t('common:actions.done') : t('survey.reorder')}
                            variant="plain"
                            size="small"
                            onPress={() => setReorder((r) => !r)}
                          />
                          <Button
                            title={t('survey.add')}
                            symbol="plus"
                            variant="tinted"
                            size="small"
                            disabled={ed.current.questions.length >= MAX_QUESTIONS}
                            accessibilityHint={t('survey.addHint', { max: MAX_QUESTIONS })}
                            onPress={() => void addQuestion()}
                          />
                        </>
                      }>
                      <QuestionTable
                        rows={ordered}
                        selectedKey={selectedKey}
                        reorder={reorder}
                        compact={width < ROOMY_TABLE_MIN}
                        sectionOf={(r) => sectionName(r.section)}
                        issueOf={(r) => {
                          const issue = issueByKey.get(r.key);
                          return issue ? t(`survey.issueShort.${issue.kind}`) : null;
                        }}
                        onSelect={setSelected}
                        onToggle={(key, enabled) => ed.dispatch({ type: 'toggle', key, enabled })}
                        onMove={(key, dir) => ed.dispatch({ type: 'move', key, dir })}
                      />
                    </WideCard>
                    {noteField}
                    {publisher ? null : (
                      <Text variant="footnote" color="secondary" style={styles.caption}>
                        {t('survey.editorOnly')}
                      </Text>
                    )}
                  </>
                }
                right={
                  selectedKey && selectedRow && resolved ? (
                    <>
                      <View style={styles.editorTitle}>
                        <Text variant="footnote" color="secondary">
                          {editorEyebrow}
                        </Text>
                        <Text variant="title" accessibilityRole="header">
                          {selectedRow.n != null ? t('question.title', { n: selectedRow.n }) : t('question.titleOff')}
                        </Text>
                      </View>
                      <QuestionEditor
                        // A fresh editor per question: no half-typed text carried over.
                        key={selectedKey}
                        ed={ed}
                        questionKey={selectedKey}
                        lang={editLang}
                        onLangChange={setEditLang}
                        onRemoved={() => setSelected(null)}
                      />
                      <AdminSection
                        title={t('question.preview')}
                        note={t('question.previewNote', { lang: t(`common:language.${otherLang}`) })}>
                        <View style={styles.preview}>
                          <QuestionPreview
                            question={resolved}
                            n={selectedRow.n}
                            total={langRows.filter((r) => r.n != null).length}
                            lang={editLang}
                            sectionLabel={sectionName(selectedRow.section, editLang)}
                          />
                        </View>
                      </AdminSection>
                    </>
                  ) : (
                    <Notice text={t('wide.pickQuestion')} />
                  )
                }
              />
              <HistoryTable {...history} />
            </>
          )}
        </AdminWidePage>
      </AdminFrame>
    );
  }

  // ---------------------------------------------------------------------------------------------
  // Phone

  return (
    <AdminFrame>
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
            {status}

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
                    <GroupedList key={s} header={sectionName(s)}>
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
              {issuesNotice}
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
                {discardButton}
              </View>
              {publisher ? (
                <>
                  {noteField}
                  <Button
                    title={publishLabel}
                    loading={publish.isPending}
                    disabled={busy || ed.publishCount === 0 || ed.issues.length > 0}
                    onPress={() => void publishNow()}
                  />
                </>
              ) : null}
            </AdminSection>

            <HistoryList {...history} />
          </>
        )}
      </Screen>
    </AdminFrame>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  caption: { paddingHorizontal: spacing.lg },
  editorTitle: { gap: 2 },
  preview: { width: '100%', maxWidth: 380, alignSelf: 'center' },
});
