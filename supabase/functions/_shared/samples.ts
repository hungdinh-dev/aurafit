// Which health samples of a day count (03-health.md). close-day stores the result, weekly-review reads
// the last days live: both must pick the same ones.

export const DEVICE_SOURCES = new Set(['apple_health', 'garmin', 'google_fit']);

/** The row with the highest `key`, by time. */
export function latest<T>(xs: readonly T[], key: (x: T) => string): T | undefined {
  return xs.reduce<T | undefined>((a, x) => (a === undefined || Date.parse(key(x)) >= Date.parse(key(a)) ? x : a), undefined);
}

/** Device data wins over manual entries of the same type (03-health.md). */
export function preferred<T extends { source: string }>(samples: readonly T[]): T[] {
  const device = samples.filter((s) => DEVICE_SOURCES.has(s.source));
  return device.length > 0 ? device : [...samples];
}

/** Weight of one day from its weigh-ins: the last one, to 0.1 kg. */
export function dayWeightKg(weighIns: readonly { value: number; source: string; start_at: string }[]): number | null {
  const last = latest(preferred(weighIns), (s) => s.start_at);
  return last ? Math.round(Number(last.value) * 10) / 10 : null;
}
