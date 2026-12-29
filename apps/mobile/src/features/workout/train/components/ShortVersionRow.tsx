import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Chip, MIN_TOUCH, Text, spacing } from '@/ui';

import type { ShortChoice } from '../useShortToday';

/** "Bản 20 phút" of today's session, for today only, and what it leaves out once it is on. */
export function ShortVersionRow({ on, version, onToggle }: ShortChoice) {
  const { t } = useTranslation('workout');
  const { leftOut: count, keepsMain } = version;
  const what = count === 0 ? t('train.today.short.same') : t(keepsMain ? 'train.today.short.cut' : 'train.today.short.cutMain', { count });
  return (
    <View style={styles.row}>
      <Chip
        label={t('train.today.short.chip')}
        selected={on}
        symbol="clock"
        disabled={onToggle === null}
        onPress={() => onToggle?.()}
        style={styles.chip}
      />
      <View aria-live="polite" style={on ? styles.what : null}>
        {on ? (
          <Text variant="footnote" color="secondary">
            {what}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: spacing.md, rowGap: spacing.xs },
  chip: { minHeight: MIN_TOUCH },
  // Next to the chip while it has room for two short lines there, else below it (320 px, English).
  what: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
