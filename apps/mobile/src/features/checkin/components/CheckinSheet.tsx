import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { localNowMin } from '@/features/coach/lib/clock';
import { useCheckinToday } from '@/features/week/hooks';
import { CHECKIN_FROM_MIN, CHECKIN_UNTIL_MIN } from '@/features/week/prompt';
import { BottomSheet, Button, spacing } from '@/ui';

import { useCheckinSheet } from '../store';
import { CheckinContent, type CheckinView } from './CheckinContent';

/** The morning check-in (HLT-02, HLT-04; board CI1). Mounted once over the tabs, opened with `openCheckin()`. */
export function CheckinSheet(): React.JSX.Element | null {
  const open = useCheckinSheet((s) => s.open);
  const [wasOpen, setWasOpen] = useState(false);
  // Every opening starts afresh: today's numbers, the form, the time of day.
  const [opening, setOpening] = useState(0);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpening(opening + 1);
  }
  return opening > 0 ? <Sheet key={opening} open={open} /> : null;
}

function Sheet({ open }: { open: boolean }) {
  const { t } = useTranslation('checkin');
  const hide = useCheckinSheet((s) => s.hide);
  const [view, setView] = useState<CheckinView>('form');
  const [morning] = useState(() => {
    const now = localNowMin();
    return now >= CHECKIN_FROM_MIN && now < CHECKIN_UNTIL_MIN;
  });
  const title = morning ? t('title') : t('titleLater');
  const isForm = view === 'form';
  return (
    <BottomSheet
      visible={open}
      onClose={hide}
      title={isForm ? title : undefined}
      headerRight={isForm ? <SkipButton onPress={hide} /> : undefined}
      accessibilityLabel={title}
      maxHeight={0.92}
      scroll={false}>
      <CheckinContent view={view} onView={setView} morning={morning} onClose={hide} />
    </BottomSheet>
  );
}

/** Skipping and closing are the same: nothing is saved without "Lưu". */
function SkipButton({ onPress }: { onPress: () => void }) {
  const { t } = useTranslation(['checkin', 'common']);
  const { checkedIn } = useCheckinToday();
  return <Button title={checkedIn ? t('common:actions.close') : t('skip')} variant="plain" size="medium" style={styles.skip} onPress={onPress} />;
}

const styles = StyleSheet.create({
  skip: { paddingHorizontal: spacing.sm, marginRight: -spacing.sm },
});
