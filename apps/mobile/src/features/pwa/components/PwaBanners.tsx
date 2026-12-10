/**
 * Native (iOS): nothing to show – no service worker (updates come from the App Store / EAS Update)
 * and no offline detection without NetInfo. The web build is PwaBanners.web.tsx.
 */
export function PwaBanners(): React.JSX.Element | null {
  return null;
}
