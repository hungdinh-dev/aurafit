import { parentRoute } from '../parentRoute';

// The project has no @types/node: name only what the test uses.
const { readdirSync, readFileSync, statSync } = jest.requireActual<{
  readdirSync(dir: string): string[];
  readFileSync(file: string, encoding: 'utf8'): string;
  statSync(path: string): { isDirectory(): boolean };
}>('fs');
const { join, relative } = jest.requireActual<{ join(...p: string[]): string; relative(from: string, to: string): string }>('path');
declare const __dirname: string;

const APP = join(__dirname, '../../../app');

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

/** `app/health/log.tsx` → `/health/log`, `(tabs)/today.tsx` → `/today`, `[id]` → `x`. */
const toPath = (file: string) =>
  '/' +
  relative(APP, file)
    .replace(/\\/g, '/')
    .replace(/\.web\.tsx$|\.tsx$/, '')
    .split('/')
    .filter((p) => !/^\(.*\)$/.test(p) && p !== 'index')
    .map((p) => p.replace(/^\[.*\]$/, 'x'))
    .join('/');

const routes = files(APP).filter((f) => f.endsWith('.tsx') && !/_layout/.test(f));
const paths = new Set(routes.map(toPath));
/** Screens with the back bar; `admin/*` gets it from its frame. */
const pushed = routes.filter((f) => /<(PushedHeader|BackHeader|AdminFrame)/.test(readFileSync(f, 'utf8'))).map(toPath);

describe('parentRoute', () => {
  it('finds the pushed screens', () => {
    expect(pushed.length).toBeGreaterThan(60);
  });

  it.each(pushed.filter((p) => p !== '/install'))('%s has a parent page that exists', (path) => {
    const parent = parentRoute(path);
    expect(parent).not.toBe('/');
    expect(parent).not.toBe(path);
    expect(paths.has(parent)).toBe(true);
  });

  it('climbs to a tab from everywhere, never in a circle', () => {
    const tabs = ['/today', '/plan', '/train', '/progress', '/me'];
    for (const start of pushed) {
      if (start === '/install') continue;
      let path = start;
      let steps = 0;
      while (!tabs.includes(path) && steps < 6) {
        path = parentRoute(path);
        steps += 1;
      }
      expect({ start, path }).toEqual({ start, path: expect.stringMatching(/^\/(today|plan|train|progress|me)$/) });
    }
  });

  it('keeps the day of the diary, the scan being edited and the session being corrected', () => {
    expect(parentRoute('/diary/slot', { date: '2026-12-20', slot: 'lunch' })).toBe('/diary?date=2026-12-20');
    expect(parentRoute('/diary/slot')).toBe('/diary');
    expect(parentRoute('/progress/body/scan', { id: 'abc' })).toBe('/progress/body/abc');
    expect(parentRoute('/workout/edit-time', { sessionId: 's1' })).toBe('/workout/summary/s1');
  });

  it('opens the start page from public or unknown pages', () => {
    expect(parentRoute('/install')).toBe('/');
    expect(parentRoute('/plan/details', { from: 'survey' })).toBe('/survey');
    expect(parentRoute('/plan/details')).toBe('/plan');
    expect(parentRoute('/settings/')).toBe('/me');
  });
});
