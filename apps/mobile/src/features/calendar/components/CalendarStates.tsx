/** The calendar while it loads or when it could not (board LC1), and the quiet line for notes that did not load. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { useNotes } from '@/features/notes/api';
import { Button, Card, Skeleton, SkeletonGroup, SymbolIcon, Text, radii, spacing } from '@/ui';

/** Day heads, one row of chips and eight hours. */
const HOURS_PX = 64 + 36 + 448;
/** Weekdays and the padding of the card. */
const MONTH_HEAD_PX = 38;
const MONTH_WEEK_PX = 84;

/** `weeks` of a month, or null for the hours. */
export function CalendarSkeleton({ weeks }: { weeks: number | null }) {
  return (
    <SkeletonGroup style={styles.skeleton}>
      <Skeleton height={weeks === null ? HOURS_PX : MONTH_HEAD_PX + weeks * MONTH_WEEK_PX} radius={radii.group} />
      <Skeleton width={220} />
    </SkeletonGroup>
  );
}

export function CalendarError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['calendar', 'common']);
  return (
    <Card style={styles.error}>
      <SymbolIcon name="wifi.slash" size={26} color="secondary" />
      <Text variant="headline" accessibilityRole="header" style={styles.errorTitle}>
        {t('error.title')}
      </Text>
      <Text variant="subheadline" color="secondary">
        {t('error.body')}
      </Text>
      <Button title={t('common:actions.retry')} variant="gray" size="medium" onPress={onRetry} style={styles.retry} />
    </Card>
  );
}

/** Training is there, the notes of a signed-in user are not: one line, no card. It stays while a retry runs. */
export function NotesError({ notes }: { notes: Pick<ReturnType<typeof useNotes>, 'ready' | 'missing' | 'isLoading' | 'refetch'> }) {
  const { t } = useTranslation(['calendar', 'common']);
  const [isAsked, setAsked] = useState(false);
  // Offline there is no error: the request waits.
  const isFailed = !notes.ready && !notes.missing && !notes.isLoading;
  const isRetrying = isAsked && notes.isLoading;
  if (!isFailed && !isRetrying) return null;
  return (
    <View style={styles.line} accessibilityLiveRegion="polite">
      <Text variant="footnote" color="secondary" style={styles.lineText}>
        {t('error.notes')}
      </Text>
      <Button
        title={t('common:actions.retry')}
        variant="plain"
        size="medium"
        loading={isRetrying}
        onPress={() => {
          setAsked(true);
          notes.refetch();
        }}
        style={styles.lineButton}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: 14 },
  error: { gap: 6, paddingHorizontal: 20, paddingVertical: 22 },
  errorTitle: { marginTop: spacing.xs },
  retry: { marginTop: spacing.sm },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingLeft: spacing.xs },
  lineText: { flex: 1 },
  lineButton: { paddingHorizontal: spacing.md },
});
