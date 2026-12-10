import { fixedTopInset, statusBarHeight, type DeviceShape } from '../safeArea';

const iPhone = (screenLongSide: number, extra: Partial<DeviceShape> = {}): DeviceShape => ({
  standalone: true,
  iPhone: true,
  iPad: false,
  portrait: true,
  screenLongSide,
  ...extra,
});

describe('statusBarHeight', () => {
  it('covers the status bar of each iPhone class', () => {
    expect(statusBarHeight(iPhone(667))).toBe(20); // SE (2nd/3rd gen)
    expect(statusBarHeight(iPhone(812))).toBeGreaterThanOrEqual(50); // 12/13 mini
    expect(statusBarHeight(iPhone(844))).toBeGreaterThanOrEqual(47); // 12–14, 16e
    expect(statusBarHeight(iPhone(852))).toBeGreaterThanOrEqual(59); // 14 Pro, 15, 16
    expect(statusBarHeight(iPhone(874))).toBeGreaterThanOrEqual(62); // 16 Pro, 17
    expect(statusBarHeight(iPhone(956))).toBeGreaterThanOrEqual(62); // 16/17 Pro Max
  });

  it('is 0 in iPhone landscape (no status bar) and 24 on iPad', () => {
    expect(statusBarHeight(iPhone(852, { portrait: false }))).toBe(0);
    expect(statusBarHeight(iPhone(1366, { iPhone: false, iPad: true, portrait: false }))).toBe(24);
  });
});

describe('fixedTopInset', () => {
  it('keeps a measured inset', () => {
    expect(fixedTopInset(59, iPhone(852))).toBe(59);
  });

  it('falls back only in the Home Screen app when iOS reports 0', () => {
    expect(fixedTopInset(0, iPhone(852))).toBe(statusBarHeight(iPhone(852)));
    // Safari tab: the browser chrome sits above the page, 0 is correct.
    expect(fixedTopInset(0, iPhone(852, { standalone: false }))).toBe(0);
  });

  it('leaves other platforms alone', () => {
    expect(fixedTopInset(0, iPhone(852, { iPhone: false }))).toBe(0);
  });
});
