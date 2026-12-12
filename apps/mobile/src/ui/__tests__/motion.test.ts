import { drawDash, polylineLength, polylinePoints } from '../drawPath';
import { cssBezier, EASE_OUT, STAGGER_MAX_MS, STAGGER_STEP_MS, staggerDelay } from '../motionTokens';
import { splitRolling } from '../rollingDigits';
import { screenEnterCss } from '../ScreenEnter.web';

declare const __dirname: string;

describe('staggerDelay', () => {
  it('steps 45 ms per item and caps at 360 ms', () => {
    expect(staggerDelay(0)).toBe(0);
    expect(staggerDelay(1)).toBe(STAGGER_STEP_MS);
    expect(staggerDelay(3)).toBe(3 * STAGGER_STEP_MS);
    expect(staggerDelay(100)).toBe(STAGGER_MAX_MS);
  });

  it('treats negative and non-finite indexes as the first item', () => {
    expect(staggerDelay(-2)).toBe(0);
    expect(staggerDelay(Number.NaN)).toBe(0);
  });

  it('takes a custom step and cap', () => {
    expect(staggerDelay(2, 100, 150)).toBe(150);
    expect(staggerDelay(1, 100, 150)).toBe(100);
  });
});

describe('cssBezier', () => {
  it('formats a curve for CSS', () => {
    expect(cssBezier(EASE_OUT)).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
  });
});

describe('splitRolling', () => {
  it('rolls digits and keeps separators static', () => {
    const chars = splitRolling('−1.790');
    expect(chars.map((c) => c.digit)).toEqual([null, 1, null, 7, 9, 0]);
    expect(chars.map((c) => c.order)).toEqual([-1, 0, -1, 1, 2, 3]);
  });

  it('keys columns from the right, so existing columns survive a longer number', () => {
    const before = splitRolling('999').map((c) => c.key);
    const after = splitRolling('1.000').map((c) => c.key);
    expect(after.slice(-3)).toEqual(before);
    expect(new Set(after).size).toBe(after.length);
  });

  it('gives a digit and a separator at the same position different keys', () => {
    expect(splitRolling('1.0')[1]!.key).not.toBe(splitRolling('100')[1]!.key);
  });

  it('handles an empty value', () => {
    expect(splitRolling('')).toEqual([]);
  });
});

describe('drawPath', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 3, y: 4 },
    { x: 3, y: 10 },
  ];

  it('measures the polyline', () => {
    expect(polylineLength(points)).toBe(11);
    expect(polylineLength([{ x: 1, y: 1 }])).toBe(0);
  });

  it('formats the points attribute', () => {
    expect(polylinePoints(points)).toBe('0,0 3,4 3,10');
  });

  it('hides the dash and its round cap before the start', () => {
    expect(drawDash(points, 2)).toEqual({ dash: 11, gap: 15, hidden: 13 });
    // A single point still gets a usable dash.
    expect(drawDash([{ x: 0, y: 0 }], 2).dash).toBe(1);
  });
});

describe('screenEnterCss', () => {
  const css = screenEnterCss();

  it('animates the top-level blocks of scroll and plain screens at zero specificity', () => {
    expect(css).toContain(':where([data-aura-enter="scroll"] > div > *, [data-aura-enter="view"] > *)');
    expect(css).toContain('backwards');
    expect(css).toMatch(/@keyframes aura-enter \{ from \{[^}]*\} \}/);
  });

  it('staggers children and caps the delay', () => {
    expect(css).toContain(`:nth-child(2)) { animation-delay: ${STAGGER_STEP_MS}ms; }`);
    expect(css).toContain(`animation-delay: ${STAGGER_MAX_MS}ms;`);
  });

  it('turns off with reduced motion', () => {
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});

describe('web keyframes', () => {
  // Node APIs typed locally: the app's tsconfig leaves out @types/node.
  type Dirent = { name: string; isDirectory(): boolean };
  const fs = jest.requireActual<{
    readFileSync(file: string, encoding: 'utf8'): string;
    readdirSync(dir: string, options: { withFileTypes: true }): Dirent[];
  }>('fs');
  const path = jest.requireActual<{ join(...parts: string[]): string; resolve(...parts: string[]): string }>('path');
  const SRC = path.resolve(__dirname, '../..');

  function webFiles(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) return e.name === '__tests__' ? [] : webFiles(full);
      return e.name.endsWith('.web.tsx') ? [full] : [];
    });
  }

  it('write transforms as strings: react-native-web drops `transform: [...]` inside animationKeyframes', () => {
    const offenders: string[] = [];
    for (const file of webFiles(SRC)) {
      const text = fs.readFileSync(file, 'utf8');
      for (const m of text.matchAll(/animationKeyframes:\s*\[([\s\S]*?)\]\s*,\s*\n/g)) {
        if (/transform:\s*\[/.test(m[1]!)) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
