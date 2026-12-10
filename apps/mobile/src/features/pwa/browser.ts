/**
 * Browser detection for the install guide (screen 37 · PWA-01). Pure: takes the user agent string,
 * so it is unit-tested without a browser. Only drives which instructions we show – never a security
 * decision (user agents are easy to fake).
 */

export type DeviceOs = 'ios' | 'android' | 'desktop';

/** In-app browsers (webviews of other apps) that cannot install a web app. */
export type InAppBrowser =
  | 'zalo'
  | 'messenger'
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'line'
  | 'wechat'
  | 'twitter'
  | 'snapchat'
  | 'linkedin'
  /** Unknown app webview (Android `; wv)`, iOS WKWebView without the Safari token). */
  | 'webview';

/** Browser on iOS – all use WebKit; since iOS 16.4 each can add to the Home Screen from its share menu. */
export type IosBrowser = 'safari' | 'chrome' | 'firefox' | 'edge' | 'other';

export type BrowserInfo = {
  os: DeviceOs;
  /** Set when the page runs inside another app's browser. */
  inApp: InAppBrowser | null;
  /** iOS only: which browser app (null elsewhere and in in-app browsers). */
  iosBrowser: IosBrowser | null;
};

/** Order matters: Messenger's UA also carries the Facebook tokens, Instagram's sometimes too. */
const IN_APP: readonly [InAppBrowser, RegExp][] = [
  ['zalo', /\bZalo/i],
  ['messenger', /Messenger(?:Lite)?ForiOS|Orca-Android/i],
  ['instagram', /\bInstagram\b/i],
  ['facebook', /\bFB(?:AN|AV|IOS|_IAB|4A)\b/],
  ['tiktok', /musical_ly|BytedanceWebview|\bTikTok\b|\btrill_/i],
  ['line', /\bLine\/\d/i],
  ['wechat', /MicroMessenger/i],
  ['twitter', /\bTwitter(?:Android)?\b/i],
  ['snapchat', /\bSnapchat\b/i],
  ['linkedin', /LinkedInApp/i],
];

/** iPhone / iPod / iPad, including iPadOS which reports itself as a Mac with touch points. */
export function isIosUserAgent(ua: string, maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
}

export function detectBrowser(ua: string, maxTouchPoints = 0): BrowserInfo {
  const ios = isIosUserAgent(ua, maxTouchPoints);
  const os: DeviceOs = ios ? 'ios' : /Android/i.test(ua) ? 'android' : 'desktop';

  let inApp: InAppBrowser | null = IN_APP.find(([, re]) => re.test(ua))?.[0] ?? null;
  if (!inApp) {
    // Android System WebView marks itself with "; wv)"; an iOS WKWebView lacks the "Safari/" token
    // that Safari and every iOS browser app send. (The installed web app may lack it too – callers
    // check standalone mode first.)
    if (os === 'android' && /;\s*wv\)/.test(ua)) inApp = 'webview';
    else if (ios && /AppleWebKit/.test(ua) && !/Safari\//.test(ua)) inApp = 'webview';
  }

  let iosBrowser: IosBrowser | null = null;
  if (ios && !inApp) {
    if (/CriOS\//.test(ua)) iosBrowser = 'chrome';
    else if (/FxiOS\//.test(ua)) iosBrowser = 'firefox';
    else if (/EdgiOS\//.test(ua)) iosBrowser = 'edge';
    else if (/OPiOS\/|OPT\/|YaBrowser\/|DuckDuckGo\/|GSA\//.test(ua)) iosBrowser = 'other';
    else iosBrowser = 'safari';
  }

  return { os, inApp, iosBrowser };
}

/** Name shown in "You're viewing AuraFit in {{app}}'s browser" (null = generic wording). */
export const IN_APP_NAMES: Record<Exclude<InAppBrowser, 'webview'>, string> = {
  zalo: 'Zalo',
  messenger: 'Messenger',
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  line: 'LINE',
  wechat: 'WeChat',
  twitter: 'X',
  snapchat: 'Snapchat',
  linkedin: 'LinkedIn',
};

// ---------------------------------------------------------------------------------------------
// Install banner (Welcome before sign-in, Today): when to show it.
// ---------------------------------------------------------------------------------------------

/** "Đã ẩn. Gợi ý sẽ quay lại sau 7 ngày" (InstallGuide.dc.html, banner state). */
export const INSTALL_BANNER_SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

export type InstallBannerInput = {
  web: boolean;
  /** Already running as the installed app. */
  standalone: boolean;
  browser: BrowserInfo;
  /** `beforeinstallprompt` was captured (Chromium can show its install dialog). */
  canPrompt: boolean;
  /** Epoch ms of the last "hide" tap, or null. */
  dismissedAt: number | null;
  now: number;
};

export function shouldShowInstallBanner(i: InstallBannerInput): boolean {
  if (!i.web || i.standalone) return false;
  if (i.dismissedAt != null && i.now - i.dismissedAt >= 0 && i.now - i.dismissedAt < INSTALL_BANNER_SNOOZE_MS) {
    return false;
  }
  // Desktop: only when the browser can really install (Chrome / Edge); Firefox and most desktop
  // Safari users would just get a hint they cannot act on.
  if (i.browser.os === 'desktop' && !i.browser.inApp) return i.canPrompt;
  return true;
}

/** Install guide tab picked first: the user's own platform. */
export function defaultGuidePlatform(browser: BrowserInfo): DeviceOs {
  return browser.os;
}
