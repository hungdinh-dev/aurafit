import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ErrorCard } from '@/features/workout/components/common';
import { LineIcon, Skeleton, SkeletonCard, SkeletonGroup, SkeletonText, spacing } from '@/ui';

import { MeetingFooter, MeetingFrame } from './MeetingFrame';
import { StepTitle } from './StepTitle';

/** A page without steps: the meeting opens later, or there is no plan to look back on. */
export function InfoPage({ title, text, action, onAction, onClose }: {
  title: string;
  text: string;
  action: string;
  onAction: () => void;
  onClose: () => void;
}) {
  return (
    <MeetingFrame week={null} page="info" done onClose={onClose} footer={<MeetingFooter title={action} onPress={onAction} />}>
      <LineIcon name="clock.arrow.circlepath" size={44} color="tint" style={styles.icon} />
      <StepTitle title={title} text={text} />
    </MeetingFrame>
  );
}

/** First load, in the shape of step 1. */
export function LoadingPage({ week = null, onClose }: { week?: number | null; onClose: () => void }) {
  const { t } = useTranslation('weekly');
  return (
    <MeetingFrame
      week={week}
      progress={{ step: 0, steps: 4 }}
      page="loading"
      onClose={onClose}
      footer={<MeetingFooter title={t('meeting.next')} disabled onPress={() => {}} />}>
      <SkeletonGroup>
        <Skeleton width="82%" height={24} radius={12} style={styles.heading} />
        <SkeletonText width="64%" style={styles.text} />
      </SkeletonGroup>
      <SkeletonCard style={styles.week}>
        <View style={styles.days}>
          {Array.from({ length: 7 }, (_, i) => (
            <View key={i} style={styles.day}>
              <SkeletonText variant="caption" width={16} />
              <Skeleton width={34} height={34} radius={17} />
            </View>
          ))}
        </View>
      </SkeletonCard>
      <SkeletonCard style={styles.card} />
      <SkeletonText variant="footnote" width="58%" style={styles.note} />
    </MeetingFrame>
  );
}

/** Nothing could be loaded. */
export function FailedPage({ onRetry, onClose }: { onRetry: () => void; onClose: () => void }) {
  const { t } = useTranslation('weekly');
  return (
    <MeetingFrame week={null} page="failed" onClose={onClose}>
      <ErrorCard message={t('meeting.loadError')} onRetry={onRetry} />
    </MeetingFrame>
  );
}

const styles = StyleSheet.create({
  // The glyph keeps some room around itself: this lines it up with the text.
  icon: { marginTop: spacing.md, marginBottom: spacing.md, marginLeft: -5 },
  heading: { marginVertical: 5 },
  text: { marginTop: 6 },
  week: { marginTop: 18, paddingVertical: 14, paddingHorizontal: spacing.md },
  days: { flexDirection: 'row', gap: spacing.xs },
  day: { flex: 1, alignItems: 'center', gap: 6 },
  card: { marginTop: spacing.md },
  note: { marginTop: 14, marginHorizontal: spacing.xs },
});
