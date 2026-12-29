/**
 * WRK-26: the server ends a workout nobody ended. Checked at app start and each time the app comes
 * back to the front; this device then lets go of that session and says when it ended. Mounted once in
 * app/_layout.tsx.
 */
import { time } from '@aurafit/core';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CAPTURE_BUTTON_CLEARANCE } from '@/features/capture/CaptureButton';
import { IconButton, LiveRegion } from '@/features/pwa/components/BannerParts';
import { useLanguage } from '@/i18n';
import { deviceTimeZone } from '@/lib/locale';
import { GlassSurface, SymbolIcon, Text, radii, spacing, useTheme } from '@/ui';

import { formatDateTime, formatTime } from '../format';
import { leaveSession, useEndedNotice } from '../leaveSession';
import { ENDING_SESSION, useRunningServerSession } from '../serverSession';
import { reconcileSession } from '../sessionReconcile';
import { useWorkoutStore } from '../store';

const NOTICE_MS = 10_000;
const dismiss = () => useEndedNotice.setState({ endedAt: null });
const dayOf = (at: Date) => time.localDate(at, deviceTimeZone());

function useSessionEndCheck() {
  const qc = useQueryClient();
  const { data: server, dataUpdatedAt } = useRunningServerSession();
  useEffect(() => {
    const { active } = useWorkoutStore.getState();
    // "Lưu" / "Huỷ" on its way settles it itself.
    if (!server || active?.id !== server.id || qc.isMutating({ mutationKey: ENDING_SESSION }) > 0) return;
    const end = reconcileSession(active, server);
    if (!end) return;
    leaveSession(active, end);
    void qc.invalidateQueries({ queryKey: ['workout'] });
  }, [server, dataUpdatedAt, qc]);
}

export function SessionEndSync() {
  const { t } = useTranslation('workout');
  const [language] = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const endedAt = useEndedNotice((s) => s.endedAt);
  useSessionEndCheck();

  useEffect(() => {
    if (!endedAt) return;
    const timer = setTimeout(dismiss, NOTICE_MS);
    return () => clearTimeout(timer);
  }, [endedAt]);

  const format = endedAt && dayOf(new Date(endedAt)) === dayOf(new Date()) ? formatTime : formatDateTime;
  const text = endedAt ? t('session.autoEnded', { time: format(endedAt, language) }) : '';
  return (
    <View style={[styles.slot, { bottom: insets.bottom + CAPTURE_BUTTON_CLEARANCE }]}>
      <LiveRegion text={text} />
      {endedAt ? (
        <GlassSurface style={styles.card}>
          <SymbolIcon name="checkmark.circle.fill" size={20} color={colors.tintText} />
          <Text variant="subheadline" style={styles.text}>
            {text}
          </Text>
          <IconButton symbol="xmark" label={t('state.close')} onPress={dismiss} />
        </GlassSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: spacing.gutter, right: spacing.gutter, alignItems: 'center', pointerEvents: 'box-none' },
  card: {
    width: '100%',
    maxWidth: 480,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radii.inner + 2,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  text: { flex: 1 },
});
