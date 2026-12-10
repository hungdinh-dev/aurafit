import { INSTALL_BANNER_SNOOZE_MS, detectBrowser, isIosUserAgent, shouldShowInstallBanner, type BrowserInfo } from '../browser';

const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const IPADOS_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const IOS_FIREFOX =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/132.0 Mobile/15E148 Safari/605.1.15';
const ZALO_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/474 ZaloTheme/light ZaloLanguage/vn';
const ZALO_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 Zalo android/12100637 ZaloTheme/dark ZaloLanguage/vi';
const MESSENGER_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/MessengerForiOS;FBAV/450.0.0.38.108;FBBV/586426436;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBCR/;FBID/phone;FBLC/vi_VN;FBOP/5]';
const MESSENGER_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240505.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.179 Mobile Safari/537.36 [FB_IAB/Orca-Android;FBAV/455.0.0.11.113;]';
const FACEBOOK_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/455.0.0.44.107;FBBV/590839546;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/17.4;FBSS/3;FBCR/;FBID/phone;FBLC/vi_VN;FBOP/80]';
const FACEBOOK_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP1A.240505.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/124.0.6367.179 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/460.0.0.48.109;]';
const INSTAGRAM_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 330.0.3.12.90 (iPhone14,5; iOS 17_4; vi_VN; vi; scale=3.00; 1170x2532; 595229898)';
const TIKTOK_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 musical_ly_34.1.0 JsSdk/2.0 NetType/WIFI Channel/App Store ByteLocale/vi Region/VN';
const TIKTOK_ANDROID =
  'Mozilla/5.0 (Linux; Android 13; SM-A536E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 trill_340103 BytedanceWebview/d8a21c6';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const ANDROID_WEBVIEW =
  'Mozilla/5.0 (Linux; Android 13; SM-G991B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36';
const IOS_WKWEBVIEW =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

describe('isIosUserAgent', () => {
  it('recognises iPhone and iPadOS (Mac UA with touch)', () => {
    expect(isIosUserAgent(IOS_SAFARI)).toBe(true);
    expect(isIosUserAgent(IPADOS_SAFARI, 5)).toBe(true);
    expect(isIosUserAgent(IPADOS_SAFARI, 0)).toBe(false);
    expect(isIosUserAgent(ANDROID_CHROME)).toBe(false);
  });
});

describe('detectBrowser', () => {
  it.each<[string, string, number, BrowserInfo]>([
    ['iOS Safari', IOS_SAFARI, 5, { os: 'ios', inApp: null, iosBrowser: 'safari' }],
    ['iPadOS Safari', IPADOS_SAFARI, 5, { os: 'ios', inApp: null, iosBrowser: 'safari' }],
    ['macOS Safari', IPADOS_SAFARI, 0, { os: 'desktop', inApp: null, iosBrowser: null }],
    ['Chrome on iOS', IOS_CHROME, 5, { os: 'ios', inApp: null, iosBrowser: 'chrome' }],
    ['Firefox on iOS', IOS_FIREFOX, 5, { os: 'ios', inApp: null, iosBrowser: 'firefox' }],
    ['Zalo iOS', ZALO_IOS, 5, { os: 'ios', inApp: 'zalo', iosBrowser: null }],
    ['Zalo Android', ZALO_ANDROID, 5, { os: 'android', inApp: 'zalo', iosBrowser: null }],
    ['Messenger iOS', MESSENGER_IOS, 5, { os: 'ios', inApp: 'messenger', iosBrowser: null }],
    ['Messenger Android', MESSENGER_ANDROID, 5, { os: 'android', inApp: 'messenger', iosBrowser: null }],
    ['Facebook iOS', FACEBOOK_IOS, 5, { os: 'ios', inApp: 'facebook', iosBrowser: null }],
    ['Facebook Android', FACEBOOK_ANDROID, 5, { os: 'android', inApp: 'facebook', iosBrowser: null }],
    ['Instagram iOS', INSTAGRAM_IOS, 5, { os: 'ios', inApp: 'instagram', iosBrowser: null }],
    ['TikTok iOS', TIKTOK_IOS, 5, { os: 'ios', inApp: 'tiktok', iosBrowser: null }],
    ['TikTok Android', TIKTOK_ANDROID, 5, { os: 'android', inApp: 'tiktok', iosBrowser: null }],
    ['Chrome Android', ANDROID_CHROME, 5, { os: 'android', inApp: null, iosBrowser: null }],
    ['unknown Android webview', ANDROID_WEBVIEW, 5, { os: 'android', inApp: 'webview', iosBrowser: null }],
    ['unknown iOS webview', IOS_WKWEBVIEW, 5, { os: 'ios', inApp: 'webview', iosBrowser: null }],
    ['desktop Chrome', DESKTOP_CHROME, 0, { os: 'desktop', inApp: null, iosBrowser: null }],
  ])('%s', (_name, ua, touch, expected) => {
    expect(detectBrowser(ua, touch)).toEqual(expected);
  });
});

describe('shouldShowInstallBanner', () => {
  const now = Date.UTC(2026, 11, 10);
  const base = {
    web: true,
    standalone: false,
    browser: detectBrowser(IOS_SAFARI, 5),
    canPrompt: false,
    dismissedAt: null,
    now,
  };

  it('shows on mobile browsers and in-app browsers', () => {
    expect(shouldShowInstallBanner(base)).toBe(true);
    expect(shouldShowInstallBanner({ ...base, browser: detectBrowser(ZALO_IOS, 5) })).toBe(true);
    expect(shouldShowInstallBanner({ ...base, browser: detectBrowser(ANDROID_CHROME) })).toBe(true);
  });

  it('never shows on native or in the installed app', () => {
    expect(shouldShowInstallBanner({ ...base, web: false })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, standalone: true })).toBe(false);
  });

  it('shows on desktop only when the browser can install', () => {
    const desktop = { ...base, browser: detectBrowser(DESKTOP_CHROME) };
    expect(shouldShowInstallBanner(desktop)).toBe(false);
    expect(shouldShowInstallBanner({ ...desktop, canPrompt: true })).toBe(true);
  });

  it('stays hidden for 7 days after "hide"', () => {
    expect(shouldShowInstallBanner({ ...base, dismissedAt: now - 1000 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, dismissedAt: now - INSTALL_BANNER_SNOOZE_MS + 1 })).toBe(false);
    expect(shouldShowInstallBanner({ ...base, dismissedAt: now - INSTALL_BANNER_SNOOZE_MS })).toBe(true);
    // A dismissal "in the future" (clock changed) does not hide it forever.
    expect(shouldShowInstallBanner({ ...base, dismissedAt: now + 60_000 })).toBe(true);
  });
});
