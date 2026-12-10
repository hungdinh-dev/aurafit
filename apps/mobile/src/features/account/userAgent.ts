/**
 * User agent → device label for the sessions list and sign-in history (screen 56),
 * e.g. "iPhone · Safari", "Mac · Chrome", "Pixel 8 · Chrome", "iPhone · AuraFit app".
 * Supabase Auth stores the User-Agent of the request that created the session.
 */

export type DeviceKind = 'phone' | 'tablet' | 'laptop' | 'desktop' | 'unknown';

export type DeviceInfo = {
  /** iPhone · iPad · Mac · Windows PC · Chromebook · Linux · Android model or "Android". */
  device: string | null;
  /** Browser name, null for the native app or when unknown. */
  browser: string | null;
  /** The native AuraFit app (React Native networking, no browser). */
  app: boolean;
  kind: DeviceKind;
};

const UNKNOWN: DeviceInfo = { device: null, browser: null, app: false, kind: 'unknown' };

/** Chrome's reduced user agent replaces the Android model with "K". */
const PLACEHOLDER_MODELS = new Set(['K', 'Android', 'Linux']);

function androidModel(ua: string): string | null {
  const match = /Android[^;)]*;\s*([^;)]+?)(?:\s+Build\/[^;)]*)?\s*[;)]/.exec(ua);
  const model = match?.[1]?.trim();
  if (!model || PLACEHOLDER_MODELS.has(model) || /^(wv|[a-z]{2}[-_][a-z]{2})$/i.test(model)) return null;
  return model;
}

function browserOf(ua: string): string | null {
  if (/\bEdg(?:e|A|iOS)?\//.test(ua)) return 'Edge';
  if (/\bOPR\/|\bOpera\b/.test(ua)) return 'Opera';
  if (/\bSamsungBrowser\//.test(ua)) return 'Samsung Internet';
  if (/\bFxiOS\/|\bFirefox\//.test(ua)) return 'Firefox';
  if (/\bCriOS\/|\bChrome\//.test(ua)) return 'Chrome';
  if (/\bSafari\//.test(ua) || /AppleWebKit\//.test(ua)) return 'Safari';
  return null;
}

/** Parses a User-Agent header. Unknown or empty input gives `{ device: null, browser: null }`. */
export function parseUserAgent(raw: string | null | undefined): DeviceInfo {
  const ua = (raw ?? '').trim();
  if (!ua) return UNKNOWN;

  // Native iOS app (fetch through NSURLSession): "AuraFit/1 CFNetwork/1568.100.1 Darwin/24.0.0".
  if (/\bCFNetwork\//.test(ua) && /\bDarwin\//.test(ua) && !/Mozilla\//.test(ua)) {
    const ipad = /iPad/i.test(ua);
    return { device: ipad ? 'iPad' : 'iPhone', browser: null, app: true, kind: ipad ? 'tablet' : 'phone' };
  }
  // Native Android app (OkHttp).
  if (/^okhttp\//i.test(ua)) return { device: 'Android', browser: null, app: true, kind: 'phone' };

  if (/iPad/.test(ua)) return { device: 'iPad', browser: browserOf(ua), app: false, kind: 'tablet' };
  if (/iPhone|iPod/.test(ua)) return { device: 'iPhone', browser: browserOf(ua), app: false, kind: 'phone' };
  if (/Android/.test(ua)) {
    const mobile = /Mobile/.test(ua);
    return {
      device: androidModel(ua) ?? 'Android',
      browser: browserOf(ua),
      app: false,
      kind: mobile ? 'phone' : 'tablet',
    };
  }
  if (/CrOS/.test(ua)) return { device: 'Chromebook', browser: browserOf(ua), app: false, kind: 'laptop' };
  if (/Macintosh|Mac OS X/.test(ua)) return { device: 'Mac', browser: browserOf(ua), app: false, kind: 'laptop' };
  if (/Windows/.test(ua)) return { device: 'Windows', browser: browserOf(ua), app: false, kind: 'desktop' };
  if (/Linux|X11/.test(ua)) return { device: 'Linux', browser: browserOf(ua), app: false, kind: 'desktop' };
  return { ...UNKNOWN, browser: /Mozilla\//.test(ua) ? browserOf(ua) : null };
}

/**
 * "iPhone · Safari". `appLabel` replaces the browser for the native app, `unknownLabel` is used
 * when nothing is recognised (both already translated).
 */
export function deviceLabel(info: DeviceInfo, labels: { app: string; unknown: string }): string {
  const parts = [info.device, info.app ? labels.app : info.browser].filter((p): p is string => !!p);
  return parts.length > 0 ? parts.join(' · ') : labels.unknown;
}
