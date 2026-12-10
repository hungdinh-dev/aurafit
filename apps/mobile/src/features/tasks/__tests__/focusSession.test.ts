import {
  FOCUS_SESSION_KEY,
  FOCUS_SESSION_MAX_AGE_MS,
  clearFocusSession,
  focusSessionRemainingMs,
  focusSessionStatus,
  loadFocusSession,
  parseFocusSession,
  pauseFocusSession,
  restorableFocusSession,
  resumeFocusSession,
  saveFocusSession,
  updateStoredFocusSession,
  type FocusKv,
  type FocusSession,
} from '../focusSession';

function memoryKv(): FocusKv & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getString: (k) => data.get(k) ?? null,
    setString: (k, v) => {
      data.set(k, v);
    },
    remove: (k) => {
      data.delete(k);
    },
  };
}

const T0 = 1_700_000_000_000;
const MIN = 60_000;

const session = (over: Partial<FocusSession> = {}): FocusSession => ({
  v: 1,
  userId: 'user-1',
  taskId: 'task-1',
  title: 'Deep work',
  day: '2026-12-10',
  doneBefore: 1,
  target: 2,
  plannedMin: 25,
  startedAt: T0,
  pausedMs: 0,
  pausedAt: null,
  sessionId: null,
  notificationId: null,
  ...over,
});

describe('focus session storage', () => {
  it('round-trips through kv (reload / app kill restores it)', () => {
    const kv = memoryKv();
    const s = session({ sessionId: 'row-1' });
    saveFocusSession(s, kv);
    expect(loadFocusSession('user-1', kv)).toEqual(s);
    clearFocusSession(kv);
    expect(loadFocusSession('user-1', kv)).toBeNull();
  });

  it('never restores another account’s session', () => {
    const kv = memoryKv();
    saveFocusSession(session(), kv);
    expect(loadFocusSession('user-2', kv)).toBeNull();
    expect(loadFocusSession(null, kv)).toBeNull();
  });

  it('ignores unreadable or outdated data', () => {
    expect(parseFocusSession(null)).toBeNull();
    expect(parseFocusSession('{not json')).toBeNull();
    expect(parseFocusSession(JSON.stringify({ ...session(), v: 2 }))).toBeNull();
    expect(parseFocusSession(JSON.stringify({ ...session(), startedAt: 'yesterday' }))).toBeNull();
  });

  it('adds late async results only to the same session', () => {
    const kv = memoryKv();
    saveFocusSession(session(), kv);
    expect(updateStoredFocusSession(T0, { sessionId: 'row-1' }, kv)).toBe(true);
    expect(loadFocusSession('user-1', kv)?.sessionId).toBe('row-1');
    // A newer session replaced it (or it was stopped): the late id is not attached.
    saveFocusSession(session({ startedAt: T0 + 5 * MIN }), kv);
    expect(updateStoredFocusSession(T0, { notificationId: 'n-1' }, kv)).toBe(false);
    expect(loadFocusSession('user-1', kv)?.notificationId).toBeNull();
    clearFocusSession(kv);
    expect(updateStoredFocusSession(T0, { sessionId: 'row-2' }, kv)).toBe(false);
    expect(kv.data.has(FOCUS_SESSION_KEY)).toBe(false);
  });
});

describe('restoring a focus session', () => {
  it('keeps counting from the timestamps while the app was gone', () => {
    const s = session();
    expect(focusSessionStatus(s, T0 + 10 * MIN)).toBe('running');
    expect(focusSessionRemainingMs(s, T0 + 10 * MIN)).toBe(15 * MIN);
  });

  it('is over when the end time passed during the reload / kill', () => {
    expect(focusSessionStatus(session(), T0 + 25 * MIN)).toBe('over');
    expect(focusSessionStatus(session(), T0 + 3 * 60 * MIN)).toBe('over');
    // Paused time does not count.
    expect(focusSessionStatus(session({ pausedMs: 10 * MIN }), T0 + 30 * MIN)).toBe('running');
  });

  it('restores a paused session frozen, and drops one abandoned for hours', () => {
    const paused = session({ pausedAt: T0 + 5 * MIN });
    expect(focusSessionStatus(paused, T0 + 60 * MIN)).toBe('paused');
    expect(focusSessionRemainingMs(paused, T0 + 60 * MIN)).toBe(20 * MIN);
    expect(focusSessionStatus(paused, T0 + FOCUS_SESSION_MAX_AGE_MS + 1)).toBe('stale');

    const kv = memoryKv();
    saveFocusSession(paused, kv);
    expect(restorableFocusSession('user-1', T0 + 60 * MIN, kv)).toEqual(paused);
    expect(restorableFocusSession('user-1', T0 + FOCUS_SESSION_MAX_AGE_MS + 1, kv)).toBeNull();
  });

  it('pauses and resumes', () => {
    const s = session({ notificationId: 'n-1' });
    const paused = pauseFocusSession(s, T0 + 5 * MIN);
    expect(paused).toMatchObject({ pausedAt: T0 + 5 * MIN, notificationId: null });
    expect(pauseFocusSession(paused, T0 + 6 * MIN)).toBe(paused);
    const resumed = resumeFocusSession(paused, T0 + 8 * MIN);
    expect(resumed).toMatchObject({ pausedAt: null, pausedMs: 3 * MIN });
    expect(focusSessionRemainingMs(resumed, T0 + 8 * MIN)).toBe(20 * MIN);
    expect(resumeFocusSession(resumed, T0 + 9 * MIN)).toBe(resumed);
  });
});
