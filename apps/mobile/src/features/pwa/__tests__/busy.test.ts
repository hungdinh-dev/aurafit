import { queryClient } from '@/lib/queryClient';

import { unsentChangeCount } from '../busy';

jest.mock('@/features/workout/store', () => ({ useWorkoutStore: { getState: () => ({ active: null }) } }));

const pending = (meta?: Record<string, unknown>) =>
  void queryClient
    .getMutationCache()
    .build(queryClient, { mutationFn: () => new Promise<void>(() => {}), meta, gcTime: Infinity })
    .execute(undefined);

describe('unsentChangeCount', () => {
  afterEach(() => queryClient.getMutationCache().clear());

  it('counts a change that is still being sent', () => {
    pending();
    pending({ sync: 'meal' });
    expect(unsentChangeCount()).toBe(2);
  });

  it('does not count the trip to Google, so the browser does not ask "Leave site?"', () => {
    pending({ leavesPage: true });
    expect(unsentChangeCount()).toBe(0);
    pending();
    expect(unsentChangeCount()).toBe(1);
  });
});
