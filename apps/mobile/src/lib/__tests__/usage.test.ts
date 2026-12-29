import { cleanErrorText, createUsageLog, errorDetail, routePattern, type UsageEvent } from '../usage';

// The project has no @types/node: name only what the test uses.
const { readdirSync, statSync } = jest.requireActual<{
  readdirSync(dir: string): string[];
  statSync(path: string): { isDirectory(): boolean };
}>('fs');
const { join, relative } = jest.requireActual<{ join(...p: string[]): string; relative(from: string, to: string): string }>('path');
declare const __dirname: string;

const APP = join(__dirname, '../../../app');
/** The checks of `public.usage_events`: one bad row would lose the whole batch. */
const NAME = /^[A-Za-z0-9_()./:[\]-]{1,80}$/;
const MAX_DETAIL = 300;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

describe('routePattern', () => {
  it('is the file pattern of the screen, never a real id', () => {
    expect(routePattern(['(tabs)', 'today'])).toBe('(tabs)/today');
    expect(routePattern(['exercises', '[slug]'])).toBe('exercises/[slug]');
    expect(routePattern(['workout', 'summary', '[sessionId]'])).toBe('workout/summary/[sessionId]');
  });

  it('names the start page and drops characters the database refuses', () => {
    expect(routePattern([])).toBe('index');
    expect(routePattern(['+not-found'])).toBe('not-found');
    expect(routePattern(['bữa ăn?x=1'])).toMatch(NAME);
    expect(routePattern([Array(200).fill('a').join('')])).toHaveLength(80);
  });

  it('is accepted by the database for every screen of the app', () => {
    const routes = files(APP)
      .filter((f) => f.endsWith('.tsx') && !/_layout/.test(f))
      .map((f) => relative(APP, f).replace(/\\/g, '/').replace(/(\.web)?\.tsx$/, '').split('/'));
    expect(routes.length).toBeGreaterThan(80);
    for (const segments of routes) {
      const name = routePattern(segments);
      expect(name).toBe(segments.join('/'));
      expect(name).toMatch(NAME);
    }
  });
});

describe('cleanErrorText', () => {
  it.each([
    // What somebody typed, in every kind of quotes.
    [`Unexpected token 'P', "Phở bò 2 tô" is not valid JSON`, "Unexpected token '…', '…' is not valid JSON"],
    ['invalid input syntax for type numeric: "tám mươi"', "invalid input syntax for type numeric: '…'"],
    ['Not found: “cơm tấm”, «bún chả», ‘phở’, `xôi`', "Not found: '…', '…', '…', '…'"],
    // Quotes inside quotes, an escaped quote, a quote that is never closed.
    [`Bad note "it's 'my' secret" here`, "Bad note '…' here"],
    ['Bad note "say \\"hi\\" to An" here', "Bad note '…' here"],
    ["Bad note 'it's mine' here", "Bad note '…' here"],
    ['Bad note ‘it’s mine’ here', "Bad note '…' here"],
    ['Cut off: "my secret no', "Cut off: '…'"],
    // An apostrophe inside a word is not a quote.
    ["Can't find variable: foo", "Can't find variable: foo"],
    ["Can't read 'secret' or 'other'", "Can't read '…' or '…'"],
    ['Can’t read ‘secret’', "Can’t read '…'"],
    // Numbers, ids, dates, addresses.
    ['Weight 82,5 kg is out of range', 'Weight #,# kg is out of range'],
    ['Row f47ac10b-58cc-4372-a567-0e02b2c3d479 is gone', 'Row # is gone'],
    ['Request failed with status 404', 'Request failed with status #'],
    ['GET https://x.test/meals?q=pho&id=1 failed', 'GET … failed'],
    ['No route /friends/abc-def for an@example.com', 'No route … for …'],
    // Values behind our own error codes.
    ['invalid_time_of_day:nine', 'invalid_time_of_day'],
    ['unsupported_lab_unit:hba1c:mg', 'unsupported_lab_unit'],
    // One line, nothing the database refuses.
    ['first\n  second\u0000 third 🍜', 'first second third'],
    ['', ''],
  ])('%s', (text, expected) => {
    expect(cleanErrorText(text)).toBe(expected);
  });

  it('stays fast on a huge message', () => {
    const started = Date.now();
    expect(cleanErrorText('x'.repeat(2_000_000))).toHaveLength(1_000);
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('errorDetail', () => {
  const entry = 'https://app.test/_expo/static/js/web/index-0854aed072ef560a27c9dcfec9e9057c.js';
  const make = (stack: string, message = "Cannot read properties of null (reading 'kcal')") =>
    Object.assign(new TypeError(message), { stack });

  it('is name, cleaned message and the first line of our own files', () => {
    const chrome = `TypeError: x\n    at JSON.parse (<anonymous>)\n    at r (${entry}?v=9:12:3456)\n    at ${entry}:1:2`;
    const safari = `parse@[native code]\nr@${entry}:12:3456\n@${entry}:1:2`;
    const expected = "TypeError: Cannot read properties of null (reading '…') @ index-0854aed0.js:12:3456";
    expect(errorDetail(make(chrome))).toBe(expected);
    expect(errorDetail(make(safari))).toBe(expected);
  });

  it('keeps the code line of a long message', () => {
    const detail = errorDetail(make(`r@${entry}:12:3456`, 'too long '.repeat(80)));
    expect(detail).toHaveLength(MAX_DETAIL);
    expect(detail).toMatch(/ @ index-0854aed0\.js:12:3456$/);
  });

  it('copes with anything that can be thrown', () => {
    expect(errorDetail('no "secret"')).toBe("Error: no '…'");
    expect(errorDetail({ message: 'JWT expired', code: 'PGRST301' })).toBe('Error: JWT expired');
    expect(errorDetail(Object.assign(new Error('x'), { name: 'my secret name' }))).toBe('Error: x');
    expect(errorDetail(undefined)).toBe('Error');
    expect(errorDetail(42)).toBe('Error');
  });
});

describe('createUsageLog', () => {
  let sent: UsageEvent[][];
  let answer: () => Promise<unknown>;
  let log: ReturnType<typeof createUsageLog>;
  const names = () => sent.map((batch) => batch.map((e) => e.name));
  /** Runs the timers and lets the send promise settle. */
  const wait = (ms: number) => jest.advanceTimersByTimeAsync(ms);

  beforeEach(() => {
    jest.useFakeTimers();
    sent = [];
    answer = () => Promise.resolve({ error: null });
    log = createUsageLog((events) => {
      sent.push(events);
      return answer();
    });
  });
  afterEach(() => jest.useRealTimers());

  it('sends one batch every 30 seconds, and what is left when the app is hidden', async () => {
    log.account('u1', true);
    log.screen('(tabs)/today');
    log.screen('food/add');
    await wait(29_000);
    expect(sent).toHaveLength(0);
    await wait(1_000);
    expect(names()).toEqual([['(tabs)/today', 'food/add']]);
    log.screen('(tabs)/progress');
    log.flush();
    await wait(0);
    expect(names()[1]).toEqual(['(tabs)/progress']);
    await wait(60_000);
    expect(sent).toHaveLength(2);
  });

  it('counts a screen once until another one opens', async () => {
    log.account('u1', true);
    for (const name of ['(tabs)/today', '(tabs)/today', 'plan', '(tabs)/today']) log.screen(name);
    await wait(30_000);
    expect(names()).toEqual([['(tabs)/today', 'plan', '(tabs)/today']]);
  });

  it('leaves out the start redirect', async () => {
    log.account('u1', true);
    for (const name of ['index', '(tabs)/today', 'index', '(tabs)/today']) log.screen(name);
    await wait(30_000);
    expect(names()).toEqual([['(tabs)/today']]);
  });

  it('sends nothing without the consent, and nothing from before it', async () => {
    log.account(null, null);
    log.screen('(tabs)/today');
    await wait(60_000);
    log.account('u1', null);
    await wait(60_000);
    expect(sent).toHaveLength(0);
    log.account('u1', false);
    log.screen('plan');
    log.error(new Error('x'));
    log.account('u1', true);
    await wait(60_000);
    expect(sent).toHaveLength(0);
  });

  it('keeps the first screens while the consent loads', async () => {
    log.account(null, null);
    log.screen('(tabs)/today');
    log.account('u1', null);
    await wait(40_000);
    log.account('u1', true);
    await wait(30_000);
    expect(names()).toEqual([['(tabs)/today']]);
  });

  it('never moves events to another account', async () => {
    log.account('u1', true);
    log.screen('(tabs)/today');
    log.account('u2', true);
    log.screen('plan');
    await wait(30_000);
    expect(names()).toEqual([['plan']]);
  });

  it('sends an error soon, with its screen, once per opened screen', async () => {
    log.account('u1', true);
    log.screen('food/add');
    for (let i = 0; i < 50; i++) log.error(new Error(`failed after ${i} ms`));
    log.error(new Error('ResizeObserver loop completed with undelivered notifications.'));
    await wait(2_000);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toEqual([
      { kind: 'screen', name: 'food/add', detail: null },
      { kind: 'error', name: 'food/add', detail: expect.stringMatching(/^Error: failed after # ms/) },
    ]);
    log.screen('plan');
    log.error(new Error('failed after 7 ms'));
    await wait(2_000);
    expect(names()[1]).toEqual(['plan', 'plan']);
  });

  it('holds at most 200 events', async () => {
    log.account('u1', null);
    for (let i = 0; i < 500; i++) log.screen(`s${i}`);
    log.account('u1', true);
    await wait(30_000);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(200);
  });

  it('drops a failed batch and goes on', async () => {
    log.account('u1', true);
    answer = () => Promise.reject(new Error('offline'));
    log.screen('(tabs)/today');
    await wait(30_000);
    answer = () => {
      throw new Error('not even a promise');
    };
    log.screen('plan');
    await wait(30_000);
    answer = () => Promise.resolve({ error: null });
    log.screen('food/add');
    await wait(30_000);
    expect(names()).toEqual([['(tabs)/today'], ['plan'], ['food/add']]);
  });

  it('survives an error object that throws when it is read', () => {
    const odd = new Proxy({}, { get: () => { throw new Error('no'); } }); // prettier-ignore
    log.account('u1', true);
    expect(() => log.error(odd)).not.toThrow();
  });
});
