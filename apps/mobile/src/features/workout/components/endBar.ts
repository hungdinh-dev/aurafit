/** Geometry of the bar in the end question: session start → the moment "finish" was pressed. */
export function barFraction(at: string, from: string, to: string): number {
  const span = Date.parse(to) - Date.parse(from);
  if (!(span > 0)) return 0;
  return Math.min(1, Math.max(0, (Date.parse(at) - Date.parse(from)) / span));
}

/** A label centred under the chosen end only fits away from the start and pressed-time labels. */
export const showsEndLabel = (fraction: number): boolean => fraction > 0.17 && fraction < 0.83;

/** Keeps a centred label inside the bar. */
export const labelCentre = (fraction: number): number => Math.min(0.83, Math.max(0.17, fraction));
