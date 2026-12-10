import type { ThemePreference } from './store';

/** `--bg` of each theme – the browser chrome / overscroll color (public/index.html, manifest). */
const THEME_COLOR = { light: '#F2F2F7', dark: '#000000' } as const;

/**
 * Web: mirror the theme choice on <html> so everything outside React matches it.
 * - `data-theme` switches the html/body/#root backgrounds in public/index.html (overscroll,
 *   Safari 26 toolbar tint, the desktop column backdrop); none = follow `prefers-color-scheme`.
 * - `color-scheme` makes scrollbars and native form controls match.
 * - `<meta name="theme-color">` (Android Chrome, installed PWA): both media variants get the forced
 *   color; with 'system' each gets its own color back.
 * The same logic runs before the first paint in the inline script of public/index.html.
 */
export function applyThemePreference(preference: ThemePreference): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const forced = preference === 'system' ? null : preference;
  if (forced) {
    root.setAttribute('data-theme', forced);
    root.style.colorScheme = forced;
  } else {
    root.removeAttribute('data-theme');
    root.style.colorScheme = '';
  }
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    const own = /dark/.test(meta.media) ? 'dark' : 'light';
    meta.content = THEME_COLOR[forced ?? own];
  });
}
