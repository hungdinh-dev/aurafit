import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { localNowMin } from '@/features/coach/lib/clock';
import { draftFromAnalysis } from '@/features/nutrition/analysis';
import { QuotaExceededError, useAnalyzeText, useSaveMeal } from '@/features/nutrition/api';
import { DraftEditor, DraftEditorSkeleton, useDraftEditing } from '@/features/nutrition/components/DraftEditor';
import { Reveal, SCREEN_GAP, useWasLoading } from '@/features/nutrition/components/loading';
import { useMealDraft } from '@/features/nutrition/draft';
import { defaultLogSlot } from '@/features/nutrition/logDate';
import { useLogDate, useLogDayLabel } from '@/features/nutrition/useLogDate';
import { useIsOnline } from '@/features/pwa/useIsOnline';
import { useAuth } from '@/lib/auth';
import { useGoBack } from '@/lib/useGoBack';
import { useUnsavedChangesGuard } from '@/lib/useUnsavedChangesGuard';
import { sfx } from '@/lib/sfx';
import { Button, Screen, SkeletonGroup, SkeletonText, Text, TextField, haptics } from '@/ui';

/** Mô tả bữa ăn (NUT-04): text (or keyboard dictation) → analyze-text → edit → save. */
export default function TextLogScreen() {
  const { t } = useTranslation(['nutrition', 'common', 'pwa']);
  const online = useIsOnline();
  const goBack = useGoBack();
  const params = useLocalSearchParams<{ slot?: string; date?: string }>();
  const { user } = useAuth();
  // Past day from "Ghi bù" (null = today): saved with the meal, shown under the title.
  const logDate = useLogDate(params.date);
  const dayLabel = useLogDayLabel(logDate);
  const slot = defaultLogSlot(params.slot, logDate, localNowMin());
  const [text, setText] = useState('');
  // The draft lives in the shared store so the item editor (screen 62) can change its items.
  const stored = useMealDraft((s) => s.draft);
  const setDraft = useMealDraft((s) => s.setDraft);
  const draft = stored?.source === 'text' ? stored : null;
  useEffect(
    () => () => {
      if (useMealDraft.getState().draft?.source === 'text') useMealDraft.getState().setDraft(null);
    },
    [],
  );
  const editing = useDraftEditing(draft);
  // The analysed draft is dropped when this screen closes, so ask first.
  const { allowLeave } = useUnsavedChangesGuard(!!draft || text.trim().length > 0);
  const analyze = useAnalyzeText();
  const save = useSaveMeal();
  const meal = t(`nutrition:mealsLower.${slot}`);
  // First analysis: the result's shape pulses below the button. Re-analysing keeps the draft shown.
  const firstRun = analyze.isPending && !draft;
  const fade = useWasLoading(firstRun);

  const run = () =>
    analyze.mutate(
      { text, slot },
      {
        onSuccess: (res) => {
          haptics.success();
          setDraft(draftFromAnalysis(res, { source: 'text', slot }));
        },
        onError: () => haptics.error(),
      },
    );

  const onSave = () => {
    if (!draft || !editing.computed) return;
    save.mutate(
      {
        slot,
        source: 'text',
        date: logDate,
        items: editing.computed.items,
        aiRequestId: draft.aiRequestId,
        saveAs: editing.saveToLibrary ? editing.saveName || draft.items[0]?.name : null,
      },
      {
        onSuccess: () => {
          haptics.success();
          sfx.play('pop');
          allowLeave();
          setDraft(null);
          goBack();
        },
        onError: () => haptics.error(),
      },
    );
  };

  return (
    <>
      <BackHeader />
      <Screen title={t('nutrition:text.title')}>
        {dayLabel ? (
          <Text variant="footnote" color="secondary">
            {dayLabel}
          </Text>
        ) : null}
        <Text variant="subheadline" color="secondary">
          {t('nutrition:text.prompt')}
        </Text>
        <TextField
          value={text}
          onChangeText={setText}
          placeholder={t('nutrition:text.placeholder')}
          accessibilityLabel={t('nutrition:text.title')}
          multiline
          maxLength={1000}
          style={{ minHeight: 110, textAlignVertical: 'top', paddingTop: 14 }}
        />
        {!user ? (
          <Text variant="footnote" color="secondary">
            {t('nutrition:add.previewOnly')}
          </Text>
        ) : null}
        {!online ? (
          <Text variant="footnote" color="secondary">
            {t('pwa:offline.needsNetwork')}
          </Text>
        ) : null}
        <Button
          title={draft ? t('nutrition:text.reanalyze') : t('nutrition:text.analyze')}
          variant={draft ? 'gray' : 'filled'}
          symbol="sparkles"
          loading={analyze.isPending}
          disabled={!user || !online || text.trim().length < 2}
          onPress={run}
        />
        {analyze.isError ? (
          <Text variant="footnote" color="destructive">
            {analyze.error instanceof QuotaExceededError ? t('nutrition:confirm.quotaExceeded') : t('nutrition:confirm.error')}
          </Text>
        ) : null}
        {firstRun ? (
          <SkeletonGroup style={styles.stack}>
            <SkeletonText variant="footnote" width="35%" />
            <DraftEditorSkeleton />
          </SkeletonGroup>
        ) : null}
        {draft ? (
          <Reveal fade={fade} style={styles.stack}>
            <Text variant="footnote" color="secondary">
              {t('nutrition:text.result', { count: draft.items.length })}
            </Text>
            <DraftEditor draft={draft} editing={editing} />
            {save.isError ? (
              <Text variant="footnote" color="destructive">
                {t('nutrition:confirm.saveError')}
              </Text>
            ) : null}
            <Button
              title={t('nutrition:confirm.save', { meal })}
              loading={save.isPending}
              disabled={draft.items.length === 0}
              onPress={onSave}
            />
          </Reveal>
        ) : null}
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: SCREEN_GAP },
});
