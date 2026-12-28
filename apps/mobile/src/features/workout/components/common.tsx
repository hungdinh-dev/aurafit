import { Stack, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Button, Card, SkeletonCard, SkeletonRows, SymbolIcon, Text, spacing, type SFSymbol } from '@/ui';
import { useFirstScreenBack } from '@/ui/headerBack';
import { useWebHeaderOptions } from '@/ui/webHeader';

/**
 * Native header for pushed screens (transparent bar with the iOS back button). The large title
 * stays in `<Screen title>`; pass `headerRight` for glass actions. Opened by a reload or a link, the
 * back button goes to the parent page (`lib/parentRoute.ts`, or `parent` when only the screen knows it).
 */
export function PushedHeader({ headerRight, parent }: { headerRight?: () => React.ReactNode; parent?: Href }) {
  const web = useWebHeaderOptions();
  const back = useFirstScreenBack(parent);
  return (
    <Stack.Screen
      options={{
        headerShown: true,
        headerTransparent: true,
        title: '',
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        headerRight,
        // Web: opaque 44-pt bar, the content starts below it (ui/webHeader).
        ...web,
        ...back,
      }}
    />
  );
}

/**
 * First-load placeholder (pulsing skeleton): a card with a heading and `lines` text lines, or a
 * grouped list of `rows` rows. Prefer a skeleton shaped like the screen when there is one.
 */
export function LoadingCard({ rows, lines = 3, icon }: { rows?: number; lines?: number; icon?: boolean } = {}) {
  return rows ? <SkeletonRows rows={rows} icon={icon} subtitle /> : <SkeletonCard lines={lines} />;
}

export function ErrorCard({ message, onRetry }: { message?: string; onRetry?: () => void }) {
  const { t } = useTranslation('workout');
  return (
    <Card style={{ alignItems: 'center', gap: spacing.md }}>
      <SymbolIcon name="exclamationmark.triangle.fill" size={24} color="warning" />
      <Text variant="subheadline" align="center">
        {message ?? t('state.error')}
      </Text>
      {onRetry ? <Button title={t('state.retry')} variant="gray" size="medium" onPress={onRetry} /> : null}
    </Card>
  );
}

export function EmptyCard({ symbol, title, body, children }: { symbol: SFSymbol; title?: string; body: string; children?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl }}>
      <SymbolIcon name={symbol} size={28} color="tint" />
      {title ? (
        <Text variant="headline" align="center">
          {title}
        </Text>
      ) : null}
      <Text variant="footnote" color="secondary" align="center">
        {body}
      </Text>
      {children ? <View style={{ marginTop: spacing.sm, alignSelf: 'stretch' }}>{children}</View> : null}
    </Card>
  );
}

/** Small banner shown when the screen runs without an account / Supabase. */
export function PreviewNote({ text }: { text?: string }) {
  const { t } = useTranslation('workout');
  return (
    <Card level="nested" padding={12} style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }}>
      <SymbolIcon name="eye" size={16} color="secondary" />
      <Text variant="footnote" color="secondary" style={{ flex: 1 }}>
        {text ?? t('state.preview')}
      </Text>
    </Card>
  );
}
