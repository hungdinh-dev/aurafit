import { nutrition } from '@aurafit/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { BackHeader } from '@/features/coach/components/BackHeader';
import { useFormat } from '@/features/coach/lib/format';
import { Note } from '@/features/tools/components';
import { TOOL_SECTIONS, toolsIn, type ToolId } from '@/features/tools/registry';
import { resolveInputs, toCalculatorInput } from '@/features/tools/tdee';
import { useDocumentTitle } from '@/features/tools/useDocumentTitle';
import { useTdeePrefill } from '@/features/tools/useTdeePrefill';
import { Card, FadeIn, GroupedList, ListRow, Screen, SkeletonCard, SkeletonText, Text, spacing, useTheme } from '@/ui';

/** Công cụ – ToolsHub mockup: calculators prefilled from the profile, grouped by topic. */
export default function ToolsHubScreen() {
  const { t } = useTranslation(['tools', 'common']);
  const { colors } = useTheme();
  const fmt = useFormat();
  const state = useTdeePrefill();
  const { prefill } = state;
  useDocumentTitle(`${t('hub.docTitle')} · ${t('common:appName')}`);

  const complete = state.signedIn && !state.loading && prefill.missing.length === 0;
  const inputs = resolveInputs({}, prefill.values);
  const tdee = complete ? nutrition.calculateEnergy(toCalculatorInput(inputs)).tdeeKcal : null;

  const subtitle = (id: ToolId) =>
    id === 'tdee' && tdee != null
      ? t('hub.tools.tdee.value', { kcal: fmt.num(Math.round(tdee / 10) * 10) })
      : t(`hub.tools.${id}.sub`);

  return (
    <>
      <BackHeader />
      <Screen title={t('hub.title')}>
        <Text variant="subheadline" color="secondary">
          {state.signedIn ? t('hub.lead') : t('hub.leadSignedOut')}
        </Text>

        {state.signedIn && state.loading ? (
          // Profile card placeholder (caption + two lines) while the prefill loads.
          <SkeletonCard style={styles.profile}>
            <SkeletonText variant="footnote" width="45%" />
            <SkeletonText variant="subheadline" lines={2} lastWidth="70%" />
          </SkeletonCard>
        ) : complete ? (
          <FadeIn>
            <Card padding={spacing.md} style={styles.profile}>
              <Text variant="footnote" color="secondary">
                {prefill.latestWeight
                  ? t('hub.profileCaptionDate', { date: fmt.dayMonth(prefill.latestWeight.date) })
                  : t('hub.profileCaption')}
              </Text>
              <Text variant="subheadline">
                {t(inputs.knowsBodyFat ? 'summaryBf' : 'summary', {
                  sex: t(`sex.${inputs.sex}`),
                  age: inputs.ageYears,
                  height: fmt.num(inputs.heightCm),
                  weight: fmt.num(inputs.weightKg, 1),
                  activity: t(`tdee.activities.${inputs.activity}.name`),
                  bf: fmt.num(inputs.bodyFatPct),
                })}
              </Text>
            </Card>
          </FadeIn>
        ) : state.signedIn ? (
          <FadeIn>
            <Note text={t('hub.profileMissing')} />
          </FadeIn>
        ) : null}

        {TOOL_SECTIONS.map((section) => {
          const tools = toolsIn(section, state.signedIn);
          if (tools.length === 0) return null;
          return (
            <GroupedList key={section} header={t(`hub.sections.${section}`)}>
              {tools.map((tool) => (
                <ListRow
                  key={tool.id}
                  title={t(`hub.tools.${tool.id}.title`)}
                  subtitle={subtitle(tool.id)}
                  icon={tool.icon}
                  iconColor={colors.icon[tool.color]}
                  onPress={() => router.push(tool.href)}
                />
              ))}
            </GroupedList>
          );
        })}

        <Text variant="footnote" color="secondary">
          {t('hub.disclaimer')}
        </Text>
      </Screen>
    </>
  );
}

const styles = StyleSheet.create({
  profile: { gap: spacing.xs, padding: spacing.md },
});
