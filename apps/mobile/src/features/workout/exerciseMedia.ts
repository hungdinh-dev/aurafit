/**
 * Open-licensed exercise pictures and videos (WRK-32). The data lives in `exerciseMediaData.ts`,
 * written by `supabase/seed/build-exercise-media.mjs`:
 * - Open Exercises Dataset animations (CC BY 4.0, Laurent Wu, AI-generated), one animated WebP each,
 *   served from `public/exercise-media/oed/`;
 * - Everkinetic line drawings (CC BY-SA 4.0), two frames each (start / end), served from
 *   `public/exercise-media/ek/`;
 * - wger photos and drawings (CC BY-SA / CC0, author per file), served from
 *   `public/exercise-media/wger/`;
 * - wger videos, streamed from wger.de on demand (too large to host here).
 */
import { Platform } from 'react-native';

import { MEDIA, MEDIA_CREDITS, type MediaRow } from './exerciseMediaData';

/** Local pictures are files of the web app: same origin on web, the deployed site on native. */
const MEDIA_ORIGIN = Platform.OS === 'web' ? '' : 'https://aurafit-cxp.pages.dev';

export interface MediaCredit {
  source: 'Open Exercises Dataset' | 'Everkinetic' | 'wger';
  /** Person or project to name; `null` when the source gives none. */
  author: string | null;
  license: string;
  /** Licence deed, for the credits page. */
  licenseUrl: string;
}

export interface ExerciseMediaInfo {
  /** 1–2 image URLs; two frames play as a loop (an animated WebP is one frame). */
  frames: readonly string[];
  /** Drawing / render on white: shown colour-inverted on a dark tile in dark mode. */
  invert: boolean;
  credit: MediaCredit | null;
  video: { url: string; mb: number; credit: MediaCredit } | null;
}

const cache = new Map<string, ExerciseMediaInfo | null>();

export function exerciseMediaOf(slug: string): ExerciseMediaInfo | null {
  const hit = cache.get(slug);
  if (hit !== undefined) return hit;
  const row: MediaRow | undefined = MEDIA[slug];
  const info: ExerciseMediaInfo | null = row
    ? {
        frames: row[0].map((path) => (path.startsWith('https://') ? path : `${MEDIA_ORIGIN}${path}`)),
        invert: row[3],
        credit: row[1] === null ? null : MEDIA_CREDITS[row[1]]!,
        video: row[2] ? { url: row[2][0], mb: row[2][1], credit: MEDIA_CREDITS[row[2][2]]! } : null,
      }
    : null;
  cache.set(slug, info);
  return info;
}

/** Whether the exercise has a picture (list rows fall back to the muscle figure). */
export function hasExerciseMedia(slug: string): boolean {
  return (exerciseMediaOf(slug)?.frames.length ?? 0) > 0;
}

/** "Everkinetic · CC BY-SA 4.0" / "Goulart · wger · CC BY-SA 4.0". */
export function creditText(credit: MediaCredit): string {
  return [credit.author, credit.source, credit.license].filter(Boolean).join(' · ');
}

/** How many exercises have a picture / a video (credits page). */
export function mediaCoverage(): { pictures: number; videos: number } {
  let pictures = 0;
  let videos = 0;
  for (const row of Object.values(MEDIA)) {
    if (row[0].length > 0) pictures += 1;
    if (row[2]) videos += 1;
  }
  return { pictures, videos };
}
