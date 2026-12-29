import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useRef, useState, type ReactNode, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { StatusNote } from '@/features/onboarding/components';
import {
  ActiveDaysSection,
  ChartSection,
  CompareSection,
  EatSection,
  InputsSection,
  MacrosSection,
  MuscleSection,
  MustsSection,
  PhasesSection,
  SafetySection,
  SourcesSection,
  SummarySection,
  TrackSection,
  useDateLabel,
} from '@/features/plan/components/PlanSections';
import { usePlanScreen } from '@/features/plan/hooks';
import { useApplyPlan } from '@/features/profile/api';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { Button, Card, Screen, SkeletonCard, Text, haptics, spacing } from '@/ui';

/**
 * Kế hoạch chi tiết (NUT-17 FR-7/FR-8, PlanV2 board): the whole plan behind the targets – inputs, pace
 * compare, expected weight, the daily kcal step by step, macros, muscle outlook, musts, very active
 * days, tracking, roadmap, safety limits and the 14 sources. `?from=survey` plans from the survey draft
 * (the pace pick is written back to the answer); otherwise from the saved account. `?at=` opens it at
 * one section. A calorie proposal (HLT-03) is answered on the Plan tab.
 */
export default function PlanDetailsScreen() {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const f = useFormat();
  const params = useLocalSearchParams<{ from?: string; at?: string }>();
  const from = params.from === 'survey' ? 'survey' : 'account';
  const data = usePlanScreen(from);
  const dateLabel = useDateLabel(data.today);
  const apply = useApplyPlan();
  const [applied, setApplied] = useState(false);
  // On web a ScrollView takes its ref only when it mounts, and it stays mounted from the skeleton on: both get it.
  const scroller = useRef<ScrollViewInstance>(null);
  const scrollProps = { ref: scroller };
  useDocumentTitle(t('title'));

  const goBack = () => (router.canGoBack() ? router.back() : router.replace((from === 'survey' ? '/survey' : '/plan') as Href));
  const redo = () => router.push('/survey?mode=redo');
  const { plan, input } = data;

  if (data.loading && !input) {
    return (
      <>
        <BackHeader />
        <Screen scrollProps={scrollProps} title={t('title')} eyebrow={t('loading')}>
          <SkeletonCard lines={3} />
          <SkeletonCard lines={4} />
        </Screen>
      </>
    );
  }

  if (!plan || !input) {
    return (
      <>
        <BackHeader />
        <Screen title={t('title')}>
          <Card>
            <View style={styles.gap}>
              <Text variant="headline">{t('empty.title')}</Text>
              <Text variant="subheadline" color="secondary">
                {t('empty.text')}
              </Text>
              <Button title={t('empty.cta')} onPress={from === 'survey' ? goBack : redo} />
            </View>
          </Card>
        </Screen>
      </>
    );
  }

  const onApply = () => {
    apply.mutate(
      { input, plan, today: data.today },
      {
        onSuccess: () => {
          haptics.success();
          setApplied(true);
        },
      },
    );
  };

  return (
    <>
      <BackHeader />
      <Screen
        scrollProps={scrollProps}
        title={t('title')}
        eyebrow={from === 'survey' ? t('eyebrow') : t(`goals.${plan.goal}`)}
        headerRight={<Button title={t('edit')} variant="plain" size="small" onPress={from === 'survey' ? goBack : redo} />}
        bottomInset={spacing.xl}>
        <InputsSection input={input} dateLabel={dateLabel} />
        <SummarySection plan={plan} input={input} dateLabel={dateLabel} />
        {from === 'account' && data.storedKcal != null && data.canApply && !applied ? (
          <StatusNote tone="tint" symbol="info.circle" text={t('cta.inUse', { kcal: f.num(data.storedKcal) })} />
        ) : null}
        <CompareSection plan={plan} compare={data.compare} onPick={data.setPace} dateLabel={dateLabel} />
        <ChartSection plan={plan} input={input} dateLabel={dateLabel} />
        <EatSection plan={plan} input={input} />
        <Anchor open={params.at === 'macros'} scroller={scroller}>
          <MacrosSection plan={plan} input={input} />
        </Anchor>
        <Anchor open={params.at === 'muscle'} scroller={scroller}>
          <MuscleSection plan={plan} />
        </Anchor>
        <MustsSection plan={plan} />
        <Anchor open={params.at === 'activeDays'} scroller={scroller}>
          <ActiveDaysSection plan={plan} input={input} training={data.training} />
        </Anchor>
        <TrackSection plan={plan} />
        <PhasesSection plan={plan} />
        <Anchor open={params.at === 'safety'} scroller={scroller}>
          <SafetySection plan={plan} />
        </Anchor>
        <Anchor open={params.at === 'sources'} scroller={scroller}>
          <SourcesSection />
        </Anchor>
        <Text variant="footnote" color="secondary">
          {t('disclaimer')}
        </Text>

        {from === 'survey' ? (
          <View style={styles.gap}>
            {data.surveyComplete ? (
              <Button title={t('cta.start')} onPress={() => router.push('/survey/save')} />
            ) : (
              <Button title={t('cta.backToSurvey')} onPress={goBack} />
            )}
            {data.surveyComplete ? <Button title={t('cta.editAnswers')} variant="gray" onPress={goBack} /> : null}
          </View>
        ) : (
          <View style={styles.gap}>
            {data.storedKcal != null && data.canApply && !applied ? (
              <Text variant="footnote" color="secondary">
                {t('cta.current', { kcal: f.num(data.storedKcal) })}
              </Text>
            ) : null}
            {applied ? <StatusNote tone="tint" text={t('cta.applied')} /> : null}
            {apply.isError ? <StatusNote tone="destructive" text={t('cta.applyError')} /> : null}
            {data.canApply && !applied ? (
              <Button title={t('cta.apply')} onPress={onApply} loading={apply.isPending} />
            ) : null}
            <Button title={t('cta.redo')} variant="gray" onPress={redo} />
          </View>
        )}
      </Screen>
    </>
  );
}

/** A section `?at=` can open: the page starts there, once. */
function Anchor({ open, scroller, children }: { open: boolean; scroller: RefObject<ScrollViewInstance | null>; children: ReactNode }) {
  const scrolled = useRef(false);
  const onLayout = (e: LayoutChangeEvent) => {
    if (scrolled.current) return;
    scrolled.current = true;
    scroller.current?.scrollTo({ y: e.nativeEvent.layout.y - spacing.md, animated: false });
  };
  return <View onLayout={open ? onLayout : undefined}>{children}</View>;
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
});
