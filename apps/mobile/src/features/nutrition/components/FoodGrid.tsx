import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { Skeleton, SkeletonGroup, radii, spacing } from '@/ui';

const GAP = spacing.md;
/** A column is at least this wide; 2 columns on any phone, 3 from ~540 pt (wide web). */
const MIN_COLUMN = 160;
const MIN_COLUMNS = 2;
const MAX_COLUMNS = 3;

/** Columns that fit `width` (2 until it is measured). */
export function gridColumns(width: number): number {
  if (width <= 0) return MIN_COLUMNS;
  return Math.min(MAX_COLUMNS, Math.max(MIN_COLUMNS, Math.floor((width + GAP) / (MIN_COLUMN + GAP))));
}

function rowsOf<T>(items: readonly T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return rows;
}

/** Measured width → column count; cards share each row equally (flex 1), so they never overflow. */
function useColumns() {
  const [width, setWidth] = useState(0);
  return { columns: gridColumns(width), onLayout: (e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width) };
}

export type FoodGridProps<T> = {
  items: readonly T[];
  keyOf: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
};

/** Grid of `FoodCard`s: equal-width columns, rows as tall as their tallest card. */
export function FoodGrid<T>({ items, keyOf, renderItem }: FoodGridProps<T>) {
  const { columns, onLayout } = useColumns();
  return (
    <View onLayout={onLayout} style={styles.grid}>
      {rowsOf(items, columns).map((row) => (
        <View key={keyOf(row[0]!)} style={styles.row}>
          {row.map((item) => (
            <View key={keyOf(item)} style={styles.cell}>
              {renderItem(item)}
            </View>
          ))}
          {/* Keeps the last row's cards the same width as the others. */}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`spacer-${i}`} style={styles.cell} />
          ))}
        </View>
      ))}
    </View>
  );
}

/** First-load stand-in for a `FoodGrid` (one "Loading…" label). */
export function FoodGridSkeleton({ cards = 4 }: { cards?: number }) {
  const { columns, onLayout } = useColumns();
  const cells = Array.from({ length: cards }, (_, i) => i);
  return (
    <SkeletonGroup>
      <View onLayout={onLayout} style={styles.grid}>
        {rowsOf(cells, columns).map((row) => (
          <View key={row[0]} style={styles.row}>
            {row.map((i) => (
              <View key={i} style={styles.cell}>
                <Skeleton height={176} radius={radii.inner} />
              </View>
            ))}
            {Array.from({ length: columns - row.length }, (_, i) => (
              <View key={`spacer-${i}`} style={styles.cell} />
            ))}
          </View>
        ))}
      </View>
    </SkeletonGroup>
  );
}

const styles = StyleSheet.create({
  grid: { gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  cell: { flex: 1, minWidth: 0 },
});
