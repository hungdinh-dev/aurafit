/**
 * Web sound effects must never stop the music of another app: no `<audio>` element, an ambient audio
 * session, and audio opened by a tap (iPhone refuses it anywhere else).
 */
jest.mock('expo-asset', () => ({ Asset: { fromModule: (id: number) => ({ uri: `/assets/${id}.wav` }) } }));

type Listener = () => void;

function setup({ audioSession = { type: 'auto' } as { type: string } | undefined, resume = async () => {} } = {}) {
  const listeners = new Map<string, Listener>();
  const played: { volume: number }[] = [];
  const contexts: FakeContext[] = [];
  class FakeContext {
    state = 'suspended';
    destination = {};
    constructor() {
      contexts.push(this);
    }
    resume = jest.fn(async () => {
      await resume();
      this.state = 'running';
    });
    decodeAudioData = async () => ({});
    createGain() {
      return { gain: { value: 1 }, connect: () => ({}) };
    }
    createBufferSource() {
      let gain: { gain: { value: number } } | null = null;
      return {
        buffer: null,
        connect: (g: { gain: { value: number }; connect: () => object }) => ((gain = g), g),
        start: () => played.push({ volume: gain?.gain.value ?? -1 }),
      };
    }
  }
  const audioElement = jest.fn();
  const fetchFile = jest.fn(async (_uri: string) => ({ ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(1) }));
  Object.assign(globalThis, {
    window: { AudioContext: FakeContext },
    document: { addEventListener: (type: string, fn: Listener) => listeners.set(type, fn) },
    navigator: { audioSession },
    Audio: audioElement,
    fetch: fetchFile,
  });
  let output!: typeof import('../soundOutput.web').soundOutput;
  jest.isolateModules(() => {
    // Fresh module per test (its context and buffers are module state).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    output = (require('../soundOutput.web') as typeof import('../soundOutput.web')).soundOutput;
  });
  return { output, listeners, played, contexts, audioElement, fetchFile, audioSession };
}

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const saved = new Map(['window', 'document', 'navigator', 'Audio', 'fetch'].map((k) => [k, (globalThis as never)[k]]));
afterEach(() => {
  jest.restoreAllMocks();
  for (const [k, v] of saved) Object.assign(globalThis, { [k]: v });
});

test('asks the phone to mix with other apps before any sound', () => {
  const { output, audioSession, contexts } = setup();
  output.start(() => true);
  expect(audioSession?.type).toBe('ambient');
  expect(contexts).toHaveLength(0);
});

test('plays through Web Audio at the given volume, never an <audio> element', async () => {
  const { output, played, audioElement } = setup();
  output.play(1, 0.6);
  await flush();
  expect(played).toEqual([{ volume: 0.6 }]);
  expect(audioElement).not.toHaveBeenCalled();
});

test('a tap opens the audio once and later sounds reuse it', async () => {
  const { output, listeners, contexts, played, fetchFile } = setup();
  output.start(() => true);
  listeners.get('click')?.();
  await flush();
  listeners.get('click')?.();
  expect(contexts).toHaveLength(1);
  expect(contexts[0]?.resume).toHaveBeenCalledTimes(1);
  output.play(1, 0.5);
  await flush();
  output.play(1, 0.5);
  await flush();
  expect(played).toHaveLength(2);
  expect(fetchFile).toHaveBeenCalledTimes(1);
});

test('a tap reopens the audio after a phone call', async () => {
  const { output, listeners, contexts } = setup();
  output.start(() => true);
  listeners.get('click')?.();
  await flush();
  contexts[0]!.state = 'interrupted';
  listeners.get('click')?.();
  await flush();
  expect(contexts[0]?.state).toBe('running');
});

test('with sound effects off, a tap opens nothing', () => {
  const { output, listeners, contexts } = setup();
  output.start(() => false);
  listeners.get('click')?.();
  expect(contexts).toHaveLength(0);
});

test('a sound that could only start late is dropped', async () => {
  let unlock = () => {};
  const { output, played } = setup({ resume: () => new Promise<void>((r) => (unlock = r)) });
  const now = jest.spyOn(Date, 'now').mockReturnValue(1000);
  output.play(1, 0.5);
  await flush();
  now.mockReturnValue(5000);
  unlock();
  await flush();
  expect(played).toHaveLength(0);
});

test('a file that failed to load is fetched again next time', async () => {
  const { output, played, fetchFile } = setup();
  fetchFile.mockRejectedValueOnce(new Error('offline'));
  output.play(1, 0.5);
  await flush();
  expect(played).toHaveLength(0);
  output.play(1, 0.5);
  await flush();
  expect(played).toHaveLength(1);
});

test('stays silent without an error where Web Audio or the audio session is missing', async () => {
  const { output, played } = setup({ audioSession: undefined });
  Object.assign(globalThis, { window: {} });
  expect(() => {
    output.start(() => true);
    output.preload(1);
    output.play(1, 0.5);
  }).not.toThrow();
  await flush();
  expect(played).toHaveLength(0);
});
