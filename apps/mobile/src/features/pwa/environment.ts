import { Platform } from 'react-native';

import { isStandaloneWebApp } from '@/features/auth/platform';
import { kv } from '@/lib/storage';

import { detectBrowser, type BrowserInfo } from './browser';

export { isStandaloneWebApp };

const NATIVE: BrowserInfo = { os: 'ios', inApp: null, iosBrowser: null };

/** Platform / browser of this page (native: iOS app). */
export function getBrowserInfo(): BrowserInfo {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return NATIVE;
  return detectBrowser(navigator.userAgent ?? '', navigator.maxTouchPoints ?? 0);
}

const BANNER_HIDDEN_AT = 'aurafit.pwa.installBannerHiddenAt';

/** When the install banner was last hidden (epoch ms), or null. */
export function installBannerHiddenAt(): number | null {
  const value = Number(kv.getString(BANNER_HIDDEN_AT));
  return Number.isFinite(value) && value > 0 ? value : null;
}

export function hideInstallBanner(now = Date.now()): void {
  kv.setString(BANNER_HIDDEN_AT, String(now));
}

/** Link to give the user to open in Safari / Chrome: the install guide on this origin. */
export function installGuideUrl(): string {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return '';
  return `${window.location.origin}/install`;
}

/**
 * Copies text on web: async Clipboard API, then the legacy `execCommand('copy')` that some in-app
 * browsers still need. False when both fail – the caller shows the text to copy by hand.
 */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to the legacy path (permission denied in some webviews)
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}
