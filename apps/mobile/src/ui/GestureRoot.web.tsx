/**
 * Web build of `GestureRoot` – Metro picks this file for web, native keeps GestureRoot.tsx.
 * Nothing on web uses Gesture Handler, and its root view is a plain View there anyway, so web
 * renders the View directly and skips the library (~240 KB of startup JS).
 */
import { View, type ViewProps } from 'react-native';

export type GestureRootProps = ViewProps;

export function GestureRoot(props: GestureRootProps) {
  return <View {...props} />;
}
