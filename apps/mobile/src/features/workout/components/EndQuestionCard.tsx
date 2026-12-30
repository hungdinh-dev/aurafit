import { type workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { Card, MIN_TOUCH, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { formatNumber, formatTime } from '../format';
import { windowMinutes } from '../pastLog';
import type { ReviewTime } from '../useReviewTime';
import { barFraction, labelCentre, showsEndLabel } from './endBar';

type Option = { key: string; title: string; detail: string; on: boolean; estimate?: boolean; onPress: () => void };

const percent = (fraction: number) => `${fraction * 100}%` as const;

/**
 * WRK-46 · "Bạn tập xong lúc nào?": the silence on a bar from start to the pressed time, then the
 * suggested end, a time of the user's own and the pressed time.
 */
export function EndQuestionCard({
  question,
  review,
  onPickTime,
}: {
  question: workout.EndQuestion;
  review: ReviewTime;
  /** Opens the time wheels. */
  onPickTime: () => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [language] = useLanguage();
  const { base, window, setTimes, choice, choose } = review;
  const at = (iso: string) => formatTime(iso, language);
  const { reason, gapMin, setsAfter } = question;
  const from = at(question.gapFrom);
  const pressed = at(base.endedAt);
  const minutes = windowMinutes(base);
  const custom = choice === 'custom';

  const title = reason === 'break' ? t('endQuestion.titleBreak') : t('endQuestion.title');
  const body =
    reason === 'late_ticks'
      ? t('endQuestion.body.late', { from, to: at(question.gapTo ?? base.endedAt), count: setsAfter })
      : reason === 'idle'
        ? t('endQuestion.body.idle', { from, to: pressed })
        : t('endQuestion.body.break', { minutes: gapMin, count: setsAfter });

  const own: Option = {
    key: 'custom',
    title: custom ? `${at(window.startedAt)} – ${at(window.endedAt)}` : t('endQuestion.custom'),
    detail: custom ? t('endQuestion.customChosen') : t('endQuestion.customHint'),
    on: custom,
    onPress: onPickTime,
  };
  const options: Option[] =
    reason === 'break'
      ? [
          {
            key: 'pressed',
            title: t('endQuestion.right', { time: pressed }),
            detail: t('endQuestion.keep', { minutes }),
            on: !custom,
            onPress: () => choose('pressed'),
          },
          own,
        ]
      : [
          {
            key: 'suggested',
            title: t('endQuestion.about', { time: at(question.suggestedEnd) }),
            detail:
              reason === 'late_ticks'
                ? t('endQuestion.how.late', { from, count: setsAfter, pace: formatNumber(question.paceMin ?? 0, language, 1) })
                : t('endQuestion.how.idle', { from }),
            on: choice === 'suggested',
            estimate: true,
            onPress: () => choose('suggested'),
          },
          own,
          {
            key: 'pressed',
            title: t('endQuestion.still', { time: pressed }),
            detail: t('endQuestion.keep', { minutes }),
            on: choice === 'pressed',
            onPress: () => choose('pressed'),
          },
        ];

  const pos = (iso: string) => barFraction(iso, base.startedAt, base.endedAt);
  const fillFrom = pos(window.startedAt);
  const fillTo = pos(window.endedAt);
  const gap = t('endQuestion.gap', { minutes: gapMin });
  const gapCentre = labelCentre((pos(question.gapFrom) + pos(question.gapTo ?? base.endedAt)) / 2);

  return (
    <Card padding={0}>
      <View style={styles.head}>
        <Text variant="headline" accessibilityRole="header">
          {title}
        </Text>
        <Text variant="subheadline" color="secondary">
          {body}
        </Text>
      </View>

      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('endQuestion.barA11y', {
          from: at(base.startedAt),
          to: pressed,
          end: at(window.endedAt),
          count: setTimes.length,
          gap,
        })}
        style={styles.bar}>
        <View style={[styles.track, { backgroundColor: colors.fill }]} />
        <View
          style={[styles.track, { backgroundColor: colors.tint, left: percent(fillFrom), width: percent(Math.max(0, fillTo - fillFrom)) }]}
        />
        {setTimes.map((time, i) => (
          <View key={i} style={[styles.tick, { backgroundColor: colors.label, left: percent(pos(time)) }]} />
        ))}
        <Text variant="caption" color="secondary" align="center" style={[styles.gap, { left: percent(gapCentre) }]}>
          {gap}
        </Text>
        <Text variant="caption" color="secondary" style={styles.barStart}>
          {at(base.startedAt)}
        </Text>
        {showsEndLabel(fillTo) ? (
          <Text variant="caption" color="tint" align="center" style={[styles.barEnd, { left: percent(fillTo) }]}>
            {at(window.endedAt)}
          </Text>
        ) : null}
        <Text variant="caption" color="secondary" style={styles.barPressed}>
          {pressed}
        </Text>
      </View>

      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.options}>
        {options.map((o, i) => (
          <Pressable
            key={o.key}
            accessibilityRole="radio"
            accessibilityState={{ checked: o.on }}
            // react-native-web drops `accessibilityState`; the ARIA prop reaches both.
            aria-checked={o.on}
            accessibilityLabel={[o.title, o.estimate ? t('endQuestion.estimate') : null, o.detail].filter(Boolean).join('. ')}
            onPress={() => {
              haptics.selection();
              o.onPress();
            }}
            style={({ pressed: down }) => [styles.option, { opacity: down ? 0.7 : 1 }]}>
            {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
            <View style={[styles.radio, o.on ? { borderColor: colors.tint, borderWidth: 7 } : { borderColor: colors.separatorStrong }]} />
            <View style={styles.text}>
              <View style={styles.titleRow}>
                <Text variant="body" weight="600">
                  {o.title}
                </Text>
                {o.estimate ? (
                  <View style={[styles.tag, { backgroundColor: colors.fill }]}>
                    <Text variant="caption" weight="600" color="secondary">
                      {t('endQuestion.estimate')}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text variant="footnote" color="secondary">
                {o.detail}
              </Text>
            </View>
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

const LABEL = 120;

const styles = StyleSheet.create({
  head: { paddingTop: 18, paddingHorizontal: 18, gap: spacing.xxs },
  bar: { height: 56, marginTop: 14, marginBottom: spacing.xs, marginHorizontal: 18 },
  track: { position: 'absolute', left: 0, right: 0, top: 24, height: 8, borderRadius: 4 },
  tick: { position: 'absolute', top: 20, width: 2, height: 16, borderRadius: 1, marginLeft: -1 },
  gap: { position: 'absolute', top: 0, width: LABEL, marginLeft: -LABEL / 2 },
  barStart: { position: 'absolute', left: 0, top: 40 },
  barEnd: { position: 'absolute', top: 40, width: LABEL / 2, marginLeft: -LABEL / 4 },
  barPressed: { position: 'absolute', right: 0, top: 40 },
  options: { paddingBottom: 6 },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: Math.max(60, MIN_TOUCH), paddingVertical: 10, paddingHorizontal: 18 },
  divider: { position: 'absolute', top: 0, left: 18, right: 0, height: StyleSheet.hairlineWidth },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2 },
  text: { flex: 1, gap: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  tag: { borderRadius: radii.pill, paddingHorizontal: spacing.sm },
});
