import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { canEditConfig } from '@/features/admin/api';
import { AccessState, AdminSection, Notice, adminContentStyle, useAdminAccess } from '@/features/admin/components/common';
import { IconButton, QuestionPreview, issueText, kindLabel, showWhenLabel } from '@/features/admin/components/survey';
import {
  MAX_OPTIONS,
  MAX_TEXT,
  MIN_OPTIONS,
  canEditOptionList,
  editorOptions,
  fieldText,
  hasOptions,
  resolvedQuestion,
  surveyRows,
  type CustomKind,
} from '@/features/admin/surveyEditor';
import { useSurveyEditor } from '@/features/admin/useSurveyEditor';
import { ThemedSwitch } from '@/features/appearance/components';
import {
  BUILT_IN_QUESTION,
  SECTION_LABELS,
  SURVEY_SECTIONS,
  isBuiltInKey,
  pickText,
  type Lang,
  type SurveySection,
} from '@/features/appConfig/survey';
import { BackHeader } from '@/features/coach/components/BackHeader';
import { useLanguage } from '@/i18n';
import {
  Button,
  GroupedList,
  ListRow,
  Screen,
  SegmentedControl,
  SkeletonRows,
  Stepper,
  Text,
  TextField,
  dialog,
  spacing,
  useTheme,
} from '@/ui';

/**
 * Sửa một câu (A23 editor + preview): vi/en texts, options (label + "what the app does"),
 * on/off, and for custom questions section / kind / max picks / delete. Changes go into the
 * shared survey editor (unsaved until "Lưu nháp" or "Xuất bản" on the list).
 */
export default function AdminSurveyQuestionScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const router = useRouter();
  const params = useLocalSearchParams<{ key?: string }>();
  const key = typeof params.key === 'string' ? params.key : '';
  const [appLanguage] = useLanguage();
  const { colors } = useTheme();
  const [lang, setLang] = useState<Lang>(appLanguage);
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const ed = useSurveyEditor(allowed);
  /** Deleted here: show nothing while the screen closes (instead of "not found"). */
  const [removed, setRemoved] = useState(false);

  if (access.state !== 'ok' || !allowed) {
    return (
      <>
        <BackHeader />
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={t('question.titleOff')} />
      </>
    );
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin/survey'));
  const q = ed.current.questions.find((x) => x.key === key);
  const rows = surveyRows(ed.current, lang);
  const row = rows.find((r) => r.key === key);
  const resolved = resolvedQuestion(ed.current, key);

  if (removed) return <BackHeader />;

  if (ed.query.isLoading) {
    return (
      <>
        <BackHeader />
        <Screen title={t('question.titleOff')} contentStyle={adminContentStyle}>
          <SkeletonRows rows={4} />
        </Screen>
      </>
    );
  }

  if (!q || !row || !resolved) {
    return (
      <>
        <BackHeader />
        <Screen title={t('question.titleOff')} contentStyle={adminContentStyle}>
          <Notice tone="warning" text={t('question.notFound')} />
          <Button title={t('common:actions.back')} variant="gray" onPress={back} />
        </Screen>
      </>
    );
  }

  const def = isBuiltInKey(q.key) ? BUILT_IN_QUESTION[q.key] : null;
  const total = rows.filter((r) => r.n != null).length;
  const sectionLabel = pickText(SECTION_LABELS[row.section], lang);
  const options = editorOptions(q);
  const listEditable = canEditOptionList(q);
  const issues = ed.issues.filter((i) => i.key === q.key);
  const customKind: CustomKind = q.custom?.kind === 'multi' ? 'multi' : 'single';
  /** "Chọn tối đa" cannot exceed the number of options. */
  const maxPickLimit = Math.max(1, Math.min(MAX_OPTIONS, options.length));
  const otherLang: Lang = lang === 'vi' ? 'en' : 'vi';
  const emptyHint = def ? t('question.defaultHint') : lang === 'en' ? t('question.viFallbackHint') : undefined;

  const setText = (field: 'title' | 'subtitle', value: string) =>
    ed.dispatch({ type: 'setText', key: q.key, field, lang, value });

  const removeQuestion = async () => {
    const ok = await dialog.confirm({
      title: t('question.removeTitle'),
      message: t('question.removeBody'),
      confirmLabel: t('common:actions.delete'),
      cancelLabel: t('common:actions.cancel'),
      destructive: true,
    });
    if (!ok) return;
    setRemoved(true);
    ed.dispatch({ type: 'removeCustom', key: q.key });
    back();
  };

  return (
    <>
      <BackHeader />
      <Screen
        title={row.n != null ? t('question.title', { n: row.n }) : t('question.titleOff')}
        eyebrow={`${q.key} · ${sectionLabel}`}
        contentStyle={adminContentStyle}>
        <SegmentedControl
          accessibilityLabel={t('question.language')}
          value={lang}
          onChange={setLang}
          options={[
            { value: 'vi', label: t('common:language.vi') },
            { value: 'en', label: t('common:language.en') },
          ]}
        />

        {issues.length > 0 ? (
          <Notice
            tone="danger"
            title={t('survey.issuesTitle')}
            text={issues.map((i) => issueText(t, i, row.title || t('survey.untitled'))).join('\n')}
          />
        ) : null}

        <View style={styles.fields}>
          <TextField
            label={t('question.fieldTitle')}
            value={fieldText(q.title, def?.title, lang)}
            placeholder={def?.title[lang] || (lang === 'en' ? q.title?.vi : undefined)}
            onChangeText={(v) => setText('title', v)}
            maxLength={MAX_TEXT}
            message={emptyHint}
          />
          <TextField
            label={t('question.fieldSubtitle')}
            value={fieldText(q.subtitle, def?.subtitle, lang)}
            placeholder={def?.subtitle[lang] || (lang === 'en' ? q.subtitle?.vi : undefined)}
            onChangeText={(v) => setText('subtitle', v)}
            maxLength={MAX_TEXT}
            multiline
          />
        </View>

        <GroupedList footer={row.locked ? t('question.lockedEnabled') : undefined}>
          <ListRow
            title={t('question.enabled')}
            trailing={
              <ThemedSwitch
                value={row.enabled}
                disabled={row.locked}
                accessibilityLabel={t('question.enabled')}
                onValueChange={(enabled) => ed.dispatch({ type: 'toggle', key: q.key, enabled })}
              />
            }
          />
          <ListRow title={t('question.kind')} value={kindLabel(t, row)} />
          <ListRow title={t('question.showWhen')} value={showWhenLabel(t, row)} />
        </GroupedList>

        {q.custom ? (
          <AdminSection title={t('question.customSettings')}>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('question.section')}
            </Text>
            <SegmentedControl<SurveySection>
              accessibilityLabel={t('question.section')}
              value={q.custom.section}
              onChange={(section) => ed.dispatch({ type: 'setCustom', key: q.key, section })}
              options={SURVEY_SECTIONS.map((s) => ({ value: s, label: pickText(SECTION_LABELS[s], appLanguage) }))}
            />
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('question.kind')}
            </Text>
            <SegmentedControl<CustomKind>
              accessibilityLabel={t('question.kind')}
              value={customKind}
              onChange={(kind) => ed.dispatch({ type: 'setCustom', key: q.key, kind })}
              options={[
                { value: 'single', label: t('survey.kinds.single') },
                { value: 'multi', label: t('question.multiShort') },
              ]}
            />
            {customKind === 'multi' ? (
              <GroupedList>
                <ListRow
                  title={t('question.maxPick')}
                  trailing={
                    <Stepper
                      value={Math.min(q.custom.maxPick ?? 3, maxPickLimit)}
                      min={1}
                      max={maxPickLimit}
                      format={(v) => String(v)}
                      onChange={(maxPick) => ed.dispatch({ type: 'setCustom', key: q.key, maxPick })}
                      accessibilityLabel={t('question.maxPick')}
                      decrementLabel={t('common:actions.decrease')}
                      incrementLabel={t('common:actions.increase')}
                    />
                  }
                />
              </GroupedList>
            ) : null}
          </AdminSection>
        ) : null}

        {hasOptions(q) ? (
          <AdminSection
            title={t('question.options')}
            note={
              row.locked
                ? t('question.lockedOptions')
                : !listEditable
                  ? t('question.fixedOptions')
                  : t('question.optionsMax', { max: MAX_OPTIONS })
            }>
            <Text variant="footnote" color="secondary" style={styles.caption}>
              {t('question.optionsHint')}
            </Text>
            {options.map((o, i) => {
              const n = i + 1;
              return (
                <View key={o.key} style={[styles.option, i > 0 ? { borderTopColor: colors.separator } : styles.first]}>
                  <View style={styles.optionHeader}>
                    <Text variant="footnote" weight="600" color="secondary" style={styles.flex}>
                      {t('question.optionN', { n })}
                    </Text>
                    {listEditable ? (
                      <>
                        <IconButton
                          symbol="chevron.up"
                          label={t('question.optionUp', { n })}
                          disabled={i === 0}
                          onPress={() => ed.dispatch({ type: 'moveOption', key: q.key, index: i, dir: -1 })}
                        />
                        <IconButton
                          symbol="chevron.down"
                          label={t('question.optionDown', { n })}
                          disabled={i === options.length - 1}
                          onPress={() => ed.dispatch({ type: 'moveOption', key: q.key, index: i, dir: 1 })}
                        />
                        <IconButton
                          symbol="trash"
                          destructive
                          label={t('question.optionRemove', { n })}
                          disabled={options.length <= MIN_OPTIONS}
                          onPress={() => ed.dispatch({ type: 'removeOption', key: q.key, index: i })}
                        />
                      </>
                    ) : null}
                  </View>
                  <TextField
                    accessibilityLabel={t('question.optionLabel', { n })}
                    value={fieldText(o.label, o.base?.label, lang)}
                    placeholder={o.base?.label[lang] || (lang === 'en' ? o.label.vi : undefined) || t('question.optionLabel', { n })}
                    onChangeText={(value) =>
                      ed.dispatch({ type: 'setOptionText', key: q.key, index: i, field: 'label', lang, value })
                    }
                    maxLength={MAX_TEXT}
                  />
                  <TextField
                    accessibilityLabel={t('question.optionHint', { n })}
                    value={fieldText(o.hint, o.base?.hint, lang)}
                    placeholder={o.base?.hint[lang] || (lang === 'en' ? o.hint.vi : undefined) || t('question.optionHint', { n })}
                    onChangeText={(value) =>
                      ed.dispatch({ type: 'setOptionText', key: q.key, index: i, field: 'hint', lang, value })
                    }
                    maxLength={MAX_TEXT}
                  />
                </View>
              );
            })}
            {listEditable ? (
              <Button
                title={t('question.addOption')}
                symbol="plus"
                variant="tinted"
                size="medium"
                disabled={options.length >= MAX_OPTIONS}
                onPress={() => ed.dispatch({ type: 'addOption', key: q.key })}
              />
            ) : null}
          </AdminSection>
        ) : def && (def.kind === 'about' || def.kind === 'size' || def.kind === 'number') ? (
          <Notice text={t(`question.noOptions.${def.kind}`)} />
        ) : null}

        <AdminSection title={t('question.preview')} note={t('question.previewNote', { lang: t(`common:language.${otherLang}`) })}>
          <QuestionPreview question={resolved} n={row.n} total={total} lang={lang} sectionLabel={sectionLabel} />
        </AdminSection>

        {q.custom ? (
          <Button title={t('question.remove')} variant="tinted" destructive symbol="trash" onPress={() => void removeQuestion()} />
        ) : null}
        <Button title={t('common:actions.done')} variant="gray" onPress={back} />
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  fields: { gap: spacing.md },
  caption: { paddingHorizontal: spacing.lg },
  option: { gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  first: { borderTopWidth: 0, paddingTop: 0 },
  optionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: spacing.xs },
});
