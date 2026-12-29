import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, LineIcon, MIN_TOUCH, Text, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import type { NoteLine } from '../useNoteLine';

/** Quiet lines under the field: what was not saved, and how to get reminded on this device. */
export function LineNotices({ line: { isBack, unsaved, push, retry } }: { line: NoteLine }) {
  const { t } = useTranslation(['notes', 'common']);
  const [first] = unsaved;
  return (
    <>
      {isBack ? (
        <Text variant="footnote" color="destructive" role="alert" style={styles.alone}>
          {t('input.back')}
        </Text>
      ) : null}
      {first ? (
        <View role="alert" style={styles.row}>
          <Text variant="footnote" color="destructive" numberOfLines={2} style={styles.text}>
            {unsaved.length === 1 ? t('input.unsaved', { title: first.title }) : t('input.unsavedMany', { count: unsaved.length })}
          </Text>
          <Button title={t('common:actions.retry')} variant="plain" size="medium" onPress={retry} style={styles.retry} />
        </View>
      ) : null}
      {push.isOn ? <PushHint onClose={push.close} /> : null}
    </>
  );
}

function PushHint({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('notes');
  const { colors } = useTheme();
  const router = useRouter();
  const linkRing = useFocusRing(colors.tint, -2);
  const closeRing = useFocusRing(colors.tint, -2);
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          onClose();
          router.push('/notifications/permission');
        }}
        onFocus={linkRing.onFocus}
        onBlur={linkRing.onBlur}
        style={({ pressed }) => [styles.link, { opacity: pressed ? 0.6 : 1 }, linkRing.style]}>
        <LineIcon name="bell" size={18} color="secondary" />
        <Text variant="footnote" color="secondary" style={styles.linkText}>
          {t('push.hint')}
        </Text>
        <LineIcon name="chevron.right" size={14} strokeWidth={2.2} color="secondary" />
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('push.dismiss')}
        onPress={onClose}
        onFocus={closeRing.onFocus}
        onBlur={closeRing.onBlur}
        style={({ pressed }) => [styles.close, { opacity: pressed ? 0.6 : 1 }, closeRing.style]}>
        <LineIcon name="xmark" size={16} strokeWidth={2.2} color="secondary" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  alone: { marginTop: spacing.sm, marginHorizontal: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: MIN_TOUCH, marginTop: spacing.xs, paddingLeft: spacing.xs },
  text: { flex: 1, minWidth: 0 },
  retry: { paddingHorizontal: spacing.sm },
  link: { flex: 1, minWidth: 0, minHeight: MIN_TOUCH, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  linkText: { flexShrink: 1 },
  close: { width: MIN_TOUCH, height: MIN_TOUCH, alignItems: 'center', justifyContent: 'center' },
});
