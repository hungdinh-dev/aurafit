import { coach } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { RadioChip } from '@/features/notes/components/RadioChip';
import { useTaskText } from '@/features/week/taskText';
import { FadeIn, LIST_ICON_GAP, LineIcon, Text, spacing, useTheme, type SFSymbol } from '@/ui';

import { Tap } from './bits';

export type TaskRowProps = {
  /** `GroupedList` starts the hairline under the title of rows with an icon. */
  icon: SFSymbol;
  progress: coach.WeeklyTaskProgress;
  reason: string;
  /** What the task can become while the week is being edited, else null. */
  options: coach.WeeklyTask[] | null;
  onOpen: () => void;
  onPick: (task: coach.WeeklyTask) => void;
};

/** One task of the week: how far it is, why it is there and, while editing, what else it could be (board P6). */
export function TaskRow({ icon, progress, reason, options, onOpen, onPick }: TaskRowProps) {
  const { t } = useTranslation('plan');
  const { colors } = useTheme();
  const text = useTaskText();
  const { task, done, target } = progress;
  const title = text.title(task);

  const body = (
    <>
      <LineIcon name={icon} />
      <View style={styles.texts}>
        <View style={styles.head}>
          <Text weight="600" style={styles.title}>
            {title}
          </Text>
          <Text variant="footnote" color="secondary">
            {text.progress(progress)}
          </Text>
        </View>
        <View accessible accessibilityRole="image" accessibilityLabel={text.progressA11y(progress)} style={styles.dots}>
          {Array.from({ length: target }, (_, i) => (
            <View key={i} style={[styles.dot, { backgroundColor: i < done ? colors.tint : colors.fill }]} />
          ))}
        </View>
        <Text variant="footnote" color="secondary">
          {reason}
        </Text>
        {options ? (
          <FadeIn style={styles.options} role="radiogroup" aria-label={t('tab.week.optionsA11y', { task: title })}>
            {options.map((o) => (
              <RadioChip key={o.code} label={text.title(o)} isOn={o.code === task.code} onPress={() => onPick(o)} />
            ))}
          </FadeIn>
        ) : null}
      </View>
    </>
  );
  if (options) return <View style={styles.row}>{body}</View>;
  return (
    <Tap isRow label={[title, text.progressA11y(progress), reason].join('. ')} onPress={onOpen} style={styles.row}>
      {body}
    </Tap>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: LIST_ICON_GAP, paddingVertical: 14, paddingHorizontal: spacing.lg },
  texts: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  title: { flex: 1, minWidth: 0 },
  dots: { flexDirection: 'row', gap: spacing.xs, marginTop: 7, marginBottom: 6 },
  dot: { width: 22, height: 8, borderRadius: 4 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 10 },
});
