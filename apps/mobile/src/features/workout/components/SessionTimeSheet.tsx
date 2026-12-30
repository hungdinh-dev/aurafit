import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { BottomSheet, Button, GlassButton, Text, haptics, radii, spacing, useTheme } from '@/ui';

import { formatLongDate } from '../format';
import { onSessionDay, validateWheels, wheelsOf, windowMinutes, windowOfWheels, type SessionWindow, type WheelTimes } from '../pastLog';
import { useNow } from '../restTimer';
import { TimeRangeWheels } from './TimeRangeWheels';
import { MovedSetsNote, TimeErrorNote, TimeTotals } from './TimeTotals';

/**
 * "Giờ tập" on the summary before saving (WRK-46): a draft that only "Xong" applies; closing the
 * sheet throws it away.
 */
export function SessionTimeSheet({
  visible,
  name,
  window,
  base,
  setTimes,
  onClose,
  onDone,
}: {
  visible: boolean;
  /** Session title for the line under the heading. */
  name: string;
  /** What "Lưu" would save now. */
  window: SessionWindow;
  /** Real start → when "finish" was pressed: the "old" numbers. */
  base: SessionWindow;
  setTimes: readonly string[];
  onClose: () => void;
  onDone: (window: SessionWindow) => void;
}) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const [language] = useLanguage();
  const zone = deviceTimeZone();
  const now = useNow(30_000, true);
  const [draft, setDraft] = useState<WheelTimes | null>(null);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    // Reset on opening, not on closing: the wheels must not jump while the sheet slides away.
    if (visible) setDraft(null);
  }
  const times = draft ?? wheelsOf(window, zone);
  const picked = draft ? onSessionDay(draft, base, zone) : null;
  const next = picked ? windowOfWheels(picked, window, zone) : window;
  const error = picked ? validateWheels(picked, new Date(now), zone) : null;
  const subtitle = `${name} · ${formatLongDate(next.startedAt, language)}`;

  const done = () => {
    if (picked && validateWheels(picked, new Date(), zone)) {
      haptics.error();
      return;
    }
    if (picked) onDone(next);
    onClose();
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('sessionTime.title')}
      scroll={false}
      maxHeight={0.94}
      headerRight={<GlassButton symbol="xmark" size={44} accessibilityLabel={t('sessionTime.closeA11y')} onPress={onClose} />}>
      <Text variant="footnote" color="secondary" style={styles.sub}>
        {subtitle}
      </Text>
      <TimeRangeWheels value={times} onChange={setDraft} />
      {error ? (
        <TimeErrorNote error={error} now={now} />
      ) : (
        <View style={styles.block}>
          <View style={[styles.totals, { backgroundColor: colors.fill }]}>
            <TimeTotals oldMin={windowMinutes(base)} newMin={windowMinutes(next)} />
          </View>
          <MovedSetsNote setTimes={setTimes} from={base} to={next} />
        </View>
      )}
      <Button title={t('sessionTime.done')} disabled={!!error} onPress={done} />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  /** Belongs to the heading above, not to the wheels below. */
  sub: { marginTop: -spacing.md },
  block: { gap: spacing.sm },
  totals: { borderRadius: radii.inner, paddingHorizontal: spacing.lg },
});
