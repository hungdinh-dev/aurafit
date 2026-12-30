/** Native snapping scroller of the pickers: `snapToInterval` + fast deceleration (iOS picker feel). */
import { ScrollView, View } from 'react-native';

import { centerPadding, indexToOffset } from './pickerMath';
import { useSnapScroll, type SnapScrollerProps } from './snapScroll';

export type { SnapScrollerProps };

export function SnapScroller(props: SnapScrollerProps) {
  const { horizontal = false, count, itemSize, viewport, cross, index, renderItem, style, testID } = props;
  const { scrollRef, onScroll, onUserStart, onHold, settle } = useSnapScroll(props);
  const pad = centerPadding(viewport, itemSize);
  const itemStyle = horizontal ? { width: itemSize, height: cross } : { height: itemSize, width: cross };
  const initial = indexToOffset(index, itemSize);
  return (
    <ScrollView
      ref={scrollRef}
      testID={testID}
      horizontal={horizontal}
      style={[horizontal ? { height: cross } : { height: viewport, width: cross }, style]}
      contentOffset={horizontal ? { x: initial, y: 0 } : { x: 0, y: initial }}
      snapToInterval={itemSize}
      decelerationRate="fast"
      scrollEventThrottle={16}
      nestedScrollEnabled
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      onScroll={onScroll}
      onScrollBeginDrag={() => {
        onUserStart();
        onHold(true);
      }}
      onScrollEndDrag={() => onHold(false)}
      onMomentumScrollEnd={settle}>
      <View style={horizontal ? { width: pad } : { height: pad }} />
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={itemStyle}>
          {renderItem(i)}
        </View>
      ))}
      <View style={horizontal ? { width: pad } : { height: pad }} />
    </ScrollView>
  );
}
