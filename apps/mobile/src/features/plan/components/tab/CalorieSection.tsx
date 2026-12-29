import { health, time } from '@aurafit/core';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useFormat } from '@/features/coach/lib/format';
import { Button, Card, FadeIn, LineIcon, ProgressBar, Text, haptics, spacing, useTheme } from '@/ui';

import { offerWhy, sureness } from '../../calorieCards';
import { reviewWhyText, type ReviewOffer } from '../../tdeeReview';
import type { ReadyPlan } from '../../usePlanTab';
import { LoadFailed, TextButton } from './bits';

type Answer = ReadyPlan['calories']['answer'];

/**
 * What the weekly review of the calorie target asks for (HLT-03, board P6): a proposal to answer, the
 * answer with "Hoàn tác" for a day, or what is still missing to judge the target. Nothing else shows.
 */
export function CalorieSection({ data }: { data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const { offer, lack, answer, isUnknown, isRetrying, retry } = data.calories;
  // The proposal being answered stays while the numbers of the page change underneath.
  const [held, setHeld] = useState<ReviewOffer | null>(null);
  const reply = async (open: ReviewOffer, send: Answer['accept']) => {
    setHeld(open);
    if (await send(open)) haptics.success();
    setHeld(null);
  };

  const shown = held ?? offer;
  if (isUnknown) {
    return (
      <Card>
        <LoadFailed text={t('tab.offer.failed')} isRetrying={isRetrying} onRetry={retry} />
      </Card>
    );
  }
  if (!shown && !answer.answered) return lack && lack.bars.length > 0 ? <LackCard lack={lack} hideNumbers={data.hideNumbers} /> : null;
  return (
    // One live region for both, so the answer and a failure are read out.
    <View accessibilityLiveRegion="polite">
      {shown ? (
        <OfferCard
          data={data}
          offer={shown}
          onAccept={() => void reply(shown, answer.accept)}
          onKeep={() => void reply(shown, answer.keep)}
        />
      ) : answer.answered ? (
        <AnsweredStrip answered={answer.answered} answer={answer} data={data} />
      ) : null}
    </View>
  );
}

function OfferCard({ data, offer, onAccept, onKeep }: { data: ReadyPlan; offer: ReviewOffer; onAccept: () => void; onKeep: () => void }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const { colors } = useTheme();
  const { hideNumbers, calories } = data;
  const { note } = data.where;
  const { busy, failed } = calories.answer;
  const { proposal, plan, fromKcal } = offer;
  const { direction, weighIns, loggedDays } = proposal;
  const kcal = { from: f.num(fromKcal), to: f.num(plan.kcal) };

  const why = offerWhy({
    direction,
    goal: data.goal,
    observedKg: calories.observedKg,
    plannedKg: calories.plannedKg,
    pace: note.kind === 'pace' ? note.pace.key : null,
  });
  const whyText = hideNumbers
    ? t(`tab.offer.whyHidden.${direction}`)
    : why
      ? t(`tab.offer.why.${why.key}`, { rate: f.num(why.rateKg, 2), plan: 'planKg' in why ? f.num(why.planKg, 2) : '' })
      : reviewWhyText(proposal, t, f);
  const basis = [
    weighIns !== null && loggedDays !== null
      ? t('tab.offer.facts', { sure: t(`tab.offer.${sureness(proposal.marginKcal)}`), loggedDays, weighIns, days: health.REVIEW_WINDOW_DAYS })
      : null,
    // Without a reason on the scale the text above already is about the burn.
    why && !hideNumbers
      ? t(calories.isMeasured ? 'tab.offer.burnNow' : 'tab.offer.burnFirst', {
          tdee: f.num(Math.round(proposal.estimatedKcal / 10) * 10),
          current: f.num(proposal.currentKcal),
        })
      : null,
    proposal.stepLimited && !hideNumbers ? t('review.step') : null,
  ].filter(Boolean);
  const change = f.num(Math.abs(plan.kcal - fromKcal));

  return (
    <Card role="region" aria-label={t('tab.offer.a11y')} style={{ borderWidth: 1.5, borderColor: colors.tint, padding: spacing.lg - 1.5 }}>
      <Text variant="headline" accessibilityRole="header">
        {hideNumbers ? t(`tab.offer.titleHidden.${direction}`) : t(`tab.offer.title.${direction}`, { kcal: change })}
      </Text>
      {hideNumbers ? null : (
        <View accessible accessibilityRole="image" accessibilityLabel={t('tab.offer.change', kcal)} style={styles.change}>
          <Text variant="metric" color="secondary">
            {kcal.from}
          </Text>
          <LineIcon name="chevron.right" size={20} strokeWidth={2.2} color="tertiary" />
          <Text variant="metric" color="tint">
            {kcal.to}
          </Text>
          <Text variant="subheadline" color="secondary">
            {t('tab.offer.unit')}
          </Text>
        </View>
      )}
      <Text variant="subheadline" style={styles.why}>
        {whyText}
      </Text>
      {basis.length > 0 ? (
        <Text variant="footnote" color="secondary" style={styles.basis}>
          {basis.join(' ')}
        </Text>
      ) : null}
      {failed === 'accept' || failed === 'keep' ? <Failed text={t(failed === 'accept' ? 'tab.offer.acceptError' : 'tab.offer.keepError')} /> : null}
      <View style={styles.buttons}>
        <Button
          title={hideNumbers ? t('tab.offer.acceptHidden') : t('tab.offer.accept', { kcal: kcal.to })}
          loading={busy === 'accept'}
          disabled={busy !== null}
          onPress={onAccept}
          style={styles.button}
        />
        <Button
          title={hideNumbers ? t('tab.offer.keepHidden') : t('tab.offer.keep', { kcal: kcal.from })}
          variant="gray"
          loading={busy === 'keep'}
          disabled={busy !== null}
          onPress={onKeep}
          style={styles.button}
        />
      </View>
    </Card>
  );
}

function AnsweredStrip({ answered, answer, data }: { answered: NonNullable<Answer['answered']>; answer: Answer; data: ReadyPlan }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  const { colors } = useTheme();
  const startsLater = answered.from !== null && time.compareDates(answered.from, data.today) > 0;
  const key = answered.decision === 'declined' ? 'kept' : startsLater ? 'tomorrow' : 'today';
  return (
    <FadeIn>
      <View style={[styles.strip, { backgroundColor: colors.tintSoft }]}>
        <LineIcon name="checkmark" size={20} strokeWidth={2.4} color="tint" />
        <Text variant="subheadline" style={styles.stripText}>
          {data.hideNumbers ? t(`tab.answered.${key}Hidden`) : t(`tab.answered.${key}`, { kcal: f.num(answered.kcal) })}
        </Text>
        <TextButton title={t('tab.answered.undo')} isBusy={answer.busy === 'undo'} onPress={() => void answer.undo()} />
      </View>
      {answer.failed === 'undo' ? <Failed text={t('tab.answered.undoError')} /> : null}
    </FadeIn>
  );
}

function LackCard({ lack, hideNumbers }: { lack: NonNullable<ReadyPlan['calories']['lack']>; hideNumbers: boolean }) {
  const { t } = useTranslation('plan');
  const f = useFormat();
  return (
    <Card role="region" aria-label={t('tab.lack.a11y')}>
      <Text variant="headline" accessibilityRole="header">
        {t('tab.lack.title')}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.lackBody}>
        {hideNumbers || lack.kcal === null ? t('tab.lack.bodyHidden') : t('tab.lack.body', { kcal: f.num(lack.kcal) })}
      </Text>
      <View style={styles.bars}>
        {lack.bars.map(({ key, have, need }) => (
          <View key={key} style={styles.bar}>
            <View style={styles.barHead}>
              <Text variant="subheadline" style={styles.barLabel}>
                {t(`tab.lack.${key}`)}
              </Text>
              <Text variant="subheadline" weight="600">
                {t(`tab.lack.more.${key}`, { count: need - have })}
              </Text>
            </View>
            <ProgressBar progress={have / need} height={6} accessibilityLabel={t(`tab.lack.${key}`)} />
          </View>
        ))}
      </View>
    </Card>
  );
}

function Failed({ text }: { text: string }) {
  return (
    <Text variant="footnote" color="destructive" style={styles.failed}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  change: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, marginTop: 10 },
  why: { marginTop: 10 },
  basis: { marginTop: spacing.sm },
  failed: { marginTop: spacing.sm },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 14 },
  // Two equal halves; one under the other when a text needs more room.
  button: { flexGrow: 1, minWidth: '48%', minHeight: 52, paddingHorizontal: spacing.md },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingLeft: spacing.lg, paddingRight: 6, borderRadius: 18 },
  stripText: { flex: 1, minWidth: 0, paddingVertical: 6 },
  lackBody: { marginTop: spacing.xs },
  bars: { gap: spacing.md, marginTop: 14 },
  bar: { gap: 6 },
  barHead: { flexDirection: 'row', gap: spacing.sm },
  barLabel: { flex: 1, minWidth: 0 },
});
