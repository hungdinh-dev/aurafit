import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, EnterScrollView, LineIcon, MIN_TOUCH, PressScale, Text, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

/** Web only: the segments change colour softly, native just switches. */
const SEGMENT_FADE = { transitionProperty: 'background-color', transitionDuration: '250ms' } as unknown as ViewStyle;

/**
 * Layout of every page of the weekly meeting: progress, "Buổi hẹn tuần 4" and the close button on top,
 * the content, and the buttons pinned below it. A new `page` starts at the top and plays the entrance.
 */
export function MeetingFrame({ week, progress, page, done = false, onClose, footer, children }: {
  /** Plan week of the meeting; null while it is unknown. */
  week: number | null;
  /** Omit on pages outside the steps; `step: 0` while loading. */
  progress?: { step: number; steps: number };
  page: string;
  /** Nothing is left to do later. */
  done?: boolean;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        {progress ? <Segments {...progress} /> : null}
        <View style={styles.titleRow}>
          <Text variant="footnote" color="secondary" numberOfLines={1} style={styles.fill}>
            {week === null ? t('meeting.title') : t('meeting.titleWeek', { week })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(done ? 'meeting.leave' : 'meeting.close')}
            onPress={onClose}
            onFocus={ring.onFocus}
            onBlur={ring.onBlur}
            style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }, ring.style]}>
            <LineIcon name="xmark" size={22} strokeWidth={2} />
          </Pressable>
        </View>
      </View>
      <EnterScrollView key={page} style={styles.fill} contentContainerStyle={styles.content}>
        {children}
      </EnterScrollView>
      {footer ? (
        <View
          style={[
            styles.footer,
            { paddingBottom: insets.bottom + spacing.md, backgroundColor: colors.background, borderTopColor: colors.separator },
          ]}>
          {footer}
        </View>
      ) : null}
    </View>
  );
}

function Segments({ step, steps }: { step: number; steps: number }) {
  const { t } = useTranslation('weekly');
  const { colors } = useTheme();
  const known = step > 0;
  return (
    <View
      accessible={known}
      accessibilityRole={known ? 'progressbar' : undefined}
      accessibilityLabel={known ? t('meeting.step', { step, steps }) : undefined}
      accessibilityValue={{ min: 1, max: steps, now: Math.max(1, step) }}
      // react-native-web ignores `accessibilityValue`.
      aria-valuemin={known ? 1 : undefined}
      aria-valuemax={known ? steps : undefined}
      aria-valuenow={known ? step : undefined}
      style={styles.segments}>
      {Array.from({ length: steps }, (_, i) => (
        <View key={i} style={[styles.segment, { backgroundColor: i < step ? colors.tint : colors.fill }, SEGMENT_FADE]} />
      ))}
    </View>
  );
}

/** Back (from the second page on) and the one main action of the page. */
export function MeetingFooter({ onBack, title, onPress, disabled, loading, note, error }: {
  onBack?: () => void;
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  /** Why the main button is not ready, when the page alone does not show it. */
  note?: string | null;
  /** What did not work: the main button then tries again. */
  error?: string | null;
}) {
  const { t } = useTranslation('common');
  const { colors, isDark } = useTheme();
  const ring = useFocusRing(colors.tint);
  // An open question comes first: until it is answered nothing can be tried again.
  const failed = note ? null : error;
  return (
    <>
      {/* The wrapper stays, so a screen reader hears the line when it comes in. */}
      <View aria-live="polite">
        {note ? (
          <Text variant="footnote" color="secondary" align="center" style={styles.said}>
            {note}
          </Text>
        ) : null}
      </View>
      {failed ? (
        <Text variant="footnote" color="destructive" align="center" accessibilityRole="alert" style={styles.said}>
          {failed}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        {onBack ? (
          <PressScale
            accessibilityRole="button"
            accessibilityLabel={t('actions.back')}
            disabled={loading}
            onPress={() => {
              haptics.light();
              onBack();
            }}
            onFocus={ring.onFocus}
            onBlur={ring.onBlur}
            style={[styles.back, { backgroundColor: colors.fill, borderColor: isDark ? colors.glassBorder : 'transparent' }, ring.style]}
            pressedStyle={styles.pressed}>
            <LineIcon name="chevron.left" size={22} strokeWidth={2.2} />
          </PressScale>
        ) : null}
        <Button title={failed ? t('actions.retry') : title} onPress={onPress} disabled={disabled} loading={loading} style={styles.fill} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingHorizontal: spacing.gutter },
  segments: { flexDirection: 'row', gap: 5 },
  segment: { flex: 1, height: 4, borderRadius: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH },
  // The cross lines up with the page's right edge, its touch area reaches past it.
  close: { width: MIN_TOUCH, height: MIN_TOUCH, borderRadius: MIN_TOUCH / 2, alignItems: 'center', justifyContent: 'center', marginRight: -11 },
  content: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xs, paddingBottom: spacing.xl, flexGrow: 1 },
  footer: { paddingHorizontal: spacing.gutter, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  said: { marginBottom: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  back: { width: 64, height: 56, borderRadius: radii.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
