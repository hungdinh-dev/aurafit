import { holdScreenAwake, type WakeLockEnv, type WakeLockSentinelLike } from '../useKeepScreenAwake.web';

class FakeSentinel implements WakeLockSentinelLike {
  released = false;
  private listeners: (() => void)[] = [];
  release = jest.fn(async () => {
    this.drop();
  });
  addEventListener(_type: 'release', listener: () => void) {
    this.listeners.push(listener);
  }
  /** What the browser does when the tab is hidden. */
  drop() {
    if (this.released) return;
    this.released = true;
    this.listeners.forEach((l) => l());
  }
}

function fakeEnv() {
  let visible = true;
  let onChange: (() => void) | null = null;
  const sentinels: FakeSentinel[] = [];
  let fail = false;
  const request = jest.fn(async () => {
    if (fail) throw new Error('NotAllowedError');
    const s = new FakeSentinel();
    sentinels.push(s);
    return s;
  });
  const env: WakeLockEnv = {
    wakeLock: { request },
    isVisible: () => visible,
    onVisibilityChange: (listener) => {
      onChange = listener;
      return () => {
        onChange = null;
      };
    },
  };
  return {
    env,
    request,
    sentinels,
    setFail: (v: boolean) => (fail = v),
    setVisible: (v: boolean) => {
      visible = v;
      if (!v) sentinels.forEach((s) => s.drop());
      onChange?.();
    },
    hasListener: () => onChange != null,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('holdScreenAwake (web Screen Wake Lock)', () => {
  it('does nothing when the browser has no wake lock API', () => {
    const stop = holdScreenAwake({ wakeLock: undefined, isVisible: () => true, onVisibilityChange: () => () => {} });
    expect(() => stop()).not.toThrow();
  });

  it('acquires, re-acquires after the tab was hidden, and releases on stop', async () => {
    const f = fakeEnv();
    const stop = holdScreenAwake(f.env);
    await flush();
    expect(f.request).toHaveBeenCalledTimes(1);

    f.setVisible(false);
    await flush();
    expect(f.request).toHaveBeenCalledTimes(1);
    f.setVisible(true);
    await flush();
    expect(f.request).toHaveBeenCalledTimes(2);

    // Visible again while still held: no duplicate request.
    f.setVisible(true);
    await flush();
    expect(f.request).toHaveBeenCalledTimes(2);

    stop();
    expect(f.sentinels[1]!.release).toHaveBeenCalled();
    expect(f.hasListener()).toBe(false);
  });

  it('retries on the next visibility change after a refused request', async () => {
    const f = fakeEnv();
    f.setFail(true);
    const stop = holdScreenAwake(f.env);
    await flush();
    expect(f.sentinels).toHaveLength(0);

    f.setFail(false);
    f.setVisible(true);
    await flush();
    expect(f.sentinels).toHaveLength(1);
    stop();
  });

  it('releases a lock granted after it was stopped', async () => {
    const f = fakeEnv();
    const stop = holdScreenAwake(f.env);
    stop();
    await flush();
    expect(f.sentinels[0]!.release).toHaveBeenCalled();
  });
});
