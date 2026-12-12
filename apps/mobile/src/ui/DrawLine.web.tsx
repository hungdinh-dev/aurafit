/**
 * Web build of `DrawLine` – the dash offset moves with a CSS transition (react-native-svg passes
 * `style` to the DOM node on web), started two frames after mount so the hidden state is styled first.
 */
import { useEffect, useState, type ComponentType, type CSSProperties } from 'react';
import { Polyline, type PolylineProps } from 'react-native-svg';

import type { DrawLineProps } from './DrawLine';
import { drawDash, polylinePoints } from './drawPath';
import { cssBezier, DRAW_DURATION_MS, EASE_OUT } from './motionTokens';
import { prefersReducedMotionNow } from './reducedMotion';

export type { DrawLineProps, DrawPoint } from './DrawLine';

const StyledPolyline = Polyline as unknown as ComponentType<PolylineProps & { style?: CSSProperties }>;

export function DrawLine({ points, stroke, strokeWidth = 2, strokeDasharray, opacity = 1, delay = 0, duration = DRAW_DURATION_MS }: DrawLineProps) {
  const [state, setState] = useState<'pending' | 'on' | 'off'>(() => (prefersReducedMotionNow() ? 'off' : 'pending'));
  useEffect(() => {
    if (state !== 'pending') return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setState('on'));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [state]);

  const transition = (property: string): CSSProperties | undefined =>
    state === 'on'
      ? {
          transitionProperty: property,
          transitionDuration: `${duration}ms`,
          transitionDelay: `${delay}ms`,
          transitionTimingFunction: cssBezier(EASE_OUT),
        }
      : undefined;
  const common = {
    points: polylinePoints(points),
    fill: 'none',
    stroke,
    strokeWidth,
    strokeLinejoin: 'round' as const,
    strokeLinecap: 'round' as const,
  };
  if (strokeDasharray) {
    return (
      <StyledPolyline
        {...common}
        strokeDasharray={strokeDasharray}
        opacity={state === 'pending' ? 0 : opacity}
        style={transition('opacity')}
      />
    );
  }
  const { dash, gap, hidden } = drawDash(points, strokeWidth);
  return (
    <StyledPolyline
      {...common}
      opacity={opacity}
      strokeDasharray={`${dash} ${gap}`}
      strokeDashoffset={state === 'pending' ? hidden : 0}
      style={transition('stroke-dashoffset')}
    />
  );
}
