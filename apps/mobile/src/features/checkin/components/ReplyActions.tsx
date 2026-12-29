import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkoutStore } from '@/features/workout/store';
import { Button, LineIcon, MIN_TOUCH, Text, haptics, spacing, useTheme } from '@/ui';

import { useTextScale } from '../useCheckinText';

/** Room one of two buttons side by side needs at the default text size. */
const HALF_WIDTH = 150;

/**
 * What the user can do with the reply (board CI1c): go on with the day, or first make today's session
 * the 20-minute version. That choice is for today only and can be taken back here or on the Train tab.
 */
export function ReplyActions({ today, offerShort, hasSession, onEdit, onClose }: {
  today: string;
  offerShort: boolean;
  /** A session is still open today. */
  hasSession: boolean;
  onEdit: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation('checkin');
  const { colors } = useTheme();
  const router = useRouter();
  const switched = useWorkoutStore((s) => s.shortDate === today) && hasSession;
  const setShort = useWorkoutStore((s) => s.setShort);
  // Side by side while both names fit, else one under the other.
  const half = { flexBasis: HALF_WIDTH * useTextScale() };

  const toToday = () => {
    onClose();
    router.navigate('/today');
  };

  return (
    <View aria-live="polite" style={styles.actions}>
      {switched ? (
        <View style={[styles.switched, { backgroundColor: colors.tintSoft }]}>
          <LineIcon name="checkmark" size={20} strokeWidth={2.4} color={colors.tintText} />
          <Text variant="subheadline" weight="600" style={styles.switchedText}>
            {t('cta.switched')}
          </Text>
          <Pressable
            role="button"
            onPress={() => {
              haptics.selection();
              setShort(today, false);
            }}
            style={({ pressed }) => [styles.undo, { opacity: pressed ? 0.6 : 1 }]}>
            <Text variant="subheadline" weight="600" color="tint">
              {t('cta.undo')}
            </Text>
          </Pressable>
        </View>
      ) : null}
      {offerShort && !switched ? (
        <View style={styles.pair}>
          <Button title={t('cta.short')} style={[styles.half, half]} onPress={() => setShort(today, true)} />
          <Button title={t('cta.keep')} variant="gray" style={[styles.half, half]} onPress={onClose} />
        </View>
      ) : (
        <Button title={t('cta.today')} onPress={toToday} />
      )}
      <Button title={t('edit')} variant="plain" size="medium" style={styles.edit} onPress={onEdit} />
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { gap: spacing.sm },
  switched: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56, borderRadius: 28, paddingLeft: spacing.lg, paddingRight: spacing.xs },
  switchedText: { flex: 1 },
  undo: { minHeight: MIN_TOUCH, justifyContent: 'center', paddingHorizontal: spacing.md },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  half: { flexGrow: 1, flexShrink: 1, paddingHorizontal: spacing.md },
  edit: { alignSelf: 'center', marginTop: -spacing.xs },
});
