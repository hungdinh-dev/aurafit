import { workout } from '@aurafit/core';

import { creditText, exerciseMediaOf, mediaCoverage } from '../exerciseMedia';
import { MEDIA, MEDIA_CREDITS } from '../exerciseMediaData';

declare const __dirname: string;
const fs = jest.requireActual<{
  existsSync(file: string): boolean;
  readFileSync(file: string, encoding: 'utf8'): string;
  readdirSync(dir: string): string[];
}>('fs');
const path = jest.requireActual<{ resolve(...parts: string[]): string; join(...parts: string[]): string }>('path');

const PUBLIC = path.resolve(__dirname, '../../../../public');
const SLUGS = new Set(workout.EXERCISES.map((e) => e.slug));

describe('exercise media (WRK-32)', () => {
  it('only names exercises of the catalog', () => {
    expect(Object.keys(MEDIA).filter((slug) => !SLUGS.has(slug))).toEqual([]);
  });

  it('ships every picture it points to', () => {
    const missing = Object.values(MEDIA)
      .flatMap((row) => row[0])
      .filter((file) => !fs.existsSync(path.join(PUBLIC, file)));
    expect(missing).toEqual([]);
  });

  it('credits every picture and video with a licence', () => {
    for (const [frames, credit, video] of Object.values(MEDIA)) {
      if (frames.length) expect(MEDIA_CREDITS[credit ?? -1]).toBeDefined();
      if (video) {
        expect(video[0]).toMatch(/^https:\/\/wger\.de\/media\//);
        expect(MEDIA_CREDITS[video[2]]).toBeDefined();
      }
    }
    for (const c of MEDIA_CREDITS) expect(c.licenseUrl).toMatch(/^https:\/\/creativecommons\.org\//);
  });

  it('plays the two Everkinetic frames of a curated exercise', () => {
    const media = exerciseMediaOf('barbell_bench_press');
    expect(media?.frames).toHaveLength(2);
    expect(media && media.credit && creditText(media.credit)).toBe('Greg Priday · Everkinetic · CC BY-SA 4.0');
    expect(exerciseMediaOf('not_an_exercise')).toBeNull();
    expect(mediaCoverage().pictures).toBeGreaterThan(250);
  });

  it('keeps the SVG drawings free of scripts', () => {
    const dir = path.join(PUBLIC, 'exercise-media/ek');
    const active = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.svg'))
      .filter((f) => /<script|javascript:|\son[a-z]+=|foreignObject/i.test(fs.readFileSync(path.join(dir, f), 'utf8')));
    expect(active).toEqual([]);
  });

  it('allows the wger videos in the CSP', () => {
    const headers = fs.readFileSync(path.join(PUBLIC, '_headers'), 'utf8');
    expect(headers).toMatch(/media-src [^;]*https:\/\/wger\.de/);
  });
});
