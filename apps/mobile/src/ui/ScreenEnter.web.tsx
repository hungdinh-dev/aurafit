/**
 * Web entrance of a screen's content (used by `Screen`): every top-level block (header, cards,
 * lists) fades in and lifts 10 px, one after another (45 ms apart, capped at 360 ms).
 * Pure CSS on the existing DOM – no wrapper per child, so blocks that render nothing add no gap and
 * layouts are unchanged. `:where()` keeps specificity at 0, so a block with its own animation
 * (skeleton pulse, FadeIn) keeps it. `backwards` + a `from`-only keyframe: once done, each element's
 * own transform / opacity apply again. Off with `prefers-reduced-motion`.
 */
import { ScrollView, View, type ScrollViewInstance, type ScrollViewProps, type ViewProps } from 'react-native';

import type { EnterProps } from './ScreenEnter';
import { cssBezier, EASE_OUT, ENTER_DURATION_MS, ENTER_LIFT, STAGGER_MAX_MS, STAGGER_STEP_MS, staggerDelay } from './motionTokens';

export type { EnterProps };

const STYLE_ID = 'aura-screen-enter';
/** Children after this one all wait the maximum delay. */
const STAGGERED_CHILDREN = Math.floor(STAGGER_MAX_MS / STAGGER_STEP_MS) + 1;

/** `[data-aura-enter=scroll]` is the ScrollView node; its first child is the content container. */
const BLOCKS = ':where([data-aura-enter="scroll"] > div > *, [data-aura-enter="view"] > *)';

export function screenEnterCss(): string {
  const delays: string[] = [];
  for (let n = 2; n <= STAGGERED_CHILDREN; n++) {
    delays.push(
      `:where([data-aura-enter="scroll"] > div > :nth-child(${n}), [data-aura-enter="view"] > :nth-child(${n})) { animation-delay: ${staggerDelay(n - 1)}ms; }`,
    );
  }
  return [
    `@keyframes aura-enter { from { opacity: 0; transform: translate3d(0, ${ENTER_LIFT}px, 0); } }`,
    `${BLOCKS} { animation: aura-enter ${ENTER_DURATION_MS}ms ${cssBezier(EASE_OUT)} backwards; }`,
    ...delays,
    `:where([data-aura-enter="scroll"] > div > :nth-child(n+${STAGGERED_CHILDREN + 1}), [data-aura-enter="view"] > :nth-child(n+${STAGGERED_CHILDREN + 1})) { animation-delay: ${STAGGER_MAX_MS}ms; }`,
    `@media (prefers-reduced-motion: reduce) { ${BLOCKS} { animation: none; } }`,
  ].join('\n');
}

function installCss() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = screenEnterCss();
  document.head.appendChild(style);
}

installCss();

/** RN Web turns `dataSet` into `data-*` attributes; it is not in the React Native prop types. */
const marker = (value: 'scroll' | 'view') => ({ dataSet: { auraEnter: value } }) as object;

export function EnterScrollView({ enter = true, ...rest }: ScrollViewProps & EnterProps & { ref?: React.Ref<ScrollViewInstance> }) {
  return <ScrollView {...(enter ? marker('scroll') : null)} {...rest} />;
}

export function EnterView({ enter = true, ...rest }: ViewProps & EnterProps) {
  return <View {...(enter ? marker('view') : null)} {...rest} />;
}
