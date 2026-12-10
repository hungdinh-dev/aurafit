/** Web barcode decoder setup (barcodeDecoder.web.ts): self-hosted ZXing .wasm URL and one-time config. */
type DecoderModule = typeof import('../barcodeDecoder.web');

function loadModule(): DecoderModule {
  let mod!: DecoderModule;
  jest.isolateModules(() => {
    // Fresh module state per test (`preparing` is module-level).
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    mod = require('../barcodeDecoder.web') as DecoderModule;
  });
  return mod;
}

function fakeZXing() {
  return { ZXING_WASM_VERSION: '3.1.6', setZXingModuleOverrides: jest.fn() };
}

const g = globalThis as { BarcodeDetector?: unknown };

afterEach(() => {
  delete g.BarcodeDetector;
});

describe('self-hosted ZXing URL', () => {
  const { zxingFileUrl, selfHostedLocateFile } = loadModule();

  it('serves the .wasm from the versioned public/zxing folder', () => {
    expect(zxingFileUrl('zxing_reader.wasm', '3.1.6')).toBe('/zxing/3.1.6/zxing_reader.wasm');
    expect(zxingFileUrl('zxing_reader.wasm', '3.1.6', '/app/')).toBe('/app/zxing/3.1.6/zxing_reader.wasm');
  });

  it('only redirects .wasm files', () => {
    const locate = selfHostedLocateFile('3.1.6');
    expect(locate('zxing_reader.wasm', 'https://cdn.example/')).toBe('/zxing/3.1.6/zxing_reader.wasm');
    expect(locate('other.data', 'https://cdn.example/')).toBe('https://cdn.example/other.data');
  });
});

describe('prepareBarcodeDecoder', () => {
  it('configures the polyfill once before the first scan', async () => {
    const { prepareBarcodeDecoder } = loadModule();
    const zxing = fakeZXing();
    const load = jest.fn(async () => zxing);
    await Promise.all([prepareBarcodeDecoder(load), prepareBarcodeDecoder(load)]);
    // Loading the real polyfill installs a global BarcodeDetector: must not be taken for a built-in one.
    g.BarcodeDetector = function Polyfill() {};
    await prepareBarcodeDecoder(load);
    expect(load).toHaveBeenCalledTimes(1);
    expect(zxing.setZXingModuleOverrides).toHaveBeenCalledTimes(1);
    const { locateFile } = zxing.setZXingModuleOverrides.mock.calls[0]![0] as { locateFile: (p: string, x: string) => string };
    expect(locateFile('zxing_reader.wasm', 'https://fastly.jsdelivr.net/npm/zxing-wasm@3.1.6/dist/reader/')).toBe(
      '/zxing/3.1.6/zxing_reader.wasm',
    );
  });

  it('skips the polyfill when the browser has a built-in BarcodeDetector', async () => {
    g.BarcodeDetector = function BuiltIn() {};
    const { prepareBarcodeDecoder } = loadModule();
    const load = jest.fn(async () => fakeZXing());
    await prepareBarcodeDecoder(load);
    expect(load).not.toHaveBeenCalled();
  });

  it('resolves when the polyfill cannot load and retries next time', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const { prepareBarcodeDecoder } = loadModule();
    const zxing = fakeZXing();
    const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(zxing);
    await expect(prepareBarcodeDecoder(load)).resolves.toBeUndefined();
    await prepareBarcodeDecoder(load);
    expect(load).toHaveBeenCalledTimes(2);
    expect(zxing.setZXingModuleOverrides).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});
