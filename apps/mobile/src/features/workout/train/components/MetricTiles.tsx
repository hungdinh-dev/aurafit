/**
 * Train tab v2 metric tiles (WRK-25 FR-2, FR-6): three tiles per page, swiped sideways (paging
 * ScrollView, native and web), page dots below. Numbers roll on mount and again each time their page
 * comes into view. Each tile opens its detail sheet.
 */
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
} from 'react-native';

import { PressScale, RollingNumber, SkeletonText, SymbolIcon, Text, radii, spacing, staggerDelay, useReducedMotion, useTheme, type SFSymbol } from '@/ui';

export type SheetKind = 'workouts' | 'sets' | 'volume' | 'hours' | 'kcal' | 'top' | 'weight';

export interface TileData {
  key: SheetKind;
  symbol: SFSymbol;
  /** Formatted value; `null` while loading. "–" when unknown. */
  value: string | null;
  label: string;
  /** "+21 %" or null (no comparison, BR-4). */
  delta: string | null;
  /** Up = mint, down / flat = secondary. */
  up?: boolean;
  a11y: string;
}

const GAP = spacing.sm;

export function MetricTiles({ pages, onOpen }: { pages: readonly (readonly TileData[])[]; onOpen: (kind: SheetKind) => void }) {
  const { t } = useTranslation('workout');
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  // Bumped when a page comes into view so its numbers roll again (FR-6).
  const [rolls, setRolls] = useState<readonly number[]>(() => pages.map(() => 0));

  const show = (p: number) => {
    if (p === page || p < 0 || p >= pages.length) return;
    setPage(p);
    setRolls((r) => r.map((v, i) => (i === p ? v + 1 : v)));
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width > 0) show(Math.round(e.nativeEvent.contentOffset.x / width));
  };
  const goTo = (p: number) => {
    scroller.current?.scrollTo({ x: p * width, animated: !reduced });
    show(p);
  };

  const renderPage = (tiles: readonly TileData[], p: number) => (
    <View key={p} style={[styles.page, width > 0 ? { width } : null]}>
      {tiles.map((tile, i) => (
        <PressScale
          key={tile.key}
          accessibilityRole="button"
          accessibilityLabel={tile.a11y}
          accessibilityHint={t('train.tile.hint')}
          onPress={() => onOpen(tile.key)}
          style={[styles.tile, { backgroundColor: colors.surface }]}>
          <View style={styles.tileTop}>
            <SymbolIcon name={tile.symbol} size={18} color="secondary" />
            {tile.delta ? (
              <Text variant="caption" weight="600" color={tile.up ? 'tint' : 'secondary'} numberOfLines={1}>
                {tile.delta}
              </Text>
            ) : null}
          </View>
          {tile.value === null ? (
            <SkeletonText variant="metric" width="70%" />
          ) : (
            <RollingNumber
              key={`${tile.key}-${rolls[p] ?? 0}`}
              value={tile.value}
              variant="metric"
              delay={staggerDelay(i, 90)}
              textStyle={styles.tileValue}
            />
          )}
          <Text variant="caption" color="secondary" numberOfLines={2}>
            {tile.label}
          </Text>
        </PressScale>
      ))}
    </View>
  );

  return (
    <View style={styles.wrap}>
      <View onLayout={(e: LayoutChangeEvent) => setWidth(Math.round(e.nativeEvent.layout.width))}>
        {width > 0 ? (
          <ScrollView
            ref={scroller}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            scrollEventThrottle={32}
            accessibilityLabel={t('train.pagesA11y')}>
            {pages.map(renderPage)}
          </ScrollView>
        ) : (
          renderPage(pages[0] ?? [], 0)
        )}
      </View>
      {pages.length > 1 ? (
        <View style={styles.dots} accessibilityRole="tablist" accessibilityLabel={t('train.pagesA11y')}>
          {pages.map((_, p) => (
            <Pressable
              key={p}
              accessibilityRole="tab"
              accessibilityState={{ selected: p === page }}
              accessibilityLabel={t('train.pageA11y', { page: p + 1, total: pages.length })}
              hitSlop={8}
              onPress={() => goTo(p)}
              style={styles.dotHit}>
              <View
                style={[
                  styles.dot,
                  { width: p === page ? 18 : 6, backgroundColor: p === page ? colors.label : colors.tertiaryLabel },
                ]}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  page: { flexDirection: 'row', gap: GAP },
  tile: {
    flex: 1,
    minWidth: 0,
    minHeight: 108,
    borderRadius: radii.inner + 4,
    paddingTop: spacing.md,
    paddingHorizontal: 10,
    paddingBottom: 10,
    gap: 6,
  },
  tileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  tileValue: { fontSize: 24, lineHeight: 28 },
  dots: { flexDirection: 'row', justifyContent: 'center' },
  dotHit: { width: 32, height: 28, alignItems: 'center', justifyContent: 'center' },
  dot: { height: 6, borderRadius: 3 },
});
