import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text, haptics, spacing, useTheme } from '@/ui';

import { FEELINGS, type Feeling } from '../form';
import { useTextScale } from '../useCheckinText';
import { FaceIcon } from './FaceIcon';

/** Five faces; tapping the chosen one again takes the answer back (board CI1a). */
export function FeelingCard({ value, onPick }: { value: number | null; onPick: (value: Feeling) => void }) {
  const { t } = useTranslation('checkin');
  const { colors } = useTheme();
  const scale = useTextScale();
  return (
    <View style={[styles.card, { backgroundColor: colors.surfaceNested }]}>
      <Text variant="headline" style={styles.title}>
        {t('feeling.title')}
      </Text>
      <View role="radiogroup" aria-label={t('feeling.group')} style={styles.row}>
        {FEELINGS.map((f) => {
          const on = f === value;
          return (
            <Pressable
              key={f}
              role="radio"
              aria-checked={on}
              aria-label={t(`feeling.level.${f}`)}
              onPress={() => {
                haptics.selection();
                onPick(f);
              }}
              style={({ pressed }) => [styles.face, { backgroundColor: on ? colors.tintSoft : 'transparent', opacity: pressed ? 0.6 : 1 }]}>
              <FaceIcon value={f} size={30} color={on ? 'tint' : 'secondary'} />
              <Text variant="caption" align="center" color={on ? 'tint' : 'secondary'} style={{ fontSize: 11 * scale, lineHeight: 14 * scale }}>
                {t(`feeling.level.${f}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, paddingTop: spacing.md, paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  title: { paddingHorizontal: spacing.sm, paddingBottom: 6 },
  row: { flexDirection: 'row', gap: 2 },
  // Icons stay on one line when a name takes two (320-px phones).
  face: { flex: 1, minHeight: 68, borderRadius: 16, alignItems: 'center', paddingVertical: 10, gap: spacing.xs },
});
