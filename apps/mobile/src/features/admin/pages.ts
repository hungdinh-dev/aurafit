import type { Href } from 'expo-router';

import type { SFSymbol } from '@/ui';

import { canOpenPage, type AdminPage, type AdminRole } from './roles';

export type AdminPageGroup = 'overview' | 'people' | 'operations' | 'security';

export type AdminPageEntry = { page: AdminPage; group: AdminPageGroup; href: Href; symbol: SFSymbol };

/** Data pages in menu order: the left menu on wide windows and the hub on a phone. */
const ENTRIES: readonly AdminPageEntry[] = [
  { page: 'overview', group: 'overview', href: '/admin/overview', symbol: 'chart.bar.fill' },
  { page: 'users', group: 'people', href: '/admin/users', symbol: 'person.2.fill' },
  { page: 'feedback', group: 'people', href: '/admin/feedback', symbol: 'text.bubble.fill' },
  { page: 'ai', group: 'operations', href: '/admin/ai', symbol: 'camera' },
  { page: 'system', group: 'operations', href: '/admin/system', symbol: 'desktopcomputer' },
  { page: 'signIns', group: 'security', href: '/admin/sign-ins', symbol: 'key.fill' },
  { page: 'audit', group: 'security', href: '/admin/audit', symbol: 'doc.text.fill' },
];

/** Groups with the pages this role can open; empty groups are left out. */
export function adminPageGroups(role: AdminRole | null): { group: AdminPageGroup; pages: AdminPageEntry[] }[] {
  const groups: { group: AdminPageGroup; pages: AdminPageEntry[] }[] = [];
  for (const entry of ENTRIES) {
    if (!canOpenPage(role, entry.page)) continue;
    const last = groups.at(-1);
    if (last?.group === entry.group) last.pages.push(entry);
    else groups.push({ group: entry.group, pages: [entry] });
  }
  return groups;
}
