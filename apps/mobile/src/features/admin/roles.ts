/**
 * Admin roles (supabase/migrations/20261211020000_admin_config_survey.sql, `admin_users.role`).
 * One account is a normal user AND, optionally, an admin: the role only unlocks the admin screens.
 * The server checks the role on every admin call – these helpers only decide what to show.
 */
export const ADMIN_ROLES = ['owner', 'admin', 'content_editor', 'analyst', 'support'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export function parseAdminRole(value: unknown): AdminRole | null {
  return typeof value === 'string' && (ADMIN_ROLES as readonly string[]).includes(value) ? (value as AdminRole) : null;
}

/** `admin_get_config` / `admin_save_draft` / `admin_discard_draft`. */
export function canEditConfig(role: AdminRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin' || role === 'content_editor';
}

/** `admin_publish_config` / `admin_rollback_config` (plus a sign-in within the last 15 minutes). */
export function canPublishConfig(role: AdminRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/** Data pages of the admin (supabase/migrations/20261229130000_admin_pages.sql). */
export const ADMIN_PAGES = ['overview', 'ai', 'system', 'users', 'feedback', 'signIns', 'audit'] as const;
export type AdminPage = (typeof ADMIN_PAGES)[number];

/** Same lists as `private.require_admin(…)` in the RPC of each page. */
const PAGE_ROLES: Record<AdminPage, readonly AdminRole[]> = {
  overview: ['owner', 'admin', 'analyst', 'support'],
  ai: ['owner', 'admin', 'analyst'],
  system: ['owner', 'admin'],
  users: ['owner', 'admin', 'support'],
  feedback: ['owner', 'admin', 'support'],
  signIns: ['owner', 'admin'],
  audit: ['owner', 'admin'],
};

export function canOpenPage(role: AdminRole | null | undefined, page: AdminPage): boolean {
  return !!role && PAGE_ROLES[page].includes(role);
}
