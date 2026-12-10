/**
 * App root view for gestures (wrap the whole tree once, in app/_layout.tsx).
 * Native: react-native-gesture-handler's root view, which its gestures and swipeable rows require.
 * Web: GestureRoot.web.tsx – a plain View, so Gesture Handler stays out of the web bundle.
 */
import type { ComponentProps } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export { GestureHandlerRootView as GestureRoot };
export type GestureRootProps = ComponentProps<typeof GestureHandlerRootView>;
