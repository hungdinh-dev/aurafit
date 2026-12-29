/**
 * Which screens are opened and what breaks (ADM-02): route patterns and cleaned error texts, never
 * an id, an address or something typed. `UsageLog.ts` feeds it and sends the batches.
 */
export type UsageEvent = { kind: 'screen' | 'error'; name: string; detail: string | null };

const MAX_EVENTS = 200;
const BATCH_MS = 30_000;
/** Sooner than a batch: after a crash the app gets closed. */
const ERROR_MS = 2_000;
/** Limits of the `usage_events` columns. */
const MAX_NAME = 80;
const MAX_DETAIL = 300;
/** Longer messages carry data; the start says what went wrong. */
const MAX_MESSAGE = 1_000;

/** `['exercises', '[slug]']` → `exercises/[slug]`, in the characters `usage_events.name` accepts. */
export function routePattern(segments: readonly string[]): string {
  const name = segments.join('/').replace(/[^A-Za-z0-9_()./:[\]-]/g, '');
  return name.slice(0, MAX_NAME) || 'index';
}

/**
 * Any quoted text up to its closing quote, or to the end when nothing closes it. The first
 * alternative is the apostrophe inside a word ("can't"), which stays.
 */
const QUOTED =
  /\p{L}['’]\p{L}|"(?:\\[^]|[^"])*"?|`(?:\\[^]|[^`])*`?|[“„][^”]*”?|«[^»]*»?|‘(?:\p{L}’(?=\p{L})|[^’])*’?|'(?:\\[^]|\p{L}'(?=\p{L})|[^'])*'?/gu;

/** Error messages can repeat what somebody typed or measured: quoted text, addresses and numbers go. */
export function cleanErrorText(text: string): string {
  return (
    text
      .slice(0, MAX_MESSAGE)
      // Control characters and emoji halves: the database refuses them.
      .replace(/[\u0000-\u001f\ud800-\udfff]+/g, ' ')
      .replace(QUOTED, (found) => (/^\p{L}/u.test(found) ? found : "'…'"))
      .replace(/\S*[/\\@]\S*/g, '…')
      // Our own codes carry the value behind a colon: `invalid_age:200`.
      .replace(/\b([a-z]+(?:_[a-z]+)+):\S+/gi, '$1')
      .replace(/[\w-]*\d[\w-]*/g, '#')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

/** First stack line of the app's own files: `index-0854aed0.js:12:3456` (the event carries the build). */
function codeLine(stack: string): string {
  const [, file, line, column] = /\/_expo\/static\/js\/(?:\w+\/)?([^\s/?#:]+\.js)[^\s:]*:(\d+):(\d+)/.exec(stack) ?? [];
  return file ? `${file.replace(/[0-9a-f]{9,}/g, (hash) => hash.slice(0, 8))}:${line}:${column}` : '';
}

const str = (value: unknown) => (typeof value === 'string' ? value : '');

/** `TypeError: Cannot read properties of null (reading '…') @ index-0854aed0.js:12:3456` */
export function errorDetail(error: unknown): string {
  const e: { name?: unknown; message?: unknown; stack?: unknown } =
    typeof error === 'object' && error !== null ? error : { message: error };
  const name = /^[A-Za-z]\w{0,39}$/.test(str(e.name)) ? str(e.name) : 'Error';
  const text = [name, cleanErrorText(str(e.message))].filter(Boolean).join(': ');
  const line = codeLine(str(e.stack));
  const end = line && ` @ ${line}`;
  return text.slice(0, MAX_DETAIL - end.length) + end;
}

/** A browser notice about a slow layout, not an error of the app. */
const IGNORED = /ResizeObserver loop/;

/** Keeps events in memory and hands them to `send` in batches. A failed batch is lost; nothing throws. */
export function createUsageLog(send: (events: UsageEvent[]) => PromiseLike<unknown>) {
  let queue: UsageEvent[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let owner: string | null = null;
  let consent: boolean | null = null;
  let screen = 'index';
  const errorsHere = new Set<string>();

  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    if (!consent || queue.length === 0) return;
    const events = queue;
    queue = [];
    void Promise.resolve()
      .then(() => send(events))
      .catch(() => undefined);
  };

  const add = (event: UsageEvent) => {
    if (consent === false || queue.length >= MAX_EVENTS) return;
    queue.push(event);
    if (event.kind === 'error') setTimeout(flush, ERROR_MS);
    else timer ??= setTimeout(flush, BATCH_MS);
  };

  return {
    /** The signed-in account and its consent; `null` = not known yet, so events wait. */
    account(id: string | null, agreed: boolean | null) {
      // Events never move to another account.
      if (agreed === false || (owner && owner !== id)) queue = [];
      owner = id;
      consent = agreed;
      if (queue.length > 0) timer ??= setTimeout(flush, BATCH_MS);
    },
    /** The same screen twice in a row is one event; the start redirect (`index`) is not a screen. */
    screen(name: string) {
      if (name === screen || name === 'index') return;
      screen = name;
      errorsHere.clear();
      add({ kind: 'screen', name, detail: null });
    },
    /** The same error counts once per opened screen. */
    error(error: unknown) {
      try {
        const detail = errorDetail(error);
        if (errorsHere.has(detail) || IGNORED.test(detail)) return;
        errorsHere.add(detail);
        add({ kind: 'error', name: screen, detail });
      } catch {
        // An odd error object must not cause the next error.
      }
    },
    flush,
  };
}
