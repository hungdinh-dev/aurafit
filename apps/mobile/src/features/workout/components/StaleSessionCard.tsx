/**
 * WRK-26 FR-8: a session left "in progress" on an earlier day (real data: one from 10/12 still open).
 * Offers "Kết thúc" (ends it at its last logged set) or "Huỷ buổi" on the Train tab instead of
 * letting it run for days. Resume stays possible for the running session on this device.
 * T1d (PO 19/12): shown in the Train tab's notice sheet (bell) instead of a card on the page.
 */
import type { time } from '@aurafit/core';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useLanguage } from '@/i18n';
import { Button, Card, SymbolIcon, Text, dialog, haptics, spacing } from '@/ui';

import { isServerSessionId, useCloseStaleSession } from '../api';
import { dayLabel } from './PastLogParts';

export function StaleSessionCard({
  sessionId,
  localDate,
  title,
  canResume,
  hasSets,
  level = 'surface',
  onClosed,
}: {
  sessionId: string;
  localDate: time.LocalDate;
  /** Name of the session when known (running session on this device). */
  title: string | null;
  canResume: boolean;
  /** Something was logged. Without a set the session can only be cancelled, never saved as done. */
  hasSets: boolean;
  /** `nested` inside a sheet. */
  level?: 'surface' | 'nested';
  /** After the session was ended or cancelled, or before resuming (closes the sheet). */
  onClosed?: () => void;
}) {
  const { t } = useTranslation('workout');
  const [language] = useLanguage();
  const close = useCloseStaleSession();

  const run = (status: 'completed' | 'cancelled') =>
    close.mutate(
      { sessionId, status },
      {
        onSuccess: () => {
          if (status === 'completed') haptics.success();
          else haptics.light();
          onClosed?.();
        },
        onError: () => haptics.error(),
      }
    );
  const cancel = async () => {
    // Nothing was logged, so there is nothing to lose: no question, and progress shows on the button.
    if (!hasSets) {
      run('cancelled');
      return;
    }
    haptics.warning();
    // On web a dialog opens behind an open sheet, where nobody can answer it: close the sheet first.
    onClosed?.();
    const ok = await dialog.confirm({
      title: t('pastLog.stale.cancelTitle'),
      message: t('pastLog.stale.cancelBody'),
      confirmLabel: t('pastLog.stale.cancel'),
      cancelLabel: t('pastLog.stale.keep'),
      destructive: true,
    });
    if (!ok) return;
    try {
      // The card is gone with its sheet: the promise, not `mutate` callbacks.
      await close.mutateAsync({ sessionId, status: 'cancelled' });
    } catch {
      haptics.error();
      await dialog.notify({ title: t('pastLog.stale.error') });
    }
  };

  return (
    <Card level={level} style={styles.card}>
      <View style={styles.row}>
        <SymbolIcon name="exclamationmark.circle" size={20} color="warning" />
        <View style={styles.flex}>
          <Text variant="headline">{t('pastLog.stale.title', { date: dayLabel(localDate, language) })}</Text>
          {title ? (
            <Text variant="subheadline" color="secondary">
              {title}
            </Text>
          ) : null}
        </View>
      </View>
      <Text variant="footnote" color="secondary">
        {t(hasSets ? 'pastLog.stale.body' : 'pastLog.stale.bodyEmpty')}
        {isServerSessionId(sessionId)
          ? ` ${t(hasSets ? 'pastLog.stale.auto' : 'pastLog.stale.autoEmpty')}`
          : null}
      </Text>
      {close.isError ? (
        <Text variant="footnote" color="destructive" accessibilityLiveRegion="polite">
          {t('pastLog.stale.error')}
        </Text>
      ) : null}
      <View style={styles.row}>
        {hasSets ? (
          <Button
            title={t('pastLog.stale.finish')}
            symbol="checkmark"
            size="medium"
            block
            style={styles.flex}
            loading={close.isPending && close.variables?.status === 'completed'}
            disabled={close.isPending}
            onPress={() => run('completed')}
          />
        ) : null}
        <Button
          title={t('pastLog.stale.cancel')}
          variant="tinted"
          size="medium"
          block
          destructive
          style={styles.flex}
          loading={close.isPending && close.variables?.status === 'cancelled'}
          disabled={close.isPending}
          onPress={() => void cancel()}
        />
      </View>
      {canResume ? (
        <Button
          title={t('plan.resume')}
          variant="plain"
          size="medium"
          block
          onPress={() => {
            onClosed?.();
            router.push({ pathname: '/workout/[sessionId]', params: { sessionId } });
          }}
        />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});
