import type { Href } from 'expo-router';

/**
 * Route of the notification centre (app/notifications/index.tsx). Typed as `Href` because the
 * dev server's incremental typed-routes update lists a newly added index route as
 * `/notifications/index` until its next full start.
 */
export const NOTIFICATIONS_ROUTE = '/notifications' as Href;
