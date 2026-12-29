import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, MIN_TOUCH, Skeleton, SkeletonGroup, SymbolIcon, Text, haptics, radii, spacing, useTheme } from '@/ui';
import { useFocusRing } from '@/ui/glass';

const EXAMPLES = ['one', 'two', 'three'] as const;
/** Inline, not in the StyleSheet: `Card` writes its own padding inline, which wins over a class on web. */
const CARD_PADDING = { paddingVertical: 22, paddingHorizontal: 20 };

/** Nothing yet: what notes are for, and three to try (board GC3). A tap only fills the line. */
export function EmptyNotes({ onTry }: { onTry: (text: string) => void }) {
  const { t } = useTranslation('notes');
  return (
    <Card style={CARD_PADDING}>
      <Text variant="headline" accessibilityRole="header">
        {t('page.emptyTitle')}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.body}>
        {t('page.emptyBody')}
      </Text>
      <View style={styles.examples}>
        {EXAMPLES.map((key) => (
          <Example key={key} text={t(`page.examples.${key}`)} onPress={onTry} />
        ))}
      </View>
    </Card>
  );
}

function Example({ text, onPress }: { text: string; onPress: (text: string) => void }) {
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint, -2);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => {
        haptics.selection();
        onPress(text);
      }}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={({ pressed }) => [styles.example, { borderColor: colors.separator, opacity: pressed ? 0.6 : 1 }, ring.style]}>
      <Text variant="subheadline" weight="500">
        {text}
      </Text>
    </Pressable>
  );
}

export function NotesError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation(['notes', 'common']);
  return (
    <Card style={CARD_PADDING}>
      <SymbolIcon name="wifi.slash" size={26} color="secondary" />
      <Text variant="headline" accessibilityRole="header" style={styles.errorTitle}>
        {t('page.errorTitle')}
      </Text>
      <Text variant="subheadline" color="secondary" style={styles.body}>
        {t('page.errorBody')}
      </Text>
      <Button title={t('common:actions.retry')} variant="gray" onPress={onRetry} style={styles.retry} />
    </Card>
  );
}

export function NotesSkeleton() {
  return (
    <SkeletonGroup style={styles.skeleton}>
      <Skeleton height={48} radius={radii.inner} />
      <Skeleton width={80} style={styles.skeletonHead} />
      <Skeleton height={148} radius={radii.group} />
      <Skeleton width={110} style={styles.skeletonHead} />
      <Skeleton height={98} radius={radii.group} />
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 6 },
  examples: { gap: spacing.sm, marginTop: 14 },
  example: { minHeight: MIN_TOUCH, justifyContent: 'center', borderRadius: MIN_TOUCH / 2, borderWidth: 1, paddingVertical: spacing.sm, paddingHorizontal: 14 },
  errorTitle: { marginTop: 10 },
  retry: { marginTop: 14 },
  skeleton: { gap: 14 },
  skeletonHead: { marginTop: spacing.sm },
});
