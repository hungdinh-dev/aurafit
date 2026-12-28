/**
 * Train tab notices (T1c / T1d, PO 19/12): a bell in the header with a count replaces the big
 * "session not finished" card. The sheet lists the notices: a session left in progress on an
 * earlier day (end or cancel it) and, when it differs from the current one, the week suggested from
 * the survey's training days (WRK-33).
 */
import type { time } from '@aurafit/core';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BottomSheet, Button, Card, GlassButton, SymbolIcon, Text, spacing, useTheme } from '@/ui';

import { StaleSessionCard } from '../../components/StaleSessionCard';

export interface StaleNotice {
  id: string;
  localDate: time.LocalDate;
  title: string | null;
  canResume: boolean;
  /** At least one set was logged. */
  hasSets: boolean;
}

export interface ScheduleNotice {
  /** "T2 Push · T3 Pull · …". */
  days: string;
  /** No program yet (true) or a program on other days (false). */
  isNew: boolean;
}

/** Header bell with the number of notices (no badge at 0). */
export function NoticeBell({ count, onPress }: { count: number; onPress: () => void }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  return (
    <View>
      <GlassButton
        symbol="bell.fill"
        accessibilityLabel={count > 0 ? t('train.notices.bellCount', { count }) : t('train.notices.bell')}
        onPress={onPress}
      />
      {count > 0 ? (
        <View pointerEvents="none" style={[styles.badge, { backgroundColor: colors.tint, borderColor: colors.background }]}>
          <Text variant="caption" weight="700" style={{ color: colors.onTint }} accessibilityElementsHidden importantForAccessibility="no">
            {count > 9 ? '9+' : String(count)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function TrainNoticeSheet({
  visible,
  onClose,
  stale,
  schedule,
  onOpenSchedule,
}: {
  visible: boolean;
  onClose: () => void;
  stale: StaleNotice | null;
  schedule: ScheduleNotice | null;
  onOpenSchedule: () => void;
}) {
  const { t } = useTranslation('workout');
  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title={t('train.notices.title')}
      headerRight={<GlassButton symbol="xmark" size={36} accessibilityLabel={t('state.close')} onPress={onClose} />}>
      <View style={styles.list}>
        {stale ? (
          <StaleSessionCard
            sessionId={stale.id}
            localDate={stale.localDate}
            title={stale.title}
            canResume={stale.canResume}
            hasSets={stale.hasSets}
            level="nested"
            onClosed={onClose}
          />
        ) : null}
        {schedule ? (
          <Card level="nested" style={styles.row}>
            <SymbolIcon name="calendar" size={20} color="tint" />
            <View style={styles.flex}>
              <Text variant="headline">{schedule.isNew ? t('train.notices.scheduleNew') : t('train.notices.scheduleDiffers')}</Text>
              <Text variant="footnote" color="secondary">
                {schedule.days}
              </Text>
            </View>
            <Button
              title={t('train.notices.view')}
              variant="tinted"
              size="small"
              onPress={() => {
                onClose();
                onOpenSchedule();
              }}
            />
          </Card>
        ) : null}
        {!stale && !schedule ? (
          <Text variant="subheadline" color="secondary" align="center" style={styles.empty}>
            {t('train.notices.empty')}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { gap: spacing.md, paddingBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1, minWidth: 0, gap: 2 },
  empty: { paddingVertical: spacing.xl },
});
