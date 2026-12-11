import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { canEditConfig } from '@/features/admin/api';
import { AccessState, AdminSection, Notice, adminContentStyle, useAdminAccess } from '@/features/admin/components/common';
import { AdminFrame, useAdminWide } from '@/features/admin/components/frame';
import { QuestionEditor } from '@/features/admin/components/QuestionEditor';
import { QuestionPreview } from '@/features/admin/components/survey';
import { resolvedQuestion, surveyRows } from '@/features/admin/surveyEditor';
import { useSurveyEditor } from '@/features/admin/useSurveyEditor';
import { SECTION_LABELS, pickText, type Lang } from '@/features/appConfig/survey';
import { useLanguage } from '@/i18n';
import { Button, Screen, SkeletonRows } from '@/ui';

/**
 * Sửa một câu (A23 editor + preview) on a phone. Wide windows edit the question in the right
 * column of /admin/survey instead, so this route sends them there with the question selected.
 */
export default function AdminSurveyQuestionScreen() {
  const { t } = useTranslation(['admin', 'common']);
  const router = useRouter();
  const params = useLocalSearchParams<{ key?: string }>();
  const key = typeof params.key === 'string' ? params.key : '';
  const [appLanguage] = useLanguage();
  const [lang, setLang] = useState<Lang>(appLanguage);
  const wide = useAdminWide();
  const access = useAdminAccess();
  const allowed = access.state === 'ok' && canEditConfig(access.role);
  const ed = useSurveyEditor(allowed);
  /** Deleted here: show nothing while the screen closes (instead of "not found"). */
  const [removed, setRemoved] = useState(false);

  if (wide) return <Redirect href={{ pathname: '/admin/survey', params: key ? { key } : {} }} />;

  if (access.state !== 'ok' || !allowed) {
    return (
      <AdminFrame>
        <AccessState access={access.state === 'ok' ? { state: 'none' } : access} title={t('question.titleOff')} />
      </AdminFrame>
    );
  }

  const back = () => (router.canGoBack() ? router.back() : router.replace('/admin/survey'));
  const rows = surveyRows(ed.current, lang);
  const row = rows.find((r) => r.key === key);
  const resolved = resolvedQuestion(ed.current, key);

  if (removed) return <AdminFrame>{null}</AdminFrame>;

  if (ed.query.isLoading) {
    return (
      <AdminFrame>
        <Screen title={t('question.titleOff')} contentStyle={adminContentStyle}>
          <SkeletonRows rows={4} />
        </Screen>
      </AdminFrame>
    );
  }

  if (!row || !resolved) {
    return (
      <AdminFrame>
        <Screen title={t('question.titleOff')} contentStyle={adminContentStyle}>
          <Notice tone="warning" text={t('question.notFound')} />
          <Button title={t('common:actions.back')} variant="gray" onPress={back} />
        </Screen>
      </AdminFrame>
    );
  }

  const total = rows.filter((r) => r.n != null).length;
  const sectionLabel = pickText(SECTION_LABELS[row.section], lang);
  const otherLang: Lang = lang === 'vi' ? 'en' : 'vi';

  return (
    <AdminFrame>
      <Screen
        title={row.n != null ? t('question.title', { n: row.n }) : t('question.titleOff')}
        eyebrow={`${row.key} · ${sectionLabel}`}
        contentStyle={adminContentStyle}>
        <QuestionEditor
          ed={ed}
          questionKey={key}
          lang={lang}
          onLangChange={setLang}
          onRemoved={() => {
            setRemoved(true);
            back();
          }}
        />
        <AdminSection title={t('question.preview')} note={t('question.previewNote', { lang: t(`common:language.${otherLang}`) })}>
          <QuestionPreview question={resolved} n={row.n} total={total} lang={lang} sectionLabel={sectionLabel} />
        </AdminSection>
        <Button title={t('common:actions.done')} variant="gray" onPress={back} />
      </Screen>
    </AdminFrame>
  );
}
