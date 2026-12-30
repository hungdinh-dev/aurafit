/**
 * Web build of `SnapScroller`. react-native-web 0.21 ignores `snapToInterval` / `decelerationRate` and
 * never fires `onMomentumScrollEnd`, so snapping is CSS scroll-snap (`scroll-snap-type` on the
 * scroller, `scroll-snap-align: center` on each item) and the settle comes from the shared debounce.
 */
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import { centerPadding } from './pickerMath';
import { useSnapScroll, type SnapScrollerProps } from './snapScroll';

export type { SnapScrollerProps };

export function SnapScroller(props: SnapScrollerProps) {
  const { horizontal = false, count, itemSize, viewport, cross, renderItem, style, testID } = props;
  const { scrollRef, onScroll, onUserStart, onHold } = useSnapScroll({ ...props, animateJumps: false });
  const pad = centerPadding(viewport, itemSize);
  const itemStyle = horizontal ? { width: itemSize, height: cross } : { height: itemSize, width: cross };
  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      horizontal={horizontal}
      style={[
        horizontal ? { height: cross } : { height: viewport, width: cross },
        horizontal ? styles.snapX : styles.snapY,
        style,
      ]}
      scrollEventThrottle={16}
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      onTouchStart={() => {
        onUserStart();
        onHold(true);
      }}
      onTouchEnd={() => onHold(false)}
      onTouchCancel={() => onHold(false)}
      // react-native-web forwards onWheel to the scrolling element (not in the RN types).
      {...({ onWheel: onUserStart } as object)}>
      <View style={horizontal ? { width: pad } : { height: pad }} />
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[itemStyle, styles.item]}>
          {renderItem(i)}
        </View>
      ))}
      <View style={horizontal ? { width: pad } : { height: pad }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  snapX: { scrollSnapType: 'x mandatory', overscrollBehaviorX: 'contain', scrollbarWidth: 'none' } as unknown as ViewStyle,
  snapY: { scrollSnapType: 'y mandatory', overscrollBehaviorY: 'contain', scrollbarWidth: 'none' } as unknown as ViewStyle,
  item: { scrollSnapAlign: 'center', flexShrink: 0 } as unknown as ViewStyle,
});
