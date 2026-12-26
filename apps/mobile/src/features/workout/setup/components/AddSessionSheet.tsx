/**
 * "Thêm loại buổi" (WRK-40, step 1): the session types next to the five basic ones – Full Body and
 * single body parts. Each comes with AuraFit's exercises for the chosen place, ready to change.
 */
import { workout } from '@aurafit/core';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, GlassButton, GroupedList, ListRow, SymbolIcon, Text, spacing } from '@/ui';

import { useDayLabels } from '../../calendar/useDayLabels';
import { SPLIT_NAME } from '../../split';

export function AddSessionSheet({
  visible,
  shown,
  onPick,
  onClose,
}: {
  visible: boolean;
  /** Types already on the page. */
  shown: readonly workout.PersonalSplit[];
  onPick: (split: workout.PersonalSplit) => void;
  onClose: () => void;
}) {
  const { t } = useDayLabels();
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('setup.add.title')}
      maxHeight={0.9}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      <View style={styles.body}>
        <Text variant="footnote" color="secondary">
          {t('setup.add.note')}
        </Text>
        <GroupedList>
          {workout.EXTRA_SPLITS.filter((s) => !shown.includes(s)).map((split) => (
            <ListRow
              key={split}
              title={SPLIT_NAME[split]}
              subtitle={t(`schedule.edit.sub.${split}`)}
              trailing={<SymbolIcon name="plus" size={18} color="tint" weight="semibold" />}
              chevron={false}
              onPress={() => onPick(split)}
            />
          ))}
        </GroupedList>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
});
