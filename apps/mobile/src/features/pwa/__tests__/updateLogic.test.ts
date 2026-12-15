import {
  AUTO_RELOAD_GUARD_MS,
  IDLE,
  UPDATE_CHECK_INTERVAL_MS,
  canReloadNow,
  chunkErrorAction,
  chunkUrlOf,
  classifyChunkResponse,
  isBusy,
  isChunkLoadError,
  manualCheckResult,
  onWaitingWorker,
  RESUME_CHECK_MIN_MS,
  shouldCheckForUpdate,
} from '../updateLogic';

const NOW = 1_800_000_000_000;

describe('onWaitingWorker', () => {
  it('activates silently when the waiting worker is the build already running', () => {
    expect(onWaitingWorker('abc123', 'abc123')).toBe('activate');
  });
  it('asks the user for a different or unknown build', () => {
    expect(onWaitingWorker('def456', 'abc123')).toBe('prompt');
    expect(onWaitingWorker(null, 'abc123')).toBe('prompt');
    expect(onWaitingWorker('abc123', null)).toBe('prompt');
  });
});

describe('busy state', () => {
  it('is busy while typing, in a workout or with unsent changes', () => {
    expect(isBusy(IDLE)).toBe(false);
    expect(isBusy({ ...IDLE, typing: true })).toBe(true);
    expect(isBusy({ ...IDLE, workout: true })).toBe(true);
    expect(isBusy({ ...IDLE, unsent: 2 })).toBe(true);
  });
  it('only blocks the reload button while changes would be lost', () => {
    expect(canReloadNow({ typing: true, workout: true, unsent: 0 })).toBe(true);
    expect(canReloadNow({ ...IDLE, unsent: 1 })).toBe(false);
  });
});

describe('chunkErrorAction', () => {
  const base = { probe: 'stale' as const, busy: IDLE, lastAutoReloadAt: null, now: NOW };

  it('reloads once when a chunk of an old deploy is gone and nothing is in progress', () => {
    expect(chunkErrorAction(base)).toBe('reload');
  });
  it('asks instead of reloading while busy', () => {
    expect(chunkErrorAction({ ...base, busy: { ...IDLE, typing: true } })).toBe('prompt');
    expect(chunkErrorAction({ ...base, busy: { ...IDLE, workout: true } })).toBe('prompt');
    expect(chunkErrorAction({ ...base, busy: { ...IDLE, unsent: 1 } })).toBe('prompt');
  });
  it('does not loop: a second failure right after an auto reload asks', () => {
    expect(chunkErrorAction({ ...base, lastAutoReloadAt: NOW - 5_000 })).toBe('prompt');
    expect(chunkErrorAction({ ...base, lastAutoReloadAt: NOW - AUTO_RELOAD_GUARD_MS })).toBe('reload');
  });
  it('ignores hiccups and offline failures', () => {
    expect(chunkErrorAction({ ...base, probe: 'present' })).toBe('ignore');
    expect(chunkErrorAction({ ...base, probe: 'unreachable' })).toBe('ignore');
  });
});

describe('classifyChunkResponse', () => {
  it('treats 404 and the SPA fallback page as a stale deploy', () => {
    expect(classifyChunkResponse({ ok: false, status: 404, contentType: 'text/plain' })).toBe('stale');
    expect(classifyChunkResponse({ ok: true, status: 200, contentType: 'text/html; charset=utf-8' })).toBe('stale');
  });
  it('treats a JavaScript response as present', () => {
    expect(classifyChunkResponse({ ok: true, status: 200, contentType: 'application/javascript' })).toBe('present');
  });
  it('treats network errors and 5xx as unreachable', () => {
    expect(classifyChunkResponse(null)).toBe('unreachable');
    expect(classifyChunkResponse({ ok: false, status: 503, contentType: null })).toBe('unreachable');
  });
});

describe('isChunkLoadError / chunkUrlOf', () => {
  const url = 'https://aurafit.example/_expo/static/js/web/settings-abc123.js';

  it('recognises Metro and webpack style chunk errors', () => {
    const asyncRequire = Object.assign(new Error(`Loading module ${url} failed.`), {
      name: 'AsyncRequireError',
      request: url,
    });
    expect(isChunkLoadError(asyncRequire)).toBe(true);
    expect(isChunkLoadError(Object.assign(new Error('x'), { name: 'ChunkLoadError' }))).toBe(true);
    expect(isChunkLoadError(new Error(`Loading module ${url} failed.`))).toBe(true);
    expect(isChunkLoadError(new Error('Bundle did not finish registering its modules'))).toBe(true);
  });
  it('ignores other errors', () => {
    expect(isChunkLoadError(new TypeError('Cannot read properties of undefined'))).toBe(false);
    expect(isChunkLoadError('Loading module x failed')).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });
  it('finds the chunk URL', () => {
    expect(chunkUrlOf({ request: url, message: 'whatever' })).toBe(url);
    expect(chunkUrlOf(new Error(`Loading module ${url} failed.`))).toBe(url);
    expect(chunkUrlOf(new Error('nope'))).toBeNull();
  });
});

describe('shouldCheckForUpdate', () => {
  it('checks at most every 30 minutes', () => {
    expect(shouldCheckForUpdate(null, NOW)).toBe(true);
    expect(shouldCheckForUpdate(NOW - 60_000, NOW)).toBe(false);
    expect(shouldCheckForUpdate(NOW - UPDATE_CHECK_INTERVAL_MS, NOW)).toBe(true);
    expect(shouldCheckForUpdate(NOW + 60_000, NOW)).toBe(true);
  });

  it("checks again a minute after the app comes back to the screen", () => {
    expect(shouldCheckForUpdate(NOW - 30_000, NOW, RESUME_CHECK_MIN_MS)).toBe(false);
    expect(shouldCheckForUpdate(NOW - RESUME_CHECK_MIN_MS, NOW, RESUME_CHECK_MIN_MS)).toBe(true);
  });
});

describe('manualCheckResult', () => {
  it('compares the running build with the server build', () => {
    expect(manualCheckResult('abc', 'abc', true)).toBe('latest');
    expect(manualCheckResult('abc', 'def', true)).toBe('available');
    expect(manualCheckResult('abc', 'def', false)).toBe('offline');
    expect(manualCheckResult(null, 'def', true)).toBe('unsupported');
  });
});
