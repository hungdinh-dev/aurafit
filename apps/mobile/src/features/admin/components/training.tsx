import { notifications, workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ThemedSwitch } from '@/features/appearance/components';
import type { TrainingRules } from '@/features/appConfig/training';
import { useLanguage } from '@/i18n';
import { Button, GroupedList, ListRow, MIN_TOUCH, SkeletonRows, Stepper, Text, radii, spacing, useTheme } from '@/ui';

import { adminErrorKey, useTrainingGaps } from '../api';
import { askedAt, tryRows } from '../trainingEditor';
import { AdminSection, Notice } from './common';

const LIMITS = workout.TRAINING_RULE_LIMITS;
/** Letter in the app icon of the push preview (logo stand-in, not translated). */
const BRAND_MARK = 'A';
/** A sample session name for the push preview. */
const SAMPLE_SESSION = 'Pull';

/** The two settings groups: ask and remind, and the automatic end. */
export function TrainingControls({ rules, onChange }: { rules: TrainingRules; onChange: (next: TrainingRules) => void }) {
  const { t } = useTranslation(['admin', 'common']);
  const { remindAfterMin: after, autoEndHours: end } = LIMITS;
  return (
    <>
      <GroupedList header={t('admin:training.forgot')} footer={t('admin:training.afterNote')}>
        <ListRow
          title={t('admin:training.remind')}
          subtitle={t('admin:training.remindSub')}
          subtitleLines={4}
          trailing={
            <ThemedSwitch
              value={rules.remind}
              accessibilityLabel={t('admin:training.remind')}
              onValueChange={(remind) => onChange({ ...rules, remind })}
            />
          }
        />
        <ListRow
          title={t('admin:training.after')}
          titleLines={4}
          subtitle={t('admin:training.afterSub', { ...after, value: workout.DEFAULT_TRAINING_RULES.remindAfterMin })}
          subtitleLines={4}
          trailing={
            <Stepper
              value={rules.remindAfterMin}
              // Switched off: both buttons rest.
              min={rules.remind ? after.min : rules.remindAfterMin}
              max={rules.remind ? after.max : rules.remindAfterMin}
              step={after.step}
              format={(v) => t('admin:training.minutes', { count: v })}
              onChange={(remindAfterMin) => onChange({ ...rules, remindAfterMin })}
              accessibilityLabel={t('admin:training.after')}
              decrementLabel={t('common:actions.decrease')}
              incrementLabel={t('common:actions.increase')}
            />
          }
        />
      </GroupedList>
      <GroupedList header={t('admin:training.abandoned')}>
        <ListRow
          title={t('admin:training.autoEnd')}
          subtitle={t('admin:training.autoEndSub', { ...end, value: workout.DEFAULT_TRAINING_RULES.autoEndHours })}
          subtitleLines={4}
          trailing={
            <Stepper
              value={rules.autoEndHours}
              min={end.min}
              max={end.max}
              step={end.step}
              format={(v) => t('admin:training.hours', { count: v })}
              onChange={(autoEndHours) => onChange({ ...rules, autoEndHours })}
              accessibilityLabel={t('admin:training.autoEnd')}
              decrementLabel={t('common:actions.decrease')}
              incrementLabel={t('common:actions.increase')}
            />
          }
        />
      </GroupedList>
      {workout.endsBeforeAnswer(rules) ? (
        <Notice tone="danger" text={t('admin:training.tooSoon', { margin: LIMITS.answerMin })} />
      ) : null}
    </>
  );
}

/** "Thử trên dữ liệu thật": how many recent sessions each threshold would have asked. */
export function TrainingTry({ rules }: { rules: TrainingRules }) {
  const { t } = useTranslation(['admin', 'common']);
  const { colors } = useTheme();
  const query = useTrainingGaps();
  const data = query.data;

  let content: React.ReactNode;
  if (query.isLoading) {
    content = <SkeletonRows rows={6} />;
  } else if (!data) {
    content = (
      <>
        <Notice tone="danger" title={t('admin:training.tryError')} text={t(`admin:${adminErrorKey(query.error)}`)} />
        <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={() => void query.refetch()} />
      </>
    );
  } else if (data.sessions === 0) {
    content = <Notice text={t('admin:training.tryEmpty', { days: data.days })} />;
  } else {
    content = (
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <Text variant="body" style={styles.sentence} accessibilityLiveRegion="polite">
          {rules.remind
            ? t('admin:training.trySentence', {
                minutes: rules.remindAfterMin,
                asked: askedAt(data, rules.remindAfterMin) ?? '—',
                count: data.sessions,
              })
            : t('admin:training.tryOff')}
        </Text>
        {tryRows(data, rules.remindAfterMin).map((row, i) => {
          const on = row.chosen && rules.remind;
          return (
            <View
              key={row.minutes}
              accessible
              style={[
                styles.row,
                i > 0 ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator } : null,
                on ? { backgroundColor: colors.tintSoft } : null,
              ]}>
              <Text variant="subheadline" weight={on ? '700' : '400'} style={styles.flex}>
                {t('admin:training.tryMinutes', { count: row.minutes })}
              </Text>
              <Text variant="subheadline" weight={on ? '700' : '400'}>
                {row.sessions == null ? '—' : t('admin:training.trySessions', { count: row.sessions })}
              </Text>
            </View>
          );
        })}
      </View>
    );
  }

  return (
    <AdminSection
      title={t('admin:training.tryTitle')}
      note={data && data.sessions > 0 ? t('admin:training.tryNote', { count: data.sessions, days: data.days }) : undefined}>
      {content}
    </AdminSection>
  );
}

/** "Người tập sẽ thấy": the push exactly as the server writes it. */
export function TrainingPushPreview({ rules }: { rules: TrainingRules }) {
  const { colors } = useTheme();
  const { t } = useTranslation('admin');
  const [language] = useLanguage();
  const push = notifications.timerPushText('workout_idle', language, { title: SAMPLE_SESSION, minutes: rules.remindAfterMin });
  return (
    <AdminSection title={t('training.pushTitle')} note={rules.remind ? undefined : t('training.pushOff')}>
      <View style={[styles.card, styles.pushCard, { backgroundColor: colors.surface }]}>
        <View accessible style={[styles.push, { backgroundColor: colors.surfaceNested, opacity: rules.remind ? 1 : 0.5 }]}>
          <View style={[styles.appIcon, { backgroundColor: colors.tint }]}>
            <Text variant="headline" weight="800" color="onTint">
              {BRAND_MARK}
            </Text>
          </View>
          <View style={styles.flex}>
            <Text variant="subheadline" weight="700">
              {push.title}
            </Text>
            <Text variant="subheadline">{push.body}</Text>
          </View>
        </View>
      </View>
    </AdminSection>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { borderRadius: radii.group, overflow: 'hidden' },
  sentence: { padding: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH, paddingHorizontal: spacing.lg },
  pushCard: { padding: spacing.md },
  push: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, padding: spacing.md, borderRadius: radii.inner },
  appIcon: { width: 38, height: 38, borderRadius: radii.tile, alignItems: 'center', justifyContent: 'center' },
});
