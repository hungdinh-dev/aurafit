import { useQueryClient } from '@tanstack/react-query';

/**
 * "Thử lại" on a page made of many loads: everything on screen that failed is loaded again, so one tap
 * mends the whole page, whichever part the button stands in.
 */
export function useRetryFailed(): () => void {
  const queryClient = useQueryClient();
  return () => void queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.status === 'error' });
}
