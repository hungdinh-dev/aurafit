import { Platform, type KeyDownEvent } from 'react-native';

const IS_WEB = Platform.OS === 'web';

/** Web: a press on a button beside the field leaves the focus, and with it the keyboard, in the field. */
export const KEEP_FOCUS = IS_WEB ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : null;

/** Web: react-native-web presses a checkbox, a radio button and a switch with Enter only. Adds the space bar. */
export const onSpace = (press: () => void) =>
  IS_WEB
    ? {
        onKeyDown: (e: KeyDownEvent) => {
          if (e.nativeEvent.key !== ' ') return;
          e.preventDefault();
          press();
        },
      }
    : null;
