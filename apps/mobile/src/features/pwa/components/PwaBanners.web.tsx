/**
 * Web app-shell banners – OfflineSync.dc.html (screen 39 · PWA-02, PWA-04). Rendered once by
 * app/_layout.tsx over every screen; touches outside the cards go through.
 *
 * - Top: connection. Offline → card "Đang offline" (+ changes waiting, what needs a connection),
 *   folded into a small "Offline" pill after a few seconds so it stops covering the header; back
 *   online → "Đang đồng bộ N mục k/N" with a progress bar → "Đã đồng bộ" (then hides) or the
 *   failed count. Each change of the batch can be listed with its state.
 * - Bottom (above the tab bar): "Có bản cập nhật mới – Để sau / Tải lại", or "Cần tải lại" when a
 *   screen's code is gone after a deploy. Reload waits while changes are unsent.
 * Both have a persistent visually hidden live region, so screen readers hear each state change.
 * Glass cards use `label` text only: it stays ≥ 4.5:1 on the glass over any content.
 */
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WEB_TAB_BAR, webTabBarBottom } from '@/features/capture/CaptureButton';
import { Button, GlassSurface, MIN_TOUCH, ProgressBar, SymbolIcon, Text, spacing, useTheme, type SFSymbol } from '@/ui';
import { useFocusRing } from '@/ui/glass';

import { applyUpdate } from '../serviceWorker';
import { usePwaStore } from '../store';
import type { SyncItem, SyncItemState, SyncPhase } from '../syncQueue';
import { useIsOnline } from '../useIsOnline';
import { useSyncQueue, useUnsentCount } from '../useSyncQueue';

import { IconButton, LiveRegion, TextButton } from './BannerParts';

/** The offline card folds into the pill after this long (unless the user opened or focused it). */
const AUTO_COLLAPSE_MS = 6000;
/** "Đã đồng bộ" stays this long. */
const SYNCED_HIDE_MS = 2500;
/** The top card leaves the header's trailing button (settings, language…) uncovered – mockup: right 72. */
const TRAILING_CLEARANCE = 72;

const STATE_ICON: Record<SyncItemState, SFSymbol> = {
  waiting: 'clock',
  sending: 'arrow.triangle.2.circlepath',
  done: 'checkmark.circle.fill',
  failed: 'exclamationmark.circle',
};

export function PwaBanners() {
  return (
    <View style={styles.layer}>
      <ConnectionBanner />
      <UpdateBanner />
    </View>
  );
}

type ConnectionUi = { phase: SyncPhase; expanded: boolean; pinned: boolean; list: boolean; backOnline: boolean };

function ConnectionBanner() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const online = useIsOnline();
  const { view, dismiss } = useSyncQueue(online);
  const [ui, setUi] = useState<ConnectionUi>({
    phase: view.phase,
    expanded: true,
    pinned: false,
    list: false,
    backOnline: false,
  });
  // A new phase opens the card again (adjusting state while rendering, no effect needed).
  if (ui.phase !== view.phase) {
    setUi({
      phase: view.phase,
      expanded: true,
      pinned: false,
      list: false,
      backOnline: ui.phase === 'offline' && view.phase === 'idle',
    });
  }

  useEffect(() => {
    if (ui.phase !== 'offline' || !ui.expanded || ui.pinned) return;
    const timer = setTimeout(() => setUi((s) => (s.pinned ? s : { ...s, expanded: false, list: false })), AUTO_COLLAPSE_MS);
    return () => clearTimeout(timer);
  }, [ui.phase, ui.expanded, ui.pinned]);

  useEffect(() => {
    if (view.phase !== 'synced') return;
    const timer = setTimeout(dismiss, SYNCED_HIDE_MS);
    return () => clearTimeout(timer);
  }, [view.phase, dismiss]);

  const pin = () => setUi((s) => (s.pinned ? s : { ...s, pinned: true }));
  const toggleList = () => setUi((s) => ({ ...s, list: !s.list, pinned: true }));

  let announcement = '';
  if (view.phase === 'offline') {
    // "waiting" has no final period (it is also a card subtitle) – add one for the spoken sentence.
    announcement = `${t('offline.title')}. ${
      view.waiting > 0 ? `${t('offline.waiting', { count: view.waiting })}.` : t('offline.subtitle')
    } ${t('offline.needsNetwork')}`;
  } else if (view.phase === 'syncing') announcement = t('sync.syncing', { count: view.total });
  else if (view.phase === 'synced') announcement = t('sync.synced');
  else if (view.phase === 'failed') announcement = t('sync.failed', { count: view.failed });
  else if (ui.backOnline) announcement = t('offline.backOnline');

  const listToggle =
    view.total > 0 ? (
      <TextButton
        title={ui.list ? t('sync.hideList') : t('sync.showList', { count: view.total })}
        symbol={ui.list ? 'chevron.up' : 'chevron.down'}
        expanded={ui.list}
        onPress={toggleList}
        onFocus={pin}
      />
    ) : null;
  const list = ui.list && view.total > 0 ? <SyncList items={view.items} /> : null;

  let content: React.ReactNode = null;
  if (view.phase === 'offline' && !ui.expanded) {
    content = (
      <OfflinePill waiting={view.waiting} onPress={() => setUi((s) => ({ ...s, expanded: true, pinned: true }))} />
    );
  } else if (view.phase === 'offline') {
    content = (
      <GlassSurface style={styles.card}>
        <View style={styles.row}>
          <SymbolIcon name="wifi.slash" size={20} color={colors.label} />
          <View style={styles.texts}>
            <Text variant="subheadline" weight="600">
              {t('offline.title')}
            </Text>
            <Text variant="footnote">
              {view.waiting > 0 ? t('offline.waiting', { count: view.waiting }) : t('offline.subtitle')}
            </Text>
          </View>
          <IconButton
            symbol="chevron.up"
            label={t('offline.collapse')}
            onFocus={pin}
            onPress={() => setUi((s) => ({ ...s, expanded: false, list: false, pinned: false }))}
          />
        </View>
        <Text variant="footnote">{t('offline.needsNetwork')}</Text>
        {view.waiting > 0 ? <Text variant="footnote">{t('offline.keepOpen')}</Text> : null}
        {listToggle}
        {list}
      </GlassSurface>
    );
  } else if (view.phase === 'syncing') {
    content = (
      <GlassSurface style={styles.card}>
        <View style={styles.row}>
          <SymbolIcon name="arrow.triangle.2.circlepath" size={18} color={colors.label} />
          <Text variant="subheadline" weight="600" style={styles.texts}>
            {t('sync.syncing', { count: view.total })}
          </Text>
          <Text variant="subheadline" weight="600" style={styles.tabular}>
            {t('sync.progress', { done: view.settled, total: view.total })}
          </Text>
        </View>
        <ProgressBar
          progress={view.total > 0 ? view.settled / view.total : 0}
          trackColor={colors.fill}
          accessibilityLabel={t('sync.progressLabel')}
        />
        {listToggle}
        {list}
      </GlassSurface>
    );
  } else if (view.phase === 'synced') {
    content = (
      <GlassSurface style={styles.card}>
        <View style={styles.row}>
          <SymbolIcon name="checkmark.circle.fill" size={20} color={colors.label} />
          <Text variant="subheadline" weight="600" style={styles.texts}>
            {t('sync.synced')}
          </Text>
        </View>
      </GlassSurface>
    );
  } else if (view.phase === 'failed') {
    content = (
      <GlassSurface style={styles.card}>
        <View style={styles.row}>
          <SymbolIcon name="exclamationmark.circle" size={20} color={colors.label} />
          <View style={styles.texts}>
            <Text variant="subheadline" weight="600">
              {t('sync.failed', { count: view.failed })}
            </Text>
            <Text variant="footnote">{t('sync.failedBody')}</Text>
          </View>
          <IconButton symbol="xmark" label={t('sync.dismiss')} onPress={dismiss} />
        </View>
        {listToggle}
        {list}
      </GlassSurface>
    );
  }

  return (
    <View style={[styles.topSlot, { top: insets.top + spacing.sm }]}>
      <LiveRegion text={announcement} />
      {content}
    </View>
  );
}

function OfflinePill({ waiting, onPress }: { waiting: number; onPress: () => void }) {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  const ring = useFocusRing(colors.tint);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={waiting > 0 ? t('offline.pillLabelWaiting', { count: waiting }) : t('offline.pillLabel')}
      onPress={onPress}
      onFocus={ring.onFocus}
      onBlur={ring.onBlur}
      style={[styles.pillPressable, ring.style]}>
      <GlassSurface style={styles.pill}>
        <SymbolIcon name="wifi.slash" size={15} color={colors.label} />
        <Text variant="footnote" weight="600">
          {t('offline.pill')}
        </Text>
        {waiting > 0 ? (
          <Text variant="footnote" weight="600" style={styles.tabular}>
            · {waiting}
          </Text>
        ) : null}
      </GlassSurface>
    </Pressable>
  );
}

function SyncList({ items }: { items: SyncItem[] }) {
  const { t, i18n } = useTranslation('pwa');
  const { colors } = useTheme();
  const format = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <View role="list" aria-label={t('sync.listLabel')} style={styles.list}>
      {items.map((item) => {
        const kind = t(`sync.kinds.${item.kind}`);
        return (
          <View key={item.id} role="listitem" style={styles.listRow}>
            <SymbolIcon name={STATE_ICON[item.state]} size={15} color={colors.label} />
            <Text variant="footnote" style={styles.texts} numberOfLines={1}>
              {item.submittedAt > 0 ? t('sync.item', { kind, time: format.format(item.submittedAt) }) : kind}
            </Text>
            <Text variant="footnote" weight="600">
              {t(`sync.state.${item.state}`)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function UpdateBanner() {
  const { t } = useTranslation('pwa');
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const update = usePwaStore((s) => s.update);
  const dismissed = usePwaStore((s) => s.dismissed);
  const dismissUpdate = usePwaStore((s) => s.dismissUpdate);
  const unsent = useUnsentCount();

  const visible = update !== 'none' && !dismissed;
  const required = update === 'required';
  const title = required ? t('update.requiredTitle') : t('update.title');
  const body = required ? t('update.requiredBody') : t('update.body');
  // Above the floating web tab bar + capture button (mockup: 100 px from the bottom).
  const bottom = webTabBarBottom(insets.bottom) + WEB_TAB_BAR.height + spacing.md;

  return (
    <View style={[styles.bottomSlot, { bottom }]}>
      <LiveRegion text={visible ? `${title}. ${body}` : ''} />
      {visible ? (
        <GlassSurface style={styles.card}>
          <View style={styles.row}>
            <SymbolIcon name="arrow.down.app" size={20} color={colors.label} />
            <View style={styles.texts}>
              <Text variant="subheadline" weight="600">
                {title}
              </Text>
              <Text variant="footnote">{body}</Text>
              {unsent > 0 ? (
                <Text variant="footnote" weight="600">
                  {t('update.waitingChanges', { count: unsent })}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={styles.actions}>
            <Button title={t('update.later')} variant="gray" size="medium" style={styles.action} onPress={dismissUpdate} />
            <Button
              title={t('update.reload')}
              size="medium"
              style={styles.action}
              disabled={unsent > 0}
              onPress={applyUpdate}
            />
          </View>
        </GlassSurface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, pointerEvents: 'box-none' },
  topSlot: {
    position: 'absolute',
    left: spacing.lg,
    right: TRAILING_CLEARANCE,
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  bottomSlot: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    pointerEvents: 'box-none',
  },
  card: {
    alignSelf: 'stretch',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 },
  texts: { flex: 1, minWidth: 0, gap: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  pillPressable: { borderRadius: MIN_TOUCH / 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: MIN_TOUCH,
    paddingHorizontal: 14,
    borderRadius: MIN_TOUCH / 2,
  },
  list: { gap: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 28 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, alignSelf: 'auto' },
});
