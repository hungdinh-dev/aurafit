import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { FadeIn, ListRow, MIN_TOUCH, Text, spacing, useTheme } from '@/ui';

import { SOURCES } from '../../model';
import { reviewLineText, reviewUnchangedText } from '../../tdeeReview';
import type { ReadyPlan } from '../../usePlanTab';
import type { EnergySteps } from '../../whyNumbers';
import { Tap } from './bits';
import { PaceTable } from './PaceTable';

const LINKS = ['macros', 'activeDays', 'muscle', 'safety', 'tools', 'sources'] as const;

/** "Vì sao ra số này" (board P6): from the body to the number, the other paces, the last review and the long page. */
export function WhyNumbers({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const router = useRouter();
  const f = useFormat();
  const { colors } = useTheme();
  const { plan, review, steps, isMeasured, floorKcal } = data.why;
  const hairline = { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator };

  const offer = review?.offer ?? null;
  // An open proposal has its own card at the top of the page.
  const reviewText = !review || offer?.changed ? null : offer ? reviewUnchangedText(offer, t, f) : reviewLineText(review.view, t, f);

  const way = plan?.losing ? 'lose' : plan?.gaining ? 'gain' : 'keep';
  const linkText: Record<(typeof LINKS)[number], string | null> = {
    macros: plan ? t(`tab.why.links.macros.${way}`, { g: f.num(plan.result.explanation.proteinGPerKg, 1) }) : null,
    activeDays: plan ? t('tab.why.links.activeDays.text') : null,
    muscle: plan ? t(`tab.why.links.muscle.${way}`) : null,
    safety: plan && floorKcal !== null ? t('tab.why.links.safety.text', { kcal: f.num(floorKcal) }) : null,
    tools: t('tab.why.links.tools.text'),
    sources: plan ? t('tab.why.links.sources.text', { count: SOURCES.length }) : null,
  };

  return (
    <FadeIn>
      <ProfileLine why={data.why} />
      {steps ? <Ladder steps={steps} /> : null}
      {isMeasured ? (
        <Text variant="footnote" color="secondary" style={styles.note}>
          {t('tab.why.measured')}
        </Text>
      ) : null}
      <PaceTable data={data} />
      {reviewText ? (
        <Text variant="footnote" color="secondary" style={styles.note}>
          {reviewText}
        </Text>
      ) : null}
      {LINKS.map((key) => {
        const text = linkText[key];
        if (text === null) return null;
        const title = t(`tab.why.links.${key}.title`);
        return (
          <View key={key} style={hairline}>
            <ListRow
              title={title}
              subtitle={text}
              accessibilityLabel={`${title}. ${text}`}
              onPress={() => router.push(key === 'tools' ? '/tools' : (`/plan/details?at=${key}` as Href))}
            />
          </View>
        );
      })}
    </FadeIn>
  );
}

/** Age, height and weight behind the numbers. All of them are changed by going through the survey again. */
function ProfileLine({ why }: { why: ReadyPlan['why'] }) {
  const { t } = useTranslation(['plan', 'common']);
  const router = useRouter();
  const f = useFormat();
  const { input } = why;
  if (!input?.sex) return null;
  const profile = t('tab.why.profile', {
    sex: t(`tab.why.sex.${input.sex}`),
    age: input.ageYears,
    height: f.num(input.heightCm),
    weight: f.num(input.weightKg, 1),
    activity: t(`inputs.activity.${input.activityLevel}`).toLocaleLowerCase(f.locale),
  });
  return (
    <Tap label={t('tab.why.editA11y', { profile })} onPress={() => router.push('/survey?mode=redo')} style={styles.profile}>
      <Text variant="footnote" color="secondary" style={styles.profileText}>
        {profile}
      </Text>
      <Text variant="footnote" weight="600" color="tint">
        {t('common:actions.edit')}
      </Text>
    </Tap>
  );
}

/** From resting burn to what to eat, one step a line. */
function Ladder({ steps }: { steps: EnergySteps }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const { rest, burnKcal, change, eatKcal } = steps;
  const signed = (kcal: number) => `${kcal < 0 ? '−' : '+'}${f.num(Math.abs(kcal))}`;
  const changeText = () => {
    if (!change) return '';
    const isLess = change.kcal < 0;
    if (change.kgPerWeek === null) return t(isLess ? 'tab.why.lessPlain' : 'tab.why.morePlain');
    return t(isLess ? 'tab.why.less' : 'tab.why.more', { kg: f.num(change.kgPerWeek, 2) });
  };
  const lines = [
    ...(rest
      ? [
          { key: 'rest', label: t('tab.why.rest'), value: f.num(rest.restKcal) },
          { key: 'move', label: t('tab.why.move'), value: signed(rest.moveKcal) },
        ]
      : []),
    { key: 'burn', label: t('tab.why.burn'), value: f.num(burnKcal), isTotal: true },
    ...(change ? [{ key: 'change', label: changeText(), value: signed(change.kcal) }] : []),
  ];
  return (
    <View style={styles.ladder}>
      {lines.map(({ key, label, value, isTotal = false }: { key: string; label: string; value: string; isTotal?: boolean }) => (
        <View key={key} style={styles.step}>
          <Text variant="subheadline" color={isTotal ? 'label' : 'secondary'} weight={isTotal ? '600' : undefined} style={styles.stepLabel}>
            {label}
          </Text>
          <Text variant="subheadline" weight={isTotal ? '600' : undefined} style={styles.digits}>
            {value}
          </Text>
        </View>
      ))}
      <View style={styles.step}>
        <Text variant="headline" color="tint" style={styles.stepLabel}>
          {t('tab.why.eat')}
        </Text>
        <Text variant="headline" color="tint" style={styles.digits}>
          {f.num(eatKcal)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH, paddingTop: spacing.xs, paddingHorizontal: spacing.lg },
  profileText: { flex: 1, minWidth: 0 },
  ladder: { gap: 10, paddingTop: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  step: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.md },
  stepLabel: { flex: 1, minWidth: 0 },
  digits: { fontVariant: ['tabular-nums'] },
  note: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
});
