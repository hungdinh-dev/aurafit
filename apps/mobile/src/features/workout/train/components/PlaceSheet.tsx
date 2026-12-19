/**
 * "Hôm nay bạn tập ở đâu?" (T1c, PO 19/12): gym is the default; the place pill on today's card opens
 * this sheet to change the place for today only. The default is changed in Lịch tập › Mặc định.
 * The gear link (Kho dụng cụ) moved here from the old segmented control on the Train tab.
 */
import type { workout } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, GlassButton, GroupedList, ListRow, Text, haptics, spacing } from '@/ui';

import { RadioOption } from '../../calendar/components/ChoiceParts';

export const PLACE_KINDS: readonly workout.EquipmentProfileKind[] = ['gym', 'home', 'bodyweight'];

export function PlaceSheet({
  visible,
  onClose,
  value,
  defaultKind,
  onChange,
  onOpenGear,
}: {
  visible: boolean;
  onClose: () => void;
  /** Place used today. */
  value: workout.EquipmentProfileKind;
  defaultKind: workout.EquipmentProfileKind;
  onChange: (kind: workout.EquipmentProfileKind) => void;
  onOpenGear: () => void;
}) {
  const { t } = useTranslation('workout');
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('plan.where')}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      <View style={styles.body}>
        <View style={styles.options} accessibilityRole="radiogroup">
          {PLACE_KINDS.map((k) => (
            <RadioOption
              key={k}
              title={t(`equipmentKind.${k}`)}
              badge={k === defaultKind ? t('train.place.default') : null}
              checked={value === k}
              onPress={() => {
                haptics.selection();
                onChange(k);
                onClose();
              }}
            />
          ))}
        </View>
        <Text variant="footnote" color="secondary" style={styles.note}>
          {t('train.place.note', { place: t(`equipmentKind.${defaultKind}`) })}
        </Text>
        <GroupedList>
          <ListRow
            icon="dumbbell"
            title={t('plan.gear')}
            onPress={() => {
              onClose();
              onOpenGear();
            }}
          />
        </GroupedList>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md, paddingBottom: spacing.lg },
  options: { gap: 10 },
  note: { paddingHorizontal: spacing.xs },
});
