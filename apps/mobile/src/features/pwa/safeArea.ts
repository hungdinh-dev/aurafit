/**
 * Top safe-area fallback for the iPhone / iPad Home Screen web app.
 *
 * The installed app uses `apple-mobile-web-app-status-bar-style: black-translucent`, so the page
 * draws under the status bar and must pad by `env(safe-area-inset-top)`. Some iOS 26 releases
 * report that value as 0 in Home Screen web apps (WebKit bugs 300965 / 301994), so every screen
 * started under the clock and battery – the VI/EN switch on Welcome could not be tapped.
 *
 * When the measured inset is 0 we use the status bar height of the device class instead. The
 * values round up within each class: a few points too much only adds space, too little overlaps.
 */

export type DeviceShape = {
  /** iOS Home Screen web app (navigator.standalone / display-mode: standalone). */
  standalone: boolean;
  iPhone: boolean;
  iPad: boolean;
  /** Viewport taller than wide. iPhone hides the status bar in landscape. */
  portrait: boolean;
  /** max(screen.width, screen.height) in CSS px (= points). */
  screenLongSide: number;
};

/** Status bar height (pt) by screen size: Home-button phones, notch phones, Dynamic Island phones. */
export function statusBarHeight(device: DeviceShape): number {
  if (device.iPad) return 24;
  if (!device.iPhone || !device.portrait) return 0;
  if (device.screenLongSide < 812) return 20; // SE, 8 and older
  if (device.screenLongSide < 852) return 50; // X/XS/11 Pro (44), 12/13 mini (50), 12–14, 16e (47)
  return 62; // 14 Pro and later (59–62); also the large notch phones (44–48), a little generous
}

/** Top inset to use: the measured one, or the status bar height when iOS reported 0. */
export function fixedTopInset(measuredTop: number, device: DeviceShape): number {
  if (measuredTop > 0 || !device.standalone) return measuredTop;
  return statusBarHeight(device);
}
