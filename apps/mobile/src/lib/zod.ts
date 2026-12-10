import { z } from 'zod';

/**
 * The app's zod entry point: import `z` / `ZodError` from '@/lib/zod', not from 'zod', so the
 * config below runs before any schema is built.
 *
 * jitless: otherwise the first `z.object()` probes `new Function('')` to JIT-compile parsers. The web
 * CSP (public/_headers) has no 'unsafe-eval', so that probe throws and logs a CSP violation, and
 * Hermes gains nothing from runtime codegen. Parse results are the same either way.
 *
 * Bundle size: metro.config.js leaves zod's ~60 locale packs out of the app bundle, so
 * `z.locales` / `z.core.locales` are empty there (Jest still has them). Messages stay English, the
 * default zod registers by itself.
 */
z.config({ jitless: true });

export { z };
export { ZodError } from 'zod';
