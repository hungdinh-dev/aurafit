import { useGlobalSearchParams, usePathname, useRouter, type Href } from 'expo-router';

import { parentRoute } from './parentRoute';

/**
 * "Back" that always leads somewhere: the previous screen, or the page this one belongs to when there
 * is none (after a reload or a link). Use it instead of a bare `router.back()`, which does nothing then.
 * `parent` overrides the table in `parentRoute.ts` when only the screen knows it.
 */
export function useGoBack(parent?: Href): () => void {
  const router = useRouter();
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  return () => {
    if (router.canGoBack()) router.back();
    else router.replace(parent ?? (parentRoute(pathname, params) as Href));
  };
}
