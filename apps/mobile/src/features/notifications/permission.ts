import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { getBrowserInfo, isStandaloneWebApp } from '@/features/pwa/environment';

import type { PushPermission } from './api';

/**
 * NTF-03 permission priming. This round only asks the browser / OS and remembers the answer
 * (notification_preferences.push_permission); nothing is pushed yet (PO, 12/2026).
 *
 * `needs_install`: iPhone / iPad Safari tab – Apple only lets a Home Screen web app ask.
 */
export type PermissionState = PushPermission | 'needs_install';

function webState(): PermissionState {
  if (typeof window === 'undefined') return 'unsupported';
  const ios = getBrowserInfo().os === 'ios';
  if (ios && !isStandaloneWebApp()) return 'needs_install';
  if (typeof Notification === 'undefined') return ios ? 'needs_install' : 'unsupported';
  const p = Notification.permission;
  return p === 'granted' || p === 'denied' ? p : 'default';
}

export async function getPermissionState(): Promise<PermissionState> {
  if (Platform.OS === 'web') return webState();
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'default' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** Shows the system prompt (must run inside a tap on web). Returns the answer. */
export async function requestPermission(): Promise<PermissionState> {
  if (Platform.OS === 'web') {
    const state = webState();
    if (state !== 'default') return state;
    try {
      const answer = await Notification.requestPermission();
      return answer === 'granted' || answer === 'denied' ? answer : 'default';
    } catch {
      return 'unsupported';
    }
  }
  try {
    const p = await Notifications.requestPermissionsAsync();
    if (p.granted) return 'granted';
    return p.canAskAgain ? 'default' : 'denied';
  } catch {
    return 'unsupported';
  }
}

/** The value stored for the later push round (`needs_install` is not a browser answer). */
export function storedPermission(state: PermissionState): PushPermission {
  return state === 'needs_install' ? 'unsupported' : state;
}
