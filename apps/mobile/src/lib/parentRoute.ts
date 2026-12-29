/**
 * The page a pushed screen belongs to: where "back" goes when there is no previous screen. That is the
 * case after a reload, a deep link, a tapped notification or a shared URL – the stack then holds only
 * that one screen, and the navigator draws no back button (UI-07 point 2).
 * Pure – `__tests__/parentRoute.test.ts` checks that every pushed route file has a parent here.
 */

type Params = Readonly<Record<string, string | string[] | undefined>>;

/** Exact paths whose parent is not simply "the path without its last part". */
const PARENTS: Readonly<Record<string, string>> = {
  '/calendar': '/today',
  '/coach/celebrate': '/today',
  '/coach/quests': '/today',
  '/coach/readiness': '/today',
  '/coach/score': '/today',
  '/diary': '/today',
  '/food/add': '/today',
  // These replace the add sheet, so what is below them is the page that opened it.
  '/food/barcode': '/today',
  '/food/confirm': '/today',
  '/food/edit-item': '/diary',
  '/food/heart': '/diary',
  '/food/my-foods': '/today',
  '/food/text': '/today',
  '/exercises': '/train',
  '/recovery': '/train',
  '/workout/schedule-day': '/workout/schedule',
  '/workout/setup-session': '/workout/setup',
  '/workout/recurring': '/workout/schedule',
  '/friends': '/me',
  '/handbook': '/me',
  '/help': '/me',
  '/notes': '/today',
  '/settings': '/me',
  '/tasks': '/me',
  '/health/log': '/me',
  '/health/activity-kcal': '/settings',
  '/health/cardio-log': '/health/cardio',
  '/health/supplement-edit': '/health/supplements',
  '/meal-plan': '/handbook',
  '/recipes': '/handbook',
  '/tools': '/handbook',
  '/notifications': '/today',
  '/notifications/permission': '/notifications/settings',
  '/admin': '/settings',
  '/admin/survey-question': '/admin/survey',
};

/** Sections: any other path below the prefix goes to this page (the longest prefix wins). */
const SECTIONS: readonly (readonly [prefix: string, parent: string])[] = [
  ['/handbook/article/', '/handbook'],
  ['/progress/body/', '/progress/body'],
  ['/admin/', '/admin'],
  ['/diary/', '/diary'],
  ['/exercises/', '/exercises'],
  ['/friends/', '/friends'],
  ['/handbook/', '/handbook'],
  ['/health/', '/health/log'],
  ['/meal-plan/', '/meal-plan'],
  ['/notifications/', '/notifications'],
  ['/plan/', '/plan'],
  ['/progress/', '/progress'],
  ['/recipes/', '/recipes'],
  ['/recovery/', '/recovery'],
  ['/settings/', '/settings'],
  ['/tasks/', '/tasks'],
  ['/tools/', '/tools'],
  ['/workout/', '/train'],
];

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v);

/** Parent page of `pathname` (query included when the parent shows the same day / scan); "/" when unknown. */
export function parentRoute(pathname: string, params: Params = {}): string {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  // My plan opened from the survey's result goes back there.
  if (path === '/plan/details' && one(params.from) === 'survey') return '/survey';
  // Editing a saved scan belongs to that scan.
  const id = one(params.id);
  if (path === '/progress/body/scan' && id) return `/progress/body/${encodeURIComponent(id)}`;
  const session = one(params.sessionId);
  if (path === '/workout/edit-time' && session) return `/workout/summary/${encodeURIComponent(session)}`;

  const parent = PARENTS[path] ?? SECTIONS.find(([prefix]) => path.startsWith(prefix))?.[1] ?? '/';
  // A meal slot, an edited item or a free day of an earlier date: the diary of that same date.
  const date = one(params.date);
  return parent === '/diary' && date ? `/diary?date=${encodeURIComponent(date)}` : parent;
}
